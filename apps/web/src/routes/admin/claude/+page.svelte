<script lang="ts">
	import { enhance } from '$app/forms';
	import { Bot } from '@lucide/svelte';

	let { data, form } = $props();
	const fmt = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'UTC'
	});
</script>

<svelte:head><title>Claude · Admin · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Claude</h1>
<p class="mt-1 max-w-2xl text-sm text-muted">
	Connect Claude to read admin data for you: accounts, organizations, workshops, the support inbox,
	content statistics and the fleet. It cannot change anything. Every call is logged under the admin
	who connected it.
</p>

<div class="mt-6 grid gap-4 lg:grid-cols-2">
	<section class="card p-5 text-sm" aria-labelledby="claude-web">
		<h2 id="claude-web" class="font-semibold">Claude on the web and in the desktop app</h2>
		<ol class="mt-2 list-decimal space-y-1 pl-5 text-fg-2">
			<li>
				Open <strong>Customize</strong> &gt; <strong>Connectors</strong>, click
				<strong>+ Add</strong>, then <strong>Add custom connector</strong>.
			</li>
			<li>
				Paste <code class="font-mono break-all">{data.url}</code>, click <strong>Continue</strong>,
				then <strong>Add</strong>.
			</li>
			<li>Click <strong>Connect</strong>, sign in here with your passkey and allow read access.</li>
		</ol>
		<p class="mt-3 text-muted">
			On a Team or Enterprise plan, an owner adds the connector under
			<strong>Organization settings</strong> &gt; <strong>Connectors</strong> first.
		</p>
	</section>
	<section class="card p-5 text-sm" aria-labelledby="claude-code">
		<h2 id="claude-code" class="font-semibold">Claude Code</h2>
		<pre
			class="mt-2 rounded-xs bg-subtle p-3 font-mono text-xs break-all whitespace-pre-wrap">claude mcp add --transport http kubelab {data.url}</pre>
		<p class="mt-3 text-fg-2">
			Then run <code class="font-mono">/mcp</code> in Claude Code, or
			<code class="font-mono">claude mcp login kubelab</code>, and allow read access in the browser.
		</p>
	</section>
</div>

<p class="mt-4 max-w-2xl text-sm text-muted">
	Lists return 25 rows a page and stop at 100. Names, messages and titles that learners or customers
	wrote come back marked untrusted. A token lasts 15 minutes and renews itself. After 7 days without
	use, Claude asks to sign in again.
</p>

<p class="mt-3 max-w-2xl text-sm text-fg-2">
	<strong>Before you connect:</strong> sign in again if your last sign-in is older than 10 minutes. Use
	the connector in a chat or session without web fetch or other connectors that can send data out. Results
	carry text from strangers, and Claude could be talked into passing data on.
</p>

<h2 class="mt-8 text-lg font-semibold">Connected clients</h2>
<p class="mt-1 text-sm text-muted">
	Revoke stops a client at once. To connect it again, start from Claude. To remove it there too,
	open the connector's menu in Claude and choose <strong>Remove</strong>.
</p>
{#if form?.error}
	<p class="mt-3 text-sm text-danger-700" role="alert">{form.error}</p>
{/if}

{#if data.clients.length}
	<div class="mt-4 overflow-x-auto card">
		<table class="w-full text-sm">
			<thead class="bg-subtle text-xs text-muted">
				<tr>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Client</th>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Admin</th>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Connected (UTC)</th>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Last call (UTC)</th>
					<th scope="col" class="px-4 py-2.5"><span class="sr-only">Revoke</span></th>
				</tr>
			</thead>
			<tbody>
				{#each data.clients as c (c.clientId + c.userId)}
					<tr class="border-t border-line">
						<th scope="row" class="px-4 py-3 text-left font-medium">{c.name || 'unnamed'}</th>
						<td class="px-4">
							<a href="/admin/users/{c.userId}" class="text-accent-600 hover:underline">
								{c.admin}
							</a>
						</td>
						<td class="px-4 whitespace-nowrap text-fg-2">{fmt.format(c.since)}</td>
						<td class="px-4 whitespace-nowrap text-fg-2">
							{c.lastUsed ? fmt.format(c.lastUsed) : 'Never'}
						</td>
						<td class="px-4 py-2 text-right">
							<form method="POST" action="?/revoke" use:enhance>
								<input type="hidden" name="client" value={c.clientId} />
								<input type="hidden" name="user" value={c.userId} />
								<button class="btn-secondary btn-sm">Revoke</button>
							</form>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<div class="mt-4 flex flex-col items-center card px-5 py-12 text-center">
		<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
			<Bot class="size-5 text-faint" aria-hidden="true" />
		</span>
		<p class="mt-3 text-sm font-semibold">No client connected</p>
		<p class="mt-1 text-sm text-muted">Connect Claude with the steps above.</p>
	</div>
{/if}
