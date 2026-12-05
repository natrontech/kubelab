<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const file = [
		'FROM alpine:3.22',
		'RUN apk add --no-cache curl',
		'COPY check.sh /check.sh',
		'CMD ["/check.sh"]'
	];
	// Top layer first, as an image stack is drawn.
	const layers = ['COPY check.sh', 'RUN apk add curl', 'FROM alpine:3.22'];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={30} w={220} h={124} label="Containerfile" tone="card" />
	{#each file as line, i (line)}
		<text x={22} y={72 + i * 20} class="d-small d-mono">{line}</text>
	{/each}

	<Arrow x1={230} y1={92} x2={278} y2={92} show={step >= 1} />
	{#each layers as l, i (l)}
		<Box
			x={280}
			y={56 + i * 44}
			w={190}
			h={40}
			label={l}
			tone={i === 0 ? 'new' : 'card'}
			mono
			show={step >= 1}
		/>
	{/each}
	<text x={280} y={204} class="d-small" class:d-off={step < 1}>
		CMD adds no layer, only metadata
	</text>
	<text x={10} y={190} class="d-mono" class:d-off={step < 1}>$ podman build -t check:1.0 .</text>
	<text x={10} y={208} class="d-small" class:d-off={step < 1}>
		The . sends this directory to the build.
	</text>

	<Box x={280} y={10} w={190} h={34} label="localhost/check:1.0" tone="hl" mono show={step >= 2} />
	<text x={10} y={244} class="d-small" class:d-off={step < 2}>
		-t sets name and tag. Podman puts localhost/ in front.
	</text>
</svg>
