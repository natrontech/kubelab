<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// Monospace: a character is 0.6em of 22px. The value starts after "apiVersion: ".
	const at = (n: number) => 40 + (12 + n) * 13.2;
	const levels = [
		['v1alpha1', 'alpha: off by default'],
		['v1beta1', 'beta: may still change'],
		['v1', 'stable: here to stay']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={40} y={65} class="d-big d-mono">apiVersion:</text>
	<text x={at(0)} y={65} class="d-big d-mono d-accent">apps</text>
	<text x={at(4)} y={65} class="d-big d-mono">/</text>
	<text x={at(5)} y={65} class="d-big d-mono d-accent">v1</text>
	<text x={at(2)} y={93} text-anchor="middle" class="d-small">group</text>
	<text x={at(6)} y={93} text-anchor="middle" class="d-small">version</text>
	<text x={40} y={150} class="d-big d-mono" class:d-off={step < 1}>apiVersion:</text>
	<text x={at(0)} y={150} class="d-big d-mono d-accent" class:d-off={step < 1}>v1</text>
	<text x={at(1)} y={178} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		version only
	</text>
	<text x={270} y={144} class="d-small d-label" class:d-off={step < 1}>core group</text>
	<text x={270} y={160} class="d-small" class:d-off={step < 1}>Pod, Service, ConfigMap</text>
	{#each levels as [v, what], i (v)}
		<Box
			x={10 + i * 160}
			y={215}
			w={140}
			h={55}
			label={v}
			sub={what}
			tone="card"
			show={step >= 2}
		/>
		{#if i > 0}
			<Arrow x1={i * 160 - 10} y1={242} x2={i * 160 + 10} y2={242} show={step >= 2} />
		{/if}
	{/each}
</svg>
