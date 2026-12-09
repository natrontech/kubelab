<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={205} h={80} label="clusters: where" tone="card" />
	<text x={22} y={58} class="d-mono">lab</text>
	<text x={22} y={78} class="d-small d-mono">https://10.0.0.1:6443</text>
	<Box x={10} y={110} w={205} h={80} label="users: who" tone="card" />
	<text x={22} y={153} class="d-mono">mia</text>
	<text x={22} y={173} class="d-small d-mono">mia.crt, mia.key</text>

	<Box x={275} y={15} w={195} h={175} label="contexts: the pair" tone="hl" show={step >= 1} />
	<g class:d-off={step < 1}>
		<text x={287} y={60} class="d-mono">mia-at-lab</text>
		<text x={287} y={92} class="d-small d-mono">cluster: lab</text>
		<text x={287} y={122} class="d-small d-mono">user: mia</text>
		<text x={287} y={152} class="d-small d-mono">namespace: shop</text>
	</g>
	<Arrow x1={275} y1={88} x2={217} y2={60} show={step >= 1} />
	<Arrow x1={275} y1={118} x2={217} y2={148} show={step >= 1} />

	<Box x={10} y={215} w={460} h={70} label="$ kubectl get pods" tone="new" mono show={step >= 2} />
	<text x={20} y={256} class="d-small" class:d-off={step < 2}> current-context: mia-at-lab </text>
	<text x={20} y={274} class="d-small" class:d-off={step < 2}>
		So it asks lab, as mia, in the namespace shop.
	</text>
</svg>
