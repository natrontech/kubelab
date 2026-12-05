<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// What each base brings under the app, top layer first.
	const images = [
		{ name: 'debian:13-slim', parts: ['app', 'shell, apt', 'libraries'] },
		{ name: 'alpine:3.22', parts: ['app', 'busybox, apk'] },
		{ name: 'scratch', parts: ['static app'] }
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each images as img, c (img.name)}
		{#each img.parts as p, i (p)}
			<Box
				x={10 + c * 160}
				y={148 - (img.parts.length - i) * 36}
				w={140}
				h={32}
				label={p}
				tone={c === 2 ? 'new' : 'card'}
			/>
		{/each}
		<text x={80 + c * 160} y={166} text-anchor="middle" class="d-small d-mono">{img.name}</text>
	{/each}
	<text x={240} y={188} text-anchor="middle" class="d-small">
		Less inside: smaller, faster to pull, less to attack.
	</text>

	<Box x={10} y={204} w={225} h={86} label="USER 10001" tone="card" mono show={step >= 1} />
	<text x={22} y={246} class="d-small" class:d-off={step < 1}>the app runs as UID 10001</text>
	<text x={22} y={264} class="d-small" class:d-off={step < 1}>instead of root, UID 0</text>

	<Box x={245} y={204} w={225} h={86} label="Health check" tone="card" show={step >= 2} />
	<text x={257} y={244} class="d-small d-mono" class:d-off={step < 2}>podman run --health-cmd</text>
	<text x={257} y={262} class="d-small" class:d-off={step < 2}>
		podman ps shows <tspan class="d-mono d-ok">(healthy)</tspan>
	</text>
	<text x={257} y={280} class="d-small" class:d-off={step < 2}>OCI images have no HEALTHCHECK</text>
</svg>
