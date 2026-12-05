<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const parts: [string, string, number][] = [
		['web', 'Service', 45],
		['shop', 'Namespace', 150],
		['svc', 'Services', 245],
		['cluster.local', 'Cluster domain', 375]
	];
	// A dot sits halfway between two names. Monospace: a character is 0.6em of 22px.
	const half = (s: string) => (s.length * 13.2) / 2;
	const dot = (i: number) =>
		(parts[i][2] + half(parts[i][0]) + parts[i + 1][2] - half(parts[i + 1][0])) / 2;
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each parts as [part, what, x], i (part)}
		<text {x} y={90} text-anchor="middle" class="d-big d-mono d-accent">{part}</text>
		{#if i < 3}<text x={dot(i)} y={90} text-anchor="middle" class="d-big d-mono">.</text>{/if}
		<text {x} y={122} text-anchor="middle" class="d-small">{what}</text>
	{/each}
	<Box x={20} y={160} w={210} h={90} label="From the same namespace" tone="card" show={step >= 1} />
	<text x={32} y={218} class="d-small d-mono" class:d-off={step < 1}>wget http://web</text>
	<Box x={250} y={160} w={210} h={90} label="From another namespace" tone="card" show={step >= 1} />
	<text x={262} y={218} class="d-small d-mono" class:d-off={step < 1}>wget http://web.shop</text>
</svg>
