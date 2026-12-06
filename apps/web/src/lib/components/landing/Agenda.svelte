<!-- The workshop formats as a calendar: pick a format, see its day from 09:00 to 17:00.
     Blocks sit at their clock time, so a half day ends at 13:00 and a full day has lunch. -->
<script lang="ts">
	import { hue, type CourseColor } from '#lib/course-look.ts';
	import { m } from '#lib/paraglide/messages.js';

	/** [topic, start, end] in hours of the day. A topic of null is lunch. */
	type Block = [topic: string | null, start: number, end: number];
	type Day = { color: CourseColor; blocks: Block[] };
	const FIRST = 9;
	const LAST = 17;
	const hours = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);
	const basics: Day = {
		color: 'indigo',
		blocks: [
			['Deployments', 9, 10.5],
			['Services & Ingress', 10.5, 12],
			[null, 12, 13],
			['Storage', 13, 14],
			['ConfigMaps & Secrets', 14, 15],
			[m.workshops_topic_troubleshooting(), 15, 17]
		]
	};
	const formats: { id: string; name: string; time: string; text: string; days: Day[] }[] = [
		{
			id: 'half',
			name: m.workshops_half(),
			time: m.workshops_half_time(),
			text: m.workshops_half_text(),
			days: [
				{
					color: 'teal',
					blocks: [
						['Pods', 9, 10.5],
						['Deployments', 10.5, 12],
						['Services', 12, 13]
					]
				}
			]
		},
		{
			id: 'one',
			name: m.workshops_one(),
			time: m.workshops_one_time(),
			text: m.workshops_one_text(),
			days: [basics]
		},
		{
			id: 'two',
			name: m.workshops_two(),
			time: m.workshops_two_time(),
			text: m.workshops_two_text(),
			days: [
				basics,
				{
					color: 'violet',
					blocks: [
						[m.workshops_topic_security(), 9, 11],
						['Helm', 11, 12],
						[null, 12, 13],
						['Kustomize', 13, 14],
						['Autoscaling', 14, 15],
						[m.workshops_topic_debugging(), 15, 17]
					]
				}
			]
		}
	];
	let active = $state(1);
	const f = $derived(formats[active]);
	const end = $derived(Math.max(...f.days.flatMap((d) => d.blocks.map((b) => b[2]))));
	const clock = (h: number) =>
		`${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
	/** Share of the 09:00 to 17:00 axis, for top and height. */
	const at = (h: number) => `${((h - FIRST) / (LAST - FIRST)) * 100}%`;
	function key(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (!step) return;
		active = (active + step + formats.length) % formats.length;
		document.getElementById(`format-${formats[active].id}`)?.focus();
	}
</script>

<div
	class="inline-flex gap-1 rounded-full bg-subtle p-1"
	role="tablist"
	aria-label={m.workshops_formats()}
	tabindex="-1"
	onkeydown={key}
>
	{#each formats as x, i (x.id)}
		<button
			type="button"
			role="tab"
			id="format-{x.id}"
			aria-selected={active === i}
			aria-controls="format-panel"
			tabindex={active === i ? 0 : -1}
			class="rounded-full px-3.5 py-2 text-sm font-semibold transition-colors sm:px-5 {active === i
				? 'bg-surface text-fg shadow-sm'
				: 'text-muted hover:text-fg'}"
			onclick={() => (active = i)}
		>
			{x.name}
		</button>
	{/each}
</div>

<div
	id="format-panel"
	role="tabpanel"
	aria-labelledby="format-{f.id}"
	class="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
>
	<div class="lg:col-span-4 lg:pt-4">
		<p class="text-3xl font-semibold">{f.time}</p>
		<p class="mt-3 text-lg text-fg-2">{f.text}</p>
		<p class="mt-4 text-sm text-muted">{m.workshops_times_note()}</p>
	</div>
	{#key active}
		<div class="rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line md:p-6 lg:col-span-8">
			{#if f.days.length > 1}
				<div class="mb-3 flex gap-3 pl-14 text-sm font-semibold">
					{#each f.days as _, i (i)}<p class="flex-1">{m.workshops_day({ n: i + 1 })}</p>{/each}
				</div>
			{/if}
			<div class="relative h-[30rem]">
				<!-- The hour lines and their labels. -->
				{#each hours as h (h)}
					<div
						class="absolute inset-x-0 flex -translate-y-1/2 items-center gap-3"
						style:top={at(h)}
						aria-hidden="true"
					>
						<span class="w-11 text-xs text-muted tabular-nums">
							{clock(h)}
						</span>
						<span class="h-px flex-1 bg-line"></span>
					</div>
				{/each}
				<!-- A line sweeps through the day like a calendar's "now". -->
				<div
					class="now pointer-events-none absolute right-0 left-13 z-10"
					style:--end={at(end)}
					aria-hidden="true"
				>
					<span class="block h-0.5 rounded-full bg-danger-600"></span>
					<span class="absolute -top-[3px] -left-1 size-2 rounded-full bg-danger-600"></span>
				</div>
				<div class="absolute inset-y-0 right-0 left-14 flex gap-3">
					{#each f.days as d, i (i)}
						<ol
							class="relative flex-1"
							style={hue(d.color)}
							aria-label={f.days.length > 1 ? m.workshops_day({ n: i + 1 }) : f.name}
						>
							{#each d.blocks as [topic, start, stop], b (b)}
								<li
									class="slot absolute inset-x-0 overflow-hidden rounded-lg px-2.5 py-1.5 text-xs leading-tight sm:text-sm {topic
										? 'topic'
										: 'lunch text-muted'}"
									style:top="calc({at(start)} + 2px)"
									style:height="calc({at(FIRST + stop - start)} - 4px)"
									style:--i={b}
								>
									<p class="font-semibold" class:text-fg={topic}>{topic ?? m.workshops_lunch()}</p>
									<p class="mt-0.5 text-fg-2 tabular-nums">{clock(start)}–{clock(stop)}</p>
								</li>
							{/each}
							{#if end < LAST}
								<li
									class="absolute inset-x-0 grid place-items-center rounded-lg border border-dashed border-line-strong text-sm text-muted"
									style:top="calc({at(end)} + 2px)"
									style:height="calc({at(FIRST + LAST - end)} - 4px)"
								>
									{m.workshops_afternoon()}
								</li>
							{/if}
						</ol>
					{/each}
				</div>
			</div>
		</div>
	{/key}
</div>

<style>
	.topic {
		background: color-mix(in oklab, var(--hue) 16%, var(--color-surface));
	}
	.lunch {
		background: repeating-linear-gradient(-45deg, var(--color-subtle) 0 6px, transparent 6px 12px);
	}
	/* Blocks drop into the day one after the other when a format opens. */
	.slot {
		animation: drop 0.45s var(--ease-out, ease-out) both;
		animation-delay: calc(var(--i) * 70ms);
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-0.5rem);
		}
	}
	.now {
		animation: sweep 9s linear infinite;
	}
	@keyframes sweep {
		0% {
			top: 0;
			opacity: 0;
		}
		5%,
		90% {
			opacity: 1;
		}
		100% {
			top: var(--end);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.slot {
			animation: none;
		}
		.now {
			display: none;
		}
	}
</style>
