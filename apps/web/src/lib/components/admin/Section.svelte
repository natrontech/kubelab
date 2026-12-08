<!-- A titled card: heading on the left, a link or controls on the right, content below. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description,
		actions,
		children,
		class: extra = ''
	}: {
		title: string;
		description?: string;
		actions?: Snippet;
		children: Snippet;
		class?: string;
	} = $props();
	const id = $props.id();
</script>

<section class="min-w-0 card p-5 {extra}" aria-labelledby={id}>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 {id} class="text-base font-semibold">{title}</h2>
		{#if actions}{@render actions()}{/if}
	</div>
	{#if description}<p class="mt-1 text-sm text-muted">{description}</p>{/if}
	{@render children()}
</section>
