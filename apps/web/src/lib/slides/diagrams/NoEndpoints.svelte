<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={80} w={220} h={110} label="Service web" tone="hl" />
	<text x={22} y={125} class="d-small d-mono" class:d-danger={step < 1}>
		selector: {step >= 1 ? 'app=frontend' : 'app=web'}
	</text>
	<text x={22} y={147} class="d-small" class:d-danger={step < 1} class:d-ok={step >= 1}>
		{step >= 1 ? 'endpoints: 3 pods' : 'endpoints: none'}
	</text>
	<text x={22} y={169} class="d-small d-mono" class:d-off={step < 2}>targetPort: 8080</text>
	<text x={280} y={140} text-anchor="middle" class="d-small d-danger" class:d-off={step >= 1}>
		no pod matches
	</text>
	{#each [30, 120, 210] as y, i (y)}
		<Pod x={330} {y} />
		<text x={380} y={y + 17} class="d-small d-mono">app=frontend</text>
		<text x={380} y={y + 33} class="d-small" class:d-off={step < 2}>listens on 8080</text>
		<Arrow x1={230} y1={135} x2={328} y2={y + 20} show={step >= 1} />
		<Flow x1={230} y1={135} x2={328} y2={y + 20} delay={0.7 * i} dur={2} show={step >= 1} />
	{/each}
</svg>
