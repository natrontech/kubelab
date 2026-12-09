<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={215} h={260} label="cloud VM, a node" />
	<Pod x={60} y={95} label="app" tone={step === 1 ? 'bad' : ''} />

	<Box
		x={305}
		y={30}
		w={165}
		h={80}
		label="169.254.169.254"
		tone={step === 1 ? 'bad' : 'card'}
		mono
	/>
	<text x={315} y={68} class="d-small">cloud metadata</text>
	<text x={315} y={90} class="d-small d-danger" class:d-off={step < 1}>the cloud credentials</text>
	<Box
		x={305}
		y={190}
		w={165}
		h={60}
		label="everything else"
		sub="DNS, Services, internet"
		tone="card"
	/>

	<Arrow x1={102} y1={105} x2={303} y2={72} show={step < 2} />
	<Flow x1={303} y1={72} x2={102} y2={105} dur={2} show={step === 1} />
	<Arrow x1={102} y1={105} x2={222} y2={85} show={step >= 2} />
	<text x={232} y={86} class="d-small d-danger" class:d-off={step < 2}>blocked</text>
	<Arrow x1={102} y1={125} x2={303} y2={215} />
	<Flow x1={102} y1={125} x2={303} y2={215} dur={2} />

	<Box
		x={22}
		y={222}
		w={191}
		h={46}
		label="NetworkPolicy"
		sub="allow all, except that one"
		tone="hl"
		show={step >= 2}
	/>
</svg>
