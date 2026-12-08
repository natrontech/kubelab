<!--
	The actions of one table row behind a "..." button. Each item posts a form action like
	RowAction; confirm asks first, and with ok the dialog's button turns red and says ok.
	Items with danger go last, under a divider, in red. target names the row ("vol-12@x").
-->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { DropdownMenu } from 'bits-ui';
	import { Ellipsis } from '@lucide/svelte';
	import { ask } from '#lib/confirm.svelte.ts';

	type Item = {
		label: string;
		action: string;
		fields: Record<string, string>;
		confirm?: string;
		ok?: string;
		danger?: boolean;
	};
	let { items, target }: { items: Item[]; target: string } = $props();

	const sorted = $derived([...items.filter((i) => !i.danger), ...items.filter((i) => i.danger)]);
	const forms: HTMLFormElement[] = $state([]);
	let busy = $state(false);

	const submit =
		(item: Item): SubmitFunction =>
		async ({ cancel }) => {
			if (item.confirm && !(await ask({ title: item.confirm, ok: item.ok, danger: !!item.ok })))
				return cancel();
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		};
</script>

{#each sorted as item, i (item.label)}
	<form bind:this={forms[i]} method="POST" action={item.action} use:enhance={submit(item)} hidden>
		{#each Object.entries(item.fields) as [name, value] (name)}
			<input type="hidden" {name} {value} />
		{/each}
	</form>
{/each}

{#if sorted.length}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger
			class="btn-ghost size-8 btn-sm p-0"
			aria-label="Actions for {target}"
			disabled={busy}
			aria-busy={busy}
		>
			<Ellipsis class="size-4" aria-hidden="true" />
		</DropdownMenu.Trigger>
		<DropdownMenu.Portal>
			<DropdownMenu.Content
				align="end"
				sideOffset={4}
				class="z-50 min-w-44 animate-fade-up rounded-lg border border-line bg-surface p-1 shadow-md"
			>
				{#each sorted as item, i (item.label)}
					{#if item.danger && !sorted[i - 1]?.danger && i > 0}
						<DropdownMenu.Separator class="my-1 h-px bg-line" />
					{/if}
					<DropdownMenu.Item
						class="flex cursor-default rounded-md px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-subtle {item.danger
							? 'text-danger-700'
							: ''}"
						onSelect={() => forms[i]?.requestSubmit()}
					>
						{item.label}
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Portal>
	</DropdownMenu.Root>
{/if}
