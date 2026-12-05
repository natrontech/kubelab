<script lang="ts">
	import { Lock, Award, Route } from '@lucide/svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseProgress from '#lib/components/CourseProgress.svelte';
	import { hue, type CourseColor, type CourseIcon } from '#lib/course-look.ts';
	import { duration } from '#lib/format.ts';
	type C = {
		id: string;
		title: string;
		summary: string;
		level: string;
		track: string | null;
		icon: CourseIcon;
		color: CourseColor;
		modules: number;
		total: number;
		completed: number;
		minutes: number;
		nextTitle?: string | null;
	};
	let {
		course: c,
		href,
		locked = false,
		recommended = false
	}: { course: C; href: string; locked?: boolean; recommended?: boolean } = $props();
</script>

<a
	{href}
	class="group relative isolate flex flex-col overflow-hidden card p-5 transition-colors duration-(--duration-fast) hover:border-line-strong"
	style={hue(c.color)}
>
	<CourseGlyph
		icon={c.icon}
		class="absolute -top-8 -right-8 -z-10 size-36 text-(--hue) opacity-[0.07] transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover:-rotate-6"
	/>
	<div class="flex items-start justify-between gap-2">
		<CourseProgress icon={c.icon} color={c.color} done={c.completed} total={c.total} />
		{#if locked}<span class="inline-flex items-center gap-1 text-xs text-muted">
				<Lock class="size-3.5" /> Pro
			</span>{:else if c.total && c.completed >= c.total}<span
				class="inline-flex h-6 items-center gap-1 rounded-full bg-success-50 px-2.5 text-xs font-semibold text-success-600"
			>
				<Award class="size-3.5" /> Completed
			</span>{:else if recommended}<span class="badge">
				<Route class="size-3.5" aria-hidden="true" /> Next in your path
			</span>{/if}
	</div>
	<h3 class="mt-4 font-semibold">{c.title}</h3>
	<p class="mt-1 line-clamp-2 text-sm text-muted">{c.summary}</p>
	<div class="mt-3 flex flex-wrap items-center gap-2 text-xs">
		<span class="badge capitalize">{c.level}</span>
		{#if c.track}<span class="badge">{c.track.toUpperCase()} track</span>{/if}
	</div>
	<div class="mt-auto pt-5">
		{#if !locked && c.nextTitle && c.completed > 0 && c.completed < c.total}<p
				class="mb-2 truncate text-xs text-fg-2"
			>
				<span class="text-muted">Next:</span>
				{c.nextTitle}
			</p>{/if}
		<div class="flex justify-between font-mono text-xs text-muted tabular-nums">
			<span>{c.completed}/{c.total} solved</span>
			<span>{duration(c.minutes)}</span>
		</div>
	</div>
</a>
