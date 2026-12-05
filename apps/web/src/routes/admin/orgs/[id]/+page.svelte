<script lang="ts">
	import { ArrowLeft } from '@lucide/svelte';
	import { created, planLabel } from '#lib/org-plan.ts';

	let { data } = $props();
	const o = $derived(data.org);
	const over = $derived(o.live && o.seats !== null && o.members > o.seats);
</script>

<svelte:head><title>{o.name} · Organizations · Admin · KubeLab</title></svelte:head>

<a href="/admin/orgs" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" aria-hidden="true" /> All organizations
</a>
<h1 class="mt-3 text-2xl font-semibold">{o.name}</h1>

<dl class="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
	<div class="card p-5">
		<dt class="text-sm text-muted">Members</dt>
		<dd class="mt-1 text-3xl font-semibold tabular-nums">{o.members}</dd>
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Seats</dt>
		<dd class="mt-1 text-3xl font-semibold tabular-nums">{o.live && o.seats ? o.seats : 'None'}</dd>
		{#if over}<dd class="mt-1 text-sm text-warning-700">More members than seats</dd>{/if}
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Plan</dt>
		<dd class="mt-1 text-xl font-semibold">{planLabel(o)}</dd>
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Created</dt>
		<dd class="mt-1 text-xl font-semibold">{created(o.created)}</dd>
	</div>
</dl>

<section class="mt-8" aria-labelledby="members-title">
	<h2 id="members-title" class="text-base font-semibold">Members</h2>
	{#if data.members.length}
		<div class="mt-3 overflow-x-auto card">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Member</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Role</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Joined</th>
					</tr>
				</thead>
				<tbody>
					{#each data.members as m (m.id)}
						<tr class="border-t border-line">
							<th scope="row" class="px-4 py-3 text-left font-normal">
								<a
									href="/admin/users/{m.id}"
									class="block font-medium text-accent-600 hover:underline"
								>
									{m.name}
								</a>
								<span class="block text-muted">{m.email}</span>
							</th>
							<td class="px-4 capitalize">{m.role}</td>
							<td class="px-4 whitespace-nowrap text-fg-2">{created(m.joined)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<p class="mt-3 card p-5 text-sm text-muted">This organization has no members.</p>
	{/if}
</section>
