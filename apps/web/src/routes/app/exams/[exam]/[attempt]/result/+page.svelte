<script lang="ts">
	import { ArrowLeft, ArrowRight, Circle, CircleCheck, CircleX, RotateCcw } from '@lucide/svelte';

	let { data } = $props();
	const a = $derived(data.attempt);
	const completed = $derived(
		data.tasks.filter((t) => t.checked && t.total > 0 && t.passed === t.total).length
	);
	const day = (d: Date) =>
		new Date(d).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });
</script>

<svelte:head><title>Result · {data.exam.title} · KubeLab</title></svelte:head>

<a href="/app/exams" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" aria-hidden="true" /> All exams
</a>

<div class="mt-4 flex flex-wrap items-end justify-between gap-6">
	<div>
		<p class="eyebrow">{data.exam.title}</p>
		<h1 class="mt-1 text-2xl font-semibold">{a.passed ? 'Passed' : 'Not passed'}</h1>
		<p class="mt-1 text-sm text-fg-2">
			{a.state === 'expired'
				? `Time ran out after ${a.minutes} min`
				: `Finished after ${a.minutes} min`}
			on {day(a.startedAt)}. Pass mark {data.exam.passMark}%.
		</p>
	</div>
	<p
		class="text-5xl leading-none font-semibold tabular-nums {a.passed
			? 'text-success-600'
			: 'text-fg'}"
	>
		{a.score}%
	</p>
</div>

<div class="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 card p-5 text-sm">
	<p class="min-w-0 flex-1">
		<span class="font-semibold">{completed} of {data.tasks.length} tasks completed.</span>
		<span class="text-fg-2">
			Each task counts the same, and partly solved tasks earn their share of passing checks. Checks
			that only show you broke nothing count once another check of the task passes. This practice
			result does not issue a certificate.
		</span>
	</p>
	<a href="/app/exams/{data.exam.id}" class="btn-primary">
		<RotateCcw class="size-4" aria-hidden="true" /> Start a new attempt
	</a>
</div>

<h2 class="mt-12 text-lg font-semibold">Tasks</h2>
{#if data.tasks.length}
	<ol class="mt-4 space-y-3">
		{#each data.tasks as t (t.position)}
			{@const done = t.checked && t.total > 0 && t.passed === t.total}
			<li class="card p-5">
				<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<span class="font-mono text-xs text-muted tabular-nums">Task {t.position}</span>
					<h3 class="min-w-0 flex-1 font-semibold">{t.title}</h3>
					<span class="font-mono text-xs tabular-nums {done ? 'text-success-600' : 'text-fg-2'}">
						{t.checked ? `${t.passed} of ${t.total} checks` : 'Not checked'}
					</span>
				</div>
				{#if t.checked}
					<ul class="mt-3 space-y-2">
						{#each t.results as r (r.id)}
							<li
								class="flex gap-3 rounded-md border bg-surface px-3.5 py-2.5 text-sm {r.passed
									? 'border-success-200'
									: 'border-danger-200'}"
							>
								{#if r.passed}<CircleCheck
										class="mt-0.5 size-4 shrink-0 text-success-600"
										aria-hidden="true"
									/><span class="sr-only">Passed:</span>
								{:else}<CircleX
										class="mt-0.5 size-4 shrink-0 text-danger-600"
										aria-hidden="true"
									/><span class="sr-only">Failed:</span>{/if}
								<div class="min-w-0">
									<p>{r.title}</p>
									{#if !r.passed && r.output}<pre
											class="mt-1.5 overflow-x-auto font-mono text-xs whitespace-pre-wrap text-danger-700">{r.output}</pre>{/if}
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-3 flex items-center gap-2 text-sm text-fg-2">
						<Circle class="size-4 shrink-0 text-faint" aria-hidden="true" />
						The checks did not run: the task was never set up, or the time ran out first. It scores 0.
					</p>
				{/if}
				<a
					href="/app/learn/{t.exerciseId}"
					class="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent-600 hover:underline"
				>
					Review the exercise <ArrowRight class="size-4" aria-hidden="true" />
					<span class="sr-only">: {t.title}</span>
				</a>
			</li>
		{/each}
	</ol>
{:else}
	<p class="mt-4 card p-5 text-sm text-fg-2">This attempt has no tasks.</p>
{/if}
