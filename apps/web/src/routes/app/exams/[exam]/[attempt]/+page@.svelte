<script lang="ts">
	import Support from '#lib/components/Support.svelte';
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import {
		ArrowLeft,
		ArrowRight,
		CircleX,
		Clock,
		Flag,
		Loader,
		Play,
		Square
	} from '@lucide/svelte';
	import Flask from '#lib/components/Flask.svelte';
	import Terminal from '#lib/components/Terminal.svelte';
	import { Env } from '#lib/env.svelte.ts';
	import { notify } from '#lib/notify.ts';
	import { net, request } from '#lib/net.svelte.ts';
	import { ask } from '#lib/confirm.svelte.ts';
	import { clock, crossedMark } from '#lib/exams.ts';

	let { data } = $props();
	const n = $derived(data.tasks.length);
	const resultUrl = $derived(`/app/exams/${data.exam.id}/${data.attempt.id}/result`);

	// Server clock minus browser clock, measured once when the page loads.
	const skew = untrack(() => data.serverNow) - Date.now();
	const deadline = $derived(new Date(data.attempt.deadlineAt).getTime());
	let now = $state(Date.now());
	const left = $derived(deadline - (now + skew));

	let current = $state(1);
	// Writable deriveds: they follow the server data and take local changes in between.
	let flags = $derived<Record<number, boolean>>(
		Object.fromEntries(data.tasks.map((t) => [t.position, t.flagged]))
	);
	let ready = $derived<Record<number, boolean>>(
		Object.fromEntries(data.tasks.map((t) => [t.position, t.prepared]))
	);
	let preparing = $state<number | null>(null);
	let setupError = $state<Record<number, string>>({});
	let finishing = $state(false);
	let finishStep = $state('');
	let finishError = $state('');
	let announce = $state('');

	let tab = $state<'task' | 'terminal'>('task');
	let tabMoves = $state(false);
	let termState = $state<'connecting' | 'open' | 'closed' | 'failing'>('connecting');
	let heading = $state<HTMLElement>();
	let taskPane = $state<HTMLElement>();

	const task = $derived(data.tasks.find((t) => t.position === current) ?? data.tasks[0]);
	const flagCount = $derived(Object.values(flags).filter(Boolean).length);
	const timeUp = $derived(left <= 0);

	const env = new Env();
	// Reading tasks or the docs is no lab activity: warn before the idle stop, as the player does.
	const idleLeft = $derived(
		env.state === 'ready' && env.status?.env
			? Math.round(
					(new Date(env.status.env.lastActivityAt).getTime() +
						env.status.env.idleMinutes * 60_000 -
						(now + skew)) /
						1000
				)
			: Infinity
	);
	const idleMin = $derived(Math.max(1, Math.ceil(idleLeft / 60)));
	const idle = $derived(!finishing && idleLeft <= 180);
	$effect(() => {
		if (idle)
			announce = `No activity for a while. Your lab stops in ${untrack(() => idleMin)} minutes unless you keep it running. The exam clock keeps going.`;
	});
	const starting = $derived(env.state === 'requested' || env.state === 'provisioning');
	const elapsed = $derived(
		env.status?.env && starting
			? Math.max(
					0,
					Math.round((now + skew - new Date(env.status.env.requestedAt).getTime()) / 1000)
				)
			: 0
	);

	const post = (action: string, extra: object = {}, timeout = 15_000) =>
		request(`/api/exam/${action}`, {
			method: 'POST',
			json: { attempt: data.attempt.id, ...extra },
			timeout
		});

	// Setups and checks share one lab: run them one at a time.
	let chain: Promise<unknown> = Promise.resolve();
	function lab<T>(fn: () => Promise<T>) {
		const p = chain.then(fn);
		chain = p.catch(() => {});
		return p;
	}

	async function setup(p: number, again = false) {
		if ((ready[p] && !again) || finishing || timeUp) return;
		preparing = p;
		const r = await post('setup', { position: p, again }, 200_000);
		preparing = null;
		if (r.ok) ready = { ...ready, [p]: true };
		else setupError = { ...setupError, [p]: r.message };
	}

	function retry(p: number) {
		setupError = { ...setupError, [p]: '' };
		lab(() => setup(p, ready[p]));
	}

	// A lab that restarted may have lost the setups: its VM died before the save, or the
	// restore failed. The learner sees it first.
	async function setupAgain(p: number) {
		const yes = await ask({
			title: `Set up task ${p} again?`,
			body: 'This runs the task setup in your lab once more. Changes you made for this task may be lost.',
			ok: 'Set up again'
		});
		if (yes) lab(() => setup(p, true));
	}

	// Stop costs exam time: the lab saves and boots again while the clock runs.
	async function stopLab() {
		const yes = await ask({
			title: 'Stop the lab?',
			body: 'The exam clock keeps running while your lab is stopped. Your work is saved.',
			ok: 'Stop lab'
		});
		// Time may run out while the dialog is open: the automatic finish has started then.
		if (yes && !finishing) await env.stop();
	}

	// Every task is set up right away, the open one first, so switching tasks never waits.
	let queuedFor = '';
	$effect(() => {
		const id = env.state === 'ready' ? (env.status?.env?.id ?? '') : '';
		if (!id || id === queuedFor || finishing) return;
		queuedFor = id;
		setupError = {};
		const order = [...new Set([current, ...data.tasks.map((t) => t.position)])];
		for (const p of order) if (!ready[p]) lab(() => setup(p));
	});

	// Leaving a task stores its checks, so work counts even if the finish never arrives.
	const saving = new Set<number>();
	function save(p: number) {
		if (!ready[p] || saving.has(p)) return;
		saving.add(p);
		lab(async () => {
			saving.delete(p);
			if (!finishing) await post('check', { position: p }, 100_000);
		});
	}

	// Leaving the page stores the open task's checks too. keepalive sends the request
	// even as the tab closes; the server runs the checks without the page.
	function saveOnLeave() {
		if (finishing || !ready[current]) return;
		fetch('/api/exam/check', {
			method: 'POST',
			keepalive: true,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ attempt: data.attempt.id, position: current })
		}).catch(() => {});
	}
	beforeNavigate(({ willUnload }) => {
		if (!willUnload) saveOnLeave();
	});

	async function go(p: number) {
		if (p === current || p < 1 || p > n) return;
		save(current);
		current = p;
		tab = 'task';
		await tick();
		taskPane?.scrollTo({ top: 0 });
		heading?.focus();
	}

	async function toggleFlag() {
		const p = current;
		const on = !flags[p];
		flags = { ...flags, [p]: on };
		const r = await post('flag', { position: p, flagged: on });
		if (!r.ok) {
			flags = { ...flags, [p]: !on };
			announce = r.message;
			return;
		}
		announce = on ? `Task ${p} flagged.` : `Flag removed from task ${p}.`;
	}

	async function finish(auto = false) {
		if (finishing) return;
		if (!auto) {
			const flagged = flagCount
				? ` ${flagCount} ${flagCount === 1 ? 'task is' : 'tasks are'} still flagged.`
				: '';
			const yes = await ask(
				env.state === 'ready'
					? {
							title: 'Finish the exam?',
							body: `The checks run now and you cannot change your work after.${flagged}`,
							ok: 'Finish exam'
						}
					: {
							title: 'Finish anyway?',
							body: 'Your lab is not running, so only tasks checked earlier count.',
							ok: 'Finish exam'
						}
			);
			// Time may run out while the dialog is open: the automatic finish has started then.
			if (!yes || finishing) return;
		}
		finishing = true;
		finishError = '';
		announce = auto ? 'Time is up. Running the checks.' : 'Running the checks.';
		await lab(async () => {
			// The open task first: its work has not been saved by leaving it.
			const todo = [current, ...data.tasks.map((t) => t.position)]
				.filter((p, i, all) => all.indexOf(p) === i)
				.filter((p) => ready[p]);
			for (const [i, p] of todo.entries()) {
				finishStep = `Checking task ${i + 1} of ${todo.length}`;
				await post('check', { position: p }, 100_000);
			}
		});
		finishStep = 'Scoring your exam';
		const r = await post('finish');
		if (!r.ok) {
			finishError = r.message;
			announce = r.message;
			return;
		}
		await goto(resultUrl);
	}

	async function finishAgain() {
		finishError = '';
		const r = await post('finish');
		if (r.ok) await goto(resultUrl);
		else finishError = r.message;
	}

	onMount(() => {
		env.poll().then(() => {
			if (env.state === 'none' && !env.status?.lastError && env.minutesLeft > 0 && data.verified)
				env.start();
		});
		announce = `${Math.max(1, Math.round(left / 60_000))} minutes left. Task 1 of ${n}.`;
		const tickClock = setInterval(() => {
			const before = left;
			now = Date.now();
			const mark = crossedMark(before, left);
			if (mark) {
				const t = `${mark} ${mark === 1 ? 'minute' : 'minutes'} left`;
				announce = `${t}.`;
				if (mark <= 10) notify(`${t} in your exam`, data.exam.title, 'exam');
			}
			if (left <= 0 && !finishing) finish(true);
		}, 1000);
		// Capture phase: xterm swallows keys once the terminal has focus.
		const onKey = (e: KeyboardEvent) => {
			if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
				e.preventDefault();
				e.stopPropagation();
				tabMoves = !tabMoves;
				announce = tabMoves ? 'Tab moves focus.' : 'Tab goes to the terminal.';
			}
		};
		addEventListener('keydown', onKey, true);
		const wake = () => document.visibilityState === 'visible' && env.poll();
		addEventListener('online', wake);
		addEventListener('pagehide', saveOnLeave);
		document.addEventListener('visibilitychange', wake);
		return () => {
			clearInterval(tickClock);
			removeEventListener('keydown', onKey, true);
			removeEventListener('online', wake);
			removeEventListener('pagehide', saveOnLeave);
			document.removeEventListener('visibilitychange', wake);
			env.dispose();
		};
	});

	const pill = $derived.by(() => {
		if (env.lost || !net.online)
			return { dot: 'bg-warning-500 animate-pulse', text: 'Connection lost' };
		if (env.state === 'ready' && env.status?.env?.responding === false)
			return { dot: 'bg-warning-500 animate-pulse', text: 'Lab not answering' };
		if (env.state === 'ready') return { dot: 'bg-success-600', text: 'Lab running' };
		if (starting) return { dot: 'bg-warning-500 animate-pulse', text: 'Booting' };
		if (env.state === 'stopping') return { dot: 'bg-warning-500 animate-pulse', text: 'Saving' };
		return { dot: 'bg-faint', text: 'Lab stopped' };
	});
