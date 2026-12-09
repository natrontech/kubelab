<script lang="ts" module>
	export type Entry = { name: string; dir: boolean; size: number };
	type Dir = { entries: Entry[] | null; error: string; open: boolean; truncated: boolean };
	type Tab = {
		path: string;
		version: string;
		dirty: boolean;
		saving: boolean;
		conflict: boolean;
		error: string;
		loading: boolean;
		el?: HTMLDivElement;
		ed?: import('#lib/codemirror.ts').Editor;
	};

	const join = (dir: string, name: string) => (dir === '/' ? '' : dir) + '/' + name;
	const parent = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';
	export const base = (p: string) => p.split('/').pop() || p;
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import {
		ChevronDown,
		ChevronRight,
		File,
		Folder,
		Loader,
		PanelLeftClose,
		PanelLeftOpen,
		RotateCw,
		X
	} from '@lucide/svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { ask } from '#lib/confirm.svelte.ts';
	import { net, request } from '#lib/net.svelte.ts';
	import Splitter from '#lib/components/Splitter.svelte';

	import type { Snippet } from 'svelte';
	let { ready, lead }: { ready: boolean; lead?: Snippet } = $props();

	let home = $state('');
	let rootError = $state('');
	let dirs = $state<Record<string, Dir>>({});
	let tabs = $state<Tab[]>([]);
	let active = $state('');
	let treeOpen = $state(true);
	let treeEl = $state<HTMLElement>();
	let treeW = $state(224);
	let paneW = $state(0);
	let announce = $state('');
	const tab = $derived(tabs.find((t) => t.path === active));

	const api = (q: Record<string, string>) => '/api/env/files?' + new URLSearchParams(q);

	async function list(path: string) {
		// Read back through the state proxy: `??=` returns the raw object, which is not reactive.
		dirs[path] ??= { entries: null, error: '', open: true, truncated: false };
		const d = dirs[path];
		d.error = '';
		const r = await request(api({ op: 'list', path }));
		if (!r.ok) {
			d.error = r.message;
			return null;
		}
		const real: string = r.data.listing.path;
		dirs[real] ??= { entries: null, error: '', open: true, truncated: false };
		const nd = dirs[real];
		nd.entries = r.data.listing.entries;
		nd.truncated = r.data.listing.truncated;
		nd.open = true;
		return real;
	}

	async function loadHome() {
		rootError = '';
		const real = await list('~');
		if (real) home = real;
		else rootError = dirs['~']?.error || 'Could not list your files.';
	}

	$effect(() => {
		if (ready && !home) loadHome();
	});

	function toggle(path: string) {
		const d = dirs[path];
		if (!d || (!d.entries && !d.error)) list(path);
		else if (d.error) list(path);
		else d.open = !d.open;
	}

	/** Whether the listing of the folder above `path` says it is a folder. */
	const isDir = (path: string) =>
		dirs[parent(path)]?.entries?.some((e) => e.dir && e.name === base(path));
	/** Home is what the tree shows. There a missing file opens to be created on save. */
	const inHome = (path: string) =>
		path.startsWith('~') || (!!home && (path === home || path.startsWith(home + '/')));

	/** Shows a folder in home in the tree: it and the folders above it open, its row gets the focus. */
	async function reveal(path: string, show = () => {}) {
		if (!inHome(path)) return false;
		show();
		const dir = await list(path);
		if (!dir) return true;
		treeOpen = true;
		for (let p = parent(dir); home && p.startsWith(home + '/'); p = parent(p))
			if (dirs[p]?.entries) dirs[p].open = true;
			else await list(p);
		await tick();
		treeEl?.querySelector<HTMLElement>(`[title="${CSS.escape(dir)}"]`)?.focus();
		return true;
	}

	/**
	 * Opens a file in a tab or focuses its tab, a folder in home in the tree. `~/x` and absolute
	 * paths work. `show` runs before the pane shows something. Resolves false when nothing
	 * opened: outside home only a file opens. The tree does not reach there, and a missing
	 * path there often lives in a container.
	 */
	export async function open(path: string, show = () => {}) {
		if (!ready) return (show(), true);
		if (path.startsWith('~') && home) path = home + path.slice(1);
		// A trailing slash, or a folder the tree has listed: no read needed.
		if (path.endsWith('/') || isDir(path)) return reveal(path.replace(/\/+$/, '') || '/', show);
		// Outside home the read comes first, so only a file gets a tab.
		const r =
			inHome(path) || tabs.some((t) => t.path === path)
				? undefined
				: await request(api({ op: 'read', path }));
		if (r?.status === 400 || r?.status === 404) return false;
		show();
		// Phones: the editor needs the whole width.
		if (matchMedia('(max-width: 639px)').matches) treeOpen = false;
		if (tabs.some((t) => t.path === path)) return (focusTab(path), true);
		const before = active;
		tabs.push({
			path,
			version: '',
			dirty: false,
			saving: false,
			conflict: false,
			error: '',
			loading: true
		});
		active = path;
		// A folder in home: its tab is gone, and the tab active before stays active.
		if ((await load(path, r)) && tabs.some((t) => t.path === before)) active = before;
		return true;
	}

	/** Reads a file into its tab; `r` is a read already made. Resolves true for a folder. */
	async function load(path: string, r?: Awaited<ReturnType<typeof request>>) {
		const t = tabs.find((t) => t.path === path);
		if (!t) return;
		t.loading = true;
		t.error = '';
		r ??= await request(api({ op: 'read', path }));
		// The read refuses a folder with a 400, and a pipe or a device too. The listing above
		// the path tells them apart without opening it. A folder gets no tab: the tree shows it.
		const up = r.status === 400 && (await list(parent(path)));
		if (up && isDir(join(up, base(path)))) return (close(path), reveal(path), true);
		const cur = tabs.find((x) => x.path === path);
		if (!cur) return;
		cur.loading = false;
		if (!r.ok && r.status !== 404) {
			cur.error = r.message;
			return;
		}
		// A missing file opens empty and is created on save.
		const text: string = r.ok ? r.data.content : '';
		cur.version = r.ok ? r.data.version : '';
		cur.conflict = false;
		if (!r.ok) announce = `${base(path)} does not exist yet. Saving creates it.`;
		await tick();
		const { createEditor } = await import('#lib/codemirror.ts');
		const t2 = tabs.find((x) => x.path === path);
		if (!t2?.el) return;
		if (t2.ed) t2.ed.set(text);
		else
			t2.ed = createEditor(t2.el, {
				doc: text,
				path,
				label: `Edit ${path}`,
				onchange: () => {
					const x = tabs.find((x) => x.path === path);
					if (x) x.dirty = true;
				},
				onsave: () => save(path)
			});
		t2.dirty = false;
		if (active === path) t2.ed.view.focus();
	}

	async function save(path: string, force = false) {
		const t = tabs.find((t) => t.path === path);
		if (!t?.ed || t.saving) return;
		t.saving = true;
		t.error = '';
		const text = t.ed.text();
		const q: Record<string, string> = { path, version: t.version };
		if (force) q.force = '1';
		const r = await request(api(q), { method: 'PUT', body: text, timeout: 45_000 });
		t.saving = false;
		if (r.ok) {
			t.version = r.data.version;
			t.conflict = false;
			// Typing during the save keeps the tab dirty.
			t.dirty = t.ed.text() !== text;
			announce = `Saved ${base(path)}`;
			const dir = parent(path);
			if (dirs[dir]?.entries && !dirs[dir].entries.some((e) => e.name === base(path))) list(dir);
		} else if (r.status === 409 && r.data.version !== undefined) {
			t.conflict = true;
		} else {
			t.error = r.message;
		}
	}

	function focusTab(path: string) {
		active = path;
		tick().then(() => tabs.find((t) => t.path === path)?.ed?.view.focus());
	}

	function close(path: string) {
		const i = tabs.findIndex((t) => t.path === path);
		const t = tabs[i];
		if (!t) return;
		if (t.dirty && !confirmClose(path)) return;
		t.ed?.destroy();
		tabs.splice(i, 1);
		if (active === path) {
			const next = tabs[Math.min(i, tabs.length - 1)];
			if (next) focusTab(next.path);
			else active = '';
		}
	}

	let closeDlg = $state<HTMLDialogElement>();
	let closing = $state('');
	function confirmClose(path: string) {
		closing = path;
		closeDlg?.showModal();
		return false;
	}
	function discardClose() {
		const t = tabs.find((t) => t.path === closing);
		if (t) t.dirty = false;
		closeDlg?.close();
		close(closing);
	}

	function tabKeys(e: KeyboardEvent, i: number) {
		const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -2;
		if (n === -2 || !tabs.length) return;
		e.preventDefault();
		const t = tabs[(n + tabs.length) % tabs.length];
		active = t.path;
		tick().then(() => document.getElementById(tabId(t.path))?.focus());
	}
	const tabId = (p: string) => 'ftab-' + p.replace(/[^\w-]/g, '_');

	// Unsaved edits survive no reload: ask before leaving.
	$effect(() => {
		const dirty = tabs.some((t) => t.dirty);
		if (!dirty) return;
		const f = (e: BeforeUnloadEvent) => e.preventDefault();
		addEventListener('beforeunload', f);
		return () => removeEventListener('beforeunload', f);
	});

	// A link inside the app unloads nothing, so beforeunload stays silent. Another exercise asks
	// too: the editor survives that, but a new chapter redirects to its cards, and SvelteKit
	// runs no beforeNavigate for a redirect. Offline the root layout stops the link anyway.
	let leaving = false;
	beforeNavigate(({ from, to, willUnload, cancel }) => {
		const dirty = tabs.filter((t) => t.dirty);
		if (!dirty.length || leaving || willUnload || !net.online) return;
		if (!to || to.url.pathname === from?.url.pathname) return;
		cancel();
		void ask({
			title: 'Leave without saving?',
			body:
				dirty.length === 1
					? `${base(dirty[0].path)} has changes that are not saved.`
					: `${dirty.length} files have changes that are not saved.`,
			ok: 'Leave',
			danger: true
		}).then(async (yes) => {
			if (!yes) return;
			leaving = true;
			await goto(to.url);
			leaving = false;
		});
	});
