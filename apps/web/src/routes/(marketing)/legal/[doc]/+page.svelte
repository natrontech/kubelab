<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { m } from '#lib/paraglide/messages.js';
	let { data } = $props();
</script>

<Seo
	title="{data.title} · KubeLab"
	description={m.legal_description({ title: data.title })}
	type="article"
/>

<section class="mx-auto max-w-prose px-4 pt-16 md:px-8">
	<!-- Trusted repo content. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<article class="prose max-w-none prose-kubelab">{@html data.html}</article>
</section>
