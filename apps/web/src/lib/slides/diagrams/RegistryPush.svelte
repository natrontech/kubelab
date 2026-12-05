<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={40} y={12} w={180} h={32} label="registry.example.com" tone="card" mono />
	<text x={232} y={33} text-anchor="middle" class="d-label d-mono">/</text>
	<Box x={244} y={12} w={56} h={32} label="web" tone="card" mono />
	<text x={311} y={33} text-anchor="middle" class="d-label d-mono">:</text>
	<Box x={322} y={12} w={50} h={32} label="2.1" tone="card" mono />
	<text x={130} y={62} text-anchor="middle" class="d-small">registry</text>
	<text x={272} y={62} text-anchor="middle" class="d-small">name</text>
	<text x={347} y={62} text-anchor="middle" class="d-small">tag</text>

	<Box x={10} y={86} w={205} h={124} label="Your environment" tone="card" />
	<text x={22} y={132} class="d-small d-mono">localhost/web:2.1</text>
	<text x={22} y={152} class="d-small d-mono" class:d-off={step < 1}>
		registry.example.com/web:2.1
	</text>
	<text x={22} y={172} class="d-small" class:d-off={step < 1}>podman tag adds this name</text>

	<Box x={310} y={86} w={160} h={124} label="Registry" tone="plane" />
	<text x={322} y={124} class="d-small d-mono">registry.example.com</text>
	<text x={322} y={150} class="d-small d-mono" class:d-off={step < 1}>web:2.1</text>
	<text x={322} y={168} class="d-small" class:d-off={step < 1}>manifest and layers</text>

	<Arrow x1={215} y1={128} x2={308} y2={128} label="podman push" show={step >= 1} />
	<Flow x1={215} y1={128} x2={308} y2={128} show={step >= 1} />
	<Arrow x1={310} y1={186} x2={217} y2={186} label="podman pull" show={step >= 2} />
	<Flow x1={310} y1={186} x2={217} y2={186} delay={1} show={step >= 2} />
	<text x={240} y={244} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		Any host and any Kubernetes node can pull it by this name.
	</text>
</svg>
