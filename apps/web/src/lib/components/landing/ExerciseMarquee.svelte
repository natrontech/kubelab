<!-- Every public exercise as a link, in two rows that drift in opposite directions. Each row
     holds its list twice for a seamless loop. Hover stops a row so a chip can be clicked.
     Decoration for keyboards and screen readers: "See all exercises" below carries the same
     links, and 188 tab stops would be a trap. Search engines still follow them. -->
<script lang="ts">
	import { hue, type CourseColor } from '#lib/course-look.ts';
	import { href } from '#lib/i18n.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';

	type Ex = { id: string; title: string; color: CourseColor };
	let { exercises }: { exercises: Ex[] } = $props();
	// Exercise pages are English only (ADR 0013): German pages link the German course page.
	const to = (id: string) =>
		getLocale() === 'de' ? href(`/courses/${id.split('/')[0]}`) : `/courses/${id}`;
	const rows = $derived([
		exercises.filter((_, i) => i % 2 === 0),
		exercises.filter((_, i) => i % 2 === 1)
	]);
</script>

<div class="marquee space-y-2" lang="en" aria-hidden="true">
	{#each rows as row, r (r)}
		<!-- py-1: room for the chips' ring, which overflow-hidden would cut. -->
		<div class="clip overflow-hidden py-1">
			<div class="row flex w-max gap-3" class:back={r === 1} style:--n={row.length}>
				{#each [0, 1] as copy (copy)}
					<ul class="flex gap-3" class:copy={copy === 1}>
						{#each row as e (e.id)}
							<li>
								<a
									href={to(e.id)}
									tabindex="-1"
									class="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-medium whitespace-nowrap ring-1 ring-line transition-colors hover:bg-accent-50 hover:text-accent-700"
									style={hue(e.color)}
								>
									<span class="size-2 rounded-full bg-(--hue)"></span>{e.title}
								</a>
							</li>
						{/each}
					</ul>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.marquee {
		mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent);
	}
	/* Half the row is one copy of the list, so moving by half loops without a jump. */
	.row {
		animation: drift calc(var(--n) * 4s) linear infinite;
	}
	.row.back {
		animation-direction: reverse;
	}
	.row:hover {
		animation-play-state: paused;
	}
	@keyframes drift {
		to {
			transform: translateX(calc(-50% - 0.375rem));
		}
	}
	/* No drift: the rows scroll by hand instead, once through the list. */
	@media (prefers-reduced-motion: reduce) {
		.row {
			animation: none;
		}
		.clip {
			overflow-x: auto;
			scrollbar-width: none;
		}
		.copy {
			display: none;
		}
	}
</style>
