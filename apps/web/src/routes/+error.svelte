<script lang="ts">
	import { page } from '$app/state';
	import Logo from '#lib/components/Logo.svelte';
	const notFound = $derived(page.status === 404);
</script>

<svelte:head><title>{notFound ? 'Not found' : 'Error'} · KubeLab</title></svelte:head>

<main class="flex min-h-dvh flex-col items-center justify-center px-5 text-center">
	<Logo />
	<p class="mt-10 font-mono text-sm text-muted">{page.status}</p>
	<h1 class="mt-2 text-2xl font-semibold">
		{notFound
			? 'This page does not exist'
			: page.status < 500
				? 'This did not work'
				: 'Something went wrong on our side'}
	</h1>
	<p class="mt-2 max-w-md text-fg-2">
		{page.error?.message && page.status < 500
			? page.error.message
			: notFound
				? 'Check the address or start from the home page.'
				: 'Try again in a moment. If it keeps happening, tell us through the support page.'}
	</p>
	<div class="mt-8 flex gap-3">
		<a class="btn-primary" href={page.url.pathname.startsWith('/app') ? '/app' : '/'}>Go home</a>
		{#if !notFound}<button class="btn-secondary" onclick={() => location.reload()}>
				Try again
			</button>{/if}
	</div>
</main>
