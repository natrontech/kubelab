<script lang="ts">
	import { enhance } from '$app/forms';
	import Select from '#lib/components/Select.svelte';
	import FormResult from '#lib/components/admin/FormResult.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Section from '#lib/components/admin/Section.svelte';
	import Tag from '#lib/components/admin/Tag.svelte';

	let { data, form } = $props();
	const m = $derived(data.m);
	const app = $derived(m.source === 'app');

	const when = (ms: number) =>
		new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
	const LAB: Record<string, string> = {
		requested: 'Starting',
		provisioning: 'Starting',
		ready: 'Running',
		stopping: 'Stopping',
		stopped: 'Stopped',
		failed: 'Failed to start'
	};
	// One plain address or no link: a From with a comma or brackets could add recipients.
	const mailto = (to: string, subject: string, body: string) =>
		/^[^\s@,;:<>()"'\\]+@[^\s@,;:<>()"'\\]+$/.test(to)
			? `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(`Re: ${subject.replace(/[\x00-\x1f\x7f]/g, ' ')}`)}&body=${encodeURIComponent(body)}`
			: null;

	let busy = $state('');
	let box = $state<HTMLTextAreaElement>();
	// update() resets a form only after success: a refused reply keeps its text.
	const submit =
		(name: string, reset = true) =>
		() => {
			busy = name;
			return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
				await update({ reset });
				busy = '';
			};
		};
</script>

<svelte:head><title>{m.subject} · Support · Admin · KubeLab</title></svelte:head>

<PageHeader
	title={m.subject || '(no subject)'}
	description="{app ? 'In app' : m.status === 'spam' ? 'Spam' : 'Mail'} · {when(m.createdAt)}"
	back={{ href: '/admin/support', label: 'Support' }}
/>

<FormResult {form} />

