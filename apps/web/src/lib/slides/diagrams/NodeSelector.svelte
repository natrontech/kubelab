<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const nodes = ['hdd', 'ssd', 'hdd'];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={200} h={80} label="Pod web" tone="card" />
	<text x={22} y={60} class="d-small d-mono">nodeSelector:</text>
	<text x={36} y={78} class="d-small d-mono">disktype: ssd</text>
	<Box x={270} y={15} w={200} h={80} label="Pod db" tone="bad" show={step >= 2} />
	<text x={282} y={60} class="d-small d-mono" class:d-off={step < 2}>nodeSelector:</text>
	<text x={296} y={78} class="d-small d-mono" class:d-off={step < 2}>disktype: nvme</text>
	<text x={370} y={115} text-anchor="middle" class="d-small d-danger" class:d-off={step < 2}>
		Pending: no node has this label
	</text>
	{#each nodes as disk, i (i)}
		<Box
			x={10 + i * 157}
			y={150}
			w={145}
			h={115}
			label="node-{i + 1}"
			sub="disktype={disk}"
			tone={i === 1 && step >= 1 ? 'hl' : 'node'}
			mono
		/>
	{/each}
	<Arrow x1={110} y1={95} x2={200} y2={147} show={step >= 1} />
	<text x={140} y={135} text-anchor="end" class="d-small d-mono" class:d-off={step < 1}>
		scheduler
	</text>
	<Pod x={219} y={200} label="web" show={step >= 1} />
	<text x={10} y={288} class="d-small d-mono">kubectl label node node-2 disktype=ssd</text>
</svg>
