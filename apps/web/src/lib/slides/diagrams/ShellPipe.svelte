<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// One row per command in the pipe: what it does and what flows out of it.
	const rows = [
		{
			cmd: 'grep ERROR app.log',
			does: 'keeps lines with ERROR',
			out: ['09:12 ERROR db timeout', '09:15 ERROR auth denied', '09:17 ERROR db timeout']
		},
		{ cmd: "awk '{print $3}'", does: 'prints field 3', out: ['db', 'auth', 'db'] },
		{ cmd: 'sort', does: 'brings equal lines together', out: ['auth', 'db', 'db'] },
		{ cmd: 'uniq -c', does: 'counts equal lines in a row', out: ['1 auth', '2 db'] }
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each rows as r, i (r.cmd)}
		{@const y = 8 + i * 72}
		<Box x={10} {y} w={180} h={46} label={r.cmd} tone="card" mono show={step >= i} />
		<text x={20} y={y + 37} class="d-small" class:d-off={step < i}>{r.does}</text>
		<Arrow x1={190} y1={y + 23} x2={214} y2={y + 23} show={step >= i} />
		{#each r.out as line, j (j)}
			<text
				x={222}
				y={i === 3 ? y + 18 + j * 16 : y + 12 + j * 14}
				class={i === 3 ? 'd-label d-mono d-accent' : 'd-small d-mono'}
				class:d-off={step < i}
			>
				{line}
			</text>
		{/each}
		{#if i > 0}
			<Arrow x1={100} y1={y - 26} x2={100} y2={y} show={step >= i} />
			<text x={110} y={y - 8} class="d-label d-mono" class:d-off={step < i}>|</text>
		{/if}
	{/each}
</svg>
