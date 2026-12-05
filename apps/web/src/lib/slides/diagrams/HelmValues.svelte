<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={55} label="Chart defaults: values.yaml" tone="card" />
	<text x={22} y={52} class="d-small d-mono">replicaCount: 1</text>
	<text x={200} y={52} class="d-small d-mono">image.tag: 6.16.0</text>
	<Box
		x={10}
		y={85}
		w={220}
		h={50}
		label="helm install"
		sub="--set replicaCount=3"
		tone="card"
		mono
	/>
	<Arrow x1={230} y1={110} x2={260} y2={110} />
	<Box
		x={260}
		y={85}
		w={210}
		h={50}
		label="revision 1"
		sub="replicas 3, tag 6.16.0"
		tone="new"
		mono
	/>
	<Box
		x={10}
		y={155}
		w={220}
		h={50}
		label="helm upgrade"
		sub="--set image.tag=6.17.0"
		tone="card"
		mono
		show={step >= 1}
	/>
	<Arrow x1={230} y1={180} x2={260} y2={180} show={step >= 1} />
	<Box
		x={260}
		y={155}
		w={210}
		h={50}
		label="revision 2"
		sub="replicas 1, tag 6.17.0"
		tone={step >= 2 ? 'bad' : 'card'}
		mono
		show={step >= 1}
	/>
	<text x={240} y={234} text-anchor="middle" class="d-small d-danger" class:d-off={step < 2}>
		replicaCount=3 is gone: the upgrade starts from the defaults.
	</text>
	<text x={240} y={262} text-anchor="middle" class="d-small d-mono" class:d-off={step < 2}>
		helm get values web
	</text>
	<text x={240} y={278} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		shows the values you set on the release
	</text>
</svg>
