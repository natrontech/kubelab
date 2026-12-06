<script lang="ts">
	import { Check, Circle, CircleCheck, CircleX, Lightbulb, Loader } from '@lucide/svelte';
	import Flask from '#lib/components/Flask.svelte';
	import { m } from '#lib/paraglide/messages.js';

	// One exercise from start to finish. The steps advance on their own while the demo
	// is on screen, until someone picks one. The pictures show the English learner app.
	const steps = [
		[m.landing_tour_start(), m.landing_tour_start_text()],
		[m.landing_tour_solve(), m.landing_tour_solve_text()],
		[m.landing_tour_check(), m.landing_tour_check_text()],
		[m.landing_tour_hint(), m.landing_tour_hint_text()]
	];
	let active = $state(0);
	let auto = $state(true);
	let visible = $state(false);
	let box = $state<HTMLElement>();
	$effect(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) auto = false;
		if (!box) return;
		const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
		io.observe(box);
		return () => io.disconnect();
	});
	const next = () => (active = (active + 1) % steps.length);
	const status = [
		'Booting · 14 s',
		'Running · 58 min left',
		'Running · 57 min left',
		'Running · 55 min left'
	];
</script>

{#snippet task()}
	<div class="task">
		<p class="text-lg font-semibold">Fix the Service web</p>
		<p class="mt-1 text-sm text-fg-2 max-sm:hidden">
			Make the Service <code>web</code> select the pods of the Deployment <code>web</code>.
		</p>
	</div>
{/snippet}

<div bind:this={box} class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
	<ol class="space-y-1.5 lg:col-span-5">
		{#each steps as [title, text], i (i)}
			<li>
				<button
					type="button"
					class="relative w-full overflow-hidden rounded-2xl px-4 py-3.5 text-left transition-colors {active ===
					i
						? 'bg-subtle'
						: 'hover:bg-subtle/60'}"
					aria-current={active === i ? 'step' : undefined}
					onclick={() => ((active = i), (auto = false))}
				>
					<span class="flex items-center gap-3 text-lg font-semibold">
						<span
							class="grid size-7 flex-none place-items-center rounded-full text-sm tabular-nums transition-colors {active ===
							i
								? 'bg-accent-600 text-white'
								: 'bg-subtle text-muted'}"
						>
							{i + 1}
						</span>
						{title}
					</span>
					<span class="mt-1.5 pl-10 text-fg-2 {active === i ? 'block' : 'hidden'}">{text}</span>
					{#if auto && active === i}
						<!-- The bar's end moves to the next step, so bar and picture stay in step. -->
						<span
							class="bar absolute inset-x-4 bottom-0 h-0.5 origin-left rounded-full bg-accent-500"
							style:animation-play-state={visible ? 'running' : 'paused'}
							onanimationend={next}
						></span>
					{/if}
				</button>
			</li>
		{/each}
	</ol>

	<div
		class="overflow-hidden rounded-[20px] bg-term-bg shadow-[0_30px_60px_-24px_rgb(13_14_13/0.45)] max-lg:order-first lg:col-span-7"
		aria-hidden="true"
		lang="en"
	>
		<div class="flex items-center justify-between border-b border-term-line px-5 py-3 text-sm">
			<span class="truncate text-term-fg">
				Services<span class="text-term-muted max-sm:hidden"> · Fix the Service web</span>
			</span>
			<span class="flex flex-none items-center gap-2 text-term-muted">
				<span
					class="size-2 rounded-full {active === 0
						? 'animate-pulse bg-warning-500'
						: 'bg-term-success'}"
				></span>
				{status[active]}
			</span>
		</div>
		<div class="h-[21rem] sm:h-[22rem]">
			{#key active}
				{#if active === 0}
					<div class="grid h-full place-items-center p-6">
						<div class="w-full max-w-xs">
							<Flask loading liquid level={0.6} class="mb-4 size-14 text-term-fg" />
							<p class="text-lg font-semibold text-term-fg">
								Booting your lab <span class="font-normal text-term-muted">14 s</span>
							</p>
							<ol class="mt-5 space-y-2.5 font-mono text-sm text-term-fg">
								{#each ['Claiming a VM', 'Starting Kubernetes', 'Running exercise setup'] as s, i (s)}
									<li class="boot flex items-center gap-3" style:--d="{0.4 + i * 1.6}s">
										<span class="relative size-4">
											<Circle class="pending absolute size-4 text-term-muted" />
											<Loader class="spin absolute size-4 animate-spin text-term-accent" />
											<Check class="done absolute size-4 text-term-success" />
										</span>
										{s}
									</li>
								{/each}
							</ol>
						</div>
					</div>
				{:else if active === 1}
					<pre
						class="h-full overflow-hidden p-5 font-mono text-[13px] leading-[1.75] text-term-fg sm:p-6"><span
							class="line"
							style:--d="0.2s"
							style:--n="27"><span class="text-term-accent">#</span> kubectl get endpoints web</span
						>
<span class="out" style:--d="1.3s"
							><span class="text-term-muted">NAME   ENDPOINTS   AGE</span>
web    <span class="text-term-danger">&lt;none&gt;</span>      2m</span
						>
<span class="line" style:--d="2s" style:--n="32"
							><span class="text-term-accent">#</span> kubectl get pods --show-labels</span
						>
<span class="out" style:--d="3.2s"
							><span class="text-term-muted">NAME                  STATUS    LABELS</span>
web-7c9d8b5f4-x2klm   Running   app=web
web-7c9d8b5f4-q8rtn   Running   app=web</span
						>
<span class="line" style:--d="4s" style:--n="38"
							><span class="text-term-accent">#</span> kubectl set selector svc web app=web</span
						>
<span class="out" style:--d="5.6s">service/web selector updated</span>
<span class="out" style:--d="5.8s"
							><span class="text-term-accent">#</span> <span class="cur"></span></span
						></pre>
				{:else if active === 2}
					<div class="h-full bg-canvas p-5 text-fg sm:p-6">
						{@render task()}
						<p class="mt-4 flex items-center justify-between text-sm font-semibold">
							Checks
							<span class="swap font-normal text-muted">
								<span class="a">1 of 2</span><span class="b">2 of 2</span>
							</span>
						</p>
						<p class="mt-3 flex items-center gap-3 rounded-xl bg-subtle px-3.5 py-3 text-sm">
							<CircleCheck class="size-4 flex-none text-success-600" /> Deployment web has 2 ready replicas
						</p>
						<div class="swap mt-2 text-sm">
							<div class="a rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3">
								<p class="flex items-center gap-3">
									<CircleX class="size-4 flex-none text-danger-600" /> Service web selects the app pods
								</p>
								<p class="mt-1.5 pl-7 font-mono text-xs text-danger-700">
									Service web has no endpoints. Its selector app=frontend matches no pod.
								</p>
							</div>
							<p class="b flex items-center gap-3 rounded-xl bg-success-50 px-3.5 py-3">
								<CircleCheck class="size-4 flex-none text-success-600" /> Service web selects the app
								pods
							</p>
						</div>
						<div class="mt-6 flex items-center justify-between">
							<span class="rounded-full bg-accent-600 px-5 py-2.5 text-sm font-semibold text-white">
								Check
							</span>
							<span
								class="xp rounded-full bg-pop-yellow px-3.5 py-1.5 font-display text-lg font-extrabold"
							>
								+20 XP
							</span>
						</div>
					</div>
				{:else}
					<div class="h-full space-y-2.5 bg-canvas p-5 text-fg sm:p-6">
						<div class="pb-1.5">{@render task()}</div>
						<div
							class="hint rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm"
							style:--d="0.2s"
						>
							<p class="font-medium text-warning-700">Hint 1</p>
							<p class="mt-1 text-fg-2">
								A Service finds its pods by their labels. Compare the selector with the labels.
							</p>
						</div>
						<div
							class="hint rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm"
							style:--d="2.2s"
						>
							<p class="font-medium text-warning-700">Hint 2</p>
							<p class="mt-1 text-fg-2">
								<code class="rounded-xs bg-surface/70 px-1 font-mono text-xs">
									kubectl get pods --show-labels
								</code>
								lists them next to each other.
							</p>
						</div>
						<p class="hint flex items-center gap-2 px-1 pt-1 text-sm text-muted" style:--d="3.4s">
							<Lightbulb class="size-4" /> Show hint 3 · Solution
						</p>
					</div>
				{/if}
			{/key}
		</div>
	</div>
</div>

<style>
	.task code {
		border-radius: 4px;
		background: var(--color-accent-50);
		padding: 1px 5px;
		font-family: var(--font-mono);
		font-size: 12px;
	}
	.bar {
		animation: fill 7s linear both;
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
	/* Final states are the plain styles; the animations only lead up to them. */
	.boot :global(.pending),
	.boot :global(.spin) {
		opacity: 0;
	}
	.boot :global(.pending) {
		animation: pending var(--d) step-end both;
	}
	.boot :global(.spin) {
		animation: spin-in 1.6s step-end var(--d) forwards;
	}
	.boot :global(.done) {
		animation: done calc(var(--d) + 1.6s) step-end both;
	}
	@keyframes pending {
		from {
			opacity: 1;
		}
	}
	@keyframes spin-in {
		from {
			opacity: 1;
		}
	}
	@keyframes done {
		from {
			opacity: 0;
		}
	}
	.line {
		display: inline-block;
		overflow: hidden;
		vertical-align: bottom;
		white-space: pre;
		width: calc(var(--n) * 1ch);
		animation: type 0.9s steps(var(--n), end) var(--d) both;
	}
	@keyframes type {
		from {
			width: 0;
		}
	}
	.out,
	.hint {
		animation: show 0.35s ease-out var(--d) both;
	}
	@keyframes show {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	.cur {
		display: inline-block;
		width: 8px;
		height: 16px;
		background: var(--color-term-accent);
		vertical-align: -3px;
		animation: blink 1.1s steps(1) infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
	.swap {
		display: grid;
	}
	.swap > * {
		grid-area: 1 / 1;
	}
	.swap .a {
		opacity: 0;
		animation: away 2.6s step-end both;
	}
	.swap .b {
		animation: arrive 0.4s ease-out 2.6s both;
	}
	@keyframes away {
		from {
			opacity: 1;
		}
	}
	@keyframes arrive {
		from {
			opacity: 0;
		}
	}
	.xp {
		animation: pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) 3s both;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
