<script lang="ts">
	import { ArrowRight, Award, Flame } from '@lucide/svelte';
	import CourseCard from '#lib/components/CourseCard.svelte';
	import { badgeLabel, xpForLevel } from '#lib/plans.ts';

	let { data } = $props();
	const first = $derived(data.me.name?.split(' ')[0] || 'there');
	const lvlFrom = $derived(xpForLevel(data.level));
	const lvlTo = $derived(xpForLevel(data.level + 1));
	const lvlPct = $derived(Math.round(((data.xp - lvlFrom) / (lvlTo - lvlFrom)) * 100));
	const labLeft = $derived(Math.max(0, data.lab.total - data.lab.used));
	const labText = $derived(`${Math.floor(labLeft / 60)} h ${labLeft % 60} min`);
</script>

<svelte:head><title>Home · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-end justify-between gap-4">
	<div>
		<p class="eyebrow">Home</p>
		<h1 class="mt-1 text-2xl font-semibold">
			{data.fresh ? `Welcome, ${first}` : `Welcome back, ${first}`}
		</h1>
	</div>
	<dl class="flex gap-6 text-sm">
		<div>
			<dt class="eyebrow">Solved</dt>
			<dd class="mt-1 text-2xl leading-none font-semibold tabular-nums">{data.done}</dd>
		</div>
		<div>
			<dt class="eyebrow">Streak</dt>
			<dd class="mt-1 flex items-center gap-1 text-2xl leading-none font-semibold tabular-nums">
				<Flame
					class="size-6 text-warning-500 {data.streak ? 'origin-bottom animate-flame' : ''}"
					aria-hidden="true"
				/>
				{data.streak}
				{data.streak === 1 ? 'day' : 'days'}
			</dd>
		</div>
		<div>
			<dt class="eyebrow">Badges</dt>
			<dd class="mt-1 text-2xl leading-none font-semibold tabular-nums">{data.badges.length}</dd>
		</div>
	</dl>
</div>

<div class="mt-6 grid gap-4 lg:grid-cols-3">
	{#if data.next}
		<a
			href="/app/learn/{data.next.id}"
			class="group on-dark relative overflow-hidden rounded-lg bg-term-bg p-6 text-term-fg lg:col-span-2"
		>
			<div
				class="glow-accent absolute -right-24 -bottom-40 size-[28rem] opacity-80 transition-opacity duration-(--duration-slow) group-hover:opacity-100"
				aria-hidden="true"
			></div>
			<div class="absolute inset-0 grid-dots text-term-fg opacity-50" aria-hidden="true"></div>
			<div class="grain absolute inset-0" aria-hidden="true"></div>
			<div class="relative">
				<p class="font-mono text-xs text-term-muted">
					<span class="text-term-accent">$</span>
					kubelab {data.fresh ? 'start' : data.next.started ? 'continue' : 'next'}<span
						class="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-blink bg-term-accent"
						aria-hidden="true"
					></span>
				</p>
				<h2 class="mt-6 text-3xl font-semibold text-white">{data.next.title}</h2>
				<p class="mt-1 text-sm text-term-muted">{data.next.course} · {data.next.minutes} min</p>
				{#if data.fresh}<p class="mt-4 max-w-md text-sm text-term-fg">
						You get a VM with Kubernetes. It boots in about 20 seconds. Type commands, press Check,
						and the checks tell you what is still missing.
					</p>{/if}
				<span
					class="mt-8 inline-flex h-9 items-center gap-2 rounded-md bg-term-fg px-3.5 text-sm font-medium text-term-bg transition-[gap] duration-(--duration-base) group-hover:gap-3"
				>
					{data.fresh ? 'Start my first lab' : data.next.started ? 'Continue' : 'Start exercise'}
					<ArrowRight class="size-4" />
				</span>
			</div>
		</a>
	{/if}

	<div class="relative flex flex-col card shadow-md">
		<div class="p-5">
			<p class="eyebrow">Level {data.level}</p>
			<p class="mt-2 flex items-baseline gap-1.5">
				<span
					class="xp-count text-4xl leading-none font-semibold"
					style="--xp: {data.xp}"
					aria-hidden="true"
				></span><span class="sr-only">{data.xp}</span>
				<span class="font-mono text-xs text-muted tabular-nums">/ {lvlTo} XP</span>
			</p>
			<div
				class="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle"
				role="progressbar"
				aria-label="XP to level {data.level + 1}"
				aria-valuenow={lvlPct}
				aria-valuemin={0}
				aria-valuemax={100}
			>
				<div
					class="h-full origin-left rounded-full bg-accent-500 transition-[width] duration-(--duration-slow)"
					style="width: {lvlPct}%"
				></div>
			</div>
			<p class="mt-2 text-xs text-muted">{lvlTo - data.xp} XP to level {data.level + 1}</p>
		</div>
		<div class="border-t border-line p-5">
			<div class="flex items-baseline justify-between">
				<p class="eyebrow">Lab time</p>
				<p class="font-mono text-xs text-muted tabular-nums">{labText} left</p>
			</div>
			<div class="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle">
				<div
					class="h-full rounded-full {labLeft < 60 ? 'bg-warning-500' : 'bg-fg'}"
					style="width: {Math.round((labLeft / data.lab.total) * 100)}%"
				></div>
			</div>
			<p class="mt-2 text-xs text-muted">
				{data.planName} plan. Resets on the 1st.
				{#if data.planId === 'free'}<a
						href="/pricing"
						class="font-medium text-accent-600 hover:underline"
					>
						Get more hours
					</a>{/if}
			</p>
		</div>
		{#if data.badges.length}
			<div class="mt-auto flex flex-wrap gap-1.5 border-t border-line p-5">
				{#each data.badges as b (b)}
					<span class="badge"><Award class="size-3 text-warning-500" />{badgeLabel(b)}</span>
				{/each}
			</div>
		{/if}
	</div>
</div>

<div class="mt-12 mb-4 flex items-baseline justify-between">
	<h2 id="courses" class="scroll-mt-20 text-lg font-semibold">Courses</h2>
	<p class="eyebrow">{data.courses.length} courses</p>
</div>
<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
	{#each data.courses as c (c.id)}
		<CourseCard course={c} href="/app/courses/{c.id}" locked={c.locked} />
	{/each}
</div>
