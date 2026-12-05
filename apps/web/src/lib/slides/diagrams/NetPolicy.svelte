<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const caption = $derived(
		step >= 2
			? 'The rule lets api in on port 5432.'
			: step >= 1
				? 'Selected: all incoming traffic is denied.'
				: 'No policy: every pod may connect.'
	);
	// api may connect without a policy and once the rule allows it. batch only without a policy.
	const apiIn = $derived(step !== 1);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={10} y={25} class="d-small">{caption}</text>
	<Box
		x={320}
		y={40}
		w={150}
		h={230}
		label="NetworkPolicy"
		sub="podSelector: app=db"
		tone="hl"
		show={step >= 1}
	/>
	<Pod x={30} y={60} label="api" />
	<text x={50} y={130} text-anchor="middle" class="d-small d-mono">app=api</text>
	<Pod x={30} y={190} label="batch" />
	<text x={50} y={260} text-anchor="middle" class="d-small d-mono">app=batch</text>
	<Pod x={375} y={110} label="db" />
	<text x={395} y={180} text-anchor="middle" class="d-small d-mono">app=db</text>
	<text x={332} y={220} class="d-small d-mono" class:d-off={step < 2}>from: app=api</text>
	<text x={332} y={238} class="d-small d-mono" class:d-off={step < 2}>port: 5432</text>

	<Arrow x1={72} y1={80} x2={373} y2={128} show={apiIn} />
	<Flow x1={72} y1={80} x2={373} y2={128} dur={2} show={apiIn} />
	<Arrow x1={72} y1={80} x2={318} y2={119} show={!apiIn} />
	<text x={262} y={98} class="d-small d-danger" class:d-off={apiIn}>denied</text>

	<Arrow x1={72} y1={210} x2={373} y2={135} show={step < 1} />
	<Flow x1={72} y1={210} x2={373} y2={135} dur={2} delay={1} show={step < 1} />
	<Arrow x1={72} y1={210} x2={318} y2={149} show={step >= 1} />
	<text x={262} y={182} class="d-small d-danger" class:d-off={step < 1}>denied</text>
</svg>
