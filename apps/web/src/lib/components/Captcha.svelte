<script lang="ts">
	import { onMount } from 'svelte';

	// Proof of work for public forms, checked by lib/server/altcha.ts. Nothing renders
	// when the server has no key (local dev). Attribute names follow the altcha 3 widget.
	let { enabled }: { enabled: boolean } = $props();
	onMount(() => {
		if (enabled) import('altcha');
	});
</script>

{#if enabled}<altcha-widget
		challenge="/api/altcha"
		auto="onload"
		configuration={JSON.stringify({ hideFooter: true, hideLogo: true })}
		style="--altcha-max-width:100%"
	></altcha-widget>{/if}
