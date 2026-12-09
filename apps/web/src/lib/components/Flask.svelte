<script lang="ts">
	/**
	 * The KubeLab flask: one solid shape in currentColor. The square bubbles are cut out
	 * with a mask, so they show whatever sits behind. The static mark stays one colour;
	 * only the boot loader sets `liquid`, a yellow fill whose height follows `level`
	 * (0 to 1). `loading` lets bubbles form at the bottom, grow and wobble as they rise.
	 * With `liquid` they are clipped to it and pop at its surface with a ripple and two
	 * drops. Without it they leave through the neck.
	 */
	let {
		loading = false,
		liquid = false,
		bubbles = true,
		level = 0.5,
		class: cls = ''
	}: {
		loading?: boolean;
		liquid?: boolean;
		bubbles?: boolean;
		level?: number;
		class?: string;
	} = $props();

	const id = $props.id();
	const shape =
		'M22.5 8 H41.5 V12.5 H38 V25 L51.5 49.5 Q54.5 55 48 55 H16 Q9.5 55 12.5 49.5 L26 25 V12.5 H22.5 Z';
	// The liquid's top is a low wave, 16 wide; it drifts one wavelength per loop.
	const surface = `M-16 40 q4 -1.2 8 0${' t8 0'.repeat(11)} V80 H-16 Z`;
	// 0 puts the surface on the base (y 55), 1 on the shoulder (y 25). The mark sits at 0.5.
	const lvl = $derived(Math.min(1, Math.max(0, level)));
	const lift = $derived(15 - lvl * 30);
	// Bubbles form at y 52.5 and rise to just under the surface, or out of the neck.
	const rise = $derived(liquid ? Math.max(2, lvl * 30 - 3) : 47);
	// Shallow liquid gets smaller bubbles, so they don't fill its depth.
	const grow = $derived(Math.min(1, 0.35 + rise / 16));
	// Every moving part is drawn around 0,0 and placed by its parent: it scales around its own
	// middle in every browser. Firefox gets `transform-box: fill-box` wrong inside a mask.
	// Size, period, phase and wobble differ per bubble, so the pattern never repeats as a
	// loop. The phase is also the still frame for reduced motion: big bubbles high, small
	// ones low, none popping.
	const fizz = [
		{ x: 28, s: 5, t: 2.9, o: 2.03, w: 0.8 },
		{ x: 35, s: 4, t: 3.7, o: 1.48, w: 1 },
		{ x: 31.5, s: 3, t: 4.6, o: 0.83, w: 1.15 }
	];
</script>

