<script lang="ts">
	// Help: a typed message with context from any app page, and the replies to it.
	// Server: lib/server/support.ts and /api/support. Brief: docs/design/support.md.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import {
		ArrowLeft,
		Check,
		Image as ImageIcon,
		ImagePlus,
		Inbox,
		LifeBuoy,
		LoaderCircle,
		X
	} from '@lucide/svelte';
	import { net, request } from '#lib/net.svelte.ts';
	import { notify } from '#lib/notify.ts';

	let { class: cls = 'btn-ghost btn-sm' }: { class?: string } = $props();

	type Kind = 'bug' | 'question' | 'idea' | 'billing';
	type Status = 'open' | 'answered' | 'closed';
	type Item = {
		id: string;
		kind: Kind;
		excerpt: string;
		status: Status;
		unread: number;
		last: number;
	};
	type Lab = { state: string; size: string; since: string };
	type Ctx = {
		page: string;
		exercise?: { id: string; title: string };
		plan: string;
		lab: Lab | null;
		browser: string;
		viewport: string | null;
	};
	type Thread = {
		id: string;
		kind: Kind;
		status: Status;
		text: string;
		createdAt: number;
		screenshot: boolean;
		replies: { id: string; staff: boolean; text: string; createdAt: number }[];
	};

	const KINDS: Record<Kind, [string, string]> = {
		bug: ['Bug', 'What did you do, and what happened instead?'],
		question: ['Question', 'What are you trying to do?'],
		idea: ['Idea', 'What would make KubeLab better for you?'],
		billing: ['Billing', 'What is your question about your plan or invoice?']
	};
	const STATUS: Record<Status, [string, string]> = {
		open: ['Open', 'bg-accent-100 text-accent-700'],
		answered: ['Answered', 'bg-success-50 text-success-600'],
		closed: ['Closed', 'bg-fg/10 text-fg-2']
	};
	const LAB: Record<string, string> = {
		requested: 'Starting',
		provisioning: 'Starting',
		ready: 'Running',
		stopping: 'Stopping',
		stopped: 'Stopped',
		failed: 'Failed to start'
	};
	const DRAFT = 'kubelab:support-draft';
	const MAX = 4000;
	// The server takes up to 1 MB (support.ts MAX_SHOT): this leaves room for the form.
	const SHOT_MAX = 900_000;

	let dlg = $state<HTMLDialogElement>();
	let launcher = $state<HTMLButtonElement>();
	let open = $state(false);
	let view = $state<'new' | 'sent' | 'list' | 'thread'>('new');
	let kind = $state<Kind>('question');
	let text = $state('');
	let reply = $state('');
	let ctx = $state<Ctx | null>(null);
	let items = $state<Item[] | null>(null);
	let current = $state<Thread | null>(null);
	let sentId = $state('');
	let busy = $state(false);
	let error = $state('');
	// The rate limit's message: Send stays off with it until the panel opens again.
	let limited = $state('');
	let unread = $state(0);
	let waiting = $state(0);
	let live = $state('');
	let shot = $state<{ blob: Blob; url: string } | null>(null);
	let shotError = $state('');
	let picker = $state<HTMLInputElement>();
	let addShot = $state<HTMLButtonElement>();
	let removeShotBtn = $state<HTMLButtonElement>();

	const me = $derived(
		page.data.user as { id: string; email: string; emailVerified: boolean } | null
	);
	// Replies go out by mail only to a confirmed address (support.ts mailUnread).
	const mailTo = $derived(me?.emailVerified ? me.email : null);
	// Per account: a shared computer's next learner must not find the last one's draft.
	const draftKey = $derived(`${DRAFT}:${me?.id}`);
	const listTab = $derived(view === 'list' || view === 'thread');
	const blocked = $derived(!net.online || !!limited);

	const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
	function ago(ms: number) {
		const min = Math.round((ms - Date.now()) / 60_000);
		if (min > -1) return 'just now';
		if (min > -60) return rtf.format(min, 'minute');
		if (min > -24 * 60) return rtf.format(Math.round(min / 60), 'hour');
		return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
	}
	const lab = (l: Lab) =>
		`${LAB[l.state] ?? l.state}, ${l.size}, started ${ago(Date.parse(l.since))}`;

	async function load() {
		const q = new URLSearchParams({
			page: page.url.pathname,
			viewport: `${innerWidth}x${innerHeight}`
		});
		const r = await request(`/api/support?${q}`);
		if (!r.ok) {
			items ??= [];
			return;
		}
		items = r.data.threads;
		ctx = r.data.context;
	}

	async function badge(first = false) {
		const r = await request('/api/support?badge');
		if (!r.ok) return;
		const more = r.data.unread > unread;
		unread = r.data.unread;
		waiting = r.data.waiting;
		if (more && !first) {
			live = 'Support answered your message.';
			notify('KubeLab support answered', 'Open KubeLab to read the reply.', 'support');
			if (open && view === 'list') load();
		}
	}

	async function show(thread?: string) {
		error = '';
		shotError = '';
		limited = '';
		if (!open) {
			dlg?.showModal();
			open = true;
		}
		if (view === 'sent') view = 'new';
		load();
		if (thread) await openThread(thread);
		else await focusView();
	}

	const close = () => dlg?.close();

	async function focusView() {
		await tick();
		dlg?.querySelector<HTMLElement>('[data-focus]')?.focus();
	}

	async function go(to: typeof view) {
		view = to;
		error = '';
		await focusView();
	}

	async function openThread(id: string) {
		current = null;
		reply = '';
		view = 'thread';
		const r = await request(`/api/support/${id}`);
		if (!r.ok) {
			error = r.status === 404 ? 'This message is gone.' : r.message;
			view = 'list';
			return;
		}
		current = r.data;
		if (items) items = items.map((i) => (i.id === id ? { ...i, unread: 0 } : i));
		badge(true);
		await focusView();
	}

	/**
	 * Opt-in only: a file the learner picks or pastes. The browser redraws it as a JPEG of at
	 * most 1600 px, which drops EXIF data such as the location, and the preview shows exactly
	 * what goes out.
	 */
	// Focus moves to Remove only after the file picker: a paste or a drop keeps the caret.
	async function attach(file: File | undefined, focus = true) {
		shotError = '';
		if (!file) return;
		if (!mailTo) {
			shotError = 'Confirm your address to add a screenshot.';
			return;
		}
		try {
			if (!file.type.startsWith('image/')) throw new Error();
			const img = await createImageBitmap(file);
			const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
			const c = document.createElement('canvas');
			c.width = Math.max(1, Math.round(img.width * scale));
			c.height = Math.max(1, Math.round(img.height * scale));
			const g = c.getContext('2d')!;
			g.fillStyle = '#fff'; // a transparent PNG turns black in a JPEG otherwise
			g.fillRect(0, 0, c.width, c.height);
			g.drawImage(img, 0, 0, c.width, c.height);
			img.close();
			let blob: Blob | null = null;
			for (const q of [0.85, 0.7, 0.5, 0.35]) {
				blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q));
				if (blob && blob.size <= SHOT_MAX) break;
			}
			if (!blob || blob.size > SHOT_MAX) throw new Error();
			live = shot ? 'Screenshot replaced' : 'Screenshot added';
			dropShot();
			shot = { blob, url: URL.createObjectURL(blob) };
			if (!focus) return;
			await tick();
			removeShotBtn?.focus();
		} catch {
			shotError = `That file could not be added. Try a PNG or JPEG image.${shot ? ' Your screenshot is still attached.' : ''}`;
		}
	}

	function dropShot() {
		if (shot) URL.revokeObjectURL(shot.url);
		shot = null;
	}

	function pasted(e: ClipboardEvent) {
		// Word and Excel put a picture of the selection next to its text: the text wins.
		if (e.clipboardData?.types.includes('text/plain')) return;
		const f = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
		if (!f || busy) return;
		e.preventDefault();
		attach(f, false);
	}

	// A file dropped anywhere on the sheet: without this the browser opens it and leaves the app.
	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
	function dropped(e: DragEvent) {
		if (!hasFiles(e)) return;
		e.preventDefault();
		if (view === 'new' && !busy) attach(e.dataTransfer?.files[0], false);
	}

	async function send(e?: SubmitEvent) {
		e?.preventDefault();
		if (busy || blocked) return;
		if (!text.trim()) {
			error = 'Write a few words first.';
			return;
		}
		busy = true;
		error = '';
		live = 'Sending';
		const body = new FormData();
		body.set('kind', kind);
		body.set('text', text);
		body.set('page', page.url.pathname);
		body.set('viewport', `${innerWidth}x${innerHeight}`);
		if (shot) body.set('screenshot', shot.blob, 'screenshot.jpg');
		const r = await request('/api/support', { method: 'POST', body, timeout: 30_000 });
		busy = false;
		if (!r.ok) {
			live = '';
			if (r.status === 429) limited = r.message;
			else error = `${r.status ? r.message : 'Could not send.'} Your message is still here.`;
			return;
		}
		sentId = r.data.id;
		text = '';
		dropShot();
		waiting++;
		items = null;
		live = 'Sent';
		load();
		await go('sent');
	}

	async function answer(e: SubmitEvent) {
		e.preventDefault();
		if (busy || blocked || !current) return;
		if (!reply.trim()) {
			error = 'Write a few words first.';
			return;
		}
		busy = true;
		error = '';
		const r = await request(`/api/support/${current.id}`, {
			method: 'POST',
			json: { text: reply }
		});
		busy = false;
		if (!r.ok) {
			if (r.status === 429) limited = r.message;
			else error = r.message;
			return;
		}
		waiting++;
		live = 'Reply sent';
		await openThread(current.id);
	}

	// Ctrl or ⌘ Enter sends from the text box.
	const submitKey = (e: KeyboardEvent) => {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault();
			(e.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
		}
	};

	// Tabs: arrows move between the two, as the ARIA tabs pattern expects.
	function tabKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		go(listTab ? 'new' : 'list').then(() =>
			dlg?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus()
		);
	}

	// The draft survives closing the panel and reloading the tab, so a learner can copy an
	// error from the terminal and come back.
	$effect(() => {
		try {
			if (text) sessionStorage.setItem(draftKey, JSON.stringify({ kind, text }));
			else sessionStorage.removeItem(draftKey);
		} catch {
			// no storage: the draft lasts while the page is open
		}
	});

	onMount(() => {
		try {
			const d = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
			if (d && d.kind in KINDS && typeof d.text === 'string') [kind, text] = [d.kind, d.text];
			else if (page.error) kind = 'bug';
		} catch {
			// no storage or a broken draft: start empty
		}
		badge(true);
		// Replies can only arrive while a message waits for us: no requests otherwise.
		const timer = setInterval(() => waiting && badge(), 60_000);
		// The reply mail links to /app?support=<id>.
		const id = page.url.searchParams.get('support');
		if (id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
			const url = new URL(page.url.href);
			url.searchParams.delete('support');
			replaceState(url, page.state);
			show(id);
		}
		return () => clearInterval(timer);
	});
