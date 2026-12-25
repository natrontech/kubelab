<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { ArrowLeft, ArrowRight, Loader, Lock, Square } from '@lucide/svelte';
	import { appLab } from '#lib/env.svelte.ts';
	import { request } from '#lib/net.svelte.ts';
	import { hourPack, plans } from '#lib/plans.ts';
	import { wallSeen } from '#lib/paywall.ts';

	let { data } = $props();
	const e = $derived(data.exam);
	const canStart = $derived(data.entitled && data.verified && !data.open);

	const env = appLab();
	let starting = $state(false);
	let posting = $state(false);
	let startError = $state('');

	onMount(() => {
		if (canStart) env.poll();
	});

	const lab = $derived(env.status?.env ?? null);
	const sessionLeft = $derived(env.sessionLeft);
	// The server refuses these too; saying it here saves a click.
	const blocker = $derived.by(() => {
		if (!env.status || starting) return '';
		if (env.state === 'ready' && sessionLeft < e.minutes)
			return `Your lab session ends in ${sessionLeft} min and the exam takes ${e.minutes} min. Stop the lab, then start the exam.`;
		if (env.state === 'none' && env.minutesLeft < e.minutes)
			return `The exam takes ${e.minutes} min of lab time. You have ${env.minutesLeft} min left this month.`;
		if (env.state === 'stopping') return 'Your lab is saving. Start the exam in a moment.';
		return '';
	});
	const booting = $derived(
		starting && (env.state === 'requested' || env.state === 'provisioning' || env.state === 'none')
	);
	const elapsed = $derived(booting ? env.bootSeconds : 0);

	async function start() {
		startError = '';
		starting = true;
		// Only this start's error counts: the app's pages share the lab and its last error.
		if (env.state !== 'none') return;
		await env.start();
		if (env.error) {
			starting = false;
			startError = env.error;
		}
	}

	// Start the exam once the lab runs, so booting never eats exam time.
	$effect(() => {
		if (starting && !posting && env.state === 'ready') begin();
	});

	async function begin() {
		posting = true;
		const r = await request('/api/exam/start', {
			method: 'POST',
			json: { exam: e.id },
			timeout: 30_000
		});
		if (!r.ok) {
			posting = false;
			starting = false;
			startError = r.message;
			return;
		}
		await goto(`/app/exams/${r.data.examId}/${r.data.id}`);
	}

	$effect(() => {
		// Not while the start is posting: the error of the lab before would end this start.
		if (starting && !env.busy && env.status?.lastError && env.state === 'none') {
			starting = false;
			startError = 'Your lab did not start. Try again.';
		}
	});
</script>

<svelte:head><title>{e.title} · KubeLab</title></svelte:head>

<a href="/app/exams" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" aria-hidden="true" /> All exams
</a>

