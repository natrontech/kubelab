<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each [['1', 'nginx:1.27'], ['2', 'nginx:1.28'], ['3', 'nginx:1.29-typo']] as [r, img], i (r)}
		<Box
			x={20}
			y={30 + i * 62}
			w={210}
			h={50}
			label={r === '2' && step >= 2 ? 'revision 2, now 4' : `revision ${r}`}
			sub={img}
			tone={i === 2 && step >= 1 ? 'bad' : 'card'}
			mono
		/>
	{/each}
	<text x={245} y={185} class="d-small d-danger" class:d-off={step < 1}>ImagePullBackOff</text>
	<Box
		x={20}
		y={222}
		w={210}
		h={50}
		label="revision 4"
		sub="nginx:1.28"
		tone="new"
		mono
		show={step >= 2}
	/>
	<Arrow x1={250} y1={205} x2={235} y2={240} show={step >= 2} />
	<text x={258} y={240} class="d-small d-mono" class:d-off={step < 2}>kubectl rollout undo</text>
</svg>
