<script lang="ts">
	import { ArrowLeft } from '@lucide/svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { breadcrumbs } from '#lib/seo.ts';
	let { data } = $props();
	const d = $derived(data.doc);
</script>

<Seo
	title="{d.title} · KubeLab help"
	description={d.summary}
	type="article"
	image={ogImage('help')}
	imageAlt="KubeLab help"
	ld={[
		breadcrumbs(data.origin, [
			['Help', '/help'],
			[d.title, `/help/${d.slug}`]
		])
	]}
/>

<section class="mx-auto max-w-prose px-4 pt-12 md:px-8">
	<a href="/help" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
		<ArrowLeft class="size-4" /> Help
	</a>
	<!-- Trusted repo content. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<article class="prose mt-6 max-w-none prose-kubelab">{@html d.html}</article>
	<p class="mt-12 border-t border-line pt-6 text-sm text-fg-2">
		Still stuck? Write to <a
			class="text-accent-600 underline underline-offset-2"
			href="mailto:support@kubelab.ch"
		>
			support@kubelab.ch
		</a>.
	</p>
</section>
