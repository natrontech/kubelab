<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	// Three separate reasons. Each Next adds one.
	const reasons = [
		{ label: 'Cordoned', field: 'Unschedulable: true', note: 'Running pods stay.' },
		{ label: 'Tainted', field: 'dedicated=gpu:NoSchedule', note: 'Pods need a toleration.' },
		{ label: 'Under pressure', field: 'DiskPressure: True', note: 'A matching taint follows.' }
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Pod x={30} y={55} label="web" tone="bad" />
	<text x={50} y={127} text-anchor="middle" class="d-small d-danger">Pending</text>
	<Arrow x1={72} y1={75} x2={238} y2={75} label="scheduler" dashed />
	<text x={155} y={95} text-anchor="middle" class="d-small d-danger">refused</text>

	<text x={10} y={200} class="d-label">Where to look</text>
	<text x={10} y={222} class="d-small d-mono">kubectl describe pod web</text>
	<text x={10} y={238} class="d-small">Events say why it waits.</text>
	<text x={10} y={262} class="d-small d-mono">kubectl describe node kubelab</text>
	<text x={10} y={278} class="d-small">Unschedulable, Taints, Conditions</text>

	<Box x={240} y={20} w={230} h={265} label="node kubelab" mono />
	{#each reasons as r, i (r.label)}
		<Box x={252} y={50 + i * 75} w={206} h={66} label={r.label} tone="bad" show={step >= i} />
		<text x={264} y={90 + i * 75} class="d-small d-mono" class:d-off={step < i}>{r.field}</text>
		<text x={264} y={106 + i * 75} class="d-small" class:d-off={step < i}>{r.note}</text>
	{/each}
</svg>
