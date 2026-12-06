<script lang="ts">
	// The certificate itself. The public page /c/[id] shows it; the course page shows it
	// scaled down as a preview before the learner finishes. "completed", never "verified".
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import { hue, type CourseColor, type CourseIcon } from '#lib/course-look.ts';
	let {
		name,
		course,
		short = '',
		date = '',
		url = '',
		revoked = false,
		preview = false
	}: {
		name: string;
		course: {
			title: string;
			exercises: number;
			track: string | null;
			icon: CourseIcon;
			color: CourseColor;
		};
		short?: string;
		date?: string;
		url?: string;
		revoked?: boolean;
		preview?: boolean;
	} = $props();
</script>

<article
	class="relative isolate aspect-[1.414] overflow-hidden rounded-xl border border-line bg-surface p-8 [print-color-adjust:exact] md:p-12 {revoked
		? 'opacity-50 grayscale'
		: ''}"
	style={hue(course.color)}
	aria-label={preview ? 'Certificate preview' : 'Certificate'}
>
	<div class="absolute inset-x-0 top-0 h-1.5 bg-(--hue)"></div>
	<CourseGlyph
		icon={course.icon}
		class="absolute -right-[6%] -bottom-[12%] -z-10 w-[42%] text-(--hue) opacity-[0.06]"
	/>
	<div class="flex items-start justify-between">
		<Logo href={null} /><span class="font-mono text-xs text-muted">{short}</span>
	</div>
	<div class="mt-[6%] flex items-center gap-3">
		<CourseMark icon={course.icon} color={course.color} />
		<p class="eyebrow">Certificate of completion</p>
	</div>
	<p class="mt-4 text-3xl font-semibold md:text-4xl">{name}</p>
	<p class="mt-3 text-lg text-fg-2">
		completed <strong class="font-semibold text-fg">
			{course.title}
		</strong>{#if course.exercises}: {course.exercises} hands-on exercises{/if}
	</p>
	{#if course.track}<p class="mt-1 text-sm text-muted">
			Exercises aligned with the {course.track.toUpperCase()} curriculum
		</p>{/if}
	<div
		class="absolute inset-x-8 bottom-8 flex items-end justify-between text-sm text-muted md:inset-x-12 md:bottom-12"
	>
		<span>{date}</span><span class="font-mono text-xs">{url.replace(/^https?:\/\//, '')}</span>
	</div>
	{#if preview}<span
			class="absolute top-1/2 left-1/2 -translate-1/2 -rotate-12 rounded-xl border-4 border-(--hue) px-8 py-2 text-6xl font-extrabold tracking-widest text-(--hue) uppercase opacity-30"
		>
			Preview
		</span>{/if}
</article>
