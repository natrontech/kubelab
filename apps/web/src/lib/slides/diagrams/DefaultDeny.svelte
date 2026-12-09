<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const pods = ['web', 'api', 'db'];
	const caption = $derived(
		step >= 2
			? 'Only web to api and api to db. Each needs both keys.'
			: step >= 1
				? 'default-deny: nothing gets in or out.'
				: 'No policy: every pod reaches every pod.'
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={460} h={190} label="namespace shop" tone={step >= 1 ? 'hl' : 'ns'} />
	{#each pods as p, i (p)}
		<Pod x={40 + i * 180} y={100} label={p} />
	{/each}

	<!-- No policy: web may even skip api and reach db. -->
	<g class:d-off={step >= 1}>
		<line x1={60} y1={98} x2={60} y2={65} class="d-arrow" />
		<line x1={60} y1={65} x2={420} y2={65} class="d-arrow" />
		<Arrow x1={420} y1={65} x2={420} y2={97} />
	</g>

	{#each [0, 1] as i (i)}
		<Arrow x1={82 + i * 180} y1={120} x2={217 + i * 180} y2={120} show={step !== 1} />
		<Flow
			x1={82 + i * 180}
			y1={120}
			x2={217 + i * 180}
			y2={120}
			dur={1.5}
			delay={i}
			show={step !== 1}
		/>
		<text x={88 + i * 180} y={143} class="d-small d-ok" class:d-off={step < 2}>egress</text>
		<text x={212 + i * 180} y={143} text-anchor="end" class="d-small d-ok" class:d-off={step < 2}>
			ingress
		</text>
	{/each}
	<text x={240} y={242} text-anchor="middle">{caption}</text>
	<text x={240} y={266} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		Plus egress to DNS, or no name resolves.
	</text>
</svg>
