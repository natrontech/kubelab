<script lang="ts">
	import { Check } from '@lucide/svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import { hue, type CourseColor, type CourseIcon } from '#lib/course-look.ts';
	let {
		icon,
		color,
		done,
		total,
		size = 'md',
		label,
		completedLabel = 'Course completed'
	}: {
		icon: CourseIcon;
		color: CourseColor;
		done: number;
		total: number;
		size?: 'md' | 'lg';
		label?: string;
		completedLabel?: string;
	} = $props();
	// The ring follows the tile: 6px of air around it, a 3px stroke on the outside.
	const S = { md: { box: 52, rx: 12 }, lg: { box: 68, rx: 15 } };
	const s = $derived(S[size]);
	const pct = $derived(total ? Math.round((done / total) * 100) : 0);
	const complete = $derived(total > 0 && done >= total);
	const text = $derived(
		complete ? completedLabel : (label ?? `${done} of ${total} exercises solved`)
	);
</script>

<span
	class="relative grid shrink-0 place-items-center {size === 'md' ? 'size-13' : 'size-17'}"
	style={hue(color)}
	role="img"
	aria-label={text}
>
	<svg class="absolute inset-0 size-full" viewBox="0 0 {s.box} {s.box}" aria-hidden="true">
		<rect
			x="1.5"
			y="1.5"
			width={s.box - 3}
			height={s.box - 3}
			rx={s.rx}
			fill="none"
			stroke-width="3"
			class="stroke-line"
		/>
		{#if pct}<rect
				x="1.5"
				y="1.5"
				width={s.box - 3}
				height={s.box - 3}
				rx={s.rx}
				fill="none"
				stroke-width="3"
				stroke-linecap="round"
				pathLength="100"
				stroke-dasharray="{pct} 100"
				class="stroke-(--hue) transition-[stroke-dasharray] duration-(--duration-slow)"
			/>{/if}
	</svg>
	<CourseMark {icon} {color} {size} />
	{#if complete}<span
			class="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-success-600 text-white ring-2 ring-surface"
		>
			<Check class="size-3" strokeWidth={3} />
		</span>{/if}
</span>