</script>

<svelte:head><title>Task {current} of {n} · {data.exam.title} · KubeLab</title></svelte:head>

<a
	href="#task"
	class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:btn-primary"
>
	Skip to task
</a>
<a
	href="#terminal"
	class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:btn-primary"
>
	Skip to terminal
</a>
<p class="sr-only" aria-live="polite">{announce}</p>

<div class="flex h-dvh flex-col bg-canvas">
	<header class="flex h-playerbar shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
		<a
			href="/app/exams"
			class="flex items-center gap-1 rounded-md p-1 text-fg-2 hover:bg-subtle"
			aria-label="Back to exams. The clock keeps running."
		>
			<ArrowLeft class="size-4" />
		</a>
		<p class="min-w-0 truncate text-sm">
			<span class="hidden text-muted md:inline">{data.exam.title} /</span>
			<span class="font-medium tabular-nums">Task {current} of {n}</span>
		</p>
		<div class="ml-auto flex items-center gap-2 text-sm">
			<span
				class="hidden h-7 items-center gap-2 rounded-full border border-line bg-canvas px-2.5 font-mono text-xs whitespace-nowrap text-fg-2 sm:inline-flex"
				role="status"
			>
				<span class="size-2 rounded-full {pill.dot}"></span>{pill.text}
			</span>
			<span
				class="inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-sm font-semibold tabular-nums {left <
				5 * 60_000
					? 'border-warning-200 bg-warning-50 text-warning-700'
					: 'border-line bg-canvas text-fg'}"
				role="timer"
				aria-label="Time left: {clock(left)}"
			>
				{clock(left)}
			</span>
			<Support />
			<button class="btn-primary btn-sm" onclick={() => finish()} disabled={finishing}>
				Finish exam
			</button>
		</div>
	</header>

	{#if idle}
		<div
			class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning-200 bg-warning-50 px-4 py-2 text-sm text-warning-700"
		>
			<Clock class="size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0 flex-1">
				No activity for a while. Your lab stops in {idleMin} min, and the exam clock keeps going.
			</span>
			<button class="btn-secondary btn-sm" onclick={() => env.keep()} disabled={env.busy}>
				Keep running
			</button>
		</div>
	{/if}
	{#if env.error && env.state === 'ready'}
		<p
			class="shrink-0 border-b border-danger-200 bg-danger-50 px-4 py-2 text-sm text-danger-700"
			role="alert"
		>
			{env.error}
		</p>
	{/if}

	<div
		class="flex shrink-0 border-b border-line bg-surface p-1 lg:hidden"
		role="group"
		aria-label="View"
	>
		{#each [['task', 'Task'], ['terminal', 'Terminal']] as [id, label] (id)}
			<button
				aria-pressed={tab === id}
				class="flex-1 rounded-md py-1.5 text-sm font-medium {tab === id
					? 'bg-subtle text-fg'
					: 'text-muted'}"
				onclick={() => (tab = id as 'task' | 'terminal')}
			>
				{label}
			</button>
		{/each}
	</div>

	<div class="relative flex min-h-0 flex-1">
		<section
			id="task"
			class="min-h-0 flex-col border-line bg-surface lg:flex lg:w-taskpane lg:shrink-0 lg:border-r {tab ===
			'task'
				? 'flex w-full'
				: 'hidden'}"
			aria-label="Task"
		>
			<nav class="shrink-0 border-b border-line px-6 py-3" aria-label="Tasks">
				<ol class="flex flex-wrap gap-1.5">
					{#each data.tasks as t (t.position)}
						<li>
							<button
								class="relative flex size-7 items-center justify-center rounded-md border font-mono text-xs tabular-nums {t.position ===
								current
									? 'border-fg bg-fg text-canvas'
									: 'border-line text-fg-2 hover:border-line-strong hover:bg-subtle'}"
								aria-current={t.position === current ? 'step' : undefined}
								aria-label="Task {t.position}{flags[t.position] ? ', flagged' : ''}"
								onclick={() => go(t.position)}
							>
								{t.position}
								{#if flags[t.position]}<Flag
										class="absolute -top-1.5 -right-1.5 size-3.5 fill-warning-500 text-warning-700"
										aria-hidden="true"
									/>{/if}
							</button>
						</li>
					{/each}
				</ol>
			</nav>

			<div bind:this={taskPane} class="min-h-0 flex-1 overflow-y-auto px-6 py-6">
				<div class="flex items-start justify-between gap-3">
					<p class="eyebrow">Task {current} of {n}</p>
					<button
						class="btn-ghost btn-sm {flags[current] ? 'text-warning-700' : ''}"
						aria-pressed={flags[current] ?? false}
						onclick={toggleFlag}
						disabled={finishing || timeUp}
					>
						<Flag
							class="size-4 {flags[current] ? 'fill-warning-500 text-warning-700' : ''}"
							aria-hidden="true"
						/>
						{flags[current] ? 'Flagged' : 'Flag for review'}
					</button>
				</div>
				<h1
					bind:this={heading}
					tabindex="-1"
					class="mt-1 text-2xl font-semibold text-balance focus:outline-none"
				>
					{task.title}
				</h1>

				{#if preparing === current}
					<p
						class="mt-4 flex items-center gap-2 rounded-lg bg-subtle px-4 py-3 text-sm text-fg-2"
						role="status"
					>
						<Loader class="size-4 animate-spin" aria-hidden="true" /> Preparing this task in your lab
					</p>
				{:else if setupError[current]}
					<div
						class="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
						role="alert"
					>
						<CircleX class="size-4 shrink-0" aria-hidden="true" />
						<span class="min-w-0 flex-1">{setupError[current]}</span>
						{#if env.state === 'ready'}
							<button class="btn-secondary btn-sm" onclick={() => retry(current)}>Try again</button>
						{/if}
					</div>
				{:else if !ready[current]}
					<p class="mt-4 rounded-lg bg-subtle px-4 py-3 text-sm text-fg-2" role="status">
						{env.state === 'ready'
							? 'Waiting for the tasks before this one to be set up.'
							: 'This task is set up once your lab runs.'}
					</p>
				{/if}

				<!-- Trusted repo content, rendered on the server. -->
				<article class="prose prose-sm mt-5 max-w-none prose-kubelab">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html task.html}
				</article>

				<p class="mt-8 text-sm text-muted">
					The checks run when you leave a task, leave the page or finish. You see the results after
					the exam. Hints and solutions are off. As in the real exam, the
					<a
						href="https://kubernetes.io/docs/"
						target="_blank"
						rel="noopener noreferrer"
						class="underline underline-offset-2"
					>
						Kubernetes docs<span class="sr-only"> (opens in a new tab)</span>
					</a> are allowed.
				</p>
				{#if ready[current] && env.state === 'ready' && preparing !== current && !finishing}
					<p class="mt-2 text-sm text-muted">
						Lab restarted and this task's resources are gone?
						<button class="underline underline-offset-2" onclick={() => setupAgain(current)}>
							Set up this task again
						</button>
					</p>
				{/if}
			</div>

			<footer class="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-6 py-3">
				<button
					class="btn-ghost btn-sm"
					onclick={() => go(current - 1)}
					disabled={current === 1 || finishing}
				>
					<ArrowLeft class="size-4" aria-hidden="true" /> Previous
				</button>
				<span class="ml-auto font-mono text-xs text-muted tabular-nums">
					{Object.values(ready).filter(Boolean).length} of {n} ready
				</span>
				{#if current < n}
					<button class="btn-secondary btn-sm" onclick={() => go(current + 1)} disabled={finishing}>
						Next <ArrowRight class="size-4" aria-hidden="true" />
					</button>
				{:else}
					<button class="btn-secondary btn-sm" onclick={() => finish()} disabled={finishing}>
						Finish exam
					</button>
				{/if}
			</footer>
		</section>

		<section
			id="terminal"
			class="on-dark relative min-h-0 min-w-0 flex-1 flex-col bg-term-bg ring-1 ring-transparent transition-shadow duration-(--duration-base) ring-inset focus-within:shadow-[inset_0_0_48px_-12px_rgb(122_162_255/0.25)] focus-within:ring-term-accent/40 lg:flex {tab ===
			'terminal'
				? 'flex'
				: 'hidden'}"
			aria-label="Your lab"
		>
			<div
				class="flex h-10 shrink-0 items-center gap-1 border-b border-term-line bg-term-chrome px-2 text-sm"
			>
				<span class="rounded-md bg-term-bg px-3 py-1 font-mono text-xs text-term-fg">
					<span class="text-term-accent">~</span> bash
				</span>
				{#if env.state === 'ready' && !finishing}
					<button
						class="ml-auto inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-term-muted hover:bg-white/5 hover:text-term-fg"
						onclick={stopLab}
						disabled={env.busy}
					>
						<Square class="size-3.5" aria-hidden="true" /> Stop lab
					</button>
				{/if}
			</div>

			<div class="relative min-h-0 flex-1">
				{#if env.state === 'ready' && !finishing && !timeUp}
					<Terminal connect={env.terminal} onstate={(s) => (termState = s)} {tabMoves} />
					{#if termState === 'closed' || termState === 'failing'}
						<div
							class="absolute inset-x-0 top-0 border-b border-term-line bg-term-chrome/95 px-4 py-2.5 text-sm text-term-muted"
							role="status"
						>
							Terminal disconnected. Reconnecting. Your lab keeps running.
						</div>
					{/if}
				{:else}
					<div class="flex h-full items-center justify-center p-8 text-term-muted">
						<div class="w-full max-w-md">
							{#if finishing || timeUp}
								<p class="text-lg font-semibold text-term-fg">
									{timeUp ? 'Time is up' : 'Finishing your exam'}
								</p>
								<p class="mt-2 text-sm">The terminal is closed while the checks run.</p>
							{:else if !data.verified}
								<p class="text-lg font-semibold text-term-fg">Confirm your email first</p>
								<p class="mt-2 text-sm">We sent you a link. Your lab starts right after.</p>
							{:else if starting}
								<Flask loading liquid level={0.4} class="mb-4 size-14 text-term-fg" />
								<p class="text-lg font-semibold text-term-fg">
									Booting your lab <span class="font-normal text-term-muted tabular-nums">
										{elapsed} s
									</span>
								</p>
								<p class="mt-2 text-sm">The clock keeps running. Read the tasks meanwhile.</p>
							{:else if env.state === 'stopping'}
								<p class="text-lg font-semibold text-term-fg">Saving your lab</p>
								<p class="mt-2 text-sm">Start it again in a moment. Your tasks stay set up.</p>
							{:else}
								<p class="text-lg font-semibold text-term-fg">Your lab is not running</p>
								<p class="mt-2 text-sm">
									{env.minutesLeft > 0
										? 'Start it to keep working. The clock keeps running.'
										: 'You used all your lab hours. Tasks checked earlier still count.'}
								</p>
								{#if env.minutesLeft > 0}
									<button class="mt-6 btn-primary" onclick={() => env.start()} disabled={env.busy}>
										<Play class="size-4" aria-hidden="true" /> Start lab
									</button>
								{/if}
							{/if}
							{#if env.lost}<p class="mt-4 text-sm text-term-fg" role="status">
									No connection. This page reconnects on its own.
								</p>{:else if env.error}<p class="mt-4 text-sm text-term-danger" role="alert">
									{env.error}
								</p>{/if}
						</div>
					</div>
				{/if}
			</div>
			<p
				class="hidden h-7 shrink-0 items-center justify-end px-3 text-xs lg:flex {tabMoves
					? 'text-term-accent'
					: 'text-term-muted'}"
			>
				{tabMoves
					? 'Tab moves focus · Ctrl Shift M to turn off'
					: 'Ctrl Shift M lets Tab leave the terminal'}
			</p>
		</section>

		{#if finishing}
			<div
				class="absolute inset-0 z-20 flex items-center justify-center bg-canvas/90 p-6 backdrop-blur-sm"
			>
				<div class="w-full max-w-sm card p-6 text-center" role="status">
					{#if finishError}
						<CircleX class="mx-auto size-6 text-danger-600" aria-hidden="true" />
						<p class="mt-3 font-semibold">Your exam is not scored yet</p>
						<p class="mt-1 text-sm text-fg-2">{finishError}</p>
						<div class="mt-5 flex justify-center gap-2">
							<button class="btn-primary btn-sm" onclick={finishAgain}>Try again</button>
							<a class="btn-ghost btn-sm" href={resultUrl}>See result</a>
						</div>
					{:else}
						<Loader class="mx-auto size-6 animate-spin text-accent-600" aria-hidden="true" />
						<p class="mt-3 font-semibold">{timeUp ? 'Time is up' : 'Finishing your exam'}</p>
						<p class="mt-1 font-mono text-xs text-muted tabular-nums">{finishStep}</p>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>
