<script lang="ts">
	import Point from '#lib/slides/Point.svelte';
	import { ArrowLeft, Expand, Printer, Timer } from '@lucide/svelte';
	import Flask from '#lib/components/Flask.svelte';
	import { decks, type Concept } from '#lib/slides/decks.ts';
	import '#lib/slides/diagram.css';
	import type { PageData } from './$types';

	type Mod = PageData['modules'][number];
	type Slide =
		| { kind: 'title' | 'map' | 'end' }
		| { kind: 'module'; m: Mod }
		| { kind: 'concept'; m: Mod; c: Concept }
		| { kind: 'handson'; m: Mod; list: Mod['exercises'] };

	let { data } = $props();
	let deck = $state<HTMLElement>();
	let frames = $state<HTMLElement[]>([]);
	const c = $derived(data.course);
	const fmt = (min: number) => (min < 90 ? `${min} min` : `${Math.round(min / 30) / 2} h`);
	// Four QR cards fit one row and stay large enough to scan from the back of a room.
	const chunks = <T,>(xs: T[], n: number) =>
		Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));

	// Per module: an opener, the theory, then the exercises to do now.
	const slides = $derived<Slide[]>([
		{ kind: 'title' },
		{ kind: 'map' },
		...data.modules.flatMap((m): Slide[] => [
			{ kind: 'module', m },
			...(decks[m.id] ?? []).map((x) => ({ kind: 'concept' as const, m, c: x })),
			...chunks(m.exercises, 4).map((list) => ({ kind: 'handson' as const, m, list }))
		]),
		{ kind: 'end' }
	]);

	// Present mode: Next builds the current diagram step by step, then moves to the next slide.
	// Outside it, every diagram shows complete, also on paper.
	let presenting = $state(false);
	let current = $state(0);
	let step = $state(0);
	const stepsOf = (s: Slide) => (s.kind === 'concept' ? s.c.steps : 0);
	const stepOf = (i: number) => (!presenting || i < current ? 99 : i > current ? 0 : step);

	function go(dir: 1 | -1) {
		if (dir > 0 && step < stepsOf(slides[current])) step++;
		else if (dir > 0 && current < slides.length - 1) [current, step] = [current + 1, 0];
		else if (dir < 0 && step > 0) step--;
		else if (dir < 0 && current > 0) [current, step] = [current - 1, stepsOf(slides[current - 1])];
	}
	const keys: Record<string, 1 | -1> = {
		ArrowRight: 1,
		ArrowDown: 1,
		PageDown: 1,
		' ': 1,
		ArrowLeft: -1,
		ArrowUp: -1,
		PageUp: -1
	};
	function onkey(e: KeyboardEvent) {
		if (!presenting || !(e.key in keys)) return;
		e.preventDefault();
		go(keys[e.key]);
	}
	// Start at the slide in view: after Esc and Present the talk goes on where it was.
	// Focus leaves the Present button, so Enter cannot restart the deck.
	function present() {
		const i = frames.findIndex((f) => f.getBoundingClientRect().bottom > 1);
		[current, step] = [Math.max(i, 0), 0];
		deck?.requestFullscreen().then(() => deck?.focus());
	}
	$effect(() => {
		if (presenting) frames[current]?.scrollIntoView({ block: 'start' });
	});

	// Long slides shrink their text until it fits. Sizes are in container units, so the fit
	// holds on screen, full screen and paper. ponytail: 1.2cqw floor; split the slide if text gets that long.
	async function fit(el: HTMLElement) {
		await document.fonts.ready;
		for (const s of el.querySelectorAll<HTMLElement>('.slide'))
			for (let size = 2; size > 1.2 && s.scrollHeight > s.clientHeight + 1; size -= 0.05)
				s.style.fontSize = `${size - 0.05}cqw`;
	}
	$effect(() => {
		if (deck) fit(deck);
	});
</script>

<svelte:head><title>Slides · {c.title} · KubeLab</title></svelte:head>
<svelte:window
	onkeydown={onkey}
	onclick={(e) => presenting && !(e.target as Element).closest('a') && go(1)}
