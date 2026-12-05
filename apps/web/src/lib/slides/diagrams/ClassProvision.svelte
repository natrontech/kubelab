<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Pod x={10} y={45} label="app" />
	<Arrow x1={52} y1={65} x2={78} y2={65} />
	<Box x={80} y={20} w={160} h={100} label="PVC data" tone="card" mono />
	<text x={92} y={62} class="d-small d-mono">storageClassName:</text>
	<text x={106} y={78} class="d-small d-mono d-accent">local-path</text>
	<text x={92} y={94} class="d-small d-mono">storage: 1Gi</text>
	<text x={92} y={112} class="d-small d-mono" class:d-ok={step >= 2}>
		{step >= 2 ? 'Bound' : 'Pending'}
	</text>

	<Arrow x1={242} y1={74} x2={298} y2={74} label="by name" />
	<Box x={300} y={20} w={170} h={100} label="StorageClass" tone="plane" />
	<text x={312} y={62} class="d-small d-mono">
		name: <tspan class="d-accent">local-path</tspan>
	</text>
	<text x={312} y={80} class="d-small d-mono">provisioner:</text>
	<text x={312} y={96} class="d-small d-mono">rancher.io/local-path</text>

	<Arrow x1={385} y1={120} x2={385} y2={158} show={step >= 1} />
	<text x={395} y={144} class="d-small" class:d-off={step < 1}>creates</text>
	<Box
		x={300}
		y={160}
		w={170}
		h={55}
		label="PersistentVolume"
		sub="1Gi, ReadWriteOnce"
		tone="new"
		show={step >= 1}
	/>
	<Arrow x1={385} y1={215} x2={385} y2={238} show={step >= 1} />
	<Box x={10} y={240} w={460} h={50} label="node kubelab" show={step >= 1} />
	<text x={22} y={276} class="d-small d-mono" class:d-off={step < 1}>
		/var/lib/rancher/k3s/storage/pvc-…
	</text>

	<Arrow x1={160} y1={122} x2={298} y2={186} show={step >= 2} />
</svg>
