<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const parts = [
		['busybox', '1.37.0'],
		['libfoo', '2.4.1'],
		['nginx', '1.29.4'],
		['zlib', '1.3.1']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={75} w={110} h={100} label="image" sub="web:1.4" tone="plane" />
	<Arrow x1={120} y1={125} x2={158} y2={125} show={step >= 1} />
	<Box x={160} y={15} w={170} h={220} label="SBOM: what is inside" tone="card" show={step >= 1} />
	{#each parts as [name, version], i (name)}
		<Box
			x={172}
			y={48 + i * 45}
			w={146}
			h={36}
			label={name}
			tone={step >= 2 && name === 'libfoo' ? 'bad' : 'card'}
			mono
			show={step >= 1}
		/>
		<text x={308} y={70 + i * 45} text-anchor="end" class="d-small d-mono" class:d-off={step < 1}>
			{version}
		</text>
	{/each}

	<Box x={360} y={70} w={110} h={90} label="known bugs" tone="hl" show={step >= 2} />
	<text x={370} y={112} class="d-small d-mono" class:d-off={step < 2}>libfoo 2.4.1</text>
	<text x={370} y={138} class="d-label d-danger" class:d-off={step < 2}>CRITICAL</text>
	<Arrow x1={360} y1={111} x2={322} y2={111} show={step >= 2} />
	<text x={245} y={265} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		One ingredient is on the list. Every image with it is at risk.
	</text>
</svg>
