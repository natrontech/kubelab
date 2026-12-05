<script lang="ts">
	import { page } from '$app/state';

	// Title, description, canonical link and social preview for public pages.
	// The marketing layout loads `origin` from ORIGIN, so links never follow the Host header.
	let {
		title,
		description,
		type = 'website'
	}: { title: string; description: string; type?: 'website' | 'article' } = $props();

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
	<meta property="og:image" content="{origin}/og.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="KubeLab: break a cluster, fix it." />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>
