<script lang="ts">
	import { duration } from '#lib/format.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { breadcrumbs } from '#lib/seo.ts';
	let { data } = $props();
</script>

<Seo
	title="Kubernetes, container and Linux courses with hands-on labs · KubeLab"
	description="{data.facts.courses.length} hands-on courses with {data.facts
		.exercises} exercises, from shell basics and containers to cluster troubleshooting. Every exercise runs on a VM of your own."
	image={ogImage('courses')}
	imageAlt="KubeLab courses"
	ld={[
		{
			'@type': 'ItemList',
			itemListElement: data.facts.courses.map((c, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				url: `${data.origin}/courses/${c.id}`
			}))
		},
		breadcrumbs(data.origin, [['Courses', '/courses']])
	]}
/>

<section class="mx-auto max-w-page px-4 pt-16 md:px-8">
	<h1 class="text-4xl font-semibold">Courses</h1>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		{data.facts.exercises} hands-on exercises in {data.facts.courses.length} courses. Every exercise runs
		on a VM of your own and has automatic checks.
	</p>
	<div class="mt-10 grid gap-5 md:grid-cols-2">
		{#each data.facts.courses as c (c.id)}
			<a href="/courses/{c.id}" class="group flex flex-col card p-6 hover:border-line-strong">
				<span class="w-fit rounded-xs bg-subtle px-2 text-xs font-medium text-fg-2 capitalize">
					{c.level}
				</span>
				<h2 class="mt-3 text-lg font-semibold group-hover:text-accent-600">{c.title}</h2>
				<p class="mt-1 text-sm text-fg-2">{c.summary}</p>
				<p class="mt-auto pt-5 text-sm text-muted">
					{c.exercises} exercises · {duration(c.minutes)}
				</p>
				{#if c.track}<p class="mt-1 text-sm text-muted">
						Aligned with the {c.track.toUpperCase()} curriculum
					</p>{/if}
			</a>
		{/each}
	</div>
</section>
