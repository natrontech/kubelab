<script lang="ts">
	import { page } from '$app/state';
	import { ldScript, type Ld } from '#lib/seo.ts';

	// Title, description, canonical link, social preview and JSON-LD for public pages.
	// The marketing layout loads `origin` from ORIGIN, so links never follow the Host header.
	let {
		title,
		description,
		type = 'website',
		image = '/og.png',
		imageAlt = 'KubeLab: break a cluster, fix it.',
		ld = []
	}: {
		title: string;
		description: string;
		type?: 'website' | 'article';
		/** Path of a 1200x630 PNG. */
		image?: string;
		imageAlt?: string;
		ld?: Ld[];
	} = $props();

	const origin = $derived((page.data.origin as string | undefined) ?? page.url.origin);
	const url = $derived(origin + page.url.pathname);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<meta property="og:site_name" content="KubeLab" />
	<meta property="og:type" content={type} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content="{origin}{image}" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={imageAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	{#if ld.length}
		<!-- Escaped JSON from repo content and config. -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html ldScript(ld)}
	{/if}
</svelte:head>
