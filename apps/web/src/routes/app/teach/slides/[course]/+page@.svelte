<script lang="ts">
	import { ArrowLeft, Expand, Printer, Timer } from '@lucide/svelte';
	import { topicsOf, type Topic } from './concepts.ts';

	let { data } = $props();
	let deck = $state<HTMLElement>();
	const c = $derived(data.course);
	const exercises = $derived(data.modules.flatMap((m) => m.exercises));
	const minutes = $derived(exercises.reduce((t, e) => t + e.minutes, 0));
	const fmt = (min: number) => (min < 90 ? `${min} min` : `${Math.round(min / 30) / 2} h`);
	const level = { beginner: 1, intermediate: 2, advanced: 3 } as Record<string, number>;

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

	function step(e: KeyboardEvent) {
		if (!deck || !document.fullscreenElement) return;
		const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (dir) deck.scrollBy({ top: dir * deck.clientHeight });
	}
</script>

<svelte:head><title>Slides · {c.title} · KubeLab</title></svelte:head>
<svelte:window onkeydown={step} />

{#snippet foot(n: number)}
	<p class="foot">KubeLab · {c.title}<span>{n} / {data.total}</span></p>
	<div class="progress" style:width="{(n / data.total) * 100}%" aria-hidden="true"></div>
{/snippet}

{#snippet tiles(list: Topic[])}
	{#if list.length}
		<ul class="tiles" aria-label="Topics">
			{#each list as t (t.label)}
				<li><span class="ico"><t.icon aria-hidden="true" /></span>{t.label}</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<div class="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur print:hidden">
	<div class="mx-auto flex max-w-page flex-wrap items-center gap-3 px-4 py-3 md:px-8">
		<a href="/app/teach" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
			<ArrowLeft class="size-4" aria-hidden="true" />Teach
		</a>
		<h1 class="mr-auto font-semibold">Slides: {c.title}</h1>
		<button class="btn-secondary btn-sm" onclick={() => deck?.requestFullscreen()}>
			<Expand class="size-4" aria-hidden="true" />Present
		</button>
		<button class="btn-primary btn-sm" onclick={() => print()}>
			<Printer class="size-4" aria-hidden="true" />Print or save as PDF
		</button>
	</div>
	<p class="mx-auto max-w-page px-4 pb-3 text-xs text-muted md:px-8">
		Present opens full screen: arrow keys and Page Down move between slides, Esc ends. For a PDF,
		choose "Save as PDF" in the print dialog.
	</p>
</div>

<main bind:this={deck} class="deck" tabindex="-1">
	<div class="frame">
		<section class="slide dark" aria-label="Title">
			<p class="kicker">KubeLab{c.track ? ` · ${c.track.toUpperCase()} track` : ''}</p>
			<h2 class="big">{c.title}</h2>
			<p class="sub">{c.summary}</p>
			<dl class="stats">
				<div>
					<dt>Modules</dt>
					<dd>{data.modules.length}</dd>
				</div>
				<div>
					<dt>Exercises</dt>
					<dd>{exercises.length}</dd>
				</div>
				<div>
					<dt>Hands-on time</dt>
					<dd>{fmt(minutes)}</dd>
				</div>
			</dl>
			{@render foot(1)}
		</section>
	</div>
	<div class="frame">
		<section class="slide" aria-label="Course map">
			<p class="kicker">Course map</p>
			<h2>What we cover</h2>
			<ol class="map">
				{#each data.modules as m (m.number)}
					<li>
						<span class="num" aria-hidden="true">{m.number}</span>
						<span>
							<strong>{m.title}</strong><small>
								{m.exercises.length} exercises · {fmt(m.minutes)}
							</small>
						</span>
					</li>
				{/each}
			</ol>
			{@render foot(2)}
		</section>
	</div>
	{#each data.modules as m (m.number)}
		<div class="frame">
			<section class="slide dark" aria-label="Module {m.number}">
				<div class="split">
					<div>
						<p class="kicker">Module {m.number} of {data.modules.length}</p>
						<h2>{m.title}</h2>
						<!-- Trusted repo content, rendered on the server. -->
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						<div class="prose">{@html m.lead}</div>
						<p class="meta">
							<Timer aria-hidden="true" />{m.exercises.length} exercises · {fmt(m.minutes)}
						</p>
					</div>
					<div>
						{#if m.learn}
							<p class="listhead">You will learn how to</p>
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							<div class="prose">{@html m.learn}</div>
						{:else}
							<p class="listhead">Exercises</p>
							<ol class="steps">
								{#each m.exercises.slice(0, 5) as e (e.number)}<li>{e.title}</li>{/each}
							</ol>
						{/if}
					</div>
				</div>
				{@render tiles(
					topicsOf(
						m.exercises.flatMap((e) => e.concepts),
						6
					)
				)}
				{@render foot(m.slide)}
			</section>
		</div>
		{#each m.exercises as e (e.number)}
			{@const [hero, ...rest] = topicsOf(e.concepts, 3)}
			<div class="frame">
				<section class="slide" aria-label="Exercise {e.number}">
					<p class="kicker">Exercise {e.number} · {m.title}</p>
					<div class="task">
						<div>
							<h2>{e.title}</h2>
							{#if e.objectives.length}
								<ul class="objectives">
									{#each e.objectives as o (o)}<li>{o}</li>{/each}
								</ul>
							{/if}
						</div>
						<aside class="facts">
							{#if hero}
								<span class="hero"><hero.icon aria-hidden="true" /></span>
								<p class="topic">{[hero, ...rest].map((t) => t.label).join(' · ')}</p>
							{/if}
							<p class="fact"><Timer aria-hidden="true" />{e.minutes} min</p>
							<p class="fact">
								<span class="level" aria-hidden="true">
									{#each [1, 2, 3] as l (l)}<i class:on={l <= (level[e.difficulty] ?? 1)}
										></i>{/each}
								</span>
								<span class="capitalize">{e.difficulty}</span>
							</p>
						</aside>
					</div>
					{@render foot(e.slide)}
				</section>
			</div>
		{/each}
	{/each}
	<div class="frame">
		<section class="slide dark" aria-label="Your turn">
			<p class="kicker">Your turn</p>
			<h2 class="big">Solve it in your own cluster</h2>
			<p class="sub">Open {data.host}/join and enter the code from your trainer.</p>
			{@render foot(data.total)}
		</section>
	</div>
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
		font-size: 3.2em;
	}
	.sub {
		margin-top: 0.8em;
		max-width: 36em;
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

	.stats {
		display: flex;
		gap: 4em;
		margin-top: 2.5em;
	}
	.stats div {
		display: flex;
		flex-direction: column-reverse;
	}
	.stats dd {
		font-size: 2.4em;
		font-weight: 600;
		line-height: 1;
	}
	.stats dt {
		margin-top: 0.3em;
		font-size: 0.8em;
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

	.split {
		display: grid;
		grid-template-columns: 1.1fr 1fr;
		gap: 5cqw;
		align-items: center;
	}
	.meta,
	.fact {
		display: flex;
		gap: 0.5em;
		align-items: center;
		margin-top: 1.2em;
		font-size: 0.85em;
	}
	:is(.meta, .fact) :global(svg) {
		width: 1.2em;
		height: 1.2em;
	}
	.listhead {
		font-size: 0.85em;
		font-weight: 600;
	}
	.steps {
		margin-top: 0.6em;
		padding-left: 1.4em;
		list-style: decimal;
		font-size: 1.1em;
	}
	.steps li + li {
		margin-top: 0.4em;
	}
	.tiles {
		display: flex;
		flex-wrap: wrap;
		gap: 1.6em;
		margin-top: 2.2em;
		font-size: 0.7em;
	}
	.tiles li {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		align-items: center;
		min-width: 6em;
		font-weight: 600;
	}
	.ico {
		display: grid;
		place-items: center;
		width: 3.6em;
		height: 3.6em;
		border-radius: 0.9em;
		background: rgb(255 255 255 / 0.15);
	}
	.ico :global(svg) {
		width: 55%;
		height: 55%;
	}

	.task {
		display: grid;
		grid-template-columns: 1fr 15em;
		gap: 5cqw;
		align-items: center;
		margin-top: 0.3em;
	}
	.objectives {
		margin-top: 1.2em;
		padding-left: 1.2em;
		list-style: disc;
		font-size: 1.15em;
	}
	.objectives li + li {
		margin-top: 0.5em;
	}
	.facts {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 2em 1.5em;
		border-radius: 1.2em;
		background: var(--color-subtle);
		text-align: center;
	}
	.hero {
		display: grid;
		place-items: center;
		width: 6em;
		height: 6em;
		border-radius: 999px;
		background: var(--color-accent-600);
		color: white;
	}
	.hero :global(svg) {
		width: 50%;
		height: 50%;
	}
	.topic {
		margin-top: 0.8em;
		font-size: 0.9em;
		font-weight: 600;
	}
	.facts .fact {
		margin-top: 0.8em;
		color: var(--color-fg-2);
	}
	.level {
		display: flex;
		gap: 0.2em;
		align-items: flex-end;
	}
	.level i {
		width: 0.35em;
		border-radius: 0.1em;
		background: var(--color-line-strong);
	}
	.level i:nth-child(1) {
		height: 0.5em;
	}
	.level i:nth-child(2) {
		height: 0.8em;
	}
	.level i:nth-child(3) {
		height: 1.1em;
	}
	.level i.on {
		background: var(--color-accent-600);
	}

	.foot {
		position: absolute;
		inset: auto 7cqw 3cqw;
		display: flex;
		justify-content: space-between;
		font-size: 0.6em;
		color: var(--color-muted);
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

	/* Present: one slide fills the screen, scrolling snaps from slide to slide. */
	.deck:fullscreen {
		overflow-y: auto;
		scroll-snap-type: y mandatory;
		padding: 0;
		background: black;
	}
	.deck:fullscreen .frame {
		display: grid;
		align-items: center;
		width: min(100vw, 100vh * 16 / 9);
		height: 100vh;
		padding: 0;
		scroll-snap-align: start;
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
