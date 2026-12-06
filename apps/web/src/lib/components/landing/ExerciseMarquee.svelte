<!-- Every public exercise as a link, in two rows that drift in opposite directions. Each row
     holds its list twice for a seamless loop; the copy is inert, so keyboards and screen
     readers meet every exercise once. Hover stops a row, focus resets it. -->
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

<div class="marquee space-y-3" lang="en">
	{#each rows as row, r (r)}
		<!-- Focus scrolls this clip to the link; leaving resets it for the drift. -->
		<div class="overflow-hidden" onfocusout={(e) => (e.currentTarget.scrollLeft = 0)}>
			<div class="row flex w-max gap-3" class:back={r === 1} style:--n={row.length}>
				{#each [0, 1] as copy (copy)}
					<ul class="flex gap-3" inert={copy === 1} aria-hidden={copy === 1 ? 'true' : undefined}>
						{#each row as e (e.id)}
							<li>
								<a
									href={to(e.id)}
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
	.marquee:focus-within {
		mask-image: none;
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
	/* Back to the start, so the browser can scroll a focused link into view. */
	.row:focus-within {
		animation: none;
	}
	@keyframes drift {
		to {
			transform: translateX(calc(-50% - 0.375rem));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			animation: none;
		}
	}
</style>
