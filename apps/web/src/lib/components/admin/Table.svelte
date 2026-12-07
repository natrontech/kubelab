<!--
	A data table. Give it thead and tbody as children.
	With label it scrolls inside a focusable region of that name, so keyboard users can scroll it
	(WCAG 2.1.1), and its header row sticks.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { label, children }: { label?: string; children: Snippet } = $props();
</script>

{#if label}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="mt-4 max-h-96 overflow-y-auto [&_thead]:sticky [&_thead]:top-0 [&_thead]:bg-subtle"
		tabindex="0"
		role="region"
		aria-label={label}
	>
		<table class="w-full text-sm">{@render children()}</table>
	</div>
{:else}
	<div class="mt-4 overflow-x-auto">
		<table class="w-full text-sm">{@render children()}</table>
	</div>
{/if}
