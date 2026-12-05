<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const nodeCols = [22, 110, 200, 260, 370];
	const nodeRows = [
		['NAME', 'CPU(cores)', 'CPU(%)', 'MEMORY(bytes)', 'MEMORY(%)'],
		['kubelab', '412m', '10%', '1830Mi', '47%']
	];
	const podCols = [22, 160, 280];
	const api = ['api', '15m', '48Mi'];
	const worker = ['worker', '198m', '22Mi'];
	const cache = ['cache', '3m', '96Mi'];
	// --sort-by=cpu puts the busiest pod first.
	const pods = $derived(step >= 2 ? [worker, api, cache] : [api, worker, cache]);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={74} label="$ kubectl top node" tone="card" mono />
	{#each nodeRows as row, r (r)}
		{#each row as cell, c (c)}
			<text x={nodeCols[c]} y={52 + r * 18} class="d-small d-mono">{cell}</text>
		{/each}
	{/each}

	<Box
		x={10}
		y={100}
		w={460}
		h={110}
		label={step >= 2 ? '$ kubectl top pod -n shop --sort-by=cpu' : '$ kubectl top pod -n shop'}
		tone="card"
		mono
		show={step >= 1}
	/>
	<Box x={16} y={147} w={448} h={18} tone="hl" show={step >= 2} />
	{#each ['NAME', 'CPU(cores)', 'MEMORY(bytes)'] as cell, c (c)}
		<text x={podCols[c]} y={142} class="d-small d-mono" class:d-off={step < 1}>{cell}</text>
	{/each}
	{#each pods as row, r (row[0])}
		{#each row as cell, c (c)}
			<text x={podCols[c]} y={160 + r * 18} class="d-small d-mono" class:d-off={step < 1}>
				{cell}
			</text>
		{/each}
	{/each}

	<text x={10} y={234} class="d-small" class:d-off={step < 1}>
		CPU in millicores: 1000m is one core. Memory in MiB.
	</text>
	<text x={10} y={254} class="d-small" class:d-off={step < 2}>
		-A covers all namespaces. --containers splits each pod.
	</text>
</svg>
