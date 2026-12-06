<!-- The workshop formats as day plans. A block's height is the time it takes, all on one
     scale, so the formats compare at a glance. The text under each plan says the same. -->
<script lang="ts">
	import { hue, type CourseColor } from '#lib/course-look.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Block = [label: string, hours: number];
	type Day = { color: CourseColor; blocks: Block[] };
	const basics: Day = {
		color: 'indigo',
		blocks: [
			['Deployments', 1.5],
			['Services & Ingress', 1.5],
			['Storage', 1],
			['ConfigMaps & Secrets', 1],
			['Troubleshooting', 2]
		]
	};
	const formats: { name: string; time: string; text: string; days: Day[] }[] = [
		{
			name: m.workshops_half(),
			time: m.workshops_half_time(),
			text: m.workshops_half_text(),
			days: [
				{
					color: 'indigo',
					blocks: [
						['Pods', 1.5],
						['Deployments', 1.5],
						['Services', 1]
					]
				}
			]
		},
		{
			name: m.workshops_one(),
			time: m.workshops_one_time(),
			text: m.workshops_one_text(),
			days: [basics]
		},
		{
			name: m.workshops_two(),
			time: m.workshops_two_time(),
			text: m.workshops_two_text(),
			days: [
				basics,
				{
					color: 'violet',
					blocks: [
						['RBAC & Security', 2],
						['Helm', 1],
						['Kustomize', 1],
						['Autoscaling', 1],
						['Cluster debugging', 2]
					]
				}
			]
		}
	];
</script>

<div class="grid gap-5 md:grid-cols-3">
	{#each formats as f (f.name)}
		<div class="flex flex-col card p-6">
			<h3 class="font-semibold">{f.name}</h3>
			<p class="text-sm text-muted">{f.time}</p>
			<div class="mt-5 flex gap-3" aria-hidden="true">
				{#each f.days as d, i (i)}
					<div class="flex-1" style={hue(d.color)}>
						{#if f.days.length > 1}
							<p class="mb-1.5 text-xs font-semibold text-muted">{m.workshops_day({ n: i + 1 })}</p>
						{/if}
						<!-- 7 hours tall side by side, so a half day leaves room. Stacked on phones, it need not. -->
						<div class="day relative flex flex-col gap-1 md:h-[16.75rem]">
							{#each d.blocks as [label, h], b (label)}
								<div
									class="slot flex items-start overflow-hidden rounded-md border-l-[3px] border-(--hue) bg-(--hue-soft) px-2 py-0.5 text-xs leading-tight font-medium"
									style:height="{h * 2.25}rem"
									style:--i={b}
								>
									{label}
								</div>
							{/each}
						</div>
					</div>
				{/each}
			</div>
			<p class="mt-5 text-sm text-fg-2">{f.text}</p>
		</div>
	{/each}
</div>

<style>
	/* Blocks fill in from the top while the plan scrolls into view. */
	@supports (animation-timeline: view()) {
		.slot {
			animation: fill linear both;
			animation-timeline: view();
			animation-range: entry calc(var(--i) * 8%) entry calc(40% + var(--i) * 8%);
		}
	}
	@keyframes fill {
		from {
			opacity: 0;
			transform: translateY(-0.5rem);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.slot {
			animation: none;
		}
	}
</style>
