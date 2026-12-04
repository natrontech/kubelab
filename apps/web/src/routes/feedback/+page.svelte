<script lang="ts">
	import { ExternalLink, MousePointerClick } from '@lucide/svelte';

	let { data } = $props();
	let filter = $state<'all' | 'new' | 'done'>('all');
	const shown = $derived(data.notes.filter((n) => filter === 'all' || n.status === filter));
	const count = (s: string) => data.notes.filter((n) => n.status === s).length;
	const typeClass: Record<string, string> = {
		bug: 'bg-danger-50 text-danger-700',
		design: 'bg-accent-50 text-accent-700',
		copy: 'bg-warning-50 text-warning-700',
		idea: 'bg-success-50 text-success-600'
	};
	const when = (iso: string) =>
		iso ? new Date(iso).toLocaleString('en-CH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
</script>

<svelte:head><title>Feedback · KubeLab demo</title></svelte:head>

<main class="mx-auto max-w-3xl px-4 py-10">
	<p class="text-xs font-medium tracking-wide text-muted uppercase">Demo</p>
	<h1 class="mt-1 text-2xl font-semibold">Feedback notes</h1>
	<p class="mt-2 text-sm text-muted">
		Every note from the Feedback button. Claude marks a note done and links the change.
	</p>

	<div
		class="mt-6 inline-flex rounded-md border border-line bg-subtle p-0.5 text-sm"
		role="tablist"
	>
		{#each [['all', data.notes.length], ['new', count('new')], ['done', count('done')]] as const as [f, n] (f)}
			<button
				role="tab"
				aria-selected={filter === f}
				class="rounded px-3 py-1 capitalize {filter === f ? 'bg-surface shadow-xs' : 'text-muted'}"
				onclick={() => (filter = f)}
			>
				{f} <span class="text-faint">{n}</span>
			</button>
		{/each}
	</div>

	{#if shown.length === 0}
		<div class="mt-6 card p-8 text-center text-sm text-muted">
			{data.notes.length
				? 'Nothing here.'
				: 'No notes yet. Use the Feedback button on any page, optionally pick an element first.'}
		</div>
	{:else}
		<ul class="mt-6 space-y-3">
			{#each shown as n (n.file)}
				<li class="card p-4">
					<div class="flex flex-wrap items-center gap-2 text-xs">
						<span
							class="rounded px-1.5 py-0.5 font-medium capitalize {typeClass[n.type] ??
								'bg-subtle text-muted'}"
						>
							{n.type}
						</span>
						<span
							class="rounded px-1.5 py-0.5 font-medium {n.status === 'done'
								? 'bg-success-50 text-success-600'
								: 'bg-subtle text-fg-2'}"
						>
							{n.status}
						</span>
						<span class="text-muted">{when(n.created)}</span>
						<a class="ml-auto font-mono text-accent-600 hover:underline" href={n.page}>{n.page}</a>
					</div>
					<p class="mt-3 text-sm whitespace-pre-wrap">{n.body}</p>
					{#if n.element_text || n.element}
						<p class="mt-3 flex items-start gap-1.5 text-xs text-muted">
							<MousePointerClick class="mt-px size-3.5 shrink-0" />
							<span class="truncate">{n.element_text || n.element}</span>
						</p>
					{/if}
					{#if n.pr}
						<a
							class="mt-2 inline-flex items-center gap-1 text-xs text-accent-600 hover:underline"
							href={n.pr}
						>
							Change <ExternalLink class="size-3" />
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</main>
