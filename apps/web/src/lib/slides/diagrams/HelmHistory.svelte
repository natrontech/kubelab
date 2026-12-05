<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const rows = $derived([
		{
			n: 1,
			status: step >= 2 ? 'superseded' : 'deployed',
			text: 'Install complete',
			tone: step >= 2 ? 'card' : 'new',
			show: true
		},
		{ n: 2, status: 'failed', text: 'Upgrade "web" failed: ...', tone: 'bad', show: step >= 1 },
		{ n: 3, status: 'deployed', text: 'Rollback to 1', tone: 'new', show: step >= 2 }
	] as const);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={10} y={25} class="d-small d-mono">$ helm history web</text>
	{#each rows as r, i (r.n)}
		<Box
			x={10}
			y={40 + i * 60}
			w={300}
			h={50}
			label="revision {r.n}"
			sub={r.text}
			tone={r.tone}
			show={r.show}
		/>
		<text
			x={298}
			y={59 + i * 60}
			text-anchor="end"
			class="d-small"
			class:d-ok={r.status === 'deployed'}
			class:d-danger={r.status === 'failed'}
			class:d-off={!r.show}
		>
			{r.status}
		</text>
	{/each}
	<Arrow x1={312} y1={62} x2={378} y2={102} dashed show={step >= 2} />
	<text x={400} y={120} text-anchor="middle" class="d-small d-mono" class:d-off={step < 2}>
		helm rollback
	</text>
	<text x={400} y={136} text-anchor="middle" class="d-small d-mono" class:d-off={step < 2}>
		web 1
	</text>
	<Arrow x1={378} y1={148} x2={312} y2={182} show={step >= 2} />
	<text x={240} y={246} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		Revision 3 reuses the manifests and values of revision 1.
	</text>
	<text x={240} y={264} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		Old revisions stay in the history.
	</text>
</svg>
