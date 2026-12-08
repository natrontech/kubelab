<!--
	One key number. With href the whole card links to the page behind it.
	delta compares with an earlier period: `against` names it ("the 7 days before").
	meter is a 0 to 100 fill that turns amber from 80.
-->
<script lang="ts">
	import { ArrowDown, ArrowUp, ChevronRight } from '@lucide/svelte';

	let {
		label,
		value,
		href,
		note,
		delta,
		alarm = false,
		meter
	}: {
		label: string;
		value: string | number;
		href?: string;
		note?: string;
		delta?: { value: number; against: string; worseWhenUp?: boolean };
		alarm?: boolean;
		meter?: number;
	} = $props();

	const bad = $derived(delta && (delta.worseWhenUp ? delta.value > 0 : delta.value < 0));
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	{href}
	class="group flex h-full flex-col card p-4 sm:p-5 {href ? 'hover:bg-fg/5' : ''}"
>
	<span class="flex items-start justify-between gap-2 text-sm text-fg-2">
		{label}
		{#if href}
			<ChevronRight
				class="mt-0.5 size-4 shrink-0 text-faint group-hover:text-fg"
				aria-hidden="true"
			/>
		{/if}
	</span>
	<span class="mt-2 text-3xl font-semibold tabular-nums {alarm ? 'text-danger-700' : ''}">
		{typeof value === 'number' ? value.toLocaleString('en-US') : value}
	</span>
	{#if delta}
		<span
			class="mt-1 flex items-center gap-1 text-sm tabular-nums {delta.value === 0
				? 'text-muted'
				: bad
					? 'text-danger-700'
					: 'text-success-600'}"
		>
			{#if delta.value > 0}
				<ArrowUp class="size-3.5 shrink-0" aria-hidden="true" />
			{:else if delta.value < 0}
				<ArrowDown class="size-3.5 shrink-0" aria-hidden="true" />
			{/if}
			{delta.value === 0
				? `Same as ${delta.against}`
				: `${delta.value > 0 ? '+' : '−'}${Math.abs(delta.value)} vs. ${delta.against}`}
		</span>
	{:else if note}
		<span class="mt-1 text-sm {alarm ? 'text-danger-700' : 'text-muted'}">{note}</span>
	{/if}
	{#if meter !== undefined}
		<span class="mt-3 meter" aria-hidden="true">
			<span
				class="block {meter >= 80 ? 'bg-warning-500' : 'bg-accent-500'}"
				style="width: {Math.min(100, meter)}%"
			></span>
		</span>
	{/if}
</svelte:element>
