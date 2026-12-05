<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={190} h={60} label="Image" sub="shop:2.1" tone="card" mono />
	<Box
		x={10}
		y={120}
		w={190}
		h={60}
		label="ConfigMap"
		sub="LOG_LEVEL=info"
		tone="card"
		mono
		show={step >= 1}
	/>
	<Box
		x={10}
		y={220}
		w={190}
		h={60}
		label="Secret"
		sub="DB_PASSWORD=***"
		tone="card"
		mono
		show={step >= 2}
	/>
	<Pod x={370} y={120} size={60} label="shop" />
	<Arrow x1={200} y1={50} x2={366} y2={138} />
	<Arrow x1={200} y1={150} x2={366} y2={150} show={step >= 1} />
	<Arrow x1={200} y1={250} x2={366} y2={162} show={step >= 2} />
	<text x={400} y={225} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		new settings,
	</text>
	<text x={400} y={241} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		same image
	</text>
</svg>
