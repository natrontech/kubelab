<script lang="ts">
	import { ArrowRight, Lock, Timer } from '@lucide/svelte';
	import { plans } from '#lib/plans.ts';

	let { data } = $props();
	const day = (d: Date) =>
		new Date(d).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });
</script>

<svelte:head><title>Practice exams · KubeLab</title></svelte:head>

<p class="eyebrow">Exams</p>
<h1 class="mt-1 text-2xl font-semibold">Practice exams</h1>
<p class="mt-2 max-w-2xl text-pretty text-fg-2">
	Timed tasks on your own cluster, drawn fresh for every attempt. No hints, no solutions. You see
	which checks passed when the time is up.
</p>

{#if !data.entitled}
	<div class="mt-6 flex flex-wrap items-center gap-4 card p-5">
		<Lock class="size-5 shrink-0 text-accent-600" aria-hidden="true" />
		<p class="min-w-0 flex-1 text-sm">
			<span class="font-semibold">
				Practice exams are part of the {plans.pass.name}{data.passPrice
					? ` (${data.passPrice}, ${plans.pass.passDays} days)`
					: ''} and {plans.pro.name}.
			</span>
			<span class="text-fg-2">You can read how they work below. Upgrade to start one.</span>
		</p>
		<a href="/pricing" class="btn-primary">See plans</a>
	</div>
{/if}

<div class="mt-6 grid gap-4 md:grid-cols-2">
	{#each data.exams as e (e.id)}
		{@const open = data.open?.examId === e.id ? data.open : null}
		<div class="flex flex-col card p-5">
			<div class="flex items-center gap-2">
				<span class="badge"><Timer class="size-3.5" aria-hidden="true" />{e.minutes} min</span>
				{#if open}<span class="badge">In progress</span>{/if}
			</div>
			<h2 class="mt-3 font-semibold">{e.title}</h2>
			<p class="mt-1 text-sm text-fg-2">{e.summary}</p>
			<p class="mt-3 font-mono text-xs text-muted tabular-nums">
				{e.tasks} tasks from {e.pool} in {e.source} · pass at {e.passMark}%
			</p>
			<div class="mt-5">
				{#if open}
					<a href="/app/exams/{e.id}/{open.id}" class="btn-primary">
						Continue <ArrowRight class="size-4" />
					</a>
				{:else}
					<a href="/app/exams/{e.id}" class={data.entitled ? 'btn-primary' : 'btn-secondary'}>
						{data.entitled ? 'Start' : 'How it works'}
						<ArrowRight class="size-4" />
					</a>
				{/if}
			</div>
		</div>
	{/each}
</div>

<h2 class="mt-12 text-lg font-semibold">Your attempts</h2>
{#if data.attempts.length}
	<ul class="mt-4 card-list">
		{#each data.attempts as a (a.id)}
			<li>
				<a
					href={a.state === 'active'
						? `/app/exams/${a.examId}/${a.id}`
						: `/app/exams/${a.examId}/${a.id}/result`}
					class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-sm transition-colors hover:bg-accent-50"
				>
					<span class="min-w-0 flex-1 font-medium">{a.title}</span>
					<span class="text-muted">{day(a.startedAt)}</span>
					{#if a.state === 'active'}
						<span class="w-28 text-right font-medium text-accent-700">In progress</span>
					{:else}
						<span class="w-12 text-right font-mono tabular-nums">{a.score}%</span>
						<span class="w-28 text-right font-medium {a.passed ? 'text-success-600' : 'text-fg-2'}">
							{a.passed ? 'Passed' : 'Not passed'}
						</span>
					{/if}
					<ArrowRight class="size-4 text-muted" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<p class="mt-4 card p-5 text-sm text-fg-2">
		No attempts yet. Your score and the checks of every task show up here after an exam.
	</p>
{/if}
