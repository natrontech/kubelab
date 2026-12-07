<script lang="ts">
	import Select from '#lib/components/Select.svelte';
	import { onMount, tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import {
		ArrowLeft,
		Bug,
		Check,
		CircleAlert,
		Download,
		Hand,
		Loader,
		Maximize2,
		Medal,
		Megaphone,
		MessageCircleQuestionMark,
		Presentation,
		Search,
		Square,
		SquareTerminal,
		Trophy,
		Users,
		X,
		Zap
	} from '@lucide/svelte';
	import { ago, awards, ranking, shortName, span } from '#lib/workshop.ts';
	import { ask } from '#lib/confirm.svelte.ts';
	import type { ConsoleData } from '#lib/server/workshop.ts';

	let { data, form } = $props();

	// Polling overwrites this; form actions reload the page data and reset it.
	let live = $derived<ConsoleData>(data.live);
	let online = $state(true);
	/** Signed out, or no longer allowed to manage the workshop: polling stops. */
	let lost = $state(false);
	/** Bumped by every action: a poll that started before it returns stale data. */
	let gen = 0;
	let now = $state(Date.now());
	let busy = $state(false);
	let q = $state('');
	let filter = $state<'all' | 'help' | 'behind'>('all');
	let sort = $state<'name' | 'progress' | 'active'>('name');
	let cast = $state('');
	let codeDlg = $state<HTMLDialogElement>();
	let castDlg = $state<HTMLDialogElement>();
	let endDlg = $state<HTMLDialogElement>();
	let boardDlg = $state<HTMLDialogElement>();

	const w = $derived(live.workshop);
	const ended = $derived(Boolean(w.endedAt) || w.endsAt <= now);
	// Ending before the start cancels it: the words say so.
	const upcoming = $derived(!ended && w.startsAt > now);

	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		const poll = setInterval(async () => {
			if (document.hidden || busy || ended || lost) return;
			const g = gen;
			try {
				const r = await fetch(`/app/teach/${live.workshop.id}/live`);
				if ([401, 403, 404].includes(r.status)) return void (lost = true);
				if (!r.ok) throw new Error(String(r.status));
				const next = await r.json();
				if (g !== gen) return;
				live = next;
				online = true;
			} catch {
				online = false;
			}
		}, 5000);
		return () => {
			clearInterval(tick);
			clearInterval(poll);
		};
	});

	/**
	 * Busy flag, keep form values, and run `close` once the server answers. A refusal closes the
	 * dialog too: its error shows on the page, which the open dialog would cover. When the
	 * focused control is gone (a resolved request, a removed row), focus moves to `focus`.
	 */
	const act =
		(close?: () => void, confirm?: Parameters<typeof ask>[0], focus?: string): SubmitFunction =>
		async ({ cancel }) => {
			if (confirm && !(await ask(confirm))) return cancel();
			busy = true;
			gen++;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'success' || result.type === 'failure') close?.();
				await tick();
				const a = document.activeElement;
				if (focus && (!a || a === document.body || !a.isConnected))
					document.getElementById(focus)?.focus();
			};
		};

	// The request list changes silently: say what is new.
	let seen: Set<string> | undefined;
	let news = $state('');
	$effect(() => {
		const fresh = live.help.filter((h) => seen && !seen.has(h.id));
		seen = new Set(live.help.map((h) => h.id));
		if (fresh.length)
			news =
				fresh.length === 1 ? `New request from ${fresh[0].name}.` : `${fresh.length} new requests.`;
	});

	const median = $derived.by(() => {
		const d = live.rows.map((r) => r.done).sort((a, b) => a - b);
		return d.length ? d[Math.floor(d.length / 2)] : 0;
	});
	const rows = $derived(
		live.rows
			.filter(
				(r) =>
					r.name.toLowerCase().includes(q.trim().toLowerCase()) &&
					(filter === 'all' ||
						(filter === 'help' ? r.cells.some((c) => c.s === 'help') : r.done < median))
			)
			.sort((a, b) =>
				sort === 'progress'
					? b.done - a.done
					: sort === 'active'
						? (b.last ?? 0) - (a.last ?? 0)
						: a.name.localeCompare(b.name)
			)
	);
	const labs: Record<string, { dot: string; label: string }> = {
		running: { dot: 'bg-success-600', label: 'Running' },
		starting: { dot: 'bg-warning-500', label: 'Starting' },
		stopping: { dot: 'bg-warning-500', label: 'Stopping' },
		stopped: { dot: 'bg-faint', label: 'Stopped' }
	};
	const stats = $derived([
		{ label: 'Joined', value: `${live.stats.joined} of ${live.stats.seats}` },
		{ label: 'Labs running', value: live.stats.running },
		{ label: 'Exercises done', value: live.stats.done },
		{ label: 'Open requests', value: live.stats.waiting }
	]);

	const kinds: Record<string, { icon: typeof Hand; label: string; tint: string }> = {
		help: { icon: Hand, label: 'Stuck', tint: 'text-warning-500' },
		question: { icon: MessageCircleQuestionMark, label: 'Question', tint: 'text-accent-600' },
		problem: { icon: Bug, label: 'Problem', tint: 'text-danger-600' }
	};

	const standings = $derived(live.rows.map((r) => ({ id: r.id, name: r.name, ...r.board })));
	const ranked = $derived(ranking(standings));
	const prizes = $derived(awards(standings));
	const prizeIcons: Record<string, typeof Hand> = {
		top: Trophy,
		first: Medal,
		fast: Zap,
		clean: Check
	};

	function openCast() {
		cast = w.broadcast ?? '';
		castDlg?.showModal();
	}
