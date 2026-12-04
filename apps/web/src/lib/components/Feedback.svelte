<script lang="ts">
	// Demo and staging only: notes land in kubelab-ops/feedback for Claude.
	import { page } from '$app/state';
	import { MessageSquarePlus, Crosshair, X } from '@lucide/svelte';

	let open = $state(false);
	let picking = $state(false);
	let target = $state<{ selector: string; text: string } | null>(null);
	let note = $state('');
	let type = $state('bug');
	let status = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
	let hover: HTMLElement | null = null;

	function selector(el: Element): string {
		const parts: string[] = [];
		for (
			let e: Element | null = el;
			e && e !== document.body && parts.length < 6;
			e = e.parentElement
		) {
			let s = e.tagName.toLowerCase();
			if (e.id) {
				parts.unshift(`${s}#${e.id}`);
				break;
			}
			const idx = e.parentElement ? [...e.parentElement.children].indexOf(e) + 1 : 1;
			parts.unshift(`${s}:nth-child(${idx})`);
		}
		return parts.join(' > ');
	}

	function pick() {
		open = false;
		picking = true;
		const move = (ev: MouseEvent) => {
			hover?.style.removeProperty('outline');
			hover = ev.target as HTMLElement;
			hover.style.outline = '2px solid #2557d6';
		};
		const click = (ev: MouseEvent) => {
			ev.preventDefault();
			ev.stopPropagation();
			hover?.style.removeProperty('outline');
			const el = ev.target as HTMLElement;
			target = { selector: selector(el), text: (el.innerText || '').trim().slice(0, 200) };
			stop();
			open = true;
		};
		const stop = () => {
			picking = false;
			document.removeEventListener('mousemove', move, true);
			document.removeEventListener('click', click, true);
		};
		document.addEventListener('mousemove', move, true);
		document.addEventListener('click', click, true);
	}

	async function send() {
		status = 'sending';
		const r = await fetch('/api/feedback', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				note,
				type,
				url: page.url.pathname + page.url.search,
				target,
				viewport: `${innerWidth}x${innerHeight}`
			})
		});
		status = r.ok ? 'sent' : 'error';
		if (r.ok) {
			note = '';
			target = null;
			setTimeout(() => ((open = false), (status = 'idle')), 1200);
		}
	}
</script>

{#if picking}
	<div
		class="pointer-events-none fixed inset-x-0 top-0 z-[100] bg-accent-600 py-2 text-center text-sm font-medium text-white"
	>
		Click the element your feedback is about
	</div>
{/if}

<div class="fixed right-4 bottom-4 z-[90] flex flex-col items-end gap-2">
	{#if open}
		<div class="w-80 card p-4 shadow-lg" role="dialog" aria-label="Send feedback">
			<div class="mb-3 flex items-center justify-between">
				<p class="text-sm font-semibold">Feedback for Claude</p>
				<button class="btn-ghost px-1.5 py-1" onclick={() => (open = false)} aria-label="Close">
					<X class="size-4" />
				</button>
			</div>
			<p class="mb-2 truncate text-xs text-muted">Page: {page.url.pathname}</p>
			{#if target}
				<p class="mb-2 rounded bg-accent-50 px-2 py-1 text-xs text-accent-600">
					Element: {target.text || target.selector}
				</p>
			{/if}
			<div class="mb-2 flex gap-1" role="radiogroup" aria-label="Kind of feedback">
				{#each ['bug', 'design', 'copy', 'idea'] as t (t)}
					<button
						role="radio"
						aria-checked={type === t}
						class="rounded-full border px-2.5 py-0.5 text-xs capitalize {type === t
							? 'border-accent-600 bg-accent-50 text-accent-700'
							: 'border-line text-muted hover:text-fg'}"
						onclick={() => (type = t)}
					>
						{t}
					</button>
				{/each}
			</div>
			<label class="sr-only" for="fb-note">Your feedback</label>
			<textarea
				id="fb-note"
				class="field h-28 resize-none"
				placeholder="What should change?"
				bind:value={note}></textarea>
			<div class="mt-3 flex gap-2">
				<button class="btn-secondary px-3" onclick={pick}>
					<Crosshair class="size-4" /> Pick element
				</button>
				<button
					class="btn-primary flex-1"
					disabled={!note.trim() || status === 'sending'}
					onclick={send}
				>
					{status === 'sent' ? 'Saved' : status === 'sending' ? 'Saving' : 'Send'}
				</button>
			</div>
			<a class="mt-3 block text-xs text-accent-600 hover:underline" href="/feedback">All notes</a>
			{#if status === 'error'}<p class="mt-2 text-xs text-danger-600">
					Could not save. Is FEEDBACK_DIR writable?
				</p>{/if}
		</div>
	{/if}
	<button class="btn-primary rounded-full shadow-lg" onclick={() => (open = !open)}>
		<MessageSquarePlus class="size-4" /> Feedback
	</button>
</div>
