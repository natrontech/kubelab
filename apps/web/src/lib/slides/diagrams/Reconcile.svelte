<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={40} w={150} h={80} label="Desired state" tone="card" />
	<text x={22} y={80} class="d-small d-mono">replicas: 3</text>
	<text x={22} y={100} class="d-small">what you declared</text>
	<g transform="translate(200 110)">
		<circle cx="40" cy="40" r="38" class="d-box plane" />
		<path d="M40 14 a26 26 0 1 1 -22 12" class="d-arrow d-spin" fill="none" />
		<text x="40" y="44" text-anchor="middle" class="d-small">Controller</text>
	</g>
	<Box x={300} y={20} w={170} h={260} label="Actual state" />
	<Pod x={320} y={60} label="web-1" />
	<Pod x={400} y={60} label="web-2" />
	<Pod x={360} y={150} label="web-3" tone="new" show={step >= 2} />
	<text x={385} y={262} text-anchor="middle" class="d-small">
		{step >= 2 ? '3 of 3 running' : '2 of 3 running'}
	</text>
	<Arrow x1={160} y1={80} x2={212} y2={124} label="compare" />
	<Arrow x1={280} y1={150} x2={355} y2={170} label="create" show={step >= 1} />
</svg>