</script>

{#snippet tree(path: string, depth: number)}
	{@const d = dirs[path]}
	{#if d?.error}
		<li class="px-2 py-1 text-xs text-danger-700" style="padding-left: {depth * 12 + 8}px">
			{d.error}
			<button class="underline" onclick={() => list(path)}>Retry</button>
		</li>
	{:else if !d?.entries}
		<li
			class="flex items-center gap-1.5 px-2 py-1 text-xs text-muted"
			style="padding-left: {depth * 12 + 8}px"
		>
			<Loader class="size-3 animate-spin" aria-hidden="true" /> Loading
		</li>
	{:else if d.entries.length === 0}
		<li class="px-2 py-1 text-xs text-muted" style="padding-left: {depth * 12 + 8}px">Empty</li>
	{:else}
		{#each d.entries as e (e.name)}
			{@const p = join(path, e.name)}
			{@const sub = dirs[p]}
			<li>
				<button
					class="flex w-full items-center gap-1.5 truncate rounded-sm py-1 pr-2 text-left text-sm hover:bg-subtle focus:bg-subtle {active ===
					p
						? 'bg-accent-50 text-accent-700'
						: 'text-fg-2'}"
					style="padding-left: {depth * 12 + 8}px"
					aria-expanded={e.dir ? !!sub?.open && !!sub.entries : undefined}
					title={p}
					onclick={() => (e.dir ? toggle(p) : open(p))}
				>
					{#if e.dir}
						{#if sub?.open && sub.entries}<ChevronDown
								class="size-3.5 shrink-0 text-muted"
								aria-hidden="true"
							/>{:else}<ChevronRight class="size-3.5 shrink-0 text-muted" aria-hidden="true" />{/if}
						<Folder class="size-3.5 shrink-0 text-accent-600" aria-hidden="true" />
					{:else}
						<span class="w-3.5 shrink-0"></span>
						<File class="size-3.5 shrink-0 text-muted" aria-hidden="true" />
					{/if}
					<span class="truncate">{e.name}</span>
				</button>
				{#if e.dir && sub?.open}
					<ul>{@render tree(p, depth + 1)}</ul>
				{/if}
			</li>
		{/each}
		{#if d.truncated}
			<li class="px-2 py-1 text-xs text-muted" style="padding-left: {depth * 12 + 8}px">
				Showing the first 2000 entries
			</li>
		{/if}
	{/if}
{/snippet}

<div class="flex h-full min-h-0 bg-surface text-fg" bind:clientWidth={paneW}>
	{#if treeOpen}
		<nav
			class="flex shrink-0 flex-col"
			style="width: {paneW ? Math.min(treeW, Math.max(140, paneW - 200)) : treeW}px"
			aria-label="Files"
		>
			<div class="flex h-9 shrink-0 items-center gap-1 border-b border-line px-2">
				<span class="truncate eyebrow" title={home}>{home || '~'}</span>
				<button
					class="ml-auto rounded-sm p-1 text-muted hover:bg-subtle hover:text-fg"
					aria-label="Refresh files"
					disabled={!ready}
					onclick={loadHome}
				>
					<RotateCw class="size-3.5" />
				</button>
				<button
					class="rounded-sm p-1 text-muted hover:bg-subtle hover:text-fg"
					aria-label="Hide file tree"
					onclick={() => (treeOpen = false)}
				>
					<PanelLeftClose class="size-3.5" />
				</button>
			</div>
			<ul class="min-h-0 flex-1 overflow-auto py-1" bind:this={treeEl}>
				{#if !ready}
					<li class="px-3 py-2 text-xs text-muted">Start your lab to see its files.</li>
				{:else if rootError}
					<li class="px-3 py-2 text-xs text-danger-700">
						{rootError} <button class="underline" onclick={loadHome}>Retry</button>
					</li>
				{:else if home}
					{@render tree(home, 0)}
				{:else}
					<li class="flex items-center gap-1.5 px-3 py-2 text-xs text-muted">
						<Loader class="size-3 animate-spin" aria-hidden="true" /> Loading files
					</li>
				{/if}
			</ul>
		</nav>
		<Splitter
			bind:size={treeW}
			min={140}
			max={() => Math.max(140, paneW - 200)}
			key="kubelab:tree-w"
			label="Resize file tree"
		/>
	{/if}

	<div class="flex min-w-0 flex-1 flex-col">
		<div class="flex h-9 shrink-0 items-stretch border-b border-line bg-subtle/50">
			{@render lead?.()}
			{#if !treeOpen}
				<button
					class="shrink-0 px-2 text-muted hover:text-fg"
					aria-label="Show file tree"
					onclick={() => (treeOpen = true)}
				>
					<PanelLeftOpen class="size-4" />
				</button>
			{/if}
			<div class="flex min-w-0 overflow-x-auto" role="tablist" aria-label="Open files">
				{#each tabs as t, i (t.path)}
					<div
						class="group flex shrink-0 items-center border-r border-line text-sm {active === t.path
							? 'bg-surface text-fg'
							: 'text-muted hover:text-fg'}"
					>
						<button
							id={tabId(t.path)}
							role="tab"
							aria-selected={active === t.path}
							aria-controls="fpanel"
							tabindex={active === t.path ? 0 : -1}
							class="flex items-center gap-1.5 py-1.5 pr-1 pl-3 font-mono text-xs"
							title={t.path}
							onclick={() => focusTab(t.path)}
							onkeydown={(e) => tabKeys(e, i)}
						>
							{base(t.path)}
							{#if t.dirty}<span class="size-2 rounded-full bg-accent-500" aria-hidden="true"
								></span><span class="sr-only">(unsaved)</span>{/if}
						</button>
						<button
							class="mr-1 rounded-sm p-0.5 text-muted hover:bg-subtle hover:text-fg"
							aria-label="Close {base(t.path)}"
							onclick={() => close(t.path)}
						>
							<X class="size-3.5" />
						</button>
					</div>
				{/each}
			</div>
			{#if tab}
				<button
					class="my-1 mr-2 ml-auto shrink-0 rounded-md px-2.5 text-xs font-medium {tab.dirty
						? 'bg-accent-600 text-white hover:bg-accent-700'
						: 'text-muted'}"
					disabled={!tab.ed || tab.saving}
					onclick={() => save(tab.path)}
				>
					{tab.saving ? 'Saving' : 'Save'}
					<kbd class="ml-1 hidden font-sans opacity-70 sm:inline">⌘S</kbd>
				</button>
			{/if}
		</div>

		<div
			id="fpanel"
			class="relative min-h-0 flex-1"
			role="tabpanel"
			aria-label={tab?.path ?? 'Editor'}
		>
			{#if tab?.conflict}
				<div
					class="flex flex-wrap items-center gap-2 border-b border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-700"
					role="alert"
				>
					This file changed or was deleted on disk since you opened it.
					<button class="ml-auto underline" onclick={() => load(tab.path)}>Reload from disk</button>
					<button class="font-medium underline" onclick={() => save(tab.path, true)}>
						Overwrite
					</button>
				</div>
			{:else if tab?.error}
				<div
					class="flex items-center gap-2 border-b border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700"
					role="alert"
				>
					{tab.error}
					{#if !tab.ed}<button class="ml-auto underline" onclick={() => load(tab.path)}>
							Try again
						</button>{/if}
				</div>
			{/if}
			{#each tabs as t (t.path)}
				<div bind:this={t.el} class="h-full {active === t.path ? '' : 'hidden'}"></div>
			{/each}
			{#if tab?.loading}
				<p class="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted">
					<Loader class="size-4 animate-spin" aria-hidden="true" /> Opening {base(tab.path)}
				</p>
			{:else if !tabs.length}
				<div
					class="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted"
				>
					<p class="max-w-xs">
						{ready
							? 'Pick a file on the left, or click a file path in the task.'
							: 'Start your lab to edit its files here.'}
					</p>
				</div>
			{/if}
		</div>
	</div>
</div>

<p class="sr-only" role="status">{announce}</p>

<dialog
	bind:this={closeDlg}
	class="m-auto w-full max-w-sm rounded-lg bg-surface p-6 shadow-lg backdrop:bg-fg/40"
	aria-labelledby="close-title"
>
	<h2 id="close-title" class="text-lg font-semibold">Close without saving?</h2>
	<p class="mt-1 text-sm text-muted">{base(closing)} has changes that are not saved.</p>
	<div class="mt-6 flex justify-end gap-2">
		<button class="btn-secondary" onclick={() => closeDlg?.close()}>Keep editing</button>
		<button class="btn-primary" onclick={discardClose}>Discard changes</button>
	</div>
</dialog>