<div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
	<div class="min-w-0 space-y-6">
		<Section title="Conversation">
			<ol class="mt-4 space-y-3">
				<li class="rounded-xl bg-surface p-4">
					<p class="text-xs text-muted">
						<span class="font-medium text-fg-2">{m.fromAddress}</span>
						{!app
							? '(sender not verified)'
							: m.verified
								? '(signed in)'
								: '(signed in, address not confirmed)'} · {when(m.createdAt)}
					</p>
					<!-- Untrusted text: only ever rendered as text. -->
					<p class="mt-2 max-h-96 overflow-auto text-sm break-words whitespace-pre-wrap">
						{m.text}
					</p>
					{#if m.screenshot}
						<figure class="mt-3">
							<img
								src="/admin/support/{m.id}/screenshot"
								alt="Screenshot the learner attached"
								class="max-h-64 min-h-24 max-w-full rounded-md bg-subtle ring-1 ring-fg/15"
							/>
							<figcaption class="mt-1 text-xs">
								<a
									class="text-accent-600 hover:underline"
									href="/admin/support/{m.id}/screenshot"
									target="_blank"
									rel="noopener"
								>
									Open the screenshot full size
								</a>
							</figcaption>
						</figure>
					{/if}
				</li>
				{#each m.replies as r (r.id)}
					<li class="rounded-xl p-4 {r.staff ? 'ml-6 bg-accent-50' : 'bg-surface'}">
						<p class="text-xs text-muted">
							<span class="font-medium text-fg-2">{r.staff ? 'Support' : 'Learner'}</span>
							· {when(r.createdAt)}
							{#if r.staff}
								· {m.seenAt && m.seenAt >= r.createdAt
									? 'read in the app'
									: r.mailedAt
										? 'also mailed'
										: 'not read yet'}
							{/if}
						</p>
						<p class="mt-2 text-sm break-words whitespace-pre-wrap">{r.text}</p>
					</li>
				{/each}
			</ol>
		</Section>

		{#if app}
			<Section
				title="Reply"
				description={m.verified
					? 'The learner reads it in the app. If they have not opened it after 10 minutes, it goes to their address by mail.'
					: 'The learner reads it in the app. Their address is not confirmed, so it never goes out by mail.'}
			>
				<!-- Claude's draft goes into the box only on a click: it may have read injected text. -->
				{#if m.draft}
					<div class="mt-4 rounded-md bg-surface p-3">
						<p class="text-xs text-muted">Claude drafted a reply. Check it before you use it.</p>
						<pre
							class="mt-2 max-h-60 overflow-auto font-sans text-sm break-words whitespace-pre-wrap text-fg-2">{m.draft}</pre>
						<button
							type="button"
							class="mt-2 btn-secondary"
							onclick={() => {
								box!.value = m.draft ?? '';
								box!.focus();
							}}
						>
							Use Claude's draft
						</button>
					</div>
				{/if}
				<form method="POST" action="?/reply" class="mt-4" use:enhance={submit('reply')}>
					<label class="sr-only" for="reply-text">Reply to the learner</label>
					<textarea
						id="reply-text"
						name="text"
						class="field h-auto min-h-40 resize-y py-2"
						rows="6"
						maxlength="4000"
						required
						bind:this={box}></textarea>
					<button class="mt-3 btn-primary" disabled={busy === 'reply'}>Send reply</button>
				</form>
			</Section>
		{:else if m.draft}
			{@const href = mailto(m.fromAddress, m.subject, m.draft)}
			<!-- Saved by Claude (admin MCP). KubeLab sends nothing: the admin reads it and sends it. -->
			<Section title="Reply draft from Claude">
				<pre
					class="mt-3 max-h-80 overflow-auto rounded-md bg-surface p-3 font-sans text-sm whitespace-pre-wrap text-fg-2">{m.draft}</pre>
				{#if href}
					<a class="mt-3 btn-secondary btn-sm" {href}>Open in your mail app</a>
					<p class="mt-2 text-xs text-muted">
						To {m.fromAddress}, an unverified sender. Check the draft first.
					</p>
				{:else}
					<p class="mt-3 text-xs text-muted">
						The sender address is unusual: copy the draft by hand.
					</p>
				{/if}
			</Section>
		{/if}
	</div>

	<aside class="space-y-6">
		<Section title="Status">
			<form
				method="POST"
				action="?/status"
				class="mt-3 flex items-center gap-2"
				use:enhance={submit('status', false)}
			>
				{#if m.status === 'spam'}
					<button class="btn-secondary btn-sm" name="spam" value="0" disabled={busy === 'status'}>
						Not spam
					</button>
				{:else}
					<label class="sr-only" for="status">Status</label>
					<Select
						id="status"
						name="status"
						class="flex-1"
						value={m.status}
						items={data.statuses.map((s) => ({
							value: s,
							label: s[0].toUpperCase() + s.slice(1)
						}))}
					/>
					<button class="btn-secondary btn-sm" disabled={busy === 'status'}>Save</button>
					{#if !app && m.status === 'new'}
						<button class="btn-ghost btn-sm" name="spam" value="1" disabled={busy === 'status'}>
							Spam
						</button>
					{/if}
				{/if}
			</form>
			{#if m.status === 'escalated'}<p class="mt-2"><Tag tone="danger">Escalated</Tag></p>{/if}
		</Section>

		{#if m.context}
			{@const c = m.context}
			<Section title="Context" description="Attached by the Help panel when it was sent.">
				<dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
					{#if m.kind}<dt class="text-muted">Type</dt>
						<dd class="capitalize">{m.kind}</dd>{/if}
					<dt class="text-muted">Page</dt>
					<dd class="font-mono text-xs leading-5 break-words">
						{#each c.page.split('/').slice(1) as part, i (i)}/{part}<wbr />{/each}
					</dd>
					{#if c.exercise}<dt class="text-muted">Exercise</dt>
						<dd>
							{c.exercise.title}
							<span class="block font-mono text-xs break-words text-muted">
								{#each c.exercise.id.split('/') as part, i (i)}{i ? '/' : ''}{part}<wbr />{/each}
							</span>
						</dd>{/if}
					<dt class="text-muted">Lab</dt>
					<dd>
						{c.lab
							? `${LAB[c.lab.state] ?? c.lab.state}, ${c.lab.size}, since ${when(Date.parse(c.lab.since))}`
							: 'None'}
					</dd>
					<dt class="text-muted">Plan</dt>
					<dd>{c.plan}</dd>
					<dt class="text-muted">Browser</dt>
					<dd>{c.browser}{c.viewport ? `, ${c.viewport.replace('x', ' × ')}` : ''}</dd>
				</dl>
			</Section>
		{/if}

		{#if m.userId}
			<a class="btn-secondary btn-sm" href="/admin/users/{m.userId}">
				{app ? 'Open the account' : 'Account with this address'}
			</a>
		{/if}
	</aside>
</div>
