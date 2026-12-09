<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={190}
		y={15}
		w={280}
		h={255}
		label="namespace shop"
		sub={step >= 1 ? 'enforce: restricted' : 'no dress code'}
		tone={step >= 1 ? 'hl' : 'ns'}
	/>
	<Pod x={240} y={75} label="old" />
	<text x={295} y={92} class="d-small" class:d-off={step < 1}>already inside:</text>
	<text x={295} y={108} class="d-small" class:d-off={step < 1}>it may stay</text>

	<Pod x={25} y={75} label="privileged" tone="bad" show={step >= 1} />
	<Arrow x1={67} y1={95} x2={187} y2={95} show={step >= 1} />
	<text x={127} y={116} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		turned away
	</text>

	<Pod x={25} y={185} label="restricted" tone="new" show={step >= 2} />
	<Arrow x1={67} y1={205} x2={293} y2={205} show={step >= 2} />
	<Pod x={295} y={185} label="restricted" tone="new" show={step >= 2} />
	<text x={350} y={209} class="d-small d-ok" class:d-off={step < 2}>comes in</text>
</svg>
