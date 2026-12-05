<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// One column per moment in the life of a claim. Each Next adds the next column.
	const cols = [
		{ x: 10, head: 'Claim created', pvc: 'Pending', note: ['Waits for a pod', 'to pick a node.'] },
		{ x: 167, head: 'Pod scheduled', pvc: 'Bound', note: ['The PV is made', 'on that node.'] },
		{
			x: 324,
			head: 'Claim deleted',
			pvc: 'deleted',
			note: ['Retain keeps the data.', 'Delete would remove it.']
		}
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={62} label="StorageClass" tone="plane" />
	<text x={22} y={56} class="d-small d-mono">reclaimPolicy: Retain</text>
	<text x={200} y={56} class="d-small d-mono">volumeBindingMode: WaitForFirstConsumer</text>
	{#each cols as c, i (i)}
		<g class:d-off={step < i}>
			<text x={c.x + 73} y={100} text-anchor="middle" class="d-label">{c.head}</text>
			<Box
				x={c.x}
				y={112}
				w={146}
				h={50}
				label="PVC data"
				sub={c.pvc}
				tone={i === 2 ? 'ns' : 'card'}
				mono
			/>
			{#if i === 0}
				<text x={c.x + 73} y={219} text-anchor="middle" class="d-small">no PV yet</text>
			{:else}
				<Box
					x={c.x}
					y={190}
					w={146}
					h={50}
					label="PV"
					sub={i === 1 ? 'Bound' : 'Released'}
					tone={i === 1 ? 'new' : 'card'}
					mono
				/>
			{/if}
			{#each c.note as line, n (n)}
				<text x={c.x + 73} y={262 + n * 16} text-anchor="middle" class="d-small">{line}</text>
			{/each}
		</g>
	{/each}
	<Arrow x1={240} y1={162} x2={240} y2={188} show={step >= 1} />
</svg>
