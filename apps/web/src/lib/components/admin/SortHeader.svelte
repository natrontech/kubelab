<!-- A column header that sorts by link. The page decides the href; aria-sort marks the sorted one. -->
<script lang="ts">
	import { ArrowDown, ArrowUp } from '@lucide/svelte';

	let {
		label,
		href,
		sorted,
		class: cls = ''
	}: { label: string; href: string; sorted?: 'asc' | 'desc'; class?: string } = $props();
</script>

<th
	scope="col"
	class="px-3 py-2.5 text-left font-medium {cls}"
	aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}
>
	<a
		{href}
		class="inline-flex items-center gap-1 whitespace-nowrap hover:text-fg {sorted ? 'text-fg' : ''}"
	>
		{label}
		{#if sorted === 'asc'}
			<ArrowUp class="size-3.5" aria-hidden="true" />
		{:else if sorted === 'desc'}
			<ArrowDown class="size-3.5" aria-hidden="true" />
		{/if}
	</a>
</th>
