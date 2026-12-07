<!-- Admin page header: optional back link, title, one line of context, actions on the right. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ArrowLeft } from '@lucide/svelte';

	let {
		title,
		description,
		back,
		actions
	}: {
		title: string;
		description?: string;
		back?: { href: string; label: string };
		actions?: Snippet;
	} = $props();
</script>

{#if back}
	<a href={back.href} class="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
		<ArrowLeft class="size-4" aria-hidden="true" />
		{back.label}
	</a>
{/if}
<div class="flex flex-wrap items-center justify-between gap-4 {back ? 'mt-3' : ''}">
	<div class="min-w-0">
		<h1 class="text-2xl font-semibold">{title}</h1>
		{#if description}<p class="mt-1 text-sm text-muted">{description}</p>{/if}
	</div>
	{#if actions}<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>{/if}
</div>
