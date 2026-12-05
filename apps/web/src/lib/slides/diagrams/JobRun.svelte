<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={20}
		y={30}
		w={170}
		h={60}
		label="Job report"
		sub={step >= 1 ? 'status: Complete' : 'status: Running'}
		tone="hl"
		mono
	/>
	<text x={30} y={115} class="d-small d-mono">restartPolicy: Never</text>
	<Arrow x1={190} y1={60} x2={268} y2={60} label="creates" />
	<Pod x={270} y={40} label="report-x7k2p" tone={step >= 1 ? 'new' : ''} />
	<text x={330} y={56} class="d-label" class:d-ok={step >= 1}>
		{step >= 1 ? 'Completed' : 'Running'}
	</text>
	<text x={330} y={74} class="d-small">{step >= 1 ? 'exit code 0' : 'the command runs'}</text>
	<Box
		x={20}
		y={160}
		w={440}
		h={110}
		label="The pod stays after the run"
		sub="Its logs show the output."
		tone="card"
		show={step >= 2}
	/>
	<text x={32} y={230} class="d-small d-mono" class:d-off={step < 2}>
		$ kubectl logs job/report
	</text>
	<text x={32} y={250} class="d-small d-mono" class:d-off={step < 2}>report written</text>
</svg>
