<script lang="ts">
	import { ArrowLeft } from '@lucide/svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { breadcrumbs, org } from '#lib/seo.ts';
	let { data } = $props();
	const c = $derived(data.course);
	const e = $derived(data.exercise);
	const learn = $derived(`/app/learn/${e.id}`);
	// A new account is on Free, which opens a beginner course and the first exercise of
	// any other, or the first modules of every course (plans.ts opens()). Sign-up leads
	// to an exercise that opens.
	const open = $derived(data.open);
	const start = $derived(
		data.user ? learn : `/signup?next=${encodeURIComponent(open ? learn : `/app/learn/${c.first}`)}`
	);
	// Search results cut titles past about 60 characters: long ones drop the course name.
	const full = $derived(`${e.title} · ${c.title} · KubeLab`);
</script>

<Seo
	title={full.length > 60 ? `${e.title} · KubeLab` : full}
	description="{e.summary} Solve it on your own VM with automatic checks."
	type="article"
	image={ogImage(`course-${c.id}`)}
	imageAlt="{c.title}: a KubeLab course"
	ld={[
		{
			'@type': 'LearningResource',
			name: e.title,
			description: e.summary,
			url: `${data.origin}/courses/${e.id}`,
			learningResourceType: 'Exercise',
			educationalLevel: e.difficulty,
			timeRequired: `PT${e.minutes}M`,
			inLanguage: 'en',
			isAccessibleForFree: c.free,
			provider: org(data.origin),
			isPartOf: { '@type': 'Course', name: c.title, url: `${data.origin}/courses/${c.id}` }
		},
		breadcrumbs(data.origin, [
			['Courses', '/courses'],
			[c.title, `/courses/${c.id}`],
			[e.title, `/courses/${e.id}`]
		])
	]}
/>

<section class="mx-auto grid max-w-page gap-10 px-4 pt-12 md:px-8 lg:grid-cols-[1fr_20rem]">
	<div class="min-w-0">
		<a
			href="/courses/{c.id}"
			class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"
		>
			<ArrowLeft class="size-4" />
			{c.title}
		</a>
		<p class="mt-4 text-sm text-muted">
			{data.module} · Exercise {data.index} of {data.total}
		</p>
		<!-- A long kind (PersistentVolumeClaim) may break between its words on a phone. -->
		<h1 class="mt-2 text-3xl font-semibold text-balance sm:text-4xl">
			{#each e.title.split(/(?<=[a-z])(?=[A-Z])/) as part, i (i)}{#if i}<wbr />{/if}{part}{/each}
		</h1>
		<p class="mt-3 text-sm text-muted">
			<span class="capitalize">{e.difficulty}</span> · {e.minutes} min
		</p>
		<!-- Trusted repo content. -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<article class="prose mt-8 max-w-none prose-kubelab">{@html e.html}</article>
		<!-- Prose too, so this h2 and list look like the task's own. -->
		{#if e.objectives.length}<div class="prose mt-12 max-w-none prose-kubelab">
				<h2>What you practice</h2>
				<ul>
					{#each e.objectives as o (o)}<li>{o}</li>{/each}
				</ul>
			</div>{/if}
	</div>
	<!-- Phones: task, then the lab, then the next exercise. -->
	<aside class="lg:sticky lg:top-20 lg:row-span-2 lg:self-start">
		<div class="card p-5">
			<p class="font-semibold">Solve it on your own lab</p>
			<p class="mt-1 text-sm text-fg-2">
				{e.linux ? 'A Linux VM' : 'A Kubernetes cluster'} of your own opens next to this task. Checks
				tell you when you are done. Hints help when you are stuck.
			</p>
			<a
				href={start}
				class="mt-5 btn-primary w-full {data.user
					? ''
					: 'plausible-event-name=Start+free plausible-event-position=exercise'}"
			>
				{data.user
					? 'Open in your lab'
					: open
						? 'Start free'
						: data.narrow
							? 'Start the course free'
							: 'Try the first exercise free'}
			</a>
			<p class="mt-3 text-xs text-muted">
				{c.free
					? 'Included in the Free plan.'
					: open
						? 'Free to try. The rest of the course is in Pro, Exam Pass and Team.'
						: data.narrow
							? `Included in the Week Pass, Pro, Exam Pass and Team. ${c.freeModules === 1 ? 'Module 1 is' : `Modules 1 to ${c.freeModules} are`} free.`
							: 'Included in Pro, Exam Pass and Team. The first exercise of the course is free to try.'}
				Your lab uses its own names and values.
			</p>
		</div>
		{#if c.track}
			<p class="mt-4 card p-5 text-sm text-fg-2">
				Part of <a class="font-medium text-accent-600 hover:underline" href="/courses/{c.id}">
					{c.title}
				</a>, aligned with the {c.track.toUpperCase()} curriculum.
			</p>
		{/if}
	</aside>
	{#if data.prev || data.next}
		<nav
			class="grid gap-3 border-t border-line pt-6 sm:grid-cols-2 lg:col-start-1"
			aria-label="Exercises"
		>
			{#if data.prev}
				<a href="/courses/{data.prev.id}" class="card p-4 text-sm hover:bg-subtle">
					<span class="text-muted">Previous</span>
					<span class="mt-1 block font-medium">{data.prev.title}</span>
				</a>
			{/if}
			{#if data.next}
				<a
					href="/courses/{data.next.id}"
					class="card p-4 text-sm hover:bg-subtle sm:col-start-2 sm:text-right"
				>
					<span class="text-muted">Next</span>
					<span class="mt-1 block font-medium">{data.next.title}</span>
				</a>
			{/if}
		</nav>
	{/if}
</section>
