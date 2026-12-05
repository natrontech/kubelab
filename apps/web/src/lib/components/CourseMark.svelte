<script lang="ts">
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import { hue, type CourseColor, type CourseIcon } from '#lib/course-look.ts';
	let {
		icon,
		color,
		size = 'md',
		class: cls = ''
	}: { icon: CourseIcon; color: CourseColor; size?: 'sm' | 'md' | 'lg'; class?: string } = $props();
	const box = { sm: 'size-6 rounded-sm', md: 'size-10 rounded-md', lg: 'size-14 rounded-lg' };
	const glyph = { sm: 'size-4', md: 'size-6', lg: 'size-8' };
</script>

<span
	class="inline-flex shrink-0 items-center justify-center bg-(--hue) text-(--hue-glyph) {box[
		size
	]} {cls}"
	style={hue(color)}
>
	<CourseGlyph {icon} class={glyph[size]} />
</span>