<div class="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_22rem]">
	<div>
		<p class="eyebrow">Practice exam</p>
		<h1 class="mt-1 text-2xl font-semibold text-balance">{e.title}</h1>
		<p class="mt-2 text-pretty text-fg-2">{e.summary}</p>

		<dl class="mt-6 flex flex-wrap gap-8 text-sm">
			<div>
				<dt class="text-muted">Tasks</dt>
				<dd class="mt-1 text-2xl leading-none font-semibold tabular-nums">{e.tasks}</dd>
			</div>
			<div>
				<dt class="text-muted">Time</dt>
				<dd class="mt-1 text-2xl leading-none font-semibold tabular-nums">{e.minutes} min</dd>
			</div>
			<div>
				<dt class="text-muted">Pass mark</dt>
				<dd class="mt-1 text-2xl leading-none font-semibold tabular-nums">{e.passMark}%</dd>
			</div>
		</dl>

		<h2 class="mt-10 text-lg font-semibold">How it works</h2>
		<ul class="mt-3 list-disc space-y-2 pl-5 text-sm text-fg-2">
			<li>
				{e.tasks} tasks drawn at random from {e.pool} exercises in {e.source}. Every attempt gets a
				new draw.
			</li>
			<li>
				The clock starts once your lab runs and keeps going on our server. Closing the tab does not
				stop it.
			</li>
			<li>Move between tasks as you like and flag the ones you want to revisit.</li>
			<li>The Kubernetes docs are allowed, as in the real exam. The link sits under every task.</li>
			<li>
				No hints, no solutions and no XP. Exercises stay locked until you finish or the time runs
				out.
			</li>
			<li>
				The checks run when you leave a task or the page, when you finish and when the time runs
				out. Then you see which ones passed, with links to the exercises for review.
			</li>
			<li>Each task's setup resets the namespace it uses in your lab.</li>
			<li>A practice result is for you only. It does not issue a certificate.</li>
		</ul>
	</div>

	<aside class="h-fit card p-5" aria-label="Start">
		{#if !data.entitled}
			<Lock class="size-5 text-accent-600" aria-hidden="true" />
			<p class="mt-3 font-semibold" use:wallSeen={['exam', null]}>
				Practice exams are part of the {plans.pass.name}{data.passPrice
					? ` (${data.passPrice}, ${plans.pass.passDays} days)`
					: ''} and {plans.pro.name}
			</p>
			<p class="mt-1 text-sm text-fg-2">
				The {plans.pass.name} gives you everything in {plans.pro.name} for {plans.pass.passDays} days
				with one payment, exams included.
			</p>
			<!-- Plausible tagged events, as on the plan cards: the classes carry plan and place. -->
			<a
				href="/app/checkout?plan=pass"
				class="plausible-event-name=Choose+plan plausible-event-plan=pass plausible-event-position=exam-wall mt-5 btn-primary w-full"
			>
				Buy Exam Pass
			</a>
			<a href="/pricing" class="mt-2 btn-secondary w-full">See plans</a>
		{:else if !data.verified}
			<p class="font-semibold">Confirm your email first</p>
			<p class="mt-1 text-sm text-fg-2">We sent you a link. You can start an exam right after.</p>
		{:else if data.open}
			<p class="font-semibold">
				{data.open.examId === e.id ? 'Your exam is running' : 'Another exam is running'}
			</p>
			<p class="mt-1 text-sm text-fg-2">
				{data.open.examId === e.id
					? 'The clock keeps going while you are away.'
					: `Finish ${data.open.title ?? 'it'} before you start this one.`}
			</p>
			<a href="/app/exams/{data.open.examId}/{data.open.id}" class="mt-5 btn-primary w-full">
				Continue <ArrowRight class="size-4" />
			</a>
		{:else}
			<p class="font-semibold">Ready when you are</p>
			<p class="mt-1 text-sm text-fg-2">
				Starting boots your lab first if it is not running. That takes about a minute and does not
				count.
			</p>
			<button
				class="mt-5 btn-primary w-full"
				onclick={start}
				disabled={!env.status || starting || Boolean(blocker)}
			>
				{#if starting}<Loader class="size-4 animate-spin" aria-hidden="true" />
					{posting ? 'Starting exam' : 'Booting your lab'}
				{:else if !env.status}<Loader class="size-4 animate-spin" aria-hidden="true" /> Checking your
					lab
				{:else}Start exam{/if}
			</button>
			<p class="sr-only" aria-live="polite">
				{starting ? (posting ? 'Starting the exam.' : 'Booting your lab.') : ''}
			</p>
			{#if booting}
				<p class="mt-3 font-mono text-xs text-muted tabular-nums">
					{lab?.queue
						? `Every lab VM is busy. You are number ${lab.queue} in line.`
						: `Booting: ${elapsed} s`}
				</p>
			{/if}
			{#if blocker}
				<p class="mt-3 text-sm text-warning-700">{blocker}</p>
				{#if env.state === 'ready'}
					<button class="mt-2 btn-ghost btn-sm" onclick={() => env.stop()} disabled={env.busy}>
						<Square class="size-3.5" aria-hidden="true" /> Stop lab
					</button>
				{:else if env.state === 'none'}
					<!-- Too few hours left: every plan with exams can add a pack (plans.ts hourPack). -->
					<a
						href="/app/checkout?plan=hours"
						class="plausible-event-name=Choose+plan plausible-event-plan=hours plausible-event-position=exam-hours mt-2 btn-primary btn-sm"
					>
						Add {hourPack.hours} hours
					</a>
				{/if}
			{/if}
			{#if env.lost}
				<p class="mt-3 text-sm text-fg-2" role="status">No connection. Retrying on its own.</p>
			{/if}
			{#if startError}
				<p class="mt-3 text-sm text-danger-600" role="alert">{startError}</p>
			{/if}
		{/if}
	</aside>
</div>
