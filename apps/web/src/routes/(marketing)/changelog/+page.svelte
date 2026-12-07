<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import HighlightList from '#lib/components/HighlightList.svelte';
	import { ogImage } from '#lib/og.ts';
	let { data } = $props();
</script>

<Seo
	title="Changelog · KubeLab"
	description="What changed in KubeLab, release by release."
	image={ogImage('changelog')}
	imageAlt="KubeLab changelog"
/>

<section class="mx-auto max-w-prose px-4 pt-16 md:px-8">
	<!-- Trusted repo content: CHANGELOG.md at the repository root. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<div class="prose max-w-none prose-kubelab">{@html data.intro}</div>
	{#if data.highlights.length}
		<section class="mt-8 rounded-2xl border border-line p-2 pt-4" aria-labelledby="highlights">
			<h2 id="highlights" class="px-2 font-display text-lg font-semibold">Highlights</h2>
			<p class="px-2 text-sm text-muted">The new courses, exams and features, newest first.</p>
			<div class="mt-2"><HighlightList items={data.highlights} /></div>
		</section>
	{/if}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<article class="prose mt-10 max-w-none prose-kubelab">{@html data.notes}</article>
</section>
