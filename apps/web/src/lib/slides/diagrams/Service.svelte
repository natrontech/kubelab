<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Pod x={20} y={130} label="client" />
	<Box x={140} y={115} w={130} h={70} label="Service web" sub="10.43.0.12" tone="hl" mono />
	{#each [40, 130, 220] as y, i (y)}
		<Pod
			x={380}
			{y}
			label={i === 1 && step >= 1 ? '10.42.1.9' : `10.42.0.${i + 4}`}
			tone={i === 1 && step >= 1 ? 'new' : ''}
		/>
		<Arrow x1={270} y1={150} x2={378} y2={y + 20} />
		<Flow x1={270} y1={150} x2={378} y2={y + 20} delay={0.7 * i + 0.8} dur={2.1} />
	{/each}
	<Arrow x1={60} y1={150} x2={140} y2={150} />
	<Flow x1={60} y1={150} x2={140} y2={150} dur={0.7} />
	<text x={205} y={222} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		A pod was replaced:
	</text>
	<text x={205} y={238} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		new pod IP, same Service IP
	</text>
</svg>
