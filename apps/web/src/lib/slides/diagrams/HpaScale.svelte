<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const spec = ['averageUtilization: 50', 'minReplicas: 1', 'maxReplicas: 5'];
	// The usage arrow starts at the last pod that is on screen.
	const from = $derived(step >= 2 ? 230 : 120);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={10}
		y={15}
		w={220}
		h={55}
		label="Deployment web"
		sub={step >= 2 ? 'replicas: 4' : 'replicas: 2'}
		tone="card"
		mono
	/>
	{#each [0, 1, 2, 3] as i (i)}
		<Pod
			x={20 + i * 55}
			y={95}
			label={step >= 2 ? '45m' : '90m'}
			tone={i > 1 ? 'new' : ''}
			show={i < 2 || step >= 2}
		/>
	{/each}
	<text x={10} y={172} class="d-small">CPU use per pod. Request: 100m each.</text>
	<Box
		x={280}
		y={130}
		w={190}
		h={50}
		label="metrics-server"
		sub="CPU use of every pod"
		tone="plane"
	/>
	<Arrow x1={from} y1={115} x2={278} y2={150} />
	<Flow x1={from} y1={115} x2={278} y2={150} dur={1.6} />
	<Box x={280} y={10} w={190} h={95} label="HPA web" tone="hl" mono show={step >= 1} />
	{#each spec as line, i (line)}
		<text x={292} y={50 + i * 17} class="d-small d-mono" class:d-off={step < 1}>{line}</text>
	{/each}
	<Arrow x1={375} y1={130} x2={375} y2={107} show={step >= 1} />
	<Arrow x1={278} y1={42} x2={232} y2={42} label="scale" show={step >= 2} />
	<text x={10} y={222} class="d-small" class:d-off={step < 1}>
		90m of 100m is 90%, above the 50% target.
	</text>
	<text x={10} y={244} class="d-small d-mono" class:d-off={step < 2}>
		ceil(2 × 90 / 50) = 4 replicas
	</text>
	<text x={10} y={266} class="d-small" class:d-off={step < 2}>
		Four pods share the load: 45m each, 45%.
	</text>
</svg>
