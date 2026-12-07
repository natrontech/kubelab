<script lang="ts">
	import { enhance } from '$app/forms';
	import { Bug } from '@lucide/svelte';
	import { ago } from '#lib/workshop.ts';

	let { data, form } = $props();
	const now = Date.now();
	const day = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'UTC'
	});
	const when = (t: number) => (now - t < 86_400_000 ? `${ago(now - t)} ago` : day.format(t));
	const tabs = $derived([
		{ href: '/admin/errors', label: 'Open', on: !data.all },
		{ href: '/admin/errors?show=all', label: 'All', on: data.all }
	]);
</script>

<svelte:head><title>Errors · Admin · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Server errors</h1>
<p class="mt-1 text-sm text-muted">
	Unexpected errors of the last 30 days, one line per kind. Messages are stored without emails,
	addresses, query strings or quoted input. A resolved error opens again when it comes back.
</p>

<nav class="mt-6 flex gap-1" aria-label="Filter">
	{#each tabs as t (t.href)}
		<a
			href={t.href}
			class="rounded-md px-3 py-1.5 text-sm font-medium {t.on
				? 'bg-accent-50 text-accent-700'
				: 'text-fg-2 hover:bg-subtle hover:text-fg'}"
			aria-current={t.on ? 'page' : undefined}
		>
			{t.label}
		</a>
	{/each}
</nav>

{#if form?.message}
	<p class="mt-4 text-sm text-danger-700" role="alert">{form.message}</p>
{/if}

{#if data.errors.length}
	<div class="mt-4 overflow-x-auto card">
		<table class="w-full text-sm">
			<thead class="bg-subtle text-xs text-muted">
				<tr>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Error</th>
					<th scope="col" class="px-4 py-2.5 text-right font-medium">Count</th>
					<th scope="col" class="px-4 py-2.5 text-right font-medium">Last seen</th>
					<th scope="col" class="px-4 py-2.5 text-right font-medium">First seen</th>
					<th scope="col" class="px-4 py-2.5"><span class="sr-only">Action</span></th>
				</tr>
			</thead>
			<tbody>
				{#each data.errors as e (e.id)}
					<tr class="border-t border-line align-top">
						<th scope="row" class="max-w-xl min-w-64 px-4 py-3 text-left font-normal">
							<span class="font-medium">{e.name}</span>
							<span class="text-muted">· {e.status}</span>
							{#if e.resolved}<span
									class="ml-1 rounded-xs bg-success-50 px-1.5 py-0.5 text-xs font-medium text-success-600"
								>
									Resolved
								</span>{/if}
							<span class="mt-1 block font-mono text-xs break-words text-danger-700">
								{e.message}
							</span>
							<span class="mt-1 block font-mono text-xs text-muted">{e.route}</span>
						</th>
						<td class="px-4 py-3 text-right tabular-nums">{e.count}</td>
						<td class="px-4 py-3 text-right whitespace-nowrap text-fg-2 tabular-nums">
							{when(e.last)}
						</td>
						<td class="px-4 py-3 text-right whitespace-nowrap text-fg-2 tabular-nums">
							{when(e.first)}
						</td>
						<td class="px-4 py-2 text-right">
							<form method="POST" action={e.resolved ? '?/reopen' : '?/resolve'} use:enhance>
								<input type="hidden" name="id" value={e.id} />
								<button type="submit" class="btn-secondary btn-sm">
									{e.resolved ? 'Reopen' : 'Resolve'}<span class="sr-only">: {e.name}</span>
								</button>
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
			<Bug class="size-5 text-faint" aria-hidden="true" />
		</span>
		<p class="mt-3 text-sm font-semibold">
			{data.all ? 'No server errors in the last 30 days' : 'No open server errors'}
		</p>
		<p class="mt-1 text-sm text-muted">Unexpected errors show up here as they happen.</p>
	</div>
{/if}
