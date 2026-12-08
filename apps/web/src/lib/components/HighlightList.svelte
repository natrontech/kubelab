<script lang="ts" module>
	import { BookOpen, Sparkle, Timer } from '@lucide/svelte';

	export const kinds = {
		course: { icon: BookOpen, name: 'Course', open: 'Open the course' },
		exam: { icon: Timer, name: 'Exam', open: 'See the exam' },
		feature: { icon: Sparkle, name: 'Feature', open: 'Read more' }
	};
</script>

<script lang="ts">
	import type { Highlight } from '#lib/server/highlights.ts';

	// fresh: how many from the top are new to this learner; they get a dot.
	let { items, fresh = 0 }: { items: Highlight[]; fresh?: number } = $props();

	const plans = { free: '', pro: 'Pro', team: 'Team' };
	const day = (d: string) =>
		new Date(d).toLocaleDateString('en-US', {
			month: 'long',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	// The list is newest first, so one release's highlights sit next to each other.
	const groups = $derived(
		items.reduce<{ date: string; items: (Highlight & { i: number })[] }[]>((g, h, i) => {
			if (g.at(-1)?.date === h.date) g.at(-1)!.items.push({ ...h, i });
			else g.push({ date: h.date, items: [{ ...h, i }] });
			return g;
		}, [])
	);
</script>

<!-- A timeline: the line runs behind the kind icons, one release per date. -->
<ol class="relative before:absolute before:inset-y-3 before:left-6 before:w-px before:bg-line">
	{#each groups as g (g.date)}
		<li class="pb-2">
			<h3 class="relative py-1.5 pl-13 text-xs font-medium text-muted">
				<time datetime={g.date}>{day(g.date)}</time>
			</h3>
			<ul>
				{#each g.items as h (h.i)}
					{@const k = kinds[h.kind]}
					<li
						class="relative flex animate-fade-up gap-3 rounded-xl px-2 py-2.5 hover:bg-subtle"
						style:animation-delay="{60 + h.i * 45}ms"
					>
						<span
							class="relative grid size-8 flex-none place-items-center rounded-full bg-accent-50 text-accent-700"
							aria-hidden="true"
						>
							<k.icon class="size-4" />
						</span>
						<div class="min-w-0 pt-1">
							<p class="text-sm leading-5 font-semibold text-fg">
								{#if h.i < fresh}<span
										class="mr-1.5 inline-block size-1.5 rounded-full bg-accent-500 align-middle"
										aria-hidden="true"
									></span>{/if}
								<!-- The whole row is the link's target; the name stays the title. -->
								<a href={h.href} class="after:absolute after:inset-0 after:rounded-xl">
									<span class="sr-only">{h.i < fresh ? 'New ' : ''}{k.name}:</span>
									{h.title}
								</a>
								{#if h.plan && plans[h.plan]}<span
										class="ml-1 rounded-full bg-accent-50 px-1.5 py-px align-[1px] text-[11px] font-medium text-accent-700"
									>
										{plans[h.plan]}<span class="sr-only">{' plan'}</span>
									</span>{/if}
							</p>
							<p class="mt-0.5 text-sm leading-5 text-fg-2">{h.body}</p>
						</div>
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ol>
