<script lang="ts">
	import { enhance } from '$app/forms';
	import { Bug } from '@lucide/svelte';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Pagination from '#lib/components/admin/Pagination.svelte';
	import Tag from '#lib/components/admin/Tag.svelte';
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
	const href = (p: number) => `?${data.all ? 'show=all&' : ''}page=${p}`;
</script>

<svelte:head><title>Errors · Admin · KubeLab</title></svelte:head>

<PageHeader
	title="Server errors"
	description="Unexpected errors of the last 30 days, one line per kind, newest first. Stored without emails, addresses, query strings or quoted input."
>
	{#snippet actions()}
		<nav class="inline-flex rounded-md bg-subtle p-1" aria-label="Filter">
			{#each tabs as t (t.href)}
				<a
					href={t.href}
					class="rounded-sm px-3 py-1 text-sm font-medium {t.on
						? 'bg-surface text-fg shadow-xs'
						: 'text-muted hover:text-fg'}"
					aria-current={t.on ? 'page' : undefined}
				>
					{t.label}
				</a>
			{/each}
		</nav>
	{/snippet}
</PageHeader>

{#if form?.message}
	<p class="mt-4 text-sm text-danger-700" role="alert">{form.message}</p>
{/if}

{#if data.errors.length}
	<div class="mt-6 overflow-x-auto card">
		<table class="w-full table-fixed text-sm">
			<thead class="bg-subtle text-xs text-muted">
				<tr>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Error</th>
					<th scope="col" class="w-16 px-2 py-2.5 text-right font-medium">Count</th>
					<th scope="col" class="hidden w-32 px-4 py-2.5 text-right font-medium sm:table-cell">
						Last seen
					</th>
					<th scope="col" class="hidden w-32 px-4 py-2.5 text-right font-medium lg:table-cell">
						First seen
					</th>
					<th scope="col" class="w-24 px-4 py-2.5"><span class="sr-only">Action</span></th>
				</tr>
			</thead>
			<tbody>
				{#each data.errors as e (e.id)}
					<tr class="border-t border-line align-top">
						<th scope="row" class="px-4 py-3 text-left font-normal">
							<span class="flex flex-wrap items-center gap-x-1.5">
								<span class="font-medium">{e.name}</span>
								<span class="text-muted">{e.status}</span>
								{#if e.resolved}<Tag tone="success">Resolved</Tag>{/if}
							</span>
							<span
								class="mt-1 line-clamp-2 font-mono text-xs break-words text-danger-700"
								title={e.message}
							>
								{e.message}
							</span>
							<span class="mt-1 block truncate font-mono text-xs text-muted" title={e.route}>
								{e.route}
							</span>
							<span class="mt-1 block text-xs text-muted sm:hidden">Last {when(e.last)}</span>
						</th>
						<td class="px-2 py-3 text-right tabular-nums">{e.count}</td>
						<td
							class="hidden px-4 py-3 text-right whitespace-nowrap text-fg-2 tabular-nums sm:table-cell"
						>
							{when(e.last)}
						</td>
						<td
							class="hidden px-4 py-3 text-right whitespace-nowrap text-fg-2 tabular-nums lg:table-cell"
						>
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
	<Pagination page={data.page} pages={data.pages} {href} />
{:else}
	<div class="mt-6 card">
		<EmptyState
			title={data.all ? 'No server errors in the last 30 days' : 'No open server errors'}
			icon={Bug}
		>
			Unexpected errors show up here as they happen.
		</EmptyState>
	</div>
{/if}
