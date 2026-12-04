<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { LAB_GATEWAY_WS, PUBLIC_PLAUSIBLE_DOMAIN } from '$app/env/public';
	import Feedback from '#lib/components/Feedback.svelte';

	let { children, data } = $props();
	void LAB_GATEWAY_WS;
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
