<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Pod x={15} y={35} label="app" tone={step >= 2 ? 'new' : 'old'} />
	<Arrow x1={57} y1={55} x2={98} y2={55} />
	<Box x={100} y={20} w={130} h={70} label="Claim data" tone="card" />
	<text x={110} y={58} class="d-small d-mono">class: fast</text>
	<text x={110} y={77} class="d-small" class:d-ok={step >= 2} class:d-danger={step < 2}>
		{step >= 2 ? 'Bound' : 'Pending'}
	</text>

	<Arrow x1={230} y1={55} x2={283} y2={55} show={step >= 1} />
	<Box x={285} y={20} w={185} h={70} label="StorageClass fast" tone="plane" show={step >= 1} />
	<text x={295} y={58} class="d-small" class:d-off={step < 1}>provisioner:</text>
	<text x={295} y={77} class="d-small d-mono" class:d-off={step < 1}>disks.example.com</text>

	<Arrow x1={380} y1={90} x2={380} y2={128} show={step >= 1} />
	<Box
		x={100}
		y={130}
		w={370}
		h={75}
		label="CSI driver disks.example.com"
		tone="hl"
		show={step >= 1}
	/>
	<text x={112} y={174} class="d-small" class:d-off={step < 2}>
		Its controller part creates the volume.
	</text>
	<text x={112} y={192} class="d-small" class:d-off={step < 2}>
		Its node part mounts it into the pod.
	</text>
	<Arrow x1={100} y1={165} x2={42} y2={94} show={step >= 2} />

	<Box x={200} y={245} w={270} h={42} label="storage system: the real disks" />
	<Arrow x1={335} y1={205} x2={335} y2={243} show={step >= 2} />
</svg>
