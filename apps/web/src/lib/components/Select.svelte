<script lang="ts">
	/**
	 * Single-choice select for short lists. Replaces the native <select> (docs/design/system.md,
	 * Controls). With `name` it submits through a hidden input, so forms keep working without JS
	 * changes. Long lists that need a search use Combobox instead.
	 */
	import { Select } from 'bits-ui';
	import { Check, ChevronDown } from '@lucide/svelte';

	let {
		items,
		value = $bindable(''),
		name,
		id,
		required = false,
		class: cls = '',
		onValueChange,
		...rest
	}: {
		items: { value: string; label: string }[];
		value?: string;
		name?: string;
		id?: string;
		required?: boolean;
		class?: string;
		onValueChange?: (v: string) => void;
		'aria-label'?: string;
		'aria-invalid'?: boolean | 'true' | 'false';
		'aria-describedby'?: string;
	} = $props();

	const label = $derived(items.find((i) => i.value === value)?.label ?? 'Choose');
</script>

<Select.Root type="single" bind:value {name} {required} {items} {onValueChange}>
	<Select.Trigger
		{id}
		{...rest}
		class="field flex items-center justify-between gap-2 text-left aria-invalid:border-danger-600 {cls}"
	>
		<span class="truncate">{label}</span>
		<ChevronDown class="size-4 shrink-0 text-muted" aria-hidden="true" />
	</Select.Trigger>
	<Select.Portal>
		<Select.Content
			sideOffset={4}
			class="z-50 max-h-72 min-w-(--bits-select-anchor-width) animate-fade-up overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-md"
		>
			{#each items as item (item.value)}
				<Select.Item
					value={item.value}
					label={item.label}
					class="flex cursor-default items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-subtle"
				>
					{#snippet children({ selected })}
						{item.label}
						{#if selected}<Check class="size-4 text-accent-600" aria-hidden="true" />{/if}
					{/snippet}
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Portal>
</Select.Root>
