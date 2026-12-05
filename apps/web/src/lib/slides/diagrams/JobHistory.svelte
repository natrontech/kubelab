<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const caption = $derived(
		step >= 2
			? 'Thu failed. Failed Jobs have their own limit.'
			: step >= 1
				? 'Wed is the third success, so Mon is deleted.'
				: 'Each run leaves a finished Job.'
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={20} y={15} w={440} h={85} label="CronJob nightly" tone="hl" mono />
	<text x={32} y={62} class="d-small d-mono">successfulJobsHistoryLimit: 2</text>
	<text x={32} y={82} class="d-small d-mono">failedJobsHistoryLimit: 1</text>
	<text x={20} y={128} class="d-small">One Job per run</text>
	<Box
		x={20}
		y={138}
		w={95}
		h={55}
		label="Mon"
		sub={step >= 1 ? 'deleted' : 'Complete'}
		tone={step >= 1 ? 'ns' : 'new'}
	/>
	<Box x={135} y={138} w={95} h={55} label="Tue" sub="Complete" tone="new" />
	<Box x={250} y={138} w={95} h={55} label="Wed" sub="Complete" tone="new" show={step >= 1} />
	<Box x={365} y={138} w={95} h={55} label="Thu" sub="Failed" tone="bad" show={step >= 2} />
	<Arrow x1={20} y1={225} x2={460} y2={225} label="time" />
	<text x={240} y={265} text-anchor="middle" class="d-small">{caption}</text>
</svg>
