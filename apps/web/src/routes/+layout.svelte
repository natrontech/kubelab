<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { LAB_GATEWAY_WS, PUBLIC_PLAUSIBLE_DOMAIN } from '$app/env/public';
	import Feedback from '#lib/components/Feedback.svelte';
	import { onNavigate } from '$app/navigation';

	let { children, data } = $props();
	void LAB_GATEWAY_WS;

	// Cross-fade between pages where the browser supports it. Reduced motion skips it.
	onNavigate((nav) => {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
			return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await nav.complete;
			});
		});
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	{#if PUBLIC_PLAUSIBLE_DOMAIN}
		<script
			defer
			data-domain={PUBLIC_PLAUSIBLE_DOMAIN}
			src="https://plausible.io/js/script.tagged-events.js"
		></script>
	{/if}
</svelte:head>

{@render children()}

{#if data.feedback}
	<Feedback />
{/if}
