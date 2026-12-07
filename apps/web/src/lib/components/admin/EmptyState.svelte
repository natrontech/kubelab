<!-- What shows instead of a list or chart with no rows: say what is missing and what to do. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Inbox } from '@lucide/svelte';

	let {
		title,
		icon: Icon = Inbox,
		children
	}: { title: string; icon?: typeof Inbox; children?: Snippet } = $props();
</script>

<div class="flex flex-col items-center px-4 py-10 text-center">
	<span class="grid size-10 place-items-center rounded-full bg-fg/5 text-muted">
		<Icon class="size-5" aria-hidden="true" />
	</span>
	<p class="mt-3 text-sm font-medium">{title}</p>
	{#if children}<div class="mt-1 text-sm text-muted">{@render children()}</div>{/if}
</div>
