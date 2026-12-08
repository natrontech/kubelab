<!--
	"Needs attention" on the overview: one row per problem, critical first, each a link to the
	page that fixes it. Never hidden: "All clear" also says the checks ran.
	Level shows as an icon shape and a word, never color alone.
-->
<script lang="ts">
	import { ChevronRight, CircleCheck, CircleX, TriangleAlert } from '@lucide/svelte';
	import type { Attention } from '#lib/server/attention.ts';

	let { attention }: { attention: Promise<Attention | null> } = $props();

	// Three rows on a phone keep the key numbers near the fold.
	let width = $state(1024);
	const SHOW = $derived(width < 768 ? 3 : 5);
	const look = {
		critical: {
			icon: CircleX,
			icls: 'text-danger-600',
			edge: 'border-l-danger-600',
			tag: 'bg-danger-50 text-danger-700',
			word: 'Critical'
		},
		warning: {
			icon: TriangleAlert,
			icls: 'text-warning-700',
			edge: 'border-l-warning-500',
			tag: 'bg-warning-50 text-warning-700',
			word: 'Warning'
		}
	};
	const time = (ms: number) =>
		new Date(ms).toLocaleTimeString('en-GB', {
			timeZone: 'UTC',
			hour: '2-digit',
			minute: '2-digit'
		});

	// The last answer stays while the next one loads: no "Checking…" flash every 30 s,
	// and an open "Show more" stays open. Undefined until the first answer.
	let a = $state<Attention | null>();
	// Screen readers hear when the count goes up, not on every refresh.
	let said = $state('');
	let seen: number | null = null;
	$effect(() => {
		let live = true;
		attention.then((v) => {
			if (!live) return;
			// A failed refresh keeps the last list; its "Checked" time shows how old it is.
			a = v ?? a ?? null;
			if (!v) return;
			const n = v.issues.length;
			if (seen !== null && n > seen)
				said = `${n} ${n === 1 ? 'issue needs' : 'issues need'} attention`;
			seen = n;
		});
		return () => (live = false);
	});
</script>

<svelte:window bind:innerWidth={width} />

{#snippet row(i: Attention['issues'][number])}
	{@const l = look[i.level]}
	<li>
		<a
			href={i.href}
			class="flex min-h-14 items-center gap-3 border-l-3 py-2.5 pr-4 pl-4 hover:bg-line/50 {l.edge}"
		>
			<l.icon class="size-5 shrink-0 {l.icls}" aria-hidden="true" />
			<span class="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2">
				<span class="block truncate text-sm font-medium sm:shrink-0">{i.title}</span>
				<span class="block truncate text-sm text-muted">{i.detail}</span>
			</span>
			<span class="rounded-xs px-2 py-0.5 text-xs font-medium {l.tag}">
				{l.word}
			</span>
			<span class="hidden text-sm font-medium whitespace-nowrap text-accent-600 lg:inline">
				{i.action}
			</span>
			<ChevronRight class="size-4 shrink-0 text-faint" aria-hidden="true" />
		</a>
	</li>
{/snippet}

<section class="mt-6" aria-labelledby="attention-title">
	{#if a === undefined}
		<h2 id="attention-title" class="text-sm font-medium text-muted">Needs attention</h2>
		<p class="mt-2 card px-4 py-3 text-sm text-muted">Checking…</p>
	{:else}
		<div class="flex items-baseline justify-between gap-3">
			<h2 id="attention-title" class="flex items-center gap-2 text-sm font-medium text-muted">
				Needs attention
				{#if a?.issues.length}
					<span
						class="inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums {a.issues.some(
							(i) => i.level === 'critical'
						)
							? 'bg-danger-600 text-surface'
							: 'border border-warning-200 bg-warning-50 text-warning-700'}"
					>
						{a.issues.length}
					</span>
				{/if}
			</h2>
			{#if a}<p class="text-xs text-muted tabular-nums">Checked {time(a.at)} UTC</p>{/if}
		</div>
		{#if !a}
			<p class="mt-2 flex items-center gap-3 card px-4 py-3 text-sm">
				<TriangleAlert class="size-5 shrink-0 text-warning-700" aria-hidden="true" />
				Could not load the checks. Reload to try again.
			</p>
		{:else if !a.issues.length}
			<p class="mt-2 flex items-center gap-3 card px-4 py-3 text-sm">
				<CircleCheck class="size-5 shrink-0 text-success-600" aria-hidden="true" />
				All clear.
			</p>
		{:else}
			<ul class="mt-2 card-list">
				{#each a.issues.slice(0, SHOW) as i (i.title)}
					{@render row(i)}
				{/each}
			</ul>
			{#if a.issues.length > SHOW}
				<details class="mt-2">
					<summary class="cursor-pointer py-2 text-sm font-medium text-accent-600">
						Show {a.issues.length - SHOW} more
					</summary>
					<ul class="mt-2 card-list">
						{#each a.issues.slice(SHOW) as i (i.title)}
							{@render row(i)}
						{/each}
					</ul>
				</details>
			{/if}
		{/if}
	{/if}
	<p class="sr-only" aria-live="polite">{said}</p>
</section>
