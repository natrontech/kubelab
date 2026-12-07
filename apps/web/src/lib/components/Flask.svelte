<script lang="ts">
	/**
	 * The KubeLab flask: one solid shape in currentColor. The square bubbles are cut out
	 * with a mask, so they show whatever sits behind. The static mark stays one colour;
	 * only the boot loader sets `liquid`, a yellow fill whose height follows `level`
	 * (0 to 1). `loading` lets the bubbles rise and leave through the neck. With `liquid`
	 * they start at the bottom and end at the surface: above it they read as black squares
	 * flying through the empty glass.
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
	// 0 puts the surface on the base (y 55), 1 on the shoulder (y 25). The mark sits at 0.5.
	const lift = $derived(15 - Math.min(1, Math.max(0, level)) * 30);
</script>

<svg viewBox="0 0 64 64" class="flask {cls}" class:loading aria-hidden="true">
	<defs>
		<clipPath id="{id}-c"><path d={shape} /></clipPath>
		<!-- The liquid's shape, for the bubbles: they end at its surface. -->
		<clipPath id="{id}-l">
			<rect class="liq" y="40" width="64" height="40" style="transform:translateY({lift}px)" />
		</clipPath>
		<mask id="{id}-m" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
			<rect width="64" height="64" fill="#fff" />
			{#if loading && liquid}
				<g clip-path="url(#{id}-l)">
					<rect class="q" style="--dx:4.5px" x="24.5" y="48" width="6" height="6" rx="1.2" />
					<rect class="q q2" style="--dx:-3px" x="33" y="49.5" width="4.5" height="4.5" rx=".9" />
					<rect class="q q3" style="--dx:1px" x="29" y="50.5" width="3.5" height="3.5" rx=".7" />
				</g>
			{:else if loading}
				<rect class="q" style="--dx:4.5px" x="24.5" y="44" width="6" height="6" rx="1.2" />
				<rect class="q q2" style="--dx:-3px" x="33" y="47" width="4.5" height="4.5" rx=".9" />
				<rect class="q q3" style="--dx:1px" x="29" y="49" width="3.5" height="3.5" rx=".7" />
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
				<rect
					class="liq"
					y="40"
					width="64"
					height="40"
					fill="var(--color-pop-yellow)"
					style="transform:translateY({lift}px)"
				/>
			</g>{/if}
	</g>
</svg>

<style>
	.flask {
		overflow: visible;
	}
	.flask * {
		transform-box: fill-box;
		transform-origin: center;
	}
	.liq {
		transition: transform 600ms var(--ease-out);
	}
	.loading .q {
		animation: rise 2.4s cubic-bezier(0.45, 0, 0.85, 0.55) infinite;
	}
	.loading .q2 {
		animation-delay: -0.8s;
	}
	.loading .q3 {
		animation-delay: -1.6s;
	}
	@keyframes rise {
		0% {
			transform: translate(0, 0) scale(0);
		}
		8% {
			transform: translate(0, -1px) scale(1);
		}
		100% {
			transform: translate(var(--dx), -48px) scale(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.loading .q {
			animation: none;
		}
	}
</style>
