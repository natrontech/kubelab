<script lang="ts">
	import { Building2 } from '@lucide/svelte';
	import { created, planLabel } from '#lib/org-plan.ts';

	let { data } = $props();
</script>

<svelte:head><title>Organizations · Admin · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Organizations</h1>
<p class="mt-1 text-sm text-muted">
	Newest first. Open an organization to see its members.
	{#if data.more}Showing the newest {data.limit}.{/if}
</p>

{#if data.orgs.length}
	<div class="mt-6 overflow-x-auto card">
		<table class="w-full text-sm">
			<thead class="bg-subtle text-xs text-muted">
				<tr>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Organization</th>
					<th scope="col" class="px-4 py-2.5 text-right font-medium">Members</th>
					<th scope="col" class="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Seats</th>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Plan</th>
					<th scope="col" class="hidden px-4 py-2.5 text-left font-medium lg:table-cell">
						Created
					</th>
				</tr>
			</thead>
			<tbody>
				{#each data.orgs as o (o.id)}
					<tr class="border-t border-line">
						<th scope="row" class="max-w-0 px-4 py-3 text-left font-normal lg:max-w-none">
							<a
								href="/admin/orgs/{o.id}"
								class="block truncate font-medium text-accent-600 hover:underline"
								title={o.name}
							>
								{o.name}
							</a>
						</th>
						<td class="px-4 text-right tabular-nums">{o.members}</td>
						<td class="hidden px-4 text-right tabular-nums sm:table-cell">
							{#if o.live && o.seats}
								<span class={o.members > o.seats ? 'font-medium text-warning-700' : ''}>
									{o.seats}
								</span>
							{:else}<span class="text-muted">None</span>{/if}
						</td>
						<td class="px-4 whitespace-nowrap {o.live ? '' : 'text-muted'}">{planLabel(o)}</td>
						<td class="hidden px-4 whitespace-nowrap text-fg-2 lg:table-cell">
							{created(o.created)}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<div class="mt-6 flex flex-col items-center card px-5 py-12 text-center">
		<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
			<Building2 class="size-5 text-faint" aria-hidden="true" />
		</span>
		<p class="mt-3 text-sm font-semibold">No organizations yet</p>
		<p class="mt-1 text-sm text-muted">They appear when a learner creates a team.</p>
	</div>
{/if}
