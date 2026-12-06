<!-- What a workshop includes, each with a small picture of it on top. The pictures are
     decoration (aria-hidden, English like the other mockups); the caption says it. -->
<script lang="ts">
	import { Award, Check, Hand, MapPin, Video } from '@lucide/svelte';
	import { hue, PATHS, type CourseColor } from '#lib/course-look.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { hours }: { hours: number } = $props();
	const courses: [string, CourseColor][] = [
		['Linux basics', 'ink'],
		['Containers', 'teal'],
		['Kubernetes basics', 'indigo'],
		['Kubernetes advanced', 'violet']
	];
	const checks = ['Deployment web exists', '3 replicas are ready', 'Service web has endpoints'];
</script>

{#snippet pic(kind: string)}
	<div
		class="relative grid h-44 place-items-center overflow-hidden rounded-xl bg-surface p-4 ring-1 ring-line"
		aria-hidden="true"
		lang="en"
	>
		{#if kind === 'trainer'}
			<div class="w-full max-w-56">
				<div class="relative grid grid-cols-2 rounded-full bg-subtle p-1 text-xs font-semibold">
					<span
						class="thumb absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-surface shadow-sm"
					></span>
					<span class="relative flex items-center justify-center gap-1.5 py-1.5">
						<Video class="size-3.5" /> Remote
					</span>
					<span class="relative flex items-center justify-center gap-1.5 py-1.5">
						<MapPin class="size-3.5" /> On site
					</span>
				</div>
				<div class="mt-4 flex items-center gap-3">
					<span
						class="grid size-10 place-items-center rounded-full bg-accent-600 text-sm font-semibold text-white"
					>
						NT
					</span>
					<div class="text-sm">
						<p class="font-semibold">Your trainer</p>
						<p class="text-muted">Natron Tech · Bern</p>
					</div>
				</div>
			</div>
		{:else if kind === 'vm'}
			<div>
				<div class="grid grid-cols-6 gap-2">
					{#each Array(12) as _, i (i)}
						<span
							class="vm relative grid size-8 place-items-center rounded-lg bg-subtle"
							style:--d="{i * 0.25}s"
						>
							<svg viewBox="0 0 24 24" class="size-4 fill-none stroke-current stroke-[1.75]">
								<path d={PATHS.cluster} />
							</svg>
							<span class="led absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-surface"
							></span>
						</span>
					{/each}
				</div>
				<p class="mt-3 text-center text-xs font-medium text-muted">
					12 clusters, one per participant
				</p>
			</div>
		{:else if kind === 'board'}
			<ul class="w-full max-w-60 space-y-2 text-sm">
				{#each [['Lea', 'Expose web'], ['Tim', 'Mount a ConfigMap']] as [who, task], i (who)}
					<li class="flex items-center gap-2.5 rounded-lg bg-subtle px-3 py-2" class:ask={i === 0}>
						<Hand class="size-4 shrink-0 text-warning-500" />
						<span class="min-w-0 flex-1 truncate">
							<span class="font-semibold">{who}</span> · {task}
						</span>
						{#if i === 0}<span
								class="done grid size-5 place-items-center rounded-full bg-success-600"
							>
								<Check class="size-3 text-white" />
							</span>{/if}
					</li>
				{/each}
				<li class="px-3 text-xs text-muted">2 in the help queue</li>
			</ul>
		{:else if kind === 'plan'}
			<div class="w-full max-w-60">
				<p class="flex justify-between text-sm">
					<span class="font-semibold">Workshop plan</span><span class="text-muted tabular-nums">
						{hours} h
					</span>
				</p>
				<div class="mt-2 meter"><div class="fill bg-accent-500"></div></div>
				<ul class="mt-4 space-y-1.5 text-xs">
					{#each courses as [name, color] (name)}
						<li class="flex items-center gap-2" style={hue(color)}>
							<span class="size-2 rounded-full bg-(--hue)"></span>{name}
						</li>
					{/each}
				</ul>
			</div>
		{:else if kind === 'stay'}
			<div class="cert w-full max-w-60 rounded-lg border border-line p-4">
				<Award class="size-6 text-accent-600" />
				<p class="mt-2 text-xs font-semibold tracking-wide text-muted uppercase">Certificate</p>
				<p class="font-semibold">Kubernetes basics</p>
				<p class="mt-1 text-xs text-success-600">Completed · 63 of 63 exercises</p>
			</div>
		{:else}
			<ul class="w-full max-w-60 space-y-2 text-sm">
				{#each checks as c, i (c)}
					<li class="flex items-center gap-2.5">
						<span
							class="tick grid size-5 shrink-0 place-items-center rounded-full"
							style:--d="{0.6 + i * 0.7}s"
						>
							<Check class="size-3 text-white" />
						</span>
						{c}
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/snippet}

<ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
	{#each [['trainer', m.workshops_gets_trainer()], ['vm', m.workshops_gets_vm()], ['board', m.workshops_gets_board()], ['plan', m.workshops_gets_plan( { hours } )], ['stay', m.workshops_gets_stay()], ['checks', m.workshops_gets_checks()]] as [kind, text] (kind)}
		<li class="rounded-2xl bg-subtle/60 p-2 pb-5">
			{@render pic(kind)}
			<p class="mt-4 px-3 font-medium text-balance">{text}</p>
		</li>
	{/each}
</ul>

<style>
	/* Remote, then on site, then back. */
	.thumb {
		animation: slide 6s ease-in-out infinite;
	}
	@keyframes slide {
		0%,
		40% {
			transform: none;
		}
		50%,
		90% {
			transform: translateX(100%);
		}
	}
	/* Every cluster boots and turns green, one after the other. */
	.led {
		background: var(--color-line-strong);
		animation: boot 6s var(--d) infinite;
	}
	@keyframes boot {
		0% {
			background: var(--color-line-strong);
		}
		8%,
		100% {
			background: var(--color-success-600);
		}
	}
	/* Lea's question gets resolved, again and again. */
	.done {
		animation: pop 5s ease-out infinite;
	}
	@keyframes pop {
		0%,
		30% {
			transform: scale(0);
		}
		38%,
		100% {
			transform: scale(1);
		}
	}
	.fill {
		width: 35%;
	}
	/* The checks pass in turn. */
	.tick {
		background: var(--color-line);
		animation: pass 5s var(--d) infinite;
	}
	@keyframes pass {
		0% {
			background: var(--color-line);
		}
		6%,
		100% {
			background: var(--color-success-600);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.thumb,
		.led,
		.done,
		.tick {
			animation: none;
		}
		.led,
		.tick {
			background: var(--color-success-600);
		}
	}
</style>