</script>

<svelte:head>
	<title>{live.stats.waiting ? `(${live.stats.waiting}) ` : ''}Teach · {w.title}</title>
</svelte:head>

<a href="/app/teach" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" aria-hidden="true" /> Teach
</a>

<header class="mt-3 flex flex-wrap items-start gap-x-6 gap-y-4">
	<!-- The full row: next to seven actions a title had 250 px and broke over two lines. -->
	<div class="min-w-0 basis-full">
		<h1 id="ws-title" class="text-2xl font-semibold outline-none" tabindex="-1">{w.title}</h1>
		<p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
			<span>{w.course}</span>
			<span>{span(w.startsAt, w.endsAt)}</span>
			{#if ended}
				<span class="rounded-xs bg-subtle px-2 py-0.5 text-xs font-medium text-fg-2">
					{w.endedAt && w.endedAt < w.startsAt ? 'Canceled' : 'Ended'}
				</span>
			{:else if w.startsAt > now}
				<span class="rounded-xs bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">
					Upcoming
				</span>
			{:else}
				<span
					class="inline-flex items-center gap-1.5 font-medium {online
						? 'text-success-600'
						: 'text-warning-700'}"
					role="status"
				>
					<span
						class="size-2 rounded-full {online
							? 'bg-success-600 motion-safe:animate-pulse'
							: 'bg-warning-500'}"
						aria-hidden="true"
					></span>
					{lost ? 'Paused' : online ? 'Live' : 'Reconnecting'}
				</span>
			{/if}
		</p>
	</div>
	<div class="flex flex-wrap items-center gap-2">
		<!-- Nobody can join an ended workshop: its code would only invite a dead end. -->
		{#if !ended}
			<span class="mr-1 text-sm text-muted">
				Code <span class="font-mono text-base font-semibold tracking-wider text-fg">{w.code}</span>
			</span>
			<button class="btn-secondary btn-sm" onclick={() => codeDlg?.showModal()}>
				<Maximize2 class="size-4" aria-hidden="true" /> Show
			</button>
		{/if}
		<button class="btn-secondary btn-sm" onclick={openCast} disabled={ended}>
			<Megaphone class="size-4" aria-hidden="true" /> Broadcast
		</button>
		<a class="btn-secondary btn-sm" href="/app/teach/slides/{w.courseId}?w={w.id}">
			<Presentation class="size-4" aria-hidden="true" /> Slides
		</a>
		{#if live.exercises.length}
			<a class="btn-secondary btn-sm" href="/app/learn/{live.exercises[0].id}">
				<SquareTerminal class="size-4" aria-hidden="true" /> Demo lab
			</a>
		{/if}
		<a class="btn-secondary btn-sm" href="/app/teach/{w.id}/export" download>
			<Download class="size-4" aria-hidden="true" /> Export CSV
		</a>
		{#if !ended}
			<button class="btn-danger btn-sm" onclick={() => endDlg?.showModal()}>
				<Square class="size-4" aria-hidden="true" />
				{upcoming ? 'Cancel workshop' : 'End workshop'}
			</button>
		{/if}
	</div>
</header>

<div aria-live="polite">
	{#if form?.sent}<p class="mt-4 text-sm text-success-600">{form.sent}</p>{/if}
	{#if form?.ended}<p class="mt-4 text-sm text-success-600">
			The workshop {w.endedAt && w.endedAt < w.startsAt ? 'is canceled' : 'has ended'}. Labs on the
			workshop plan are stopping.
		</p>{/if}
</div>
{#if lost}
	<p
		class="text-warning-800 mt-4 flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm"
		role="alert"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		Updates stopped: you were signed out, or you no longer manage this workshop. Reload the page.
	</p>
{/if}
{#if form?.error}
	<p
		class="mt-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		{form.error}
	</p>
{/if}
{#if w.broadcast}
	<p
		class="mt-4 flex items-start gap-2 rounded-md border border-accent-200 bg-accent-50 p-3 text-sm text-accent-700"
	>
		<Megaphone class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span class="min-w-0 flex-1 break-words">
			<span class="font-medium">
				Broadcast{w.broadcastAt ? `, ${ago(now - w.broadcastAt)} ago` : ''}:
			</span>
			{w.broadcast}
		</span>
	</p>
{/if}

<dl class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
	{#each stats as s (s.label)}
		<div class="card p-5">
			<dt class="text-sm text-muted">{s.label}</dt>
			<dd class="mt-1 text-3xl font-semibold tabular-nums">{s.value}</dd>
		</div>
	{/each}
</dl>

<div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
	<section aria-labelledby="matrix-title" class="min-w-0">
		<h2 id="matrix-title" class="sr-only" tabindex="-1">Participant progress</h2>
		{#if !live.rows.length}
			<div class="flex flex-col items-center card px-5 py-12 text-center">
				<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
					<Users class="size-5 text-faint" aria-hidden="true" />
				</span>
				{#if ended}
					<p class="mt-3 text-sm font-semibold">Nobody joined this workshop</p>
				{:else}
					<p class="mt-3 text-sm font-semibold">No participants yet</p>
					<p class="mt-1 max-w-md text-sm text-muted">
						Share the code <span class="font-mono text-fg">{w.code}</span> or the link
						<span class="break-all text-fg">{data.joinUrl}</span>.
					</p>
					<button class="mt-4 btn-secondary btn-sm" onclick={() => codeDlg?.showModal()}>
						Show code
					</button>
				{/if}
			</div>
		{:else if !live.exercises.length}
			<p class="card p-5 text-sm text-muted">
				The course of this workshop is no longer in the catalog, so there is no progress to show.
			</p>
		{:else}
			<div class="flex flex-wrap items-center gap-3">
				<div class="relative">
					<label for="search" class="sr-only">Search participants</label>
					<Search
						class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
						aria-hidden="true"
					/>
					<input
						id="search"
						type="search"
						class="field w-56 py-1.5 pl-9"
						placeholder="Search by name"
						bind:value={q}
					/>
				</div>
				<fieldset class="inline-flex rounded-md bg-subtle p-1">
					<legend class="sr-only">Show</legend>
					{#each [['all', 'All'], ['help', 'Needs help'], ['behind', 'Behind']] as [v, l] (v)}
						<label
							class="cursor-pointer rounded-sm px-3 py-1 text-sm font-medium text-muted has-checked:bg-surface has-checked:text-fg has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-accent-600"
						>
							<input type="radio" name="filter" value={v} bind:group={filter} class="sr-only" />
							{l}
						</label>
					{/each}
				</fieldset>
				<div class="ml-auto flex items-center gap-2 text-sm text-muted">
					<span aria-hidden="true">Sort</span>
					<Select
						class="w-auto"
						aria-label="Sort"
						bind:value={sort}
						items={[
							{ value: 'name', label: 'Name' },
							{ value: 'progress', label: 'Progress' },
							{ value: 'active', label: 'Last active' }
						]}
					/>
				</div>
			</div>

			<!-- Focusable so keyboard users can scroll a long table (WCAG 2.1.1). -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="relative mt-3 max-h-[36rem] overflow-auto card"
				tabindex="0"
				role="region"
				aria-label="Participant progress"
			>
				<table class="min-w-full border-separate border-spacing-0 text-sm">
					<thead>
						<tr class="text-xs font-medium text-muted">
							<th
								scope="col"
								class="sticky top-0 left-0 z-20 border-b border-line bg-subtle px-4 py-2.5 text-left"
							>
								Name
							</th>
							<th
								scope="col"
								class="sticky top-0 z-10 border-b border-line bg-subtle px-3 text-left"
							>
								Lab
							</th>
							{#each live.exercises as e, i (e.id)}
								<th
									scope="col"
									class="sticky top-0 z-10 w-10 border-b border-line bg-subtle px-1 text-center tabular-nums"
									title={e.title}
								>
									<span aria-hidden="true">{i + 1}</span>
									<span class="sr-only">Exercise {i + 1}: {e.title}</span>
								</th>
							{/each}
							<th
								scope="col"
								class="sticky top-0 z-10 border-b border-line bg-subtle px-4 text-right whitespace-nowrap"
							>
								Last active
							</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as r (r.id)}
							{@const lab = labs[r.lab] ?? labs.stopped}
							<tr class="group">
								<th
									scope="row"
									class="sticky left-0 z-[5] h-11 max-w-48 border-b border-line bg-surface pr-1 pl-4 text-left font-medium group-hover:bg-subtle"
								>
									<span class="flex items-center gap-1">
										<span class="truncate">{r.name}</span>
										{#if !ended}
											<form
												method="POST"
												action="?/remove"
												class="ml-auto"
												use:enhance={act(
													undefined,
													{
														title: `Remove ${r.name}?`,
														body: 'Their seat is free again, and a lab on the workshop plan stops. They keep their progress and can join again with the code.',
														ok: 'Remove',
														danger: true
													},
													'matrix-title'
												)}
											>
												<input type="hidden" name="user" value={r.id} />
												<button
													class="rounded-xs p-1 text-muted group-hover:opacity-100 hover:text-danger-700 focus-visible:opacity-100 pointer-fine:opacity-0"
													aria-label="Remove {r.name}"
													title="Remove from the workshop"
													disabled={busy}
												>
													<X class="size-3.5" aria-hidden="true" />
												</button>
											</form>
										{/if}
									</span>
								</th>
								<td class="border-b border-line px-3 whitespace-nowrap text-fg-2">
									<span class="inline-flex items-center gap-1.5">
										<span class="size-2 rounded-full {lab.dot}" aria-hidden="true"></span>
										{lab.label}
									</span>
								</td>
								{#each r.cells as c, i (i)}
									<td class="border-b border-line p-0.5 text-center">
										{#if c.s === 'done'}
											<span
												class="flex h-9 min-w-9 items-center justify-center rounded-xs bg-success-50"
											>
												<Check class="size-4 text-success-600" aria-hidden="true" />
												<span class="sr-only">Done</span>
											</span>
										{:else if c.s === 'help'}
											<span
												class="flex h-9 min-w-9 items-center justify-center rounded-xs bg-warning-50"
												title="Needs help"
											>
												<Hand class="size-4 text-warning-500" aria-hidden="true" />
												<span class="sr-only">Needs help, {c.passed} of {c.total} checks</span>
											</span>
										{:else if c.s === 'partial'}
											<span
												class="flex h-9 min-w-9 items-center justify-center rounded-xs bg-accent-50 font-mono text-xs text-accent-700"
											>
												{c.passed}/{c.total}<span class="sr-only"> checks pass</span>
											</span>
										{:else}
											<span class="flex h-9 min-w-9 items-center justify-center">
												<span class="size-1.5 rounded-full bg-faint" aria-hidden="true"></span>
												<span class="sr-only">Not started</span>
											</span>
										{/if}
									</td>
								{/each}
								<td
									class="border-b border-line px-4 text-right whitespace-nowrap text-muted tabular-nums"
								>
									{r.last ? ago(now - r.last) : 'Not yet'}
								</td>
							</tr>
						{:else}
							<tr>
								<td colspan={live.exercises.length + 3} class="px-4 py-8 text-center text-muted">
									Nobody matches this filter.
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<details class="mt-3 text-sm">
				<summary class="cursor-pointer text-muted hover:text-fg">Exercise legend</summary>
				<ol class="mt-2 list-decimal columns-1 gap-8 pl-6 text-fg-2 sm:columns-2">
					{#each live.exercises as e (e.id)}<li>{e.title}</li>{/each}
				</ol>
			</details>
		{/if}
	</section>

	<div class="flex flex-col gap-6 self-start">
		<aside aria-labelledby="help-title" class="card">
			<h2
				id="help-title"
				class="border-b border-line px-5 py-3 text-base font-semibold outline-none"
				tabindex="-1"
			>
				Requests <span class="text-muted tabular-nums">({live.help.length})</span>
			</h2>
			<p class="sr-only" aria-live="polite">{news}</p>
			{#if live.help.length}
				<ul class="divide-y divide-line">
					{#each live.help as h (h.id)}
						{@const k = kinds[h.kind] ?? kinds.help}
						<li class="px-5 py-3">
							<p class="flex items-center gap-2 font-medium">
								<k.icon class="size-4 shrink-0 {k.tint}" aria-hidden="true" />
								<span class="truncate">{h.name}</span>
								<span class="ml-auto text-xs font-medium text-muted">{k.label}</span>
							</p>
							<p class="mt-0.5 text-sm text-fg-2">
								{h.exercise ? `Ex ${h.exercise}, ${h.passed} of ${h.total} checks` : h.title}
							</p>
							{#if h.message}<p class="mt-1 text-sm break-words text-fg-2">{h.message}</p>{/if}
							<div class="mt-2 flex items-center justify-between gap-2">
								<span class="text-sm text-muted tabular-nums">waiting {ago(now - h.since)}</span>
								<form
									method="POST"
									action="?/resolve"
									use:enhance={act(undefined, undefined, 'help-title')}
								>
									<input type="hidden" name="id" value={h.id} />
									<button class="btn-secondary btn-sm" disabled={busy}>Mark resolved</button>
								</form>
							</div>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="px-5 py-6 text-sm text-muted">No open requests.</p>
			{/if}
		</aside>

		<section aria-labelledby="board-title" class="card">
			<h2
				id="board-title"
				class="flex items-center gap-2 border-b border-line px-5 py-3 text-base font-semibold"
			>
				Leaderboard
				<button
					class="ml-auto btn-secondary btn-sm"
					onclick={() => boardDlg?.showModal()}
					disabled={!ranked.length}
				>
					<Maximize2 class="size-4" aria-hidden="true" /> Show
				</button>
			</h2>
			<p class="px-5 pt-3 text-xs text-muted">
				Exercises completed from a day before the start. XP drops with hints.
			</p>
			{#if ranked.length}
				<ol class="divide-y divide-line">
					{#each ranked.slice(0, 5) as r, i (r.id)}
						<li class="flex items-center gap-3 px-5 py-2.5 text-sm">
							<span class="w-5 text-right font-semibold text-muted tabular-nums">{i + 1}</span>
							<span class="min-w-0 flex-1 truncate font-medium">{r.name}</span>
							<span class="text-muted tabular-nums">{r.done} done</span>
							<span class="w-16 text-right font-semibold tabular-nums">{r.xp} XP</span>
						</li>
					{/each}
				</ol>
			{:else}
				<p class="px-5 py-6 text-sm text-muted">Nobody has finished an exercise yet.</p>
			{/if}
		</section>
	</div>
</div>

<!-- Full-screen code for the projector. Esc closes. -->
<dialog
	bind:this={codeDlg}
	class="m-0 size-full max-h-none max-w-none bg-surface p-8"
	aria-labelledby="code-title"
>
	<div class="flex h-full flex-col items-center justify-center gap-8 text-center">
		<p id="code-title" class="text-2xl text-fg-2">
			Go to <span class="font-semibold text-fg">{data.joinHost}</span> and enter
		</p>
		<p
			class="font-mono text-4xl font-semibold tracking-wide text-fg sm:text-8xl sm:tracking-widest"
		>
			{w.code}
		</p>
		<p class="text-lg break-all text-muted">or open {data.joinUrl}</p>
		<button class="btn-secondary" onclick={() => codeDlg?.close()}>Close</button>
	</div>
</dialog>

<!-- Full-screen leaderboard for the projector: short names only. Esc closes. -->
<dialog
	bind:this={boardDlg}
	class="m-0 size-full max-h-none max-w-none bg-surface p-8"
	aria-labelledby="board-dlg-title"
>
	<div class="mx-auto flex h-full max-w-5xl flex-col justify-center gap-10">
		<div class="flex items-center gap-3">
			<Trophy class="size-8 text-accent-600" aria-hidden="true" />
			<h2 id="board-dlg-title" class="text-3xl font-semibold">Leaderboard · {w.title}</h2>
			<button class="ml-auto btn-secondary" onclick={() => boardDlg?.close()}>Close</button>
		</div>
		<ol class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{#each ranked.slice(0, 3) as r, i (r.id)}
				<li
					class="flex flex-col items-center rounded-xl border px-6 py-8 text-center {i === 0
						? 'border-accent-200 bg-accent-50 sm:order-2 sm:-mt-6'
						: i === 1
							? 'border-line sm:order-1'
							: 'border-line sm:order-3'}"
				>
					<span
						class="flex size-12 items-center justify-center rounded-full text-xl font-bold {i === 0
							? 'bg-accent-600 text-white'
							: 'bg-subtle text-fg'}"
					>
						{i + 1}
					</span>
					<span class="mt-4 text-2xl font-semibold">{shortName(r.name)}</span>
					<span class="mt-1 text-lg text-fg-2 tabular-nums">{r.xp} XP · {r.done} done</span>
				</li>
			{/each}
		</ol>
		{#if prizes.length}
			<ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{#each prizes as p (p.key)}
					{@const Icon = prizeIcons[p.key]}
					<li class="card p-5">
						<p class="flex items-center gap-2 text-sm font-medium text-fg-2">
							<Icon class="size-4 text-accent-600" aria-hidden="true" />{p.title}
						</p>
						<p class="mt-2 text-xl font-semibold">{shortName(p.who.name)}</p>
						<p class="mt-1 text-sm text-muted">{p.detail}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</dialog>

<dialog
	bind:this={castDlg}
	class="m-auto w-full max-w-xl rounded-lg bg-surface p-6 shadow-lg backdrop:bg-fg/40"
	aria-labelledby="cast-title"
>
	<form method="POST" action="?/broadcast" use:enhance={act(() => castDlg?.close())}>
		<h2 id="cast-title" class="text-lg font-semibold">Broadcast</h2>
		<p class="mt-1 text-sm text-muted">
			The message shows as a banner in every participant's player.
		</p>
		<label class="mt-4 label" for="cast">Message</label>
		<textarea
			id="cast"
			name="message"
			class="field"
			rows="3"
			maxlength="280"
			bind:value={cast}
			aria-describedby="cast-count"></textarea>
		<p id="cast-count" class="mt-1.5 text-sm text-muted tabular-nums">
			{cast.length} of 280 characters
		</p>
		<div class="mt-6 flex flex-wrap justify-end gap-2">
			{#if w.broadcast}
				<button name="clear" value="1" class="mr-auto btn-ghost" disabled={busy}>
					Clear broadcast
				</button>
			{/if}
			<button type="button" class="btn-secondary" onclick={() => castDlg?.close()}>Cancel</button>
			<button class="btn-primary" disabled={busy || !cast.trim()} aria-busy={busy}>
				{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
				Send
			</button>
		</div>
	</form>
</dialog>

<dialog
	bind:this={endDlg}
	class="m-auto w-full max-w-md rounded-lg bg-surface p-6 shadow-lg backdrop:bg-fg/40"
	aria-labelledby="end-title"
>
	<form
		method="POST"
		action="?/end"
		use:enhance={act(() => endDlg?.close(), undefined, 'ws-title')}
	>
		{#if upcoming}
			<h2 id="end-title" class="text-lg font-semibold">Cancel this workshop?</h2>
			<p class="mt-2 text-sm text-fg-2">
				Nobody can join it, its reserved lab machines are released, and labs on the workshop plan
				stop now. Participants who joined get an email. You cannot undo this.
			</p>
		{:else}
			<h2 id="end-title" class="text-lg font-semibold">End this workshop?</h2>
			<p class="mt-2 text-sm text-fg-2">
				Labs on the workshop plan stop now. Participants keep their progress. You cannot restart the
				workshop.
			</p>
		{/if}
		<div class="mt-6 flex justify-end gap-2">
			<button type="button" class="btn-secondary" onclick={() => endDlg?.close()}>
				{upcoming ? 'Keep it' : 'Cancel'}
			</button>
			<button class="btn-danger" disabled={busy} aria-busy={busy}>
				{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
				{upcoming ? 'Cancel workshop' : 'End workshop'}
			</button>
		</div>
	</form>
</dialog>
