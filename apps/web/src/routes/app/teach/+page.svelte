<script lang="ts">
	import { Presentation, Users } from '@lucide/svelte';
	import { span, workshopStatus } from '#lib/workshop.ts';
	import WorkshopForm from '#lib/components/WorkshopForm.svelte';

	let { data, form } = $props();

	const now = Date.now();

	const status = (w: (typeof data.workshops)[number]) => workshopStatus(w, now);

	// Live first, then upcoming from the soonest, then ended from the latest.
	const order: Record<string, number> = { Live: 0, Upcoming: 1, Ended: 2, Canceled: 2 };
	const workshops = $derived(
		data.workshops.toSorted((a, b) => {
			const [x, y] = [status(a).label, status(b).label];
			return (
				order[x] - order[y] ||
				(x === 'Upcoming' ? a.startsAt - b.startsAt : b.startsAt - a.startsAt)
			);
		})
	);
</script>

<svelte:head><title>Teach · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Teach</h1>
<p class="mt-1 text-sm text-muted">
	Participants join with a code and get their own lab. You see their progress live.
</p>

<div class="mt-8 grid gap-8 {data.create ? 'lg:grid-cols-[1fr_360px]' : ''}">
	<!-- min-w-0: a grid item is as wide as its longest line, and a truncated title is one. -->
	<section aria-labelledby="mine" class="min-w-0">
		<h2 id="mine" class="text-base font-semibold">Your workshops</h2>
		{#if data.workshops.length}
			<ul class="mt-3 card-list">
				{#each workshops as w (w.id)}
					{@const s = status(w)}
					<li>
						<a
							href="/app/teach/{w.id}"
							class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-accent-50"
						>
							<!-- At least 12rem: on a phone the code, seats and status wrap below the title. -->
							<div class="min-w-48 flex-1">
								<p class="truncate font-medium">{w.title}</p>
								<p class="mt-0.5 text-sm text-muted">{w.course} · {span(w.startsAt, w.endsAt)}</p>
							</div>
							<span class="font-mono text-sm text-fg-2">{w.code}</span>
							<span class="inline-flex items-center gap-1 text-sm text-fg-2 tabular-nums">
								<Users class="size-4 text-faint" aria-hidden="true" />
								{w.joined} of {w.seats}
							</span>
							<span class="rounded-xs px-2 py-0.5 text-xs font-medium {s.cls}">{s.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="mt-3 flex flex-col items-center card px-5 py-12 text-center">
				<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
					<Presentation class="size-5 text-faint" aria-hidden="true" />
				</span>
				<p class="mt-3 text-sm font-semibold">No workshops yet</p>
				<p class="mt-1 text-sm text-muted">
					{data.create
						? 'Create one with the form. You get a join code.'
						: 'An admin assigns workshops to you. They show up here.'}
				</p>
			</div>
		{/if}
		<h2 id="slides" class="mt-10 text-base font-semibold">Slides</h2>
		<p class="mt-1 text-sm text-muted">
			One slide per module and exercise. Present them full screen or save them as a PDF.
		</p>
		<ul class="mt-3 flex flex-wrap gap-2">
			{#each data.courses as c (c.id)}<li>
					<a class="btn-secondary btn-sm" href="/app/teach/slides/{c.id}">
						<Presentation class="size-4" aria-hidden="true" />{c.title}
					</a>
				</li>{/each}
		</ul>
	</section>

	{#if data.create}<section aria-labelledby="new" class="self-start card p-5">
			<h2 id="new" class="text-base font-semibold">New workshop</h2>
			<WorkshopForm courses={data.courses} maxSeats={data.maxSeats} {form} />
		</section>{/if}
</div>
