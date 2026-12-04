<script lang="ts">
	import { ArrowRight, Award, Clock, Terminal } from '@lucide/svelte';
	import CourseCard from '#lib/components/CourseCard.svelte';
	import { badgeLabel, xpForLevel } from '#lib/plans.ts';

	let { data } = $props();
	const first = $derived(data.me.name?.split(' ')[0] || 'there');
	const lvlFrom = $derived(xpForLevel(data.level));
	const lvlTo = $derived(xpForLevel(data.level + 1));
	const lvlPct = $derived(Math.round(((data.xp - lvlFrom) / (lvlTo - lvlFrom)) * 100));
	const labLeft = $derived(Math.max(0, data.lab.total - data.lab.used));
</script>

<svelte:head><title>Home · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold tracking-tight">
	{data.fresh ? `Welcome, ${first}` : `Welcome back, ${first}`}
</h1>
<p class="mt-1 text-sm text-muted">
	{data.fresh ? 'Your first cluster is one click away.' : 'Pick up where you left off.'}
</p>

<div class="mt-6 grid gap-4 lg:grid-cols-3">
	{#if data.next}
		<a
			href="/app/learn/{data.next.id}"
			class="group relative overflow-hidden rounded-lg bg-term-bg p-6 text-white shadow-xs lg:col-span-2"
		>
			<p class="text-xs font-medium tracking-wide text-term-accent uppercase">
				{data.fresh ? 'Start here' : data.next.started ? 'Continue' : 'Up next'}
			</p>
			<h2 class="mt-2 text-xl font-semibold">{data.next.title}</h2>
			<p class="mt-1 text-sm text-term-muted">{data.next.course} · {data.next.minutes} min</p>
			{#if data.fresh}<p class="mt-4 max-w-md text-sm text-term-fg">
					We start a real Kubernetes cluster for you. It takes about 20 seconds. Then you type
					commands and the checks tell you when you got it right.
				</p>{/if}
			<span
				class="mt-6 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-fg transition group-hover:gap-3"
			>
				{data.fresh ? 'Start my first lab' : 'Open exercise'}
				<ArrowRight class="size-4" />
			</span>
			<Terminal class="absolute -right-6 -bottom-6 size-40 text-white/5" aria-hidden="true" />
		</a>
	{/if}

	<div class="flex flex-col gap-5 card p-5">
		<div>
			<div class="flex items-baseline justify-between">
				<p class="text-sm font-medium">Level {data.level}</p>
				<p class="text-xs text-muted">{data.xp} / {lvlTo} XP</p>
			</div>
			<div class="mt-2 h-1.5 rounded-full bg-subtle">
				<div class="h-full rounded-full bg-accent-600" style="width: {lvlPct}%"></div>
			</div>
		</div>
		<div>
			<div class="flex items-baseline justify-between">
				<p class="flex items-center gap-1.5 text-sm font-medium">
					<Clock class="size-4 text-muted" /> Lab time
				</p>
				<p class="text-xs text-muted">{Math.floor(labLeft / 60)} h {labLeft % 60} min left</p>
			</div>
			<div class="mt-2 h-1.5 rounded-full bg-subtle">
				<div
					class="h-full rounded-full {labLeft < 60 ? 'bg-warning-500' : 'bg-success-600'}"
					style="width: {Math.round((labLeft / data.lab.total) * 100)}%"
				></div>
			</div>
			<p class="mt-1.5 text-xs text-muted">
				{data.planName} plan. Resets on the 1st. {#if data.planId === 'free'}<a
						href="/pricing"
						class="font-medium text-accent-600"
					>
						Get more hours
					</a>{/if}
			</p>
		</div>
		<dl class="grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
			<div>
				<dt class="text-xs text-muted">Solved</dt>
				<dd class="text-lg font-semibold">{data.done}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted">Streak</dt>
				<dd class="text-lg font-semibold">{data.streak} d</dd>
			</div>
			<div>
				<dt class="text-xs text-muted">Badges</dt>
				<dd class="text-lg font-semibold">{data.badges.length}</dd>
			</div>
		</dl>
	</div>
</div>

{#if data.badges.length}
	<div class="mt-4 flex flex-wrap gap-2">
		{#each data.badges as b (b)}
			<span
				class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium"
			>
				<Award class="size-3.5 text-warning-700" />
				{badgeLabel(b)}
			</span>
		{/each}
	</div>
{/if}

<h2 id="courses" class="mt-10 mb-4 scroll-mt-20 text-lg font-semibold tracking-tight">Courses</h2>
<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
	{#each data.courses as c (c.id)}
		<CourseCard course={c} href="/app/courses/{c.id}" locked={c.locked} />
	{/each}
</div>