</script>

<button
	bind:this={launcher}
	class="relative {cls}"
	aria-haspopup="dialog"
	aria-expanded={open}
	onclick={() => show()}
	aria-label={unread ? `Help, ${unread} unread ${unread === 1 ? 'reply' : 'replies'}` : 'Help'}
	title="Help and support"
>
	<LifeBuoy class="size-4" aria-hidden="true" />
	<span class="max-sm:sr-only">Help</span>
	{#if unread}
		<span
			class="absolute top-1 right-1 size-2 rounded-full bg-accent-600 ring-2 ring-surface"
			aria-hidden="true"
		></span>
	{/if}
</button>
<!-- A modal dialog makes the page inert: while open, the region inside it speaks. -->
<p class="sr-only" aria-live="polite">{open ? '' : live}</p>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={dlg}
	class="sheet m-0 ml-auto h-dvh max-h-dvh w-full max-w-full bg-surface p-0 text-fg shadow-xl backdrop:bg-black/40 sm:w-[440px] dark:backdrop:bg-black/60"
	aria-labelledby="support-title"
	onclose={() => {
		open = false;
		live = '';
		launcher?.focus();
	}}
	onclick={(e) => e.target === dlg && close()}
	ondragover={(e) => hasFiles(e) && e.preventDefault()}
	ondrop={dropped}
>
	<!-- Only while open: closed, its fields would sit in the page under labels like "Message". -->
	{#if open}<div class="flex h-full flex-col">
			<p class="sr-only" aria-live="polite">{live}</p>
			<header class="flex h-14 shrink-0 items-center gap-1 border-b border-line pr-2 pl-5">
				<h2 id="support-title" class="font-semibold">Support</h2>
				<a class="ml-auto btn-ghost btn-sm text-muted" href="/help">Read the docs</a>
				<button class="btn-ghost size-11 p-0 sm:size-9" onclick={close} aria-label="Close support">
					<X class="size-5" aria-hidden="true" />
				</button>
			</header>

			<div
				role="tablist"
				aria-label="Support"
				class="mx-5 mt-4 grid shrink-0 grid-cols-2 rounded-full bg-subtle p-1"
			>
				{#each [[false, 'New message'], [true, 'Your messages']] as const as [list, label] (label)}
					<button
						role="tab"
						id="support-tab-{list ? 'list' : 'new'}"
						aria-selected={listTab === list}
						aria-controls="support-panel"
						tabindex={listTab === list ? 0 : -1}
						class="h-8 rounded-full text-sm font-medium {listTab === list
							? 'bg-surface text-fg shadow-xs dark:bg-line-strong'
							: 'text-muted hover:text-fg'}"
						onclick={() => go(list ? 'list' : 'new')}
						onkeydown={tabKey}
					>
						{label}{#if list && unread}<span class="ml-1.5 badge h-5 px-1.5">{unread}</span>{/if}
					</button>
				{/each}
			</div>

			<div
				id="support-panel"
				role="tabpanel"
				aria-labelledby="support-tab-{listTab ? 'list' : 'new'}"
				class="flex min-h-0 flex-1 flex-col"
			>
				{#if view === 'new'}
					<form class="flex min-h-0 flex-1 flex-col" onsubmit={send} novalidate>
						<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
							<fieldset>
								<legend class="label">What is it about?</legend>
								<div class="grid grid-cols-4 gap-1 rounded-xl bg-subtle p-1">
									{#each Object.entries(KINDS) as [k, [label]] (k)}
										<label class="relative">
											<input
												type="radio"
												name="support-kind"
												value={k}
												bind:group={kind}
												class="peer sr-only"
												data-focus={kind === k ? '' : undefined}
											/>
											<span
												class="flex h-8 cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted peer-checked:bg-surface peer-checked:text-fg peer-checked:shadow-xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-600 hover:text-fg dark:peer-checked:bg-line-strong"
											>
												{label}
											</span>
										</label>
									{/each}
								</div>
							</fieldset>

							<div class="mt-4 flex items-baseline justify-between">
								<label class="label" for="support-text">Message</label>
								{#if text.length > MAX - 400}<span class="text-xs text-muted tabular-nums">
										{text.length} / {MAX}
									</span>{/if}
							</div>
							<textarea
								id="support-text"
								class="field [field-sizing:content] h-auto max-h-80 min-h-36 resize-y py-2 leading-relaxed"
								rows="6"
								maxlength={MAX}
								placeholder={KINDS[kind][1]}
								bind:value={text}
								oninput={() => (error = '')}
								onkeydown={submitKey}
								onpaste={pasted}
								aria-invalid={error ? true : undefined}
								aria-describedby={error ? 'support-error' : undefined}
								readonly={busy}></textarea>

							<div class="mt-3">
								{#if shot}
									<div class="flex items-center gap-3 rounded-xl border border-line p-2">
										<a
											href={shot.url}
											target="_blank"
											rel="noopener"
											class="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
										>
											<img
												src={shot.url}
												alt="The screenshot you are sending. Open it full size."
												class="h-14 w-20 rounded-md bg-subtle object-contain ring-1 ring-fg/15"
											/>
										</a>
										<div class="min-w-0 flex-1">
											<p class="text-sm font-medium">Screenshot</p>
											<p class="text-xs text-muted">Only KubeLab support sees it.</p>
										</div>
										<button
											type="button"
											class="btn-ghost size-11 shrink-0 p-0 sm:size-9"
											aria-label="Remove screenshot"
											bind:this={removeShotBtn}
											disabled={busy}
											onclick={async () => {
												dropShot();
												shotError = '';
												live = 'Screenshot removed';
												await tick();
												addShot?.focus();
											}}
										>
											<X class="size-4" aria-hidden="true" />
										</button>
									</div>
								{:else if mailTo}
									<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
										<button
											type="button"
											class="-ml-2 btn-ghost btn-sm text-fg-2"
											bind:this={addShot}
											onclick={() => picker?.click()}
											disabled={busy}
										>
											<ImagePlus class="size-4" aria-hidden="true" /> Add a screenshot
										</button>
										<span class="text-xs text-muted pointer-coarse:hidden">
											or paste or drop one
										</span>
									</div>
								{/if}
								<input
									type="file"
									accept="image/png,image/jpeg,image/webp,image/gif"
									hidden
									bind:this={picker}
									onchange={(e) => {
										attach(e.currentTarget.files?.[0]);
										e.currentTarget.value = '';
									}}
								/>
								{#if !mailTo}
									<p
										class="text-xs {shotError ? 'text-danger-700' : 'text-muted'}"
										role={shotError ? 'alert' : undefined}
									>
										Confirm your address to add a screenshot.
									</p>
								{:else if shotError}
									<p class="mt-1 text-sm text-danger-700" role="alert">{shotError}</p>
								{/if}
							</div>

							<details class="group mt-4 rounded-xl border border-line text-sm">
								<summary class="cursor-pointer px-4 py-2.5 font-medium text-fg-2 hover:text-fg">
									What we attach
								</summary>
								<div class="border-t border-line px-4 py-3">
									{#if ctx}
										<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
											<dt class="text-muted">Page</dt>
											<dd class="font-mono text-xs leading-5 break-words">
												{#each ctx.page.split('/').slice(1) as part, i (i)}/{part}<wbr />{/each}
											</dd>
											{#if ctx.exercise}<dt class="text-muted">Exercise</dt>
												<dd>{ctx.exercise.title}</dd>{/if}
											<dt class="text-muted">Lab</dt>
											<dd>{ctx.lab ? lab(ctx.lab) : 'None yet'}</dd>
											<dt class="text-muted">Plan</dt>
											<dd>{ctx.plan}</dd>
											<dt class="text-muted">Browser</dt>
											<dd>
												{ctx.browser}{ctx.viewport ? `, ${ctx.viewport.replace('x', ' × ')}` : ''}
											</dd>
											<dt class="text-muted">Screenshot</dt>
											<dd>
												{shot ? 'The one above' : mailTo ? 'None, unless you add one' : 'None'}
											</dd>
										</dl>
									{:else}
										<p class="text-muted">Loading…</p>
									{/if}
									<p class="mt-3 text-xs text-muted">
										Never attached: what is in your terminal or your files. Paste an error into the
										message if it helps.
									</p>
								</div>
							</details>
						</div>

						<div class="shrink-0 border-t border-line px-5 py-3">
							{#if error}
								<p id="support-error" class="mb-2 text-sm text-danger-700" role="alert">{error}</p>
							{:else if limited}
								<p class="mb-2 text-sm text-warning-700" role="alert">{limited}</p>
							{:else if !net.online}
								<p class="mb-2 text-sm text-warning-700" role="status">
									You are offline. Your draft stays here until you are back.
								</p>
							{/if}
							<div class="flex items-center gap-3">
								<p class="min-w-0 flex-1 text-xs text-muted">
									{#if mailTo}
										Replies appear here and go to <span class="break-words text-fg-2">
											{mailTo}
										</span> if you are away.
									{:else}
										Replies appear here.
									{/if}
								</p>
								<button class="btn-primary shrink-0" disabled={blocked} aria-disabled={busy}>
									{#if busy}<LoaderCircle class="size-4 animate-spin" aria-hidden="true" /> Sending{:else}Send{/if}
								</button>
							</div>
						</div>
					</form>
				{:else if view === 'sent'}
					<div class="flex flex-1 flex-col items-center px-5 py-12 text-center">
						<span class="grid size-12 place-items-center rounded-full bg-success-50">
							<Check class="size-6 text-success-600" aria-hidden="true" />
						</span>
						<h3 class="mt-4 text-lg font-semibold" tabindex="-1" data-focus>Sent</h3>
						<p class="mt-1 max-w-xs text-sm text-fg-2">
							We answer here.{#if mailTo}
								If you are away, the reply also goes to {mailTo}.{/if}
						</p>
						<div class="mt-6 flex gap-2">
							<button class="btn-secondary" onclick={() => openThread(sentId)}>View message</button>
							<button class="btn-primary" onclick={close}>Done</button>
						</div>
					</div>
				{:else if view === 'list'}
					<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
						{#if error}<p class="mb-3 text-sm text-danger-700" role="alert">{error}</p>{/if}
						{#if items === null}
							<ul class="card-list" aria-label="Loading your messages">
								{#each [1, 2, 3] as n (n)}
									<li class="space-y-2 px-4 py-3">
										<div class="h-3 w-24 animate-pulse rounded bg-fg/10"></div>
										<div class="h-3 w-full animate-pulse rounded bg-fg/10"></div>
									</li>
								{/each}
							</ul>
						{:else if !items.length}
							<div class="flex flex-col items-center py-12 text-center">
								<span class="grid size-10 place-items-center rounded-full bg-subtle">
									<Inbox class="size-5 text-faint" aria-hidden="true" />
								</span>
								<p class="mt-3 text-sm font-semibold">No messages yet</p>
								<p class="mt-1 max-w-xs text-sm text-muted">
									A question about an exercise, a bug, an idea: write to us.
								</p>
								<button class="mt-4 btn-secondary btn-sm" onclick={() => go('new')} data-focus>
									New message
								</button>
							</div>
						{:else}
							<ul class="card-list">
								{#each items as t, i (t.id)}
									<li>
										<button
											class="block w-full px-4 py-3 text-left hover:bg-accent-50"
											onclick={() => openThread(t.id)}
											data-focus={i === 0 ? '' : undefined}
										>
											<span class="line-clamp-2 text-sm {t.unread ? 'font-semibold' : 'text-fg-2'}">
												{t.excerpt}
											</span>
											<span
												class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted"
											>
												<span class="font-medium text-fg-2">{KINDS[t.kind]?.[0] ?? t.kind}</span>
												<span aria-hidden="true">·</span>
												{ago(t.last)}
												<span class="rounded-full px-2 py-0.5 font-medium {STATUS[t.status][1]}">
													{STATUS[t.status][0]}
												</span>
												{#if t.unread}<span class="badge h-5">New reply</span>{/if}
											</span>
										</button>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{:else}
					<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
						<button
							class="-ml-2 btn-ghost btn-sm"
							onclick={() => go('list')}
							data-focus={current ? undefined : ''}
						>
							<ArrowLeft class="size-4" aria-hidden="true" /> All messages
						</button>
						{#if !current}
							<p class="mt-6 flex items-center gap-2 text-sm text-muted">
								<LoaderCircle class="size-4 animate-spin" aria-hidden="true" /> Loading
							</p>
						{:else}
							<div class="mt-3 flex items-center gap-2">
								<h3 class="font-semibold" tabindex="-1" data-focus>
									{KINDS[current.kind]?.[0] ?? 'Message'}
								</h3>
								<span
									class="rounded-full px-2 py-0.5 text-xs font-medium {STATUS[current.status][1]}"
								>
									{STATUS[current.status][0]}
								</span>
							</div>
							<ol class="mt-4 space-y-3" aria-label="Conversation">
								{#each [{ id: current.id, staff: false, text: current.text, createdAt: current.createdAt }, ...current.replies] as r (r.id)}
									<li
										class="rounded-2xl px-4 py-3 {r.staff ? 'mr-8 bg-subtle' : 'ml-8 bg-accent-50'}"
									>
										<p class="text-xs text-muted">
											<span class="font-medium text-fg-2">
												{r.staff ? 'KubeLab support' : 'You'}
											</span>
											· {ago(r.createdAt)}
										</p>
										<p class="mt-1 text-sm break-words whitespace-pre-wrap">{r.text}</p>
										{#if r.id === current.id && current.screenshot}
											<a
												class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface px-2 py-0.5 text-xs text-fg-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
												href="/api/support/{current.id}/screenshot"
												target="_blank"
												rel="noopener"
											>
												<ImageIcon class="size-3.5" aria-hidden="true" /> Screenshot attached
											</a>
										{/if}
									</li>
								{/each}
							</ol>
						{/if}
					</div>
					{#if current}
						<form class="shrink-0 border-t border-line px-5 py-3" onsubmit={answer} novalidate>
							<label class="sr-only" for="support-reply">Write a reply</label>
							<textarea
								id="support-reply"
								class="field [field-sizing:content] h-auto max-h-48 min-h-20 resize-y py-2"
								rows="3"
								maxlength={MAX}
								placeholder="Write a reply"
								bind:value={reply}
								oninput={() => (error = '')}
								onkeydown={submitKey}
								readonly={busy}></textarea>
							{#if error}
								<p class="mt-2 text-sm text-danger-700" role="alert">{error}</p>
							{:else if limited}
								<p class="mt-2 text-sm text-warning-700" role="alert">{limited}</p>
							{:else if !net.online}
								<p class="mt-2 text-sm text-warning-700" role="status">
									You are offline. Your reply stays here until you are back.
								</p>
							{/if}
							<div class="mt-2 flex items-center gap-3">
								<p class="min-w-0 flex-1 text-xs text-muted">
									{current.status === 'closed' ? 'Replying opens this conversation again.' : ''}
								</p>
								<button class="btn-primary btn-sm shrink-0" disabled={blocked} aria-disabled={busy}>
									{#if busy}<LoaderCircle class="size-4 animate-spin" aria-hidden="true" />{/if} Send
									reply
								</button>
							</div>
						</form>
					{/if}
				{/if}
			</div>
		</div>{/if}
</dialog>

<style>
	/* Slides in from the right, from the bottom on phones. Reduced motion: a short fade. */
	.sheet[open] {
		animation: sheet-left 200ms var(--ease-out, ease-out);
	}
	@media (max-width: 639px) {
		.sheet[open] {
			animation-name: sheet-up;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sheet[open] {
			animation: sheet-fade 100ms linear;
		}
	}
	@keyframes sheet-left {
		from {
			translate: 100% 0;
		}
	}
	@keyframes sheet-up {
		from {
			translate: 0 100%;
		}
	}
	@keyframes sheet-fade {
		from {
			opacity: 0;
		}
	}
</style>
