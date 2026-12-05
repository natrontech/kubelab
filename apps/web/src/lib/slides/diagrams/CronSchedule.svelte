<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// The example schedule, one field at a time: value, meaning, allowed values.
	const fields = [
		['30', 'minute', '0-59'],
		['6', 'hour', '0-23'],
		['*', 'day of month', '1-31'],
		['*', 'month', '1-12'],
		['0', 'day of week', '0-6']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each fields as [value, what, range], i (what)}
		<text x={60 + i * 90} y={70} text-anchor="middle" class="d-big d-mono d-accent">{value}</text>
		<text x={60 + i * 90} y={100} text-anchor="middle" class="d-small">{what}</text>
		<text x={60 + i * 90} y={117} text-anchor="middle" class="d-small d-mono">{range}</text>
	{/each}
	<text x={240} y={160} text-anchor="middle" class="d-label" class:d-off={step < 1}>
		every Sunday at 06:30
	</text>
	<Box x={20} y={195} w={210} h={70} tone="card" show={step >= 2} />
	<text x={32} y={222} class="d-label d-mono" class:d-off={step < 2}>*/10 * * * *</text>
	<text x={32} y={245} class="d-small" class:d-off={step < 2}>every 10 minutes</text>
	<Box x={250} y={195} w={210} h={70} tone="card" show={step >= 2} />
	<text x={262} y={222} class="d-label d-mono" class:d-off={step < 2}>0 9-17 * * *</text>
	<text x={262} y={245} class="d-small" class:d-off={step < 2}>every hour from 09:00 to 17:00</text>
</svg>
