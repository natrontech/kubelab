<script lang="ts">
	import { BookOpen, TriangleAlert } from '@lucide/svelte';
	import { MIN_SAMPLE } from '#lib/content-status.ts';

	let { data } = $props();

	const ranges = [
		['30d', '30 days'],
		['90d', '90 days'],
		['all', 'All time']
	] as const;
	const pct = (r: number | null) => (r === null ? 'None' : `${Math.round(r * 100)}%`);
	const why = (e: { reasons: string[]; completion: number | null; pass: number | null }) =>
		e.reasons
			.map((r) =>
				r === 'few finish'
					? `${pct(e.completion)} of starters finish`
					: `${pct(e.pass)} of check runs pass`
			)
			.join(', ');
	const groups = $derived([
		...data.courses,
		...(data.removed.length
			? [{ id: '_removed', title: 'No longer in the catalog', exercises: data.removed }]
			: [])
	]);
	const weak = $derived(
		groups
			.flatMap((c) => c.exercises.map((e) => ({ ...e, course: c.title })))
			.filter((e) => e.reasons.length)
			.sort((a, b) => (a.pass ?? 1) - (b.pass ?? 1) || (a.completion ?? 1) - (b.completion ?? 1))
	);
</script>

<svelte:head><title>Content · Admin · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-semibold">Content</h1>
	<nav aria-label="Time range" class="inline-flex rounded-md bg-subtle p-1">
		{#each ranges as [id, label] (id)}
			<a
				href="?range={id}"
				class="rounded-sm px-3 py-1 text-sm font-medium {data.range === id
					? 'bg-surface text-fg shadow-xs'
					: 'text-muted hover:text-fg'}"
				aria-current={data.range === id ? 'page' : undefined}
			>
				{label}
			</a>
		{/each}
	</nav>
</div>
<p class="mt-1 max-w-2xl text-sm text-muted">
	Started and finished count learners. Pass rate is the share of check runs where every check
	passed. An exercise needs a look when fewer than half of its starters finish or fewer than a third
	of its check runs pass, from {MIN_SAMPLE} starts or runs on.
</p>

{#if data.empty}
	<div class="mt-6 flex flex-col items-center card px-5 py-12 text-center">
		<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
			<BookOpen class="size-5 text-faint" aria-hidden="true" />
		</span>
		<p class="mt-3 text-sm font-semibold">No exercise activity in this range</p>
		<p class="mt-1 text-sm text-muted">Starts, finishes and check runs show up here.</p>
	</div>
{:else}
	<section class="mt-6 card p-5" aria-labelledby="weak-title">
		<h2 id="weak-title" class="text-base font-semibold">Needs a look</h2>
		{#if weak.length}
			<ul class="mt-3 divide-y divide-line text-sm">
				{#each weak as e (e.id)}
					<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
						<span>
							<span class="font-medium">{e.title}</span>
							<span class="text-muted">· {e.course}</span>
						</span>
						<span class="flex items-center gap-1.5 text-warning-700">
							<TriangleAlert class="size-4 shrink-0" aria-hidden="true" />
							{why(e)}
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-3 text-sm text-muted">No exercise stands out in this range.</p>
		{/if}
	</section>

	{#each groups as c (c.id)}
		<section class="mt-8" aria-labelledby="course-{c.id}">
			<h2 id="course-{c.id}" class="text-base font-semibold">{c.title}</h2>
			<div class="mt-3 overflow-x-auto card">
				<!-- Fixed number columns: the course tables line up under each other. -->
				<table class="w-full min-w-[40rem] table-fixed text-sm">
					<colgroup>
						<col />
						<col class="w-28" />
						<col class="w-28" />
						<col class="w-28" />
						<col class="w-28" />
						<col class="w-28" />
					</colgroup>
					<thead class="bg-subtle text-xs text-muted">
						<tr>
							<th scope="col" class="px-4 py-2.5 text-left font-medium">Exercise</th>
							<th scope="col" class="px-4 py-2.5 text-right font-medium">Started</th>
							<th scope="col" class="px-4 py-2.5 text-right font-medium">Finished</th>
							<th scope="col" class="px-4 py-2.5 text-right font-medium">Finish rate</th>
							<th scope="col" class="px-4 py-2.5 text-right font-medium">Check runs</th>
							<th scope="col" class="px-4 py-2.5 text-right font-medium">Pass rate</th>
						</tr>
					</thead>
					<tbody>
						{#each c.exercises as e (e.id)}
							<!-- ex-<id>: /admin/insights links here. -->
							<tr
								id="ex-{e.id}"
								class="border-t border-line target:bg-accent-50 {e.reasons.length
									? 'bg-warning-50'
									: ''}"
							>
								<th scope="row" class="px-4 py-2.5 text-left font-normal">
									{e.title}
									{#if e.reasons.length}
										<span
											class="ml-1 rounded-xs border border-warning-200 bg-surface px-1.5 py-0.5 text-xs font-medium text-warning-700"
										>
											Needs a look
										</span>
									{/if}
								</th>
								<td class="px-4 text-right tabular-nums">{e.started}</td>
								<td class="px-4 text-right tabular-nums">{e.completed}</td>
								<td
									class="px-4 text-right tabular-nums {e.reasons.includes('few finish')
										? 'font-medium text-warning-700'
										: ''}"
								>
									{pct(e.completion)}
								</td>
								<td class="px-4 text-right tabular-nums">{e.runs}</td>
								<td
									class="px-4 text-right tabular-nums {e.reasons.includes('checks rarely pass')
										? 'font-medium text-warning-700'
										: ''}"
								>
									{pct(e.pass)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/each}
{/if}
