<script lang="ts">
	import { Presentation } from '@lucide/svelte';
	import { span, workshopStatus } from '#lib/workshop.ts';

	let { data } = $props();
	const now = Date.now();
	const status = (w: (typeof data.workshops)[number]) => workshopStatus(w, now);
</script>

<svelte:head><title>Workshops · Admin · KubeLab</title></svelte:head>

<div class="flex items-center justify-between gap-4">
	<h1 class="text-2xl font-semibold">Workshops</h1>
	<a class="btn-primary btn-sm" href="/admin/workshops/new">New workshop</a>
</div>
<p class="mt-1 text-sm text-muted">The latest 200. Open one to see its console.</p>

{#if data.workshops.length}
	<div class="mt-6 overflow-x-auto card">
		<table class="w-full text-sm">
			<thead class="bg-subtle text-xs text-muted">
				<tr>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Workshop</th>
					<th scope="col" class="hidden px-4 py-2.5 text-left font-medium lg:table-cell">When</th>
					<th scope="col" class="hidden px-4 py-2.5 text-left font-medium sm:table-cell">Code</th>
					<th scope="col" class="hidden px-4 py-2.5 text-right font-medium lg:table-cell">
						Joined
					</th>
					<th scope="col" class="hidden px-4 py-2.5 text-right font-medium xl:table-cell">
						Open help
					</th>
					<th scope="col" class="px-4 py-2.5 text-left font-medium">Status</th>
				</tr>
			</thead>
			<tbody>
				{#each data.workshops as w (w.id)}
					{@const s = status(w)}
					<tr class="border-t border-line hover:bg-subtle/60">
						<th scope="row" class="max-w-0 px-4 py-3 text-left font-normal lg:max-w-none">
							<a
								href="/app/teach/{w.id}"
								class="block truncate font-medium text-accent-600 hover:underline"
								title={w.title}
							>
								{w.title}
							</a>
							<span class="block truncate text-muted">{w.course}</span>
							<span class="block truncate text-muted lg:hidden">
								{span(w.startsAt, w.endsAt)} · {w.joined} of {w.seats} joined
							</span>
						</th>
						<td class="hidden px-4 whitespace-nowrap text-fg-2 lg:table-cell">
							{span(w.startsAt, w.endsAt)}
						</td>
						<td class="hidden px-4 font-mono sm:table-cell">{w.code}</td>
						<td class="hidden px-4 text-right whitespace-nowrap tabular-nums lg:table-cell">
							{w.joined} of {w.seats}
						</td>
						<td class="hidden px-4 text-right tabular-nums xl:table-cell">{w.help}</td>
						<td class="px-4">
							<span class="rounded-xs px-2 py-0.5 text-xs font-medium whitespace-nowrap {s.cls}">
								{s.label}
							</span>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<div class="mt-6 flex flex-col items-center card px-5 py-12 text-center">
		<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
			<Presentation class="size-5 text-faint" aria-hidden="true" />
		</span>
		<p class="mt-3 text-sm font-semibold">No workshops yet</p>
		<p class="mt-1 text-sm text-muted">
			Create one for a customer, or Team owners create them under Teach.
		</p>
	</div>
{/if}
