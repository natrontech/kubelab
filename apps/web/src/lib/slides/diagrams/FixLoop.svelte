<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// What the task asks for, and the round of the loop that repairs it.
	const rows = [
		{ name: 'deployment web', bad: '0 of 2 ready', good: '2 of 2 ready', at: 1 },
		{ name: 'service web', bad: 'no endpoints', good: '2 endpoints', at: 1 },
		{ name: 'claim data', bad: 'Pending', good: 'Bound', at: 2 }
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={180} h={50} label="kubectl get" sub="What is not ready?" tone="card" />
	<Arrow x1={100} y1={70} x2={100} y2={113} />
	<Box
		x={10}
		y={115}
		w={180}
		h={50}
		label="kubectl describe"
		sub="Why? Read the events."
		tone="card"
	/>
	<Arrow x1={100} y1={165} x2={100} y2={208} />
	<Box x={10} y={210} w={180} h={50} label="Fix one thing" sub="Then look again." tone="hl" />
	<line x1={190} y1={235} x2={220} y2={235} class="d-arrow" />
	<line x1={220} y1={235} x2={220} y2={45} class="d-arrow" />
	<Arrow x1={220} y1={45} x2={192} y2={45} />

	{#each rows as r, i (r.name)}
		<Box
			x={255}
			y={20 + i * 85}
			w={215}
			h={70}
			label={r.name}
			tone={step >= r.at ? 'new' : 'bad'}
			mono
		/>
		<text
			x={265}
			y={62 + i * 85}
			class="d-small"
			class:d-ok={step >= r.at}
			class:d-danger={step < r.at}
		>
			{step >= r.at ? r.good : r.bad}
		</text>
	{/each}
</svg>