/>
<svelte:document onfullscreenchange={() => (presenting = document.fullscreenElement === deck)} />

{#snippet foot(n: number)}
	<p class="foot">
		<span class="brand"><Flask class="mark" />KubeLab · {c.title}</span>
		<span>{n} / {slides.length}</span>
	</p>
	<div class="progress" style:width="{(n / slides.length) * 100}%" aria-hidden="true"></div>
{/snippet}

{#snippet joinCard()}
	{#if data.join}
		<div class="join">
			<!-- QR codes are SVG generated on the server from our own URLs. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			<span class="qr" aria-hidden="true">{@html data.join.qr}</span>
			<p>{data.host}/join</p>
			<p class="code">{data.join.code}</p>
		</div>
	{/if}
{/snippet}

<div class="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur print:hidden">
	<div class="mx-auto flex max-w-page flex-wrap items-center gap-3 px-4 py-3 md:px-8">
		<a href="/app/teach" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
			<ArrowLeft class="size-4" aria-hidden="true" />Teach
		</a>
		<h1 class="mr-auto font-semibold">Slides: {c.title}</h1>
		<button class="btn-secondary btn-sm" onclick={present}>
			<Expand class="size-4" aria-hidden="true" />Present
		</button>
		<button class="btn-primary btn-sm" onclick={() => print()}>
			<Printer class="size-4" aria-hidden="true" />Print or save as PDF
		</button>
	</div>
	<p class="mx-auto max-w-page px-4 pb-3 text-xs text-muted md:px-8">
		Present opens full screen. Arrow keys, Space or a click build each diagram, then move on. Esc
		ends. For a PDF, choose "Save as PDF" in the print dialog.
	</p>
</div>

<main bind:this={deck} class="deck" tabindex="-1">
	{#each slides as s, i (i)}
		<div class="frame" bind:this={frames[i]}>
			{#if s.kind === 'title'}
				<section class="slide dark" aria-label="Title">
					<div class="split">
						<div>
							<p class="logo"><Flask class="mark" />KubeLab</p>
							{#if c.track}<p class="kicker">{c.track.toUpperCase()} track</p>{/if}
							<h2 class="big">{c.title}</h2>
							<p class="sub">{c.summary}</p>
						</div>
						{@render joinCard()}
					</div>
					{@render foot(i + 1)}
				</section>
			{:else if s.kind === 'map'}
				<section class="slide" aria-label="Course map">
					<p class="kicker">Course map</p>
					<h2>What we cover</h2>
					<ol class="map">
						{#each data.modules as m (m.id)}
							<li>
								<span class="num" aria-hidden="true">{m.number}</span>
								<span>
									<strong>{m.title}</strong>
									<small>{m.exercises.length} exercises · {fmt(m.minutes)}</small>
								</span>
							</li>
						{/each}
					</ol>
					{@render foot(i + 1)}
				</section>
			{:else if s.kind === 'module'}
				<section class="slide dark" aria-label="Module {s.m.number}">
					<span class="bignum" data-n={s.m.number} aria-hidden="true"></span>
					<div class="split">
						<div>
							<p class="kicker">Module {s.m.number} of {data.modules.length}</p>
							<h2>{s.m.title}</h2>
							<!-- Trusted repo content, rendered on the server. -->
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							<div class="prose">{@html s.m.lead}</div>
						</div>
						{#if s.m.learn}
							<div>
								<p class="listhead">You will learn how to</p>
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								<div class="prose">{@html s.m.learn}</div>
							</div>
						{/if}
					</div>
					{@render foot(i + 1)}
				</section>
			{:else if s.kind === 'concept'}
				{@const Diagram = s.c.diagram}
				<section class="slide" data-kind="concept" aria-label={s.c.title}>
					<p class="kicker">Module {s.m.number} · {s.m.title}</p>
					<div class="concept">
						<div>
							<h2>{s.c.title}</h2>
							<ul class="points">
								{#each s.c.points as p (p)}<li><Point text={p} /></li>{/each}
							</ul>
						</div>
						<figure role="img" aria-label={s.c.alt}><Diagram step={stepOf(i)} /></figure>
					</div>
					{@render foot(i + 1)}
				</section>
			{:else if s.kind === 'handson'}
				<section class="slide hands" aria-label="Hands-on: {s.m.title}">
					<p class="kicker">Hands-on · Module {s.m.number}</p>
					<h2>Your turn</h2>
					<p class="hint">Scan a code to open the exercise in your own lab.</p>
					<ul class="cards">
						{#each s.list as e (e.id)}
							<li>
								<a href={e.href}>
									<!-- eslint-disable-next-line svelte/no-at-html-tags -->
									<span class="qr" aria-hidden="true">{@html e.qr}</span>
									<strong>{e.title}</strong>
									<small><Timer aria-hidden="true" />{e.minutes} min</small>
								</a>
							</li>
						{/each}
					</ul>
					{@render foot(i + 1)}
				</section>
			{:else}
				<section class="slide dark" aria-label="End">
					<div class="split">
						<div>
							<p class="logo"><Flask class="mark" />KubeLab</p>
							<h2 class="big">{data.join ? 'Join the workshop' : 'Keep practicing'}</h2>
							<p class="sub">
								{data.join
									? 'Scan the code or open the address and enter the code.'
									: `Every exercise runs in a cluster of your own at ${data.host}.`}
							</p>
						</div>
						{@render joinCard()}
					</div>
					{@render foot(i + 1)}
				</section>
			{/if}
		</div>
	{/each}
</main>

<style>
	/* Sizes in container units: the same slide on screen, full screen and paper. */
	.deck {
		padding: 1.5rem 1rem 4rem;
		outline: none;
	}
	/* The frame is the query container: container units on the slide itself would use the viewport. */
	.frame {
		container-type: inline-size;
		width: min(100%, 64rem);
		margin: 0 auto;
		padding: 0.75rem 0;
	}
	.slide {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: safe center;
		width: 100%;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		padding: 5cqw 7cqw 8cqw;
		border: 1px solid var(--color-line);
		border-radius: 1rem;
		background: var(--color-surface);
		color: var(--color-fg);
		font-size: 2cqw;
		line-height: 1.4;
		print-color-adjust: exact;
	}
	.slide.dark {
		border-color: transparent;
		background: var(--color-accent-600);
		color: white;
	}
	.kicker {
		font-size: 0.75em;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: var(--color-accent-600);
	}
	/* Solid white on the accent colour: muted tints fail the contrast check. */
	.dark :is(.kicker, .foot),
	.dark :global(.prose *) {
		color: white;
	}
	.dark :global(.prose li::marker) {
		color: white;
	}
	h2 {
		margin-top: 0.3em;
		font-size: 2.2em;
		font-weight: 600;
		line-height: 1.1;
		text-wrap: balance;
	}
	h2.big {
		font-size: 3em;
	}
	.sub {
		margin-top: 0.8em;
		max-width: 30em;
		font-size: 1.1em;
	}
	.slide :global(.prose) {
		max-width: none;
		margin-top: 0.8em;
		font-size: 1.1em;
		line-height: inherit;
		color: inherit;
	}
	.slide :global(.prose :is(p, ul, ol)) {
		margin: 0;
	}
	.slide :global(.prose li) {
		margin: 0.4em 0;
	}
	/* Typography adds backticks around inline code; the code style is enough. */
	.slide :global(.prose code::before),
	.slide :global(.prose code::after) {
		content: none;
	}

	.logo {
		display: flex;
		gap: 0.3em;
		align-items: center;
		margin-bottom: 1.2em;
		font-family: var(--font-display);
		font-size: 1.4em;
		font-weight: 800;
		letter-spacing: -0.01em;
	}
	.logo :global(.mark) {
		width: 1.6em;
		height: 1.6em;
	}
	.split {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 5cqw;
		align-items: center;
	}
	.join {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 15em;
		padding: 1.2em;
		border-radius: 1em;
		background: white;
		color: var(--color-fg);
		text-align: center;
		font-size: 0.85em;
	}
	.join .code {
		margin-top: 0.2em;
		font-family: var(--font-mono);
		font-size: 1.6em;
		font-weight: 600;
		letter-spacing: 0.08em;
	}
	.qr {
		display: block;
		width: 100%;
	}
	.qr :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}

	.map {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1.2em 1.5em;
		margin-top: 1.5em;
		font-size: 0.8em;
	}
	.map li {
		display: flex;
		gap: 0.7em;
		align-items: flex-start;
	}
	.map .num {
		display: grid;
		flex: none;
		place-items: center;
		width: 2em;
		height: 2em;
		border-radius: 999px;
		background: var(--color-accent-600);
		color: white;
		font-weight: 600;
	}
	.map strong {
		display: block;
		line-height: 1.2;
	}
	.map small {
		display: block;
		margin-top: 0.2em;
		font-size: 0.85em;
		color: var(--color-muted);
	}

	/* A large module number behind the opener: decoration, so it lives in CSS content, not in the text. */
	.bignum {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}
	.bignum::after {
		content: attr(data-n);
		position: absolute;
		right: 4cqw;
		bottom: -6cqw;
		font-family: var(--font-display);
		font-size: 30cqw;
		font-weight: 800;
		line-height: 1;
		color: rgb(255 255 255 / 0.1);
	}
	.listhead {
		font-size: 0.85em;
		font-weight: 600;
	}

	.concept {
		display: grid;
		grid-template-columns: 1fr 1.25fr;
		gap: 4cqw;
		align-items: center;
	}
	.concept h2 {
		font-size: 1.9em;
	}
	.points {
		margin-top: 1em;
		padding-left: 1.1em;
		list-style: disc;
		font-size: 1.05em;
	}
	.points li + li {
		margin-top: 0.6em;
	}
	.points li::marker {
		color: var(--color-accent-600);
	}

	.slide.hands {
		background: var(--color-subtle);
	}
	.hint {
		margin-top: 0.4em;
		color: var(--color-fg-2);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1.5em;
		margin-top: 1.6em;
	}
	.cards a {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 1em;
		border: 1px solid var(--color-line);
		border-radius: 1em;
		background: var(--color-surface);
		font-size: 0.85em;
		line-height: 1.25;
	}
	.cards strong {
		margin-top: 0.7em;
	}
	.cards small {
		display: flex;
		gap: 0.3em;
		align-items: center;
		margin-top: auto;
		padding-top: 0.5em;
		color: var(--color-fg-2);
	}
	.cards small :global(svg) {
		width: 1.1em;
		height: 1.1em;
	}

	.foot {
		position: absolute;
		inset: auto 7cqw 3cqw;
		display: flex;
		justify-content: space-between;
		font-size: 0.6em;
		color: var(--color-muted);
	}
	.brand {
		display: flex;
		gap: 0.4em;
		align-items: center;
	}
	.brand :global(.mark) {
		width: 1.5em;
		height: 1.5em;
		color: var(--color-accent-600);
	}
	.dark .brand :global(.mark) {
		color: white;
	}
	.progress {
		position: absolute;
		bottom: 0;
		left: 0;
		height: 0.6cqw;
		background: var(--color-accent-500);
	}
	.dark .progress {
		background: white;
	}

	/* Present: one slide fills the screen. The keys and clicks move, the deck never scrolls by itself. */
	.deck:fullscreen {
		overflow: hidden;
		padding: 0;
		background: black;
		cursor: pointer;
	}
	.deck:fullscreen .frame {
		display: grid;
		align-items: center;
		width: min(100vw, 100vh * 16 / 9);
		height: 100vh;
		padding: 0;
	}
	.deck:fullscreen .slide {
		border: 0;
		border-radius: 0;
	}

	@media print {
		@page {
			size: 254mm 142.875mm;
			margin: 0;
		}
		.deck,
		.frame {
			padding: 0;
		}
		.frame {
			width: 254mm;
		}
		/* Between slides only: a break after the last one adds a blank page. */
		.frame + .frame {
			break-before: page;
		}
		.slide {
			border: 0;
			border-radius: 0;
		}
	}
</style>
