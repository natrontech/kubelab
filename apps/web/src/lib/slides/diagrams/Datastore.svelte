<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
	const objects = ['Deployment web', 'ConfigMap app', 'Secret db'];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={45} w={110} h={50} label="API server" tone="plane" />
	<Arrow x1={120} y1={70} x2={188} y2={70} label="writes" />
	<Flow x1={120} y1={70} x2={188} y2={70} dur={1.5} />
	<Box x={190} y={15} w={160} h={115} label="datastore, in use" tone="hl" />
	{#each objects as o, i (o)}
		<text x={202} y={60 + i * 20} class="d-small d-mono">{o}</text>
	{/each}
	<text x={202} y={120} class="d-small d-mono d-accent">Pod web-7, just now</text>

	<Arrow x1={230} y1={130} x2={150} y2={168} show={step >= 1} />
	<Box x={10} y={170} w={215} h={115} label="plain copy of the file" tone="bad" show={step >= 1} />
	{#each objects as o, i (o)}
		<text x={22} y={215 + i * 18} class="d-small d-mono" class:d-off={step < 1}>{o}</text>
	{/each}
	<text x={22} y={273} class="d-small d-danger" class:d-off={step < 1}>
		The newest change is missing.
	</text>

	<Arrow x1={310} y1={130} x2={360} y2={168} show={step >= 2} />
	<Box x={255} y={170} w={215} h={115} label="backup command" tone="new" show={step >= 2} />
	{#each [...objects, 'Pod web-7'] as o, i (o)}
		<text x={267} y={215 + i * 18} class="d-small d-mono" class:d-off={step < 2}>{o}</text>
	{/each}
</svg>
