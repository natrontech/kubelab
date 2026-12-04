<script lang="ts">
	import { Lock, Award } from '@lucide/svelte';
	import { duration } from '#lib/format.ts';
	type C = {
		id: string;
		title: string;
		summary: string;
		level: string;
		track: string | null;
		modules: number;
		total: number;
		completed: number;
		minutes: number;
	};
	let { course: c, href, locked = false }: { course: C; href: string; locked?: boolean } = $props();
	const pct = $derived(c.total ? Math.round((c.completed / c.total) * 100) : 0);
</script>

<a
	{href}
	class="group flex flex-col card p-5 transition-colors duration-(--duration-fast) hover:border-line-strong"
>
	<div class="flex items-center gap-2 text-xs">
		<span class="badge capitalize">{c.level}</span>
		{#if c.track}<span class="badge text-accent-700">{c.track.toUpperCase()} track</span>{/if}
		{#if locked}<span class="ml-auto inline-flex items-center gap-1 text-muted">
				<Lock class="size-3.5" /> Pro
			</span>{/if}
		{#if pct === 100}<span
				class="ml-auto inline-flex items-center gap-1 font-medium text-success-600"
			>
				<Award class="size-3.5" /> Done
			</span>{/if}
	</div>
	<h3 class="mt-3 font-semibold tracking-tight">{c.title}</h3>
	<p class="mt-1 line-clamp-2 text-sm text-muted">{c.summary}</p>
	<div class="mt-auto pt-5">
		<div class="flex justify-between font-mono text-xs text-muted tabular-nums">
			<span>{c.completed}/{c.total} done</span>
			<span>{duration(c.minutes)}</span>
		</div>
		<div
			class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle"
			role="progressbar"
			aria-valuenow={pct}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-label="{c.title} progress"
		>
			<div class="h-full rounded-full bg-accent-500 transition-[width]" style="width: {pct}%"></div>
		</div>
	</div>
</a>
