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
	let box = $state<DOMRect | null>(null);
	let under: Element | null = null;

	function selector(el: Element): string {
		const parts: string[] = [];
		for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
			const tag = e.tagName.toLowerCase();
			if (e.id) {
				parts.unshift(`#${CSS.escape(e.id)}`);
				break;
			}
			const testid = e.getAttribute('data-testid');
			if (testid) {
				parts.unshift(`${tag}[data-testid="${CSS.escape(testid)}"]`);
				break;
			}
			const same = e.parentElement
				? [...e.parentElement.children].filter((c) => c.tagName === e!.tagName)
				: [e];
			parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
		}
		return parts.join(' > ');
	}

	// The overlay swallows every pointer event, so the page never reacts or navigates.
	// elementsFromPoint looks through it and also finds disabled buttons and SVG parts.
	function at(ev: MouseEvent): Element | null {
		return (
			document
				.elementsFromPoint(ev.clientX, ev.clientY)
				.find((e) => !e.closest('[data-feedback-ui]') && e !== document.documentElement) ?? null
		);
	}

	function pick() {
		open = false;
		box = null;
		under = null;
		picking = true;
	}

	function stop(reopen: boolean) {
		picking = false;
		box = null;
		open = reopen;
	}

	function move(ev: PointerEvent) {
		under = at(ev);
		box = under?.getBoundingClientRect() ?? null;
	}

	function choose(ev: MouseEvent) {
		ev.preventDefault();
		const el = at(ev);
		if (el) {
			const text = ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ');
			target = { selector: selector(el), text: text.trim().slice(0, 200) };
		}
		stop(true);
	}

	function key(ev: KeyboardEvent) {
		if (ev.key !== 'Escape') return;
		if (picking) stop(true);
		else if (open) open = false;
	}

	async function send() {
		status = 'sending';
		try {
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
			if (!r.ok) throw new Error(String(r.status));
		} catch {
			status = 'error';
			return;
		}
		status = 'sent';
		note = '';
		target = null;
		setTimeout(() => ((open = false), (status = 'idle')), 1200);
	}
</script>

<svelte:window onkeydown={key} />

{#if picking}
	<div
		data-feedback-ui
		class="fixed inset-0 z-[100] cursor-crosshair"
		role="presentation"
		onpointermove={move}
		onpointerdown={(e) => e.preventDefault()}
		onclick={choose}
		oncontextmenu={(e) => e.preventDefault()}
	>
		<div
			class="pointer-events-none fixed inset-x-0 top-0 bg-accent-600 py-2 text-center text-sm font-medium text-white"
		>
			Click the element your feedback is about. Esc cancels.
		</div>
		{#if box}
			<div
				class="pointer-events-none fixed rounded-sm bg-accent-600/10 outline-2 outline-accent-600"
				style="left:{box.left}px;top:{box.top}px;width:{box.width}px;height:{box.height}px"
			></div>
		{/if}
	</div>
{/if}

<div data-feedback-ui class="fixed right-4 bottom-4 z-[90] flex flex-col items-end gap-2">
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
				<p
					class="mb-2 flex items-center gap-1 rounded bg-accent-50 px-2 py-1 text-xs text-accent-600"
					data-testid="feedback-target"
					title={target.selector}
				>
					<span class="truncate">Element: {target.text || target.selector}</span>
					<button
						class="ml-auto shrink-0"
						onclick={() => (target = null)}
						aria-label="Clear element"
					>
						<X class="size-3" />
					</button>
				</p>
			{/if}
			<div class="mb-2 flex gap-1" role="radiogroup" aria-label="Kind of feedback">
				{#each ['bug', 'design', 'copy', 'idea'] as t (t)}
					<button
						role="radio"
						aria-checked={type === t}
						class="h-6 rounded-sm border px-2 font-mono text-2xs capitalize {type === t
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
	<button class="btn-primary shadow-md" onclick={() => (open = !open)}>
		<MessageSquarePlus class="size-4" /> Feedback
	</button>
</div>
