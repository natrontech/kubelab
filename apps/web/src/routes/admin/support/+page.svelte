<script lang="ts">
	import Select from '#lib/components/Select.svelte';
	import { enhance } from '$app/forms';
	import { CircleAlert, Inbox } from '@lucide/svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Pagination from '#lib/components/admin/Pagination.svelte';
	import Tag from '#lib/components/admin/Tag.svelte';

	let { data, form } = $props();

	let busy = $state('');
	// The status form posts back to the view and page it sits on.
	const here = $derived(
		(data.view === 'todo' ? '' : `&show=${data.view}`) + (data.page > 1 ? `&page=${data.page}` : '')
	);
	const when = (ms: number) =>
		new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Support · Admin · KubeLab</title></svelte:head>

<PageHeader
	title="Support"
	description="Messages from the Help panel in the app, inbound mail, and notes from the demo feedback button."
/>

<div aria-live="polite">
	{#if form?.done}<p class="mt-4 text-sm text-success-600">{form.done}</p>{/if}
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
		<h2 id="mail-title" class="text-base font-semibold">Messages</h2>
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
		<ul class="mt-3 card-list">
			{#each data.messages as m (m.id)}
				<li class="px-5 py-4">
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
										: '(signed in, address not confirmed)'} · {when(m.createdAt)}
								{#if m.draft}· Claude drafted a reply{/if}
							</p>
							<!-- An app message's subject is its first line: show the text only when it adds to it. -->
							{#if m.source !== 'app' || m.text.length > m.subject.length - 5}
								<p class="mt-1 line-clamp-2 text-sm break-words text-fg-2">{m.text}</p>
							{/if}
						</div>
						<form
							method="POST"
							action="?/status{here}"
							class="flex items-center gap-2"
							use:enhance={() => {
								busy = m.id;
								return async ({ update }) => {
									await update({ reset: false });
									busy = '';
								};
							}}
						>
							<input type="hidden" name="id" value={m.id} />
							{#if m.status === 'spam'}
								<button class="btn-secondary btn-sm" name="spam" value="0" disabled={busy === m.id}>
									Not spam<span class="sr-only">: {m.subject || 'this message'}</span>
								</button>
							{:else}
								<label class="sr-only" for="status-{m.id}">Status</label>
								<Select
									id="status-{m.id}"
									name="status"
									class="w-auto"
									value={m.status}
									items={data.statuses.map((s) => ({
										value: s,
										label: s[0].toUpperCase() + s.slice(1)
									}))}
								/>
								<button class="btn-secondary btn-sm" disabled={busy === m.id}>
									Save<span class="sr-only"> status of {m.subject || 'this message'}</span>
								</button>
								<!-- New mail only: where an admin decides what a mail is. -->
								{#if m.source !== 'app' && m.status === 'new'}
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