<svg viewBox="0 0 64 64" class="flask {cls}" class:loading aria-hidden="true">
	<defs>
		<clipPath id="{id}-c"><path d={shape} /></clipPath>
		<!-- The liquid's shape, for the bubbles: they end at its surface. -->
		<clipPath id="{id}-l">
			<path class="liq" d={surface} style="transform:translateY({lift}px)" />
		</clipPath>
		<mask id="{id}-m" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
			<rect width="64" height="64" fill="#fff" />
			{#if loading}
				<g class="fizz" style="--flask-rise:{rise}px;--flask-grow:{grow}">
					<g clip-path={liquid ? `url(#${id}-l)` : undefined}>
						{#each fizz as b, i (i)}
							<g transform="translate({b.x} 52.5)">
								<g class="b" style="--t:{b.t}s;--o:-{b.o}s">
									<rect
										class="w"
										style="--w:{b.w}s"
										x={-b.s / 2}
										y={-b.s / 2}
										width={b.s}
										height={b.s}
										rx={b.s * 0.2}
									/>
								</g>
							</g>
						{/each}
					</g>
					{#if liquid}
						<!-- The pops ride on the surface: a flat ripple and two uneven drops. -->
						<g class="lvl" style="transform:translateY({lift}px)">
							{#each fizz as b, i (i)}
								<g transform="translate({b.x} 40)" style="--t:{b.t}s;--o:-{b.o}s">
									<rect
										class="ring"
										x={-b.s * 0.55}
										y={-b.s * 0.2}
										width={b.s * 1.1}
										height={b.s * 0.4}
										rx=".8"
										fill="none"
										stroke="#000"
										vector-effect="non-scaling-stroke"
									/>
									<rect
										class="drop"
										style="--sx:{-b.s * 0.9}px;--sy:{-b.s * 1.6}px"
										x="-.7"
										y="-.7"
										width="1.4"
										height="1.4"
									/>
									<rect
										class="drop"
										style="--sx:{b.s * 0.6}px;--sy:{-b.s * 1.2}px"
										x="-.5"
										y="-.5"
										width="1"
										height="1"
									/>
								</g>
							{/each}
						</g>
					{/if}
				</g>
			{:else if bubbles}
				<rect x="24.5" y="44" width="6" height="6" rx="1.2" />
				<rect x="33.5" y="31" width="4" height="4" rx=".8" />
			{/if}
		</mask>
	</defs>
	<g mask="url(#{id}-m)">
		<path
			d={shape}
			fill="currentColor"
			stroke="currentColor"
			stroke-width="3"
			stroke-linejoin="round"
		/>
		{#if liquid}<g clip-path="url(#{id}-c)">
				<path
					class="liq"
					d={surface}
					fill="var(--color-pop-yellow)"
					style="transform:translateY({lift}px)"
				/>
			</g>{/if}
	</g>
</svg>

<style>
	/* Registered, so the rise and size ease along with the surface when the level changes.
	   @property is global, so the names must be the flask's own. */
	@property --flask-rise {
		syntax: '<length>';
		inherits: true;
		initial-value: 0px;
	}
	@property --flask-grow {
		syntax: '<number>';
		inherits: true;
		initial-value: 1;
	}
	.flask {
		overflow: visible;
	}
	.liq,
	.lvl {
		transition: transform 600ms var(--ease-out);
	}
	.fizz {
		transition:
			--flask-rise 600ms var(--ease-out),
			--flask-grow 600ms var(--ease-out);
	}
	.loading .liq {
		animation: wave 2.6s linear infinite;
	}
	.b,
	.ring,
	.drop {
		animation: var(--t) linear var(--o) infinite;
	}
	.b {
		animation-name: rise;
	}
	.ring {
		animation-name: ring;
	}
	.drop {
		animation-name: drop;
	}
	.w {
		animation: wobble var(--w) ease-in-out var(--o) infinite alternate;
	}
	@keyframes wave {
		to {
			translate: 16px 0;
		}
	}
	/* Forms at the bottom, lets go, speeds up and grows, then pops at the top. In a mask,
	   opacity shows as a muddy half-cut, so every part ends with a scale instead. */
	@keyframes rise {
		0% {
			translate: 0 0;
			scale: 0;
		}
		14% {
			translate: 0 0;
			scale: calc(var(--flask-grow) * 0.5);
			animation-timing-function: cubic-bezier(0.45, 0, 0.8, 0.8);
		}
		86% {
			translate: 0 calc(var(--flask-rise) * -1);
			scale: var(--flask-grow);
		}
		88% {
			translate: 0 calc(var(--flask-rise) * -1);
			scale: calc(var(--flask-grow) * 1.3) calc(var(--flask-grow) * 0.5);
		}
		89%,
		100% {
			translate: 0 calc(var(--flask-rise) * -1);
			scale: 0;
		}
	}
	@keyframes wobble {
		from {
			translate: -0.9px 0;
		}
		to {
			translate: 0.9px 0;
		}
	}
	/* The ripple spreads and flattens into the surface. */
	@keyframes ring {
		0%,
		88% {
			scale: 0;
		}
		89% {
			scale: calc(var(--flask-grow) * 0.6);
		}
		97%,
		100% {
			scale: calc(var(--flask-grow) * 1.7) 0;
		}
	}
	/* The drops arc up and fall back. */
	@keyframes drop {
		0%,
		88% {
			translate: 0 0;
			scale: 0;
		}
		89%,
		95% {
			scale: 1;
		}
		91% {
			translate: calc(var(--sx) * var(--flask-grow) * 0.6) calc(var(--sy) * var(--flask-grow));
		}
		97%,
		100% {
			translate: calc(var(--sx) * var(--flask-grow)) calc(var(--sy) * var(--flask-grow) * 0.4);
			scale: 0;
		}
	}
	/* Paused at their phase: a still frame with bubbles at different heights. */
	@media (prefers-reduced-motion: reduce) {
		.flask * {
			animation-play-state: paused;
		}
	}
</style>
