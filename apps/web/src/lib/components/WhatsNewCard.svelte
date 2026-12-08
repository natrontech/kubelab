<script lang="ts">
	import { X } from '@lucide/svelte';
	import { invalidate } from '$app/navigation';
	import { request } from '#lib/net.svelte.ts';
	import { kinds } from '#lib/components/HighlightList.svelte';
	import type { Highlight } from '#lib/server/highlights.ts';

	// The newest highlight the learner has not seen. Dismissing it, or following its link,
	// marks every highlight seen, the same as opening "What's new" in the header.
	let { item, unseen }: { item: Highlight; unseen: number } = $props();
	const k = $derived(kinds[item.kind]);

	let busy = $state(false);
	async function seen() {
		busy = true;
		const r = await request('/app/whats-new', { method: 'POST' });
		if (r.ok) await invalidate('app:whats-new');
		busy = false;
	}
</script>

<section
	class="mt-6 flex animate-fade-up flex-wrap items-center gap-x-4 gap-y-3 card p-5"
	aria-labelledby="whats-new-card"
>
	<span
		class="grid size-10 flex-none place-items-center rounded-full bg-accent-100 text-accent-700 max-sm:hidden"
		aria-hidden="true"
	>
		<k.icon class="size-5" />
	</span>
	<div class="min-w-0 grow basis-56">
		<h2 id="whats-new-card" class="font-semibold">
			<span class="sr-only">New {k.name.toLowerCase()}:</span>
			{item.title}
		</h2>
		<p class="mt-1 text-sm text-fg-2">{item.body}</p>
	</div>
	<div class="flex items-center gap-2">
		<!-- White, not blue: the Continue card above holds the one primary action. -->
		<a class="btn btn-sm bg-surface text-fg hover:bg-accent-100" href={item.href} onclick={seen}>
			{k.open}
		</a>
		{#if unseen > 1}
			<button class="btn-ghost btn-sm" popovertarget="whats-new">
				See all {unseen}
			</button>
		{/if}
		<button
			class="btn-ghost size-8 btn-sm px-0"
			onclick={seen}
			disabled={busy}
			aria-label="Dismiss {item.title}"
		>
			<X class="size-4" aria-hidden="true" />
		</button>
	</div>
</section>
