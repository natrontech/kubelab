<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const cols = [22, 190, 360];
	const rows = [
		['NAME', 'PROVISIONER', 'RECLAIMPOLICY'],
		['local-path (default)', 'rancher.io/local-path', 'Delete'],
		['archive', 'rancher.io/local-path', 'Retain']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={92} label="$ kubectl get storageclass" tone="card" mono />
	{#each rows as row, r (r)}
		{#each row as cell, c (c)}
			<text x={cols[c]} y={52 + r * 18} class="d-small d-mono">{cell}</text>
		{/each}
	{/each}

	<Box x={10} y={115} w={460} h={58} label="Annotation on local-path" tone="hl" show={step >= 1} />
	<text x={22} y={158} class="d-small d-mono" class:d-off={step < 1}>
		storageclass.kubernetes.io/is-default-class: "true"
	</text>

	<Box x={10} y={190} w={190} h={60} label="PVC as applied" tone="card" show={step >= 2} />
	<text x={22} y={234} class="d-small" class:d-off={step < 2}>no storageClassName</text>
	<Arrow x1={202} y1={220} x2={260} y2={220} show={step >= 2} />
	<Box x={262} y={190} w={208} h={60} label="PVC as stored" tone="new" show={step >= 2} />
	<text x={274} y={234} class="d-small d-mono" class:d-off={step < 2}>
		storageClassName: local-path
	</text>
	<text x={240} y={278} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		The class is set once, when the claim is created.
	</text>
</svg>
