<script lang="ts">
	/**
	 * Select with a search field, for long lists such as time zones. Typing filters the list;
	 * the field shows the chosen label again when it closes. Submits through `name` like Select.
	 */
	import { Combobox } from 'bits-ui';
	import { Check, ChevronsUpDown } from '@lucide/svelte';

	let {
		items,
		value = $bindable(''),
		name,
		id,
		required = false,
		...rest
	}: {
		items: { value: string; label: string }[];
		value?: string;
		name?: string;
		id?: string;
		required?: boolean;
		'aria-describedby'?: string;
	} = $props();

	let search = $state('');
	let open = $state(false);
	const label = $derived(items.find((i) => i.value === value)?.label ?? '');
	// ponytail: plain substring filter over the whole list, fine for a few hundred items
	const shown = $derived(
		search ? items.filter((i) => i.label.toLowerCase().includes(search.toLowerCase())) : items
	);
</script>

<Combobox.Root
	type="single"
	bind:value
	bind:open
	{name}
	{required}
	{items}
	inputValue={label}
	onOpenChange={(o) => !o && (search = '')}
>
	<div class="relative">
		<Combobox.Input
			{id}
			{...rest}
			class="field pr-9"
			defaultValue={label}
			oninput={(e) => (search = e.currentTarget.value)}
		/>
		<Combobox.Trigger
			class="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted"
			aria-label="Show all"
		>
			<ChevronsUpDown class="size-4" />
		</Combobox.Trigger>
	</div>
	<Combobox.Portal>
		<Combobox.Content
			sideOffset={4}
			class="z-50 max-h-72 w-(--bits-combobox-anchor-width) animate-fade-up overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-md"
		>
			{#each shown as item (item.value)}
				<Combobox.Item
					value={item.value}
					label={item.label}
					class="flex cursor-default items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-subtle"
				>
					{#snippet children({ selected })}
						{item.label}
						{#if selected}<Check class="size-4 text-accent-600" aria-hidden="true" />{/if}
					{/snippet}
				</Combobox.Item>
			{:else}
				<p class="px-2.5 py-2 text-sm text-muted">No match</p>
			{/each}
		</Combobox.Content>
	</Combobox.Portal>
</Combobox.Root>
