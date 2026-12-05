<script lang="ts">
	import { Lock, Award } from '@lucide/svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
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
	let { course: c, href, locked = false }: { course: C; href: string; locked?: boolean } = $props();
	const pct = $derived(c.total ? Math.round((c.completed / c.total) * 100) : 0);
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
		<CourseMark icon={c.icon} color={c.color} />
		{#if locked}<span class="inline-flex items-center gap-1 text-xs text-muted">
				<Lock class="size-3.5" /> Pro
			</span>{:else if pct === 100}<span
				class="inline-flex items-center gap-1 text-xs font-medium text-success-600"
			>
				<Award class="size-3.5" /> Done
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
