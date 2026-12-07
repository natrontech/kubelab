<script lang="ts">
	import { ArrowRight, Award, Flame } from '@lucide/svelte';
	import CourseCard from '#lib/components/CourseCard.svelte';
	import { badgeLabel, hourPack, xpForLevel } from '#lib/plans.ts';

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
	<!-- min-w-0: a name without spaces (an email address, often) breaks instead of widening the page. -->
	<div class="min-w-0">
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
			class="group on-dark relative flex flex-col overflow-hidden rounded-lg bg-accent-600 p-7 text-white lg:col-span-2"
		>
			<div class="relative">
				<p class="text-sm font-semibold text-accent-100">
					{data.fresh ? 'Start here' : data.next.started ? 'Continue' : 'Up next'}
				</p>
				<h2 class="mt-4 text-4xl font-extrabold tracking-tight">{data.next.title}</h2>
				<p class="mt-1 text-sm text-accent-100">{data.next.course} · {data.next.minutes} min</p>
				{#if data.fresh}<p class="mt-4 max-w-md text-sm text-accent-100">
						You get a VM with Kubernetes. It boots in about a minute. Type commands, press Check,
						and the checks tell you what is still missing.
					</p>{/if}
				<span
					class="mt-8 inline-flex h-9 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-accent-700 transition-[gap] duration-(--duration-base) group-hover:gap-3"
				>
					{data.fresh ? 'Start my first lab' : data.next.started ? 'Continue' : 'Start exercise'}
					<ArrowRight class="size-4" />
				</span>
			</div>
			<!-- The card is as tall as the progress column: the course's progress fills its foot. -->
			{#if !data.fresh && data.next.total}
				<div class="relative mt-8 lg:mt-auto">
					<p class="font-mono text-xs text-accent-100 tabular-nums">
						{data.next.done}/{data.next.total} solved
					</p>
					<div
						class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"
						role="progressbar"
						aria-label="{data.next.course} progress"
						aria-valuenow={data.next.done}
						aria-valuemin={0}
						aria-valuemax={data.next.total}
					>
						<div
							class="h-full min-w-1.5 rounded-full bg-white"
							style="width: {(100 * data.next.done) / data.next.total}%"
						></div>
					</div>
				</div>
			{/if}
		</a>
	{:else}
		<div class="card p-7 lg:col-span-2">
			<p class="text-sm font-semibold text-accent-600">All done</p>
			<h2 class="mt-4 text-2xl font-semibold">
				{data.locked ? 'You finished every course on your plan' : 'You finished every course'}
			</h2>
			<p class="mt-2 text-sm text-fg-2">
				{data.locked
					? `${data.locked} more course${data.locked === 1 ? '' : 's'} open with a paid plan.`
					: 'New exercises land here. Practice for the exam in the meantime.'}
			</p>
			<a class="mt-6 btn-primary" href={data.locked ? '/pricing' : '/app/exams'}>
				{data.locked ? 'See plans' : 'Practice exams'}
			</a>
		</div>
	{/if}

	<div id="progress" class="relative flex scroll-mt-24 flex-col card">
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
				class="mt-3 meter"
				role="progressbar"
				aria-label="XP to level {data.level + 1}"
				aria-valuenow={lvlPct}
				aria-valuemin={0}
				aria-valuemax={100}
			>
				<div class="bg-accent-500" style="width: {lvlPct}%"></div>
			</div>
			<p class="mt-2 text-xs text-muted">{lvlTo - data.xp} XP to level {data.level + 1}</p>
		</div>
		<div class="border-t border-white p-5">
			<div class="flex items-baseline justify-between">
				<p class="eyebrow">Lab time</p>
				<p class="font-mono text-xs text-muted tabular-nums">{labText} left</p>
			</div>
			<div
				class="mt-3 meter"
				role="progressbar"
				aria-label="Lab time left"
				aria-valuenow={labLeft}
				aria-valuemin={0}
				aria-valuemax={data.lab.total}
				aria-valuetext="{labText} left"
			>
				<div
					class={labLeft < 60 ? 'bg-warning-500' : 'bg-success-600'}
					style="width: {Math.round((labLeft / data.lab.total) * 100)}%"
				></div>
			</div>
			<p class="mt-2 text-xs text-muted">
				{data.planName} plan. {data.planId === 'free'
					? 'These hours do not reset.'
					: 'Resets on the 1st.'}
				{#if data.planId === 'free'}<a
						href="/pricing"
						class="font-medium text-accent-600 underline underline-offset-2"
					>
						Get more hours
					</a>{:else if hourPack.plans.includes(data.planId)}<a
						href="/app/settings/billing#hours-h"
						class="font-medium text-accent-600 underline underline-offset-2"
					>
						Add hours
					</a>{/if}
			</p>
		</div>
		{#if data.badges.length}
			<div class="mt-auto flex flex-wrap gap-1.5 border-t border-white p-5">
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
		<CourseCard
			course={c}
			href="/app/courses/{c.id}"
			locked={c.locked}
			recommended={c.id === data.path}
		/>
	{/each}
</div>
