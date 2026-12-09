<script lang="ts">
	import { onMount } from 'svelte';
	import { ArrowLeft, ArrowRight, Play } from '@lucide/svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import { Env } from '#lib/env.svelte.ts';
	import { decks } from '#lib/slides/decks.ts';
	import Point from '#lib/slides/Point.svelte';
	import '#lib/slides/diagram.css';

	let { data } = $props();

	// One concept per screen. Continue builds the diagram first, then moves to the next card.
	const deck = $derived(decks[data.module.id]);
	let i = $state(0);
	let step = $state(0);
	const c = $derived(deck[i]);
	const Diagram = $derived(c.diagram);
	const built = $derived(step >= c.steps);
	const last = $derived(i === deck.length - 1);
	function next() {
		if (!built) step++;
		else if (!last) [i, step] = [i + 1, 0];
	}
	function back() {
		if (step > 0) step--;
		else if (i > 0) [i, step] = [i - 1, deck[i - 1].steps];
	}

	// Reading starts no lab. One left running from the last chapter still counts: say so.
	const env = new Env();
	const labOn = $derived(env.status !== null && env.state !== 'none');
	onMount(() => {
		env.refresh();
		return () => env.dispose();
	});
	const exercises = $derived(`/app/learn/${data.next}`);
	// The lab opened this tab and still waits in its own: close this one. Where the browser
	// refuses, the link just opens the exercise.
	const leave = () => {
		if (data.fromLab) window.close();
	};
</script>

<svelte:head><title>{data.module.title} · Concepts · KubeLab</title></svelte:head>
<svelte:window
	onkeydown={(e) => {
		if (e.key === 'ArrowRight') next();
		if (e.key === 'ArrowLeft') back();
	}}
/>

<div class="flex h-dvh flex-col bg-canvas">
	<header
		class="flex h-playerbar shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:gap-3"
	>
		<a
			href="/app/courses/{data.course.id}"
			class="flex items-center gap-1 rounded-md p-1 text-fg-2 hover:bg-subtle"
			aria-label="Back to {data.course.title}"
		>
			<ArrowLeft class="size-4" />
		</a>
		<nav class="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
			<CourseMark icon={data.course.icon} color={data.course.color} size="sm" />
			<span class="truncate text-muted max-md:sr-only">{data.course.title}</span>
			<span class="text-faint max-md:hidden" aria-hidden="true">/</span>
			<span class="truncate font-medium">{data.module.title}</span>
		</nav>
		<div class="ml-auto flex items-center gap-2 text-sm">
			{#if env.status}
				<span
					class="inline-flex h-7 items-center gap-2 rounded-full border border-line bg-canvas px-2.5 font-mono text-xs whitespace-nowrap text-fg-2 max-sm:hidden"
				>
					<span
						class="size-2 rounded-full {labOn ? 'bg-success-600' : 'bg-faint'}"
						aria-hidden="true"
					></span>
					{labOn ? 'Lab running' : 'Lab off'}
				</span>
			{/if}
			<a class="btn-ghost btn-sm" href={exercises} onclick={leave}>
				{#if data.fromLab}Back to the exercise{:else}
					<span>Skip<span class="max-sm:hidden">&nbsp;to the exercises</span></span>
				{/if}
			</a>
		</div>
	</header>

	<main class="min-h-0 flex-1 overflow-y-auto">
		<div class="mx-auto flex min-h-full w-full max-w-5xl flex-col px-6 py-6 lg:px-10 lg:py-8">
			<div class="flex gap-1.5" role="img" aria-label="Concept {i + 1} of {deck.length}">
				{#each deck as d, k (d.title)}
					<span
						class="h-1 flex-1 rounded-full transition-colors duration-(--duration-slow) {k <= i
							? 'bg-accent-500'
							: 'bg-subtle'}"
					></span>
				{/each}
			</div>

			<div
				class="grid flex-1 content-center items-center gap-6 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12"
			>
				<div aria-live="polite">
					<p class="eyebrow">Concept {i + 1} of {deck.length}</p>
					<h1 class="mt-2 text-2xl font-semibold text-balance sm:text-3xl">{c.title}</h1>
					<ul class="mt-5 space-y-3 text-fg-2 sm:text-lg">
						{#each c.points as p (p)}
							<li class="flex gap-3">
								<span
									class="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-accent-500"
									aria-hidden="true"
								></span>
								<span><Point text={p} /></span>
							</li>
						{/each}
					</ul>
				</div>
				<figure role="img" aria-label={c.alt} class="max-lg:order-first">
					<Diagram {step} />
				</figure>
			</div>
		</div>
	</main>

	<footer
		class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-surface px-6 py-3"
	>
		<p class="text-sm text-muted {labOn ? '' : 'max-sm:hidden'}">
			{#if !data.fromLab}
				{data.exercises}
				{data.exercises === 1 ? 'exercise follows' : 'exercises follow'}.
			{/if}
			{#if labOn}
				Your lab still runs and counts time.
				<button class="font-medium text-accent-600 underline" onclick={() => env.stop()}>
					Stop it
				</button>
			{:else if env.status}
				Reading uses no lab time.
			{/if}
		</p>
		<div class="ml-auto flex gap-2 max-sm:w-full">
			{#if i > 0 || step > 0}<button class="btn-ghost" onclick={back}>Back</button>{/if}
			{#if last && built}
				<a class="btn-primary max-sm:flex-1" href={exercises} onclick={leave}>
					<Play class="size-4" />
					{data.fromLab
						? 'Back to the exercise'
						: data.started
							? 'Back to the exercises'
							: 'Start the first exercise'}
				</a>
			{:else}
				<button class="btn-primary max-sm:flex-1" onclick={next}>
					Continue <ArrowRight class="size-4" />
				</button>
			{/if}
		</div>
	</footer>
</div>
