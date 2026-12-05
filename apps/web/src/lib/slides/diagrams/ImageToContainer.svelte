<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={30} w={140} h={90} label="Image" tone="card" />
	<text x={22} y={76} class="d-small d-mono">nginx:1.29-alpine</text>
	<text x={22} y={96} class="d-small">read-only template</text>
	<Arrow x1={150} y1={75} x2={230} y2={75} label="podman run" />
	<Box x={232} y={30} w={170} h={90} label="Container demo" tone="plane" />
	<text x={244} y={76} class="d-small">nginx listens on port 80</text>
	<text x={244} y={96} class="d-small">own writable layer</text>

	<Box x={10} y={150} w={190} h={74} label="-d: detached" tone="card" mono show={step >= 1} />
	<text x={22} y={194} class="d-small" class:d-off={step < 1}>runs in the background</text>
	<text x={22} y={212} class="d-small" class:d-off={step < 1}>your shell stays free</text>

	<Box x={252} y={155} w={130} h={36} label="host port 8080" tone="hl" show={step >= 2} />
	<Arrow x1={317} y1={155} x2={317} y2={122} show={step >= 2} />
	<Flow x1={317} y1={155} x2={317} y2={122} dur={1} delay={0.5} show={step >= 2} />
	<text x={327} y={142} class="d-small d-mono" class:d-off={step < 2}>-p 8080:80</text>
	<Arrow x1={317} y1={236} x2={317} y2={193} show={step >= 2} />
	<Flow x1={317} y1={236} x2={317} y2={193} dur={1} show={step >= 2} />
	<text x={317} y={250} text-anchor="middle" class="d-mono" class:d-off={step < 2}>
		curl localhost:8080
	</text>

	<text x={10} y={284} class="d-small d-mono">
		$ podman run -d --name demo -p 8080:80 nginx:1.29-alpine
	</text>
</svg>
