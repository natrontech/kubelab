<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const procs = [
		['4711', '97 %'],
		['3120', '1 %'],
		['2204', '1 %']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={205} h={150} label="processes on the node" tone="card" />
	<text x={22} y={62} class="d-small">id</text>
	<text x={80} y={62} class="d-small">CPU</text>
	<text x={130} y={62} class="d-small">name</text>
	{#each procs as [pid, cpu], i (pid)}
		<text x={22} y={88 + i * 26} class="d-mono" class:d-danger={i === 0}>{pid}</text>
		<text x={80} y={88 + i * 26} class="d-mono" class:d-danger={i === 0}>{cpu}</text>
		<text x={130} y={88 + i * 26} class="d-mono">helper</text>
	{/each}

	<Arrow x1={215} y1={84} x2={268} y2={62} show={step >= 1} />
	<Box
		x={270}
		y={35}
		w={200}
		h={50}
		label="cgroup of 4711"
		sub="names container 9f2c…"
		tone="hl"
		show={step >= 1}
	/>
	<Arrow x1={370} y1={85} x2={370} y2={118} show={step >= 2} />
	<Box
		x={270}
		y={120}
		w={200}
		h={50}
		label="container 9f2c…"
		sub="belongs to pod blog-7d4"
		tone="hl"
		show={step >= 2}
	/>
	<Arrow x1={370} y1={170} x2={370} y2={203} show={step >= 2} />
	<Pod x={350} y={205} label="blog-7d4" tone="bad" show={step >= 2} />
	<text x={22} y={215} class="d-small">Three harmless names.</text>
	<text x={22} y={232} class="d-small">One of them works very hard.</text>
</svg>
