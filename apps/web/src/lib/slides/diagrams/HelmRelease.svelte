<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const revisions = $derived([
		{ n: 1, status: step >= 1 ? 'superseded' : 'deployed', show: true },
		{ n: 2, status: 'superseded', show: step >= 1 },
		{ n: 3, status: 'deployed', show: step >= 1 }
	]);
	const list = [
		['NAME', 'REVISION', 'STATUS', 'CHART'],
		['web', '3', 'deployed', 'podinfo-6.17.0']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={140} h={85} label="Chart" sub="podinfo-6.17.0" tone="card" />
	<text x={22} y={72} class="d-small d-mono">templates/</text>
	<text x={22} y={89} class="d-small d-mono">values.yaml</text>
	<Arrow x1={150} y1={57} x2={250} y2={57} label="helm install" />
	<Box x={250} y={15} w={220} h={85} label="Release web" sub="namespace shop" tone="hl" />
	<text x={240} y={121} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		helm upgrade adds a revision
	</text>
	{#each revisions as r, i (r.n)}
		<Box
			x={10 + i * 165}
			y={132}
			w={130}
			h={50}
			label="revision {r.n}"
			sub={r.status}
			tone={r.status === 'deployed' ? 'new' : 'card'}
			show={r.show}
		/>
		{#if i > 0}<Arrow x1={i * 165 - 25} y1={157} x2={i * 165 + 10} y2={157} show={step >= 1} />{/if}
	{/each}
	<text x={240} y={202} text-anchor="middle" class="d-small">
		Helm stores each revision as a Secret in shop.
	</text>
	<Box
		x={10}
		y={220}
		w={460}
		h={70}
		label="$ helm list -n shop"
		tone="card"
		mono
		show={step >= 2}
	/>
	{#each list as row, r (r)}
		{#each row as cell, c (c)}
			<text
				x={22 + [0, 60, 145, 240][c]}
				y={260 + r * 18}
				class="d-small d-mono"
				class:d-off={step < 2}
			>
				{cell}
			</text>
		{/each}
	{/each}
</svg>
