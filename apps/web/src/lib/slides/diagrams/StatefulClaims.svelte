<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={130} y={10} w={220} h={60} label="StatefulSet db" tone="hl" />
	<text x={142} y={55} class="d-small d-mono">volumeClaimTemplates: data</text>
	{#each [0, 1] as i (i)}
		<Arrow x1={200 + i * 80} y1={70} x2={122 + i * 236} y2={108} show={step >= 1} />
		<Pod
			x={100 + i * 240}
			y={110}
			label="db-{i}"
			tone={i === 0 && step >= 2 ? 'new' : ''}
			show={step >= 1}
		/>
		<Arrow x1={120 + i * 240} y1={170} x2={120 + i * 240} y2={198} show={step >= 1} />
		<Box
			x={50 + i * 240}
			y={200}
			w={140}
			h={55}
			label="data-db-{i}"
			sub="PVC, 1Gi"
			tone="card"
			mono
			show={step >= 1}
		/>
	{/each}
	<text x={152} y={128} class="d-small" class:d-off={step < 2}>new pod, same name</text>
	<text x={152} y={144} class="d-small" class:d-off={step < 2}>same claim, same data</text>
</svg>
