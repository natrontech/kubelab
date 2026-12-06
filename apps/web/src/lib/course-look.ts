// Each course has its own icon and color, set in course.yaml (docs/design/system.md).
// Pure TS, no Svelte: content.ts lints course.yaml against these lists.

/** Icons drawn for KubeLab (PATHS below). No third-party logos. */
export const ICONS = [
	'terminal',
	'container',
	'helm',
	'cluster',
	'gateway',
	'layers',
	'shield'
] as const;
/** Course hues in layout.css (`--color-course-*`). Blue and green stay with progress and success. */
export const COLORS = ['ink', 'teal', 'indigo', 'violet', 'slate', 'plum'] as const;

export type CourseIcon = (typeof ICONS)[number];
export type CourseColor = (typeof COLORS)[number];

// Drawn for KubeLab on a 24 px grid for a 1.75 stroke. The helm has seven spokes as a
// nod to Kubernetes without copying its logo (CNCF trademark guidelines).
export const PATHS: Record<CourseIcon, string> = {
	terminal: 'M5 8l4 4-4 4M12 16.5h7',
	container:
		'M4.5 6.5h15A1.5 1.5 0 0 1 21 8v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16V8a1.5 1.5 0 0 1 1.5-1.5ZM7 9.5v5M10.33 9.5v5M13.67 9.5v5M17 9.5v5',
	helm: 'M17.5 12a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0ZM12 10V2.75M13.56 10.75l5.67-4.52M13.95 12.45l7.07 1.61M12.87 13.8l3.14 6.53M11.13 13.8l-3.14 6.53M10.05 12.45l-7.07 1.61M10.44 10.75 4.77 6.23',
	cluster:
		'M14.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7.25 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM21.75 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM10.17 7.78l-3.59 6.44M13.83 7.78l3.59 6.44M8.5 17.5h7',
	gateway: 'M4 20v-9a8 8 0 0 1 16 0v9M8 15h8M13 12l3 3-3 3',
	layers: 'M12 3.5 20.5 8 12 12.5 3.5 8ZM3.5 12.25 12 16.75l8.5-4.5M3.5 16.25 12 20.75l8.5-4.5',
	shield: 'M12 3 19.5 6v5.5c0 4.6-3.1 8.4-7.5 9.5-4.4-1.1-7.5-4.9-7.5-9.5V6ZM9 12l2.25 2.25L15.5 10'
};

const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
	list.includes(v as T) ? (v as T) : fallback;

/** A course without a valid look gets the neutral one. Lint reports it. */
export const courseLook = (icon: unknown, color: unknown) => ({
	icon: pick(ICONS, icon, 'layers'),
	color: pick(COLORS, color, 'slate')
});

/** CSS variables for one course: `bg-(--hue)`, `bg-(--hue-soft)`, `text-(--hue-glyph)`. */
export const hue = (c: CourseColor) =>
	`--hue: var(--color-course-${c}); --hue-soft: var(--color-course-${c}-soft); --hue-glyph: var(--color-course-${c}-glyph, var(--color-white))`;
