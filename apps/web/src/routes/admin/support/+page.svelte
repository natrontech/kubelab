<script lang="ts">
	import Select from '#lib/components/Select.svelte';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { CircleAlert, Inbox, X } from '@lucide/svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Pagination from '#lib/components/admin/Pagination.svelte';
	import StatCard from '#lib/components/admin/StatCard.svelte';
	import Tag from '#lib/components/admin/Tag.svelte';

	let { data, form } = $props();

	let busy = $state('');
	// The status form posts back to the view and page it sits on.
	const here = $derived(
		(data.view === 'todo' ? '' : `&show=${data.view}`) + (data.page > 1 ? `&page=${data.page}` : '')
	);
	const when = (ms: number) =>
		new Date(ms).toLocaleString('en-US', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'UTC'
		}) + ' UTC';
	/** "5 min", "3 h", "12 days": how long a mail has waited. */
	const age = (ms: number) => {
		const m = Math.max(0, Math.floor(ms / 6e4));
		return m < 1
			? 'under 1 min'
			: m < 60
				? `${m} min`
				: m < 2880
					? `${Math.floor(m / 60)} h`
					: `${Math.floor(m / 1440)} days`;
	};
	const day = (ms: number) =>
		new Date(ms).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
	const label = (s: string) => s[0].toUpperCase() + s.slice(1);
	const DAY = 86_400_000;
	/** Spam takes mail of the last week only (admin-act.ts setSupportStatus). */
	const spammable = (created: number) => data.at - created < 7 * DAY;
	const forms: Record<string, HTMLFormElement> = $state({});
	let list = $state<HTMLUListElement>();

	type Change = { id: string; subject: string; back: string; created: number };
	/** The last change: `back` is the status Undo returns to. */
	let toast = $state<(Change & { to: string; undone: boolean }) | null>(null);
	const save =
		(c: Change, undone = false): SubmitFunction =>
		({ formData }) => {
			busy = c.id;
			const spam = formData.get('spam');
			const to = spam === '1' ? 'spam' : spam === '0' ? 'new' : String(formData.get('status'));
			const i = data.messages.findIndex((m) => m.id === c.id);
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = '';
				toast = result.type === 'success' ? { ...c, to, undone } : null;
				await tick();
				// The row or the Undo button left the page: focus goes on, not back to the top.
				if (document.activeElement && document.activeElement !== document.body) return;
				focusRow(c.id, i);
			};
		};
	const focusRow = (id: string, i = -1) => {
		const row = document.getElementById(`m-${id}`) ?? list?.children[i] ?? list?.children[i - 1];
		(
			row?.querySelector<HTMLElement>('form button') ?? document.getElementById('mail-title')
		)?.focus();
	};
	let bar = $state<HTMLDivElement>();
	/** Closes the toast. Focus inside it goes back to its row. */
	const close = () => {
		if (!toast) return;
		const inside = bar?.contains(document.activeElement);
		const id = toast.id;
		toast = null;
		if (inside) focusRow(id);
	};
	// Focus moved below the toast scrolls clear of it.
	$effect(() => {
		const html = document.documentElement;
		html.style.scrollPaddingBottom = toast ? '5rem' : '';
		return () => (html.style.scrollPaddingBottom = '');
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<svelte:head><title>Support · Admin · KubeLab</title></svelte:head>

<PageHeader
	title="Support"
	description="Messages from the Help panel in the app, inbound mail, and notes from the demo feedback button."
/>

<ul class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
	<li class="min-w-0">
		<StatCard label="To do" value={data.todo} note="New and escalated" />
	</li>
	<li class="min-w-0">
		<StatCard
			label="Escalated"
			value={data.escalated}
			note={data.escalated ? 'Listed first' : 'None'}
			alarm={data.escalated > 0}
		/>
	</li>
	<li class="min-w-0 max-lg:col-span-2">
		<StatCard
			label="Oldest to do"
			value={data.oldest ? age(data.at - data.oldest) : 'None'}
			note={!data.oldest
				? 'Nothing waits'
				: data.at - data.oldest > 2 * DAY
					? `Over 2 days, since ${day(data.oldest)}`
					: `Since ${when(data.oldest)}`}
			alarm={!!data.oldest && data.at - data.oldest > 2 * DAY}
		/>
	</li>
</ul>

<!-- Stays in the corner, so the confirmation shows wherever the row was. Escape closes it. -->
<div
	bind:this={bar}
	class="fixed inset-x-4 bottom-4 z-30 flex items-center gap-3 rounded-lg text-sm text-surface sm:left-auto sm:w-md {toast
		? 'bg-fg py-2 pr-2 pl-4 shadow-lg'
		: 'pointer-events-none'}"
>
	<!-- Only the message is announced, not the buttons. -->
	<p class="line-clamp-2 min-w-0 flex-1 break-words" aria-live="polite">
		{#if toast?.undone}
			Undone. “{toast.subject}” is {toast.to === 'spam' ? 'in Spam' : label(toast.to)} again.
		{:else if toast}
			{toast.to === 'spam'
				? 'Moved to Spam'
				: toast.back === 'spam'
					? 'Moved to To do'
					: `Marked ${label(toast.to)}`}: “{toast.subject}”
		{/if}
	</p>
	{#if toast}
		<!-- Spam takes mail of the last week only, so Undo of "Not spam" may not be possible. -->
		{#if !toast.undone && (toast.back !== 'spam' || spammable(toast.created))}
			<form
				method="POST"
				action="?/status{here}"
				use:enhance={save({ ...toast, back: toast.to }, true)}
			>
				<input type="hidden" name="id" value={toast.id} />
				<input type="hidden" name="status" value={toast.back} />
				<button
					class="rounded-md px-2 py-1 font-semibold underline focus-visible:outline-current"
					disabled={busy === toast.id}
				>
					Undo
				</button>
			</form>
		{/if}
		<button
			class="rounded-md p-1 focus-visible:outline-current"
			aria-label="Dismiss"
			onclick={close}
		>
			<X class="size-4" aria-hidden="true" />
		</button>
	{/if}
</div>
{#if form?.error}
	<p
		class="mt-4 flex gap-2 text-sm text-danger-700"
		role="alert"
		tabindex="-1"
		{@attach (el) => el.focus()}
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
	</p>
{/if}

<section class="mt-6" aria-labelledby="mail-title">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 id="mail-title" class="text-base font-semibold" tabindex="-1">Messages</h2>
		<nav aria-label="Message filter" class="inline-flex rounded-md bg-subtle p-1">
			{#each [['todo', `To do (${data.todo})`], ['all', 'All'], ['spam', `Spam (${data.spam})`]] as const as [view, label] (view)}
				<a
					href={view === 'todo' ? '?' : `?show=${view}`}
					class="rounded-sm px-3 py-1 text-sm font-medium {data.view === view
						? 'bg-surface text-fg shadow-xs'
						: 'text-muted hover:text-fg'}"
					aria-current={data.view === view ? 'page' : undefined}
				>
					{label}
				</a>
			{/each}
		</nav>
	</div>
	{#if data.messages.length}
		<ul class="mt-3 card-list" bind:this={list}>
			{#each data.messages as m (m.id)}
				<li class="px-5 py-4" id="m-{m.id}">
					<div class="flex flex-wrap items-start gap-x-4 gap-y-2">
						<!-- At least 14rem: on a phone the status form wraps below instead of squeezing the subject. -->
						<div class="min-w-56 flex-1">
							<p class="font-medium break-words">
								{#if m.status === 'escalated'}<Tag tone="danger">Escalated</Tag>{/if}
								{#if m.source === 'app'}<Tag>In app</Tag>{/if}
								<a class="hover:text-accent-600 hover:underline" href="/admin/support/{m.id}">
									{m.subject || '(no subject)'}
								</a>
							</p>
							<p class="text-sm break-words text-muted">
								{m.fromAddress}
								{m.source !== 'app'
									? '(sender not verified)'
									: m.verified
										? '(signed in)'
										: '(signed in, address not confirmed)'} ·
								<time datetime={new Date(m.createdAt).toISOString()} title={when(m.createdAt)}>
									{age(data.at - m.createdAt)} ago<span class="sr-only">, {when(m.createdAt)}</span>
								</time>
								{#if m.draft}· Claude drafted a reply{/if}
							</p>
							<!-- An app message's subject is its first line: show the text only when it adds to it. -->
							{#if m.source !== 'app' || m.text.length > m.subject.length - 5}
								<p class="mt-1 line-clamp-2 text-sm break-words text-fg-2">{m.text}</p>
							{/if}
						</div>
						<!-- The status saves once picked: no second click. -->
						<form
							bind:this={forms[m.id]}
							method="POST"
							action="?/status{here}"
							class="flex items-center gap-2"
							use:enhance={save({
								id: m.id,
								subject: m.subject || '(no subject)',
								back: m.status,
								created: m.createdAt
							})}
						>
							<input type="hidden" name="id" value={m.id} />
							{#if m.status === 'spam'}
								<button class="btn-secondary btn-sm" name="spam" value="0" disabled={busy === m.id}>
									Not spam<span class="sr-only">: {m.subject || 'this message'}</span>
								</button>
							{:else}
								<Select
									id="status-{m.id}"
									name="status"
									class="w-auto"
									value={m.status}
									items={data.statuses.map((s) => ({ value: s, label: label(s) }))}
									aria-label="Status of {m.subject || 'this message'}"
									onValueChange={() => tick().then(() => forms[m.id]?.requestSubmit())}
								/>
								<!-- New mail of the last week only: where an admin decides what a mail is. -->
								{#if m.source !== 'app' && m.status === 'new' && spammable(m.createdAt)}
									<button class="btn-ghost btn-sm" name="spam" value="1" disabled={busy === m.id}>
										Spam<span class="sr-only">: {m.subject || 'this message'}</span>
									</button>
								{/if}
							{/if}
						</form>
					</div>
				</li>
			{/each}
		</ul>
		<Pagination
			page={data.page}
			pages={data.pages}
			href={(p) => `?${data.view === 'todo' ? '' : `show=${data.view}&`}page=${p}`}
		/>
	{:else}
		<div class="mt-3 flex flex-col items-center card px-5 py-12 text-center">
			<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
				<Inbox class="size-5 text-faint" aria-hidden="true" />
			</span>
			<p class="mt-3 text-sm font-semibold">
				{{ todo: 'Nothing to do', all: 'No messages', spam: 'No spam' }[data.view]}
			</p>
			<p class="mt-1 text-sm text-muted">
				{{
					todo: 'New and escalated messages show up here. Answered and closed ones are under All.',
					all: 'Messages from the Help panel and mail to the support address show up here.',
					spam: 'Mail that looks like spam waits here for 30 days.'
				}[data.view]}
			</p>
		</div>
	{/if}
</section>

<section class="mt-8" aria-labelledby="notes-title">
	<h2 id="notes-title" class="text-base font-semibold">Feedback notes</h2>
	{#if data.notes === null}
		<p class="mt-3 text-sm text-muted">
			The feedback button is off. Set FEEDBACK_DIR to turn it on.
		</p>
	{:else if data.notes.length}
		<ul class="mt-3 space-y-3">
			{#each data.notes as n (n.name)}
				<li class="card p-4">
					<p class="font-mono text-xs text-muted">{n.name}</p>
					<pre
						class="mt-2 max-h-64 overflow-auto font-sans text-sm whitespace-pre-wrap text-fg-2">{n.text}</pre>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mt-3 text-sm text-muted">No notes yet.</p>
	{/if}
</section>
