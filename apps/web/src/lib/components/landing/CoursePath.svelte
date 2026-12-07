<script lang="ts">
	import CourseMark from '#lib/components/CourseMark.svelte';
	import type { CourseColor, CourseIcon } from '#lib/course-look.ts';
	import { duration } from '#lib/format.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Course = {
		id: string;
		title: string;
		summary: string;
		track: string | null;
		icon: CourseIcon;
		color: CourseColor;
		exercises: number;
		minutes: number;
	};
	let { courses }: { courses: Course[] } = $props();
</script>

<!-- Three a row at most: six in one row made 168 px cards that broke "administration" in two. -->
<ol class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
	{#each courses as c, i (c.id)}
		<li>
			<a
				href={href(`/courses/${c.id}`)}
				class="group flex h-full flex-col card p-6 transition-[background-color,translate] hover:-translate-y-1 hover:bg-accent-50"
			>
				<!-- The track badge sits up here: under the meta line it wrapped in narrow cards and lifted that line. -->
				<span class="flex items-center justify-between">
					<CourseMark icon={c.icon} color={c.color} />
					<span class="flex items-center gap-3">
						{#if c.track}<span class="badge">{c.track.toUpperCase()}</span>{/if}
						<span class="text-sm font-semibold text-muted tabular-nums">{i + 1}</span>
					</span>
				</span>
				<!-- Course text stays English (ADR 0013). -->
				<h3 class="mt-4 text-lg font-semibold group-hover:text-accent-600" lang="en">{c.title}</h3>
				<p class="mt-1 text-sm text-fg-2" lang="en">{c.summary}</p>
				<!-- Two lines in every card, so the meta lines of a row stay level. -->
				<p class="mt-auto pt-5 text-sm text-muted">
					<span class="block">{m.courses_count({ exercises: c.exercises })}</span>
					<span class="block">{duration(c.minutes)}</span>
				</p>
			</a>
		</li>
	{/each}
</ol>
