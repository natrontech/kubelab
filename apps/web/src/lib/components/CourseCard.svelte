<script lang="ts">
	import { Check, Lock } from '@lucide/svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import SegmentBar, { modulesLabel } from '#lib/components/SegmentBar.svelte';
	import { hue, type CourseColor, type CourseIcon } from '#lib/course-look.ts';
	import { duration } from '#lib/format.ts';
	import { shortDate } from '#lib/next-step.ts';
	type C = {
		id: string;
		title: string;
		summary: string;
		level: string;
		track: string | null;
		icon: CourseIcon;
		color: CourseColor;
		total: number;
		completed: number;
		minutes: number;
		nextTitle?: string | null;
		opened?: number;
		doneAt?: string | null;
		step?: number | null;
		mods?: { title: string; done: number; total: number }[];
	};
	let {
		course: c,
		href,
		locked = false,
		partly = 0,
		current = false,
		after = null,
		optional = false,
		either = false
	}: {
		course: C;
		href: string;
		locked?: boolean;
		/** Narrowed Free: the modules that open free, the rest needs Pro. 0 otherwise. */
		partly?: number;
		/** The course the Continue card points into. */
		current?: boolean;
		/** The first course this one follows that is not finished yet. */
		after?: string | null;
		/** Nothing solved yet, and this course comes before the one to start with. */
		optional?: boolean;
		/** Another course has the same step: after the same course, in either order. */
		either?: boolean;
	} = $props();
	const done = $derived(c.total > 0 && c.completed >= c.total);
	const started = $derived(!done && c.completed > 0);
	// A bar and a count once something is solved; before that, the course's size.
	const touched = $derived(c.completed > 0);
	// Level and track are facts, not states: neutral, so the blue badges stay rare.
	const tag = 'inline-flex h-6 items-center rounded-full bg-surface px-2.5 font-medium text-fg-2';
</script>

<!-- One state per card in words. Only "In progress" and "Start here" are blue, green only
     for done; the course the Continue card points into gets a 1px ring. The title is the
     link, stretched over the card, so a screen reader names the course and not the card. -->
<div
	class={[
		'relative flex flex-col card p-5 transition-colors duration-(--duration-fast) hover:bg-accent-100/50 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent-600',
		current && !locked && 'ring-1 ring-accent-500 ring-inset'
	]}
	style={hue(c.color)}
>
	<div class="flex items-start justify-between gap-2">
		<CourseMark icon={c.icon} color={c.color} />
		{#if locked}<span class="inline-flex items-center gap-1 text-xs text-muted">
				<Lock class="size-3.5" aria-hidden="true" /> Pro
			</span>{:else if done}<span
				class="inline-flex items-center gap-1 text-xs font-semibold text-success-600"
			>
				<Check class="size-3.5" aria-hidden="true" /> Done{#if c.doneAt}&nbsp;· {shortDate(
						c.doneAt
					)}{/if}
			</span>{:else if started}<span class="badge">In progress</span>{:else if current}<span
				class="badge"
			>
				Start here
			</span>{:else}<span class="text-xs text-muted">
				{c.opened ? 'Opened' : optional ? 'Optional' : 'Not started'}
			</span>{/if}
	</div>
	{#if c.step}<p class="mt-4 font-mono text-2xs text-muted">
			Step {c.step}{either ? ' · either order' : ''}
		</p>{/if}
	<h3 class={['font-semibold', c.step ? 'mt-0.5' : 'mt-4']}>
		<a {href} class="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
			{c.title}
		</a>
	</h3>
	<p class={['mt-1 line-clamp-2 text-sm text-muted', done && 'max-sm:hidden']}>{c.summary}</p>
	<div class={['mt-3 flex flex-wrap items-center gap-2 text-xs', done && 'max-sm:hidden']}>
		<span class="{tag} capitalize">{c.level}</span>
		{#if c.track}<span class={tag}>{c.track.toUpperCase()} track</span>{/if}
		{#if partly && !done}<span class="{tag} gap-1">
				<Lock class="size-3" aria-hidden="true" />
				{partly === 1 ? 'Module 1 free' : `Modules 1 to ${partly} free`}
			</span>{/if}
	</div>
	<div class="mt-auto pt-5">
		{#if locked}<p class="mb-2 text-xs text-fg-2">Opens with Pro</p>
		{:else if partly && !done && !c.nextTitle}<p class="mb-2 text-xs text-fg-2">
				The rest opens with Pro
			</p>
		{:else if !done && after && !started && !current}<p class="mb-2 truncate text-xs text-fg-2">
				<span class="text-muted">After</span>
				{after}
			</p>
		{:else if !done && c.nextTitle}<p class="mb-2 truncate text-xs text-fg-2">
				<span class="text-muted">{started || c.opened ? 'Next:' : 'Starts with:'}</span>
				{c.nextTitle}
			</p>{/if}
		<!-- A bar once there is something on it: empty rows of capsules read as a wireframe. -->
		{#if !done && !locked && touched && c.mods?.length}<SegmentBar
				class="mb-2"
				parts={c.mods}
				label={modulesLabel(c.mods)}
			/>{/if}
		<div class="flex justify-between font-mono text-xs text-muted tabular-nums">
			<span>{touched ? `${c.completed} of ${c.total} solved` : `${c.total} exercises`}</span>
			<span>{duration(c.minutes)}</span>
		</div>
	</div>
</div>
