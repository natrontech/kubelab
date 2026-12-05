<script lang="ts">
	import { PATHS, type CourseIcon } from '#lib/course-look.ts';
	let { icon, class: cls = '' }: { icon: CourseIcon; class?: string } = $props();
</script>

<!-- Decorative: the course title always sits next to it. -->
<svg
	class={cls}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={PATHS[icon]} />
</svg>
