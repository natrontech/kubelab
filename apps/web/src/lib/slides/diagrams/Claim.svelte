<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={70} w={250} h={200} label="namespace shop" tone="ns" />
	<Pod x={30} y={140} label="app" />
	<Arrow x1={70} y1={160} x2={108} y2={160} />
	<Box x={110} y={115} w={140} h={90} label="PVC data" sub="1Gi, ReadWriteOnce" tone="card" />
	<text x={120} y={190} class="d-small d-mono" class:d-ok={step >= 2}>
		{step >= 2 ? 'Bound' : 'Pending'}
	</text>
	<Box
		x={300}
		y={15}
		w={170}
		h={55}
		label="StorageClass"
		sub="local-path"
		tone="plane"
		show={step >= 1}
	/>
	<Arrow x1={385} y1={70} x2={385} y2={113} show={step >= 1} />
	<text x={395} y={97} class="d-small" class:d-off={step < 1}>creates</text>
	<Box
		x={300}
		y={115}
		w={170}
		h={90}
		label="PV"
		sub="1Gi, ReadWriteOnce"
		tone="new"
		show={step >= 1}
	/>
	<text x={385} y={228} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		cluster-wide, no namespace
	</text>
	<Arrow x1={250} y1={160} x2={298} y2={160} show={step >= 2} />
</svg>
