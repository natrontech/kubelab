<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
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
	<article class="prose max-w-none prose-kubelab">{@html data.html}</article>
</section>
