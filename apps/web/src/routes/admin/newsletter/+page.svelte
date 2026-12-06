<script lang="ts">
	import { enhance } from '$app/forms';
	import { CircleAlert, Download } from '@lucide/svelte';

	let { data, form } = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Newsletter · Admin · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Newsletter</h1>
<p class="mt-1 text-sm text-muted">
	{data.counts.confirmed} confirmed, {data.counts.pending} waiting for confirmation. Unconfirmed addresses
	go after 7 days.
</p>
<a href="/admin/newsletter/export" class="mt-4 btn-secondary btn-sm" download>
	<Download class="size-4" aria-hidden="true" />Confirmed addresses (CSV)
</a>

<section class="mt-8 max-w-2xl card p-6" aria-labelledby="issue-title">
	<h2 id="issue-title" class="text-base font-semibold">Send an issue</h2>
	<p class="mt-1 text-sm text-muted">
		Plain text. A blank line starts a new paragraph. Every mail gets an unsubscribe link.
	</p>
	<form
		method="POST"
		action="?/test"
		class="mt-5 space-y-4"
		use:enhance={() => {
			busy = true;
			// A send clears the form, the "test looks right" box too: the next issue needs its own test.
			return async ({ action, update }) => {
				await update({ reset: action.search === '?/send' });
				busy = false;
			};
		}}
	>
		<div>
			<label class="label" for="subject">Subject</label>
			<input
				class="field"
				id="subject"
				name="subject"
				maxlength="200"
				required
				value={form?.subject ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="body">Text</label>
			<textarea class="field min-h-64" id="body" name="body" required value={form?.body ?? ''}
			></textarea>
		</div>
		<input type="hidden" name="tested" value={form?.tested ?? ''} />
		<label class="flex items-start gap-2.5 text-sm text-fg-2">
			<input type="checkbox" name="sure" value="yes" class="mt-0.5 size-4 accent-accent-600" />
			The test looks right. Send it to {data.counts.confirmed} subscriber{data.counts.confirmed ===
			1
				? ''
				: 's'}.
		</label>
		<div aria-live="polite">
			{#if form?.done}<p class="text-sm text-success-600">{form.done}</p>{/if}
		</div>
		{#if form?.error}
			<p class="flex gap-2 text-sm text-danger-700" role="alert">
				<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
			</p>
		{/if}
		<div class="flex flex-wrap gap-3">
			<button class="btn-secondary" disabled={busy}>Send a test to me</button>
			<button class="btn-primary" formaction="?/send" disabled={busy || !data.counts.confirmed}>
				{busy ? 'Sending' : 'Send to all'}
			</button>
		</div>
	</form>
</section>

{#if data.issues.length}
	<section class="mt-8 max-w-2xl" aria-labelledby="sent-title">
		<h2 id="sent-title" class="text-base font-semibold">Sent issues</h2>
		<div class="mt-3 overflow-x-auto card">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-muted">
					<tr>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Subject</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">First sent</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Recipients</th>
					</tr>
				</thead>
				<tbody>
					{#each data.issues as issue (issue.createdAt)}
						<tr class="border-t border-line">
							<th scope="row" class="px-4 py-3 text-left font-normal">{issue.subject}</th>
							<td class="px-4 whitespace-nowrap text-fg-2">
								{issue.createdAt.toLocaleString('en-GB', {
									dateStyle: 'medium',
									timeStyle: 'short'
								})}
							</td>
							<td class="px-4 text-right tabular-nums">{issue.sent}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}
