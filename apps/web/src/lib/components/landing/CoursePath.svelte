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
	const cols = $derived(`repeat(${courses.length}, minmax(0, 1fr))`);
</script>

<!-- The path: one stop per course, a light runs along it. -->
<div class="relative mb-5 hidden xl:block" aria-hidden="true">
	<div
		class="absolute top-1/2 h-0.5 -translate-y-1/2 overflow-hidden rounded-full bg-line"
		style:inset-inline="{50 / courses.length}%"
	>
		<span
			class="run absolute inset-y-0 w-1/3 bg-linear-to-r from-transparent via-accent-500 to-transparent"
		></span>
	</div>
	<div class="relative grid" style:grid-template-columns={cols}>
		{#each courses as c, i (c.id)}
			<span
				class="mx-auto grid size-9 place-items-center rounded-full bg-accent-600 text-sm font-semibold text-white ring-6 ring-canvas"
			>
				{i + 1}
			</span>
		{/each}
	</div>
</div>
<ol class="grid gap-4 md:grid-cols-2 xl:grid-cols-(--cols)" style:--cols={cols}>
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
						<span class="text-sm font-semibold text-muted tabular-nums xl:hidden">{i + 1}</span>
					</span>
				</span>
				<!-- Course text stays English (ADR 0013). -->
				<h3 class="mt-4 text-lg font-semibold group-hover:text-accent-600" lang="en">{c.title}</h3>
				<p class="mt-1 text-sm text-fg-2" lang="en">{c.summary}</p>
				<!-- Two lines in every card: with six in a row, "n exercises · duration" wrapped in some and lifted them. -->
				<p class="mt-auto pt-5 text-sm text-muted">
					<span class="block">{m.courses_count({ exercises: c.exercises })}</span>
					<span class="block">{duration(c.minutes)}</span>
				</p>
			</a>
		</li>
	{/each}
</ol>

<style>
	.run {
		animation: run 4s ease-in-out infinite;
	}
	@keyframes run {
		from {
			left: -33%;
		}
		to {
			left: 100%;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.run {
			display: none;
		}
	}
</style>
