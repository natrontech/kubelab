<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={225} h={75} label="web.yaml (old)" tone={step >= 1 ? 'bad' : 'card'} />
	<text x={22} y={57} class="d-small d-mono">apiVersion: extensions/v1beta1</text>
	<text x={22} y={75} class="d-small d-mono">kind: Deployment</text>
	<Arrow x1={235} y1={52} x2={340} y2={52} label="kubectl apply" />
	<Box x={340} y={15} w={130} h={75} label="API server" sub="serves apps/v1" tone="hl" />
	<text x={22} y={118} class="d-small d-mono d-danger" class:d-off={step < 1}>
		no matches for kind "Deployment"
	</text>
	<text x={22} y={134} class="d-small d-mono d-danger" class:d-off={step < 1}>
		in version "extensions/v1beta1"
	</text>
	<Box x={10} y={165} w={225} h={75} label="web.yaml (updated)" tone="new" show={step >= 2} />
	<text x={22} y={207} class="d-small d-mono" class:d-off={step < 2}>apiVersion: apps/v1</text>
	<text x={22} y={225} class="d-small d-mono" class:d-off={step < 2}>kind: Deployment</text>
	<Arrow x1={235} y1={190} x2={400} y2={92} show={step >= 2} />
	<text x={260} y={232} class="d-small d-mono d-ok" class:d-off={step < 2}>
		deployment.apps/web created
	</text>
	<text x={22} y={268} class="d-small" class:d-off={step < 2}>
		Fields can change too: apps/v1 requires spec.selector.
	</text>
</svg>
