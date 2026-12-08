<script lang="ts">
	import Select from '#lib/components/Select.svelte';
	import { enhance } from '$app/forms';
	import { CircleAlert, Inbox } from '@lucide/svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Pagination from '#lib/components/admin/Pagination.svelte';
	import Tag from '#lib/components/admin/Tag.svelte';

	let { data, form } = $props();

	// One plain address or no link: a From with a comma or brackets could add recipients.
	const reply = (to: string, subject: string, body: string) =>
		/^[^\s@,;:<>()"'\\]+@[^\s@,;:<>()"'\\]+$/.test(to)
			? `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(`Re: ${subject.replace(/[\x00-\x1f\x7f]/g, ' ')}`)}&body=${encodeURIComponent(body)}`
			: null;
	let busy = $state('');
	const when = (ms: number) =>
		new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Support · Admin · KubeLab</title></svelte:head>

<PageHeader title="Support" description="Inbound mail and notes from the feedback button." />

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
		<h2 id="mail-title" class="text-base font-semibold">Mail</h2>
		<nav aria-label="Mail filter" class="inline-flex rounded-md bg-subtle p-1">
			{#each [[false, `To do (${data.todo})`], [true, 'All']] as const as [all, label] (label)}
				<a
					href={all ? '?show=all' : '?'}
					class="rounded-sm px-3 py-1 text-sm font-medium {data.all === all
						? 'bg-surface text-fg shadow-xs'
						: 'text-muted hover:text-fg'}"
					aria-current={data.all === all ? 'page' : undefined}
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
								{m.subject || '(no subject)'}
							</p>
							<p class="text-sm break-words text-muted">
								{m.fromAddress} (sender not verified) · {when(m.createdAt)}
								{#if m.userId}· <a class="text-accent-600 underline" href="/admin/users/{m.userId}">
										Account with this address
									</a>{/if}
							</p>
						</div>
						<form
							method="POST"
							action="?/status"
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
							<label class="sr-only" for="status-{m.id}">Status</label>
							<Select
								id="status-{m.id}"
								name="status"
								class="w-auto"
								value={m.status}
								items={data.statuses.map((s) => ({ value: s, label: s }))}
							/>
							<button class="btn-secondary btn-sm" disabled={busy === m.id}>
								Save<span class="sr-only"> status of {m.subject || 'this message'}</span>
							</button>
						</form>
					</div>
					<details class="mt-2">
						<summary class="cursor-pointer text-sm text-muted hover:text-fg">Show message</summary>
						<pre
							class="mt-2 max-h-80 overflow-auto rounded-md bg-subtle p-3 font-sans text-sm whitespace-pre-wrap text-fg-2">{m.text}</pre>
					</details>
					{#if m.draft}
						{@const href = reply(m.fromAddress, m.subject, m.draft)}
						<!-- Saved by Claude (admin MCP). KubeLab sends nothing: the admin reads it and sends it. -->
						<details class="mt-2">
							<summary class="cursor-pointer text-sm text-muted hover:text-fg">
								Reply draft from Claude
							</summary>
							<pre
								class="mt-2 max-h-80 overflow-auto rounded-md bg-subtle p-3 font-sans text-sm whitespace-pre-wrap text-fg-2">{m.draft}</pre>
							{#if href}
								<a class="mt-2 btn-secondary btn-sm" {href}>Open in your mail app</a>
								<span class="ml-2 text-xs text-muted">
									To {m.fromAddress}, an unverified sender. Check the draft first.
								</span>
							{:else}
								<p class="mt-2 text-xs text-muted">
									The sender address is unusual: copy the draft by hand.
								</p>
							{/if}
						</details>
					{/if}
				</li>
			{/each}
		</ul>
		<Pagination
			page={data.page}
			pages={data.pages}
			href={(p) => `?${data.all ? 'show=all&' : ''}page=${p}`}
		/>
	{:else}
		<div class="mt-3 flex flex-col items-center card px-5 py-12 text-center">
			<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
				<Inbox class="size-5 text-faint" aria-hidden="true" />
			</span>
			<p class="mt-3 text-sm font-semibold">{data.all ? 'No mail' : 'Nothing to do'}</p>
			<p class="mt-1 text-sm text-muted">
				{data.all
					? 'Mail to the support address shows up here.'
					: 'New and escalated mail shows up here. Answered and closed mail is under All.'}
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
