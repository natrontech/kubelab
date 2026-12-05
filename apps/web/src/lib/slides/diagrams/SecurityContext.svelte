<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={230} h={260} label="securityContext" tone="card" mono />
	<Box x={260} y={20} w={210} h={260} label="Container" tone="plane" />
	<text x={22} y={88} class="d-small" class:d-off={step >= 1}>nothing set</text>
	<text x={22} y={88} class="d-small d-mono" class:d-off={step < 1}>runAsUser: 1000</text>
	<text x={272} y={78} class="d-small d-mono">$ id -u</text>
	<text x={272} y={98} class="d-mono" class:d-danger={step < 1} class:d-ok={step >= 1}>
		{step >= 1 ? '1000' : '0, root'}
	</text>
	<text x={22} y={158} class="d-small d-mono" class:d-off={step < 2}>runAsNonRoot: true</text>
	<text x={272} y={150} class="d-small" class:d-off={step < 2}>If it would run as root,</text>
	<text x={272} y={167} class="d-small d-danger" class:d-off={step < 2}>
		the kubelet does not start it.
	</text>
	<text x={22} y={228} class="d-small d-mono" class:d-off={step < 3}>
		readOnlyRootFilesystem: true
	</text>
	<text x={272} y={220} class="d-small d-mono" class:d-off={step < 3}>$ touch /app.log</text>
	<text x={272} y={237} class="d-small d-danger" class:d-off={step < 3}>Read-only file system</text>
</svg>
