<script lang="ts">
	// Search courses and exercises from anywhere in the app: Ctrl K, ⌘K or "/".
	// The index loads on first open; filtering runs in the browser (src/lib/search.ts).
	import { goto } from '$app/navigation';
	import { Check, CornerDownLeft, LoaderCircle, Lock, Search, TriangleAlert } from '@lucide/svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import { search, type Hit } from '#lib/search.ts';

	let dlg = $state<HTMLDialogElement>();
	let input = $state<HTMLInputElement>();
	let list = $state<HTMLUListElement>();
	let q = $state('');
	let items = $state<Hit[] | null>(null);
	let failed = $state(false);
	let active = $state(0);

	const hits = $derived(items ? search(items, q) : []);
	// With no query, the courses: a quick way to jump to one.
	const shown = $derived(q.trim() ? hits : (items ?? []).filter((h) => h.kind === 'course'));

	export function open() {
		if (dlg?.open) return;
		dlg?.showModal();
		input?.select();
		if (!items) load();
	}

	async function load() {
		failed = false;
		try {
			const r = await fetch('/app/search.json');
			if (!r.ok) throw new Error(String(r.status));
			items = await r.json();
		} catch {
			failed = true;
		}
	}

	function move(by: number) {
		if (!shown.length) return;
		active = (active + by + shown.length) % shown.length;
		list?.children[active]?.scrollIntoView({ block: 'nearest' });
	}

	function go(h: Hit) {
		dlg?.close();
		goto(h.href);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') move(1);
		else if (e.key === 'ArrowUp') move(-1);
		else if (e.key === 'Enter' && shown[active]) go(shown[active]);
		else return;
		e.preventDefault();
	}
</script>

<dialog
	bind:this={dlg}
	class="mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border border-line bg-surface p-0 shadow-lg backdrop:bg-fg/40"
	aria-label="Search courses and exercises"
	onclick={(e) => e.target === dlg && dlg?.close()}
	onclose={() => ((q = ''), (active = 0))}
>
	<div class="flex items-center gap-3 border-b border-line px-4">
		<Search class="size-4 shrink-0 text-muted" aria-hidden="true" />
		<input
			bind:this={input}
			bind:value={q}
			oninput={() => (active = 0)}
			{onkeydown}
			class="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
			placeholder="Search courses and exercises"
			aria-label="Search courses and exercises"
			role="combobox"
			aria-expanded={shown.length > 0}
			aria-controls="search-results"
			aria-activedescendant={shown.length ? `search-hit-${active}` : undefined}
			aria-autocomplete="list"
			autocomplete="off"
			spellcheck="false"
		/>
		<kbd class="kbd text-muted">Esc</kbd>
	</div>

	<div class="max-h-[60vh] overflow-y-auto p-2">
		{#if failed}
			<div class="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm" role="alert">
				<TriangleAlert class="size-5 text-danger-600" aria-hidden="true" />
				<p>Search could not load. Check your connection.</p>
				<button class="btn-secondary btn-sm" onclick={load}>Try again</button>
			</div>
		{:else if !items}
			<p class="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted" role="status">
				<LoaderCircle class="size-4 animate-spin" aria-hidden="true" /> Loading courses
			</p>
		{:else if q.trim() && !hits.length}
			<div class="px-4 py-8 text-center text-sm">
				<p class="font-medium">Nothing matches “{q.trim()}”.</p>
				<p class="mt-1 text-muted">
					Try a Kubernetes kind like Deployment, a command like grep or a topic like RBAC.
				</p>
			</div>
		{:else}
			{#if !q.trim()}<p class="px-2 pt-1 pb-2 eyebrow">Courses</p>{/if}
			<ul bind:this={list} id="search-results" role="listbox" aria-label="Results">
				{#each shown as h, i (h.kind + h.id)}
					<!-- Keyboard: the input owns focus and moves the active option (combobox pattern). -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<li
						id="search-hit-{i}"
						role="option"
						aria-selected={i === active}
						class="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 {i === active
							? 'bg-subtle'
							: ''}"
						onclick={() => go(h)}
						onmousemove={() => (active = i)}
					>
						<CourseMark icon={h.icon} color={h.color} size={h.kind === 'course' ? 'md' : 'sm'} />
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm font-medium">{h.title}</span>
							<span class="block truncate text-xs text-muted">{h.meta}</span>
						</span>
						{#if h.locked}<Lock class="size-4 shrink-0 text-muted" aria-hidden="true" /><span
								class="sr-only"
							>
								Pro
							</span>
						{:else if h.done}<Check
								class="size-4 shrink-0 text-success-600"
								aria-hidden="true"
							/><span class="sr-only">Done</span>
						{/if}
						{#if h.kind === 'exercise'}<span
								class="w-12 shrink-0 text-right font-mono text-xs text-muted tabular-nums"
							>
								{h.minutes} min
							</span>{/if}
						{#if i === active}<CornerDownLeft
								class="size-4 shrink-0 text-faint"
								aria-hidden="true"
							/>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	<p class="sr-only" aria-live="polite">
		{items && q.trim() ? `${hits.length} ${hits.length === 1 ? 'result' : 'results'}` : ''}
	</p>
</dialog>
