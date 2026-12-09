<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const calls = [
		{ x: 180, name: 'open' },
		{ x: 290, name: 'write' },
		{ x: 400, name: 'chmod' }
	];
	const refused = (name: string) => step >= 2 && name === 'chmod';
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={460} h={55} label="container" sub="asks for favors" tone="plane" />
	<Box x={10} y={135} w={460} h={36} label="seccomp profile" tone="hl" show={step >= 1} />
	<Box x={10} y={235} w={460} h={50} label="kernel" sub="does the work" />
	{#each calls as c (c.name)}
		<Arrow x1={c.x} y1={70} x2={c.x} y2={refused(c.name) ? 133 : 233} />
		<text x={c.x + 8} y={105} class="d-small d-mono">{c.name}</text>
	{/each}
	<text x={400} y={205} text-anchor="middle" class="d-small d-danger" class:d-off={step < 2}>
		Operation not permitted
	</text>
</svg>
