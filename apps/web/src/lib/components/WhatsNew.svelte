<script lang="ts">
	import { Gift } from '@lucide/svelte';
	import { tick } from 'svelte';
	import { afterNavigate, invalidate } from '$app/navigation';
	import { request } from '#lib/net.svelte.ts';
	import HighlightList from '#lib/components/HighlightList.svelte';
	import type { Highlight } from '#lib/server/highlights.ts';

	let { items, unseen }: { items: Highlight[]; unseen: number } = $props();
	let button = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	// What was new when the panel opened keeps its dot until the panel closes.
	let fresh = $state(0);
	// The list renders only while the panel is open: closed, its text stays out of the page.
	let open = $state(false);

	// A native popover: Escape and a click outside close it, focus returns to the button.
	// It sits in the top layer, so it is placed under the button by hand.
	function place(e: ToggleEvent) {
		if (e.newState !== 'open' || !button || !panel) return;
		const r = button.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		const w = Math.min(384, vw - 24);
		panel.style.width = `${w}px`;
		panel.style.top = `${r.bottom + 8}px`;
		panel.style.right = `${Math.max(12, Math.min(vw - r.right, vw - w - 12))}px`;
		fresh = unseen;
		open = true;
	}

	// A link in the panel moves to a page in the app: the panel goes with it.
	afterNavigate(() => {
		if (panel?.matches(':popover-open')) panel.hidePopover();
	});

	async function opened(e: ToggleEvent) {
		open = e.newState === 'open';
		if (!open) return;
		await tick();
		panel?.querySelector('a')?.focus();
		if (!unseen) return;
		const r = await request('/app/whats-new', { method: 'POST' });
		if (r.ok) await invalidate('app:whats-new');
	}
</script>

{#if items.length}
	<button
		bind:this={button}
		popovertarget="whats-new"
		class="relative grid size-8 place-items-center rounded-md border border-line text-muted hover:border-line-strong hover:text-fg"
		aria-label={unseen ? `What's new, ${unseen} new` : "What's new"}
		title="What's new"
	>
		<Gift class="size-4" aria-hidden="true" />
		{#if unseen}
			<span
				class="absolute -top-1 -right-1 size-2.5 animate-pop rounded-full bg-accent-500 ring-2 ring-surface"
				data-testid="whats-new-dot"
				aria-hidden="true"
			></span>
		{/if}
	</button>
	<div
		bind:this={panel}
		id="whats-new"
		popover="auto"
		role="dialog"
		aria-labelledby="whats-new-title"
		class="fixed inset-auto m-0 max-h-[min(36rem,calc(100dvh-5rem))] animate-fade-up flex-col rounded-2xl border border-line bg-surface p-0 text-fg shadow-lg open:flex"
		onbeforetoggle={place}
		ontoggle={opened}
	>
		<div class="px-4 pt-4 pb-1">
			<h2 id="whats-new-title" class="font-display text-base font-semibold">What's new</h2>
			<p class="text-xs text-muted">New courses, exams and features to try.</p>
		</div>
		<!-- Only the list scrolls: the title and the changelog link stay in view. -->
		<div class="min-h-0 overflow-y-auto px-2 pb-1">
			{#if open}<HighlightList {items} {fresh} />{/if}
		</div>
		<a
			href="/changelog"
			class="block border-t border-line px-4 py-3 text-sm font-medium text-accent-600 hover:underline"
		>
			Read the full changelog
		</a>
	</div>
{/if}
