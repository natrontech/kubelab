<script lang="ts">
	import { page } from '$app/state';
	import Logo from '#lib/components/Logo.svelte';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{notFound ? m.error_title_404() : m.error_title()} · KubeLab</title>
</svelte:head>

<main class="flex min-h-dvh flex-col items-center justify-center px-5 text-center">
	<Logo href={page.url.pathname.startsWith('/app') ? '/app' : href('/')} />
	<p class="mt-10 font-mono text-sm text-muted">{page.status}</p>
	<h1 class="mt-2 text-2xl font-semibold">
		{notFound ? m.error_404() : page.status < 500 ? m.error_4xx() : m.error_5xx()}
	</h1>
	<p class="mt-2 max-w-md text-fg-2">
		<!-- Server messages are English: German pages show their own text. -->
		<!-- A bare "Not found", in any case, only repeats the heading: the hint says more. -->
		{#if getLocale() === 'en' && page.error?.message && page.status < 500 && page.error.message.toLowerCase() !== 'not found'}
			{page.error.message}
		{:else if notFound}
			{m.error_404_text()}
		{:else}
			{m.error_5xx_text()}
			<a class="text-accent-600 underline underline-offset-2" href="mailto:support@kubelab.ch">
				support@kubelab.ch
			</a>.
		{/if}
	</p>
	<div class="mt-8 flex gap-3">
		<a class="btn-primary" href={page.url.pathname.startsWith('/app') ? '/app' : href('/')}>
			{m.error_home()}
		</a>
		<!-- A reload only helps when the server failed: a 4xx comes back the same. -->
		{#if page.status >= 500}<button class="btn-secondary" onclick={() => location.reload()}>
				{m.error_retry()}
			</button>{/if}
	</div>
</main>
