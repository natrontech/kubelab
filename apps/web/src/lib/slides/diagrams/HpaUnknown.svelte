<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const cols = [22, 80, 250, 320, 390];
	const head = ['NAME', 'TARGETS', 'MINPODS', 'MAXPODS', 'REPLICAS'];
	const row = ['web', 'cpu: <unknown>/50%', '1', '5', '2'];
	const yaml: [number, string][] = [
		[22, 'resources:'],
		[36, 'requests:'],
		[50, 'memory: 64Mi']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={74} label="$ kubectl get hpa" tone="card" mono />
	{#each head as cell, c (c)}
		<text x={cols[c]} y={52} class="d-small d-mono">{cell}</text>
		<text x={cols[c]} y={70} class="d-small d-mono" class:d-danger={c === 1}>{row[c]}</text>
	{/each}

	<Box
		x={10}
		y={96}
		w={460}
		h={60}
		label="$ kubectl describe hpa web"
		tone="card"
		mono
		show={step >= 1}
	/>
	<text x={22} y={138} class="d-small d-mono" class:d-off={step < 1}>ScalingActive</text>
	<text x={125} y={138} class="d-small d-mono d-danger" class:d-off={step < 1}>False</text>
	<text x={175} y={138} class="d-small d-mono" class:d-off={step < 1}>
		FailedGetResourceMetric
	</text>

	<Box x={10} y={170} w={225} h={115} label="No CPU request" tone="bad" show={step >= 2} />
	{#each yaml as [x, line], i (line)}
		<text {x} y={212 + i * 16} class="d-small d-mono" class:d-off={step < 2}>{line}</text>
	{/each}
	<text x={22} y={270} class="d-small" class:d-off={step < 2}>
		Nothing to divide the usage by.
	</text>

	<Box x={245} y={170} w={225} h={115} label="No metrics" tone="bad" show={step >= 2} />
	<text x={257} y={212} class="d-small" class:d-off={step < 2}>metrics-server is down, or</text>
	<text x={257} y={228} class="d-small" class:d-off={step < 2}>the pods are too new.</text>
	<text x={257} y={254} class="d-small d-mono" class:d-off={step < 2}>kubectl top pod</text>
	<text x={257} y={270} class="d-small" class:d-off={step < 2}>has no numbers either.</text>
</svg>
