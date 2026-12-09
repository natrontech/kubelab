<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const rows = [
		{
			who: 'mia reads',
			what: 'Secret db',
			rule: 'Secrets',
			level: 'Metadata',
			log: 'mia, get',
			more: 'Secret db'
		},
		{
			who: 'leo changes',
			what: 'ConfigMap app',
			rule: 'ConfigMaps',
			level: 'RequestResponse',
			log: 'leo, update',
			more: 'ConfigMap app + text'
		},
		{ who: 'a node lists', what: 'Pods', rule: 'all the rest', level: 'None', log: '', more: '' }
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={10} y={30} class="d-label">visitors</text>
	<text x={170} y={30} class="d-label" class:d-off={step < 1}>the rule that fits</text>
	<text x={345} y={30} class="d-label" class:d-off={step < 2}>in the book</text>
	{#each rows as r, i (r.who)}
		<Box x={10} y={45 + i * 80} w={120} h={58} label={r.who} sub={r.what} tone="card" />
		<Arrow x1={130} y1={74 + i * 80} x2={168} y2={74 + i * 80} show={step >= 1} />
		<Box
			x={170}
			y={45 + i * 80}
			w={130}
			h={58}
			label={r.level}
			sub={r.rule}
			tone="hl"
			show={step >= 1}
		/>
		{#if r.log}
			<Arrow x1={300} y1={74 + i * 80} x2={338} y2={74 + i * 80} show={step >= 2} />
			<Box
				x={340}
				y={45 + i * 80}
				w={130}
				h={58}
				label={r.log}
				sub={r.more}
				tone="new"
				show={step >= 2}
			/>
		{:else}
			<text x={345} y={78 + i * 80} class="d-small" class:d-off={step < 2}>nothing</text>
		{/if}
	{/each}
</svg>
