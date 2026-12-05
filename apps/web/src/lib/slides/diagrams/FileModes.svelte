<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const mode = '-rwxr-x---'.split('');
	// The three sets of the mode: where their bracket runs, who they are for, their octal digit.
	const sets = [
		{ x1: 53, x2: 115, who: 'u: owner', digit: '7' },
		{ x1: 119, x2: 181, who: 'g: group', digit: '5' },
		{ x1: 185, x2: 247, who: 'o: others', digit: '0' }
	];
	const commands = [
		['chmod 750 run.sh', 'octal: sets all nine bits'],
		['chmod o-r notes.txt', 'symbolic: others lose read'],
		['chown anna:dev run.sh', 'sets owner and group']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={92} label="$ ls -l run.sh" tone="card" mono />
	{#each mode as c, i (i)}
		<text x={40 + i * 22} y={64} text-anchor="middle" class="d-big d-mono">{c}</text>
	{/each}
	<text x={262} y={64} class="d-label d-mono">anna</text>
	<text x={310} y={64} class="d-label d-mono">dev</text>
	<text x={352} y={64} class="d-label d-mono">run.sh</text>
	<text x={262} y={84} class="d-small">owner</text>
	<text x={310} y={84} class="d-small">group</text>

	<text x={40} y={90} text-anchor="middle" class="d-small" class:d-off={step < 1}>type</text>
	{#each sets as s (s.who)}
		<line x1={s.x1} y1={74} x2={s.x2} y2={74} class="d-arrow" class:d-off={step < 1} />
		<text x={(s.x1 + s.x2) / 2} y={90} text-anchor="middle" class="d-small" class:d-off={step < 1}>
			{s.who}
		</text>
		<text
			x={(s.x1 + s.x2) / 2}
			y={136}
			text-anchor="middle"
			class="d-big d-accent"
			class:d-off={step < 1}
		>
			{s.digit}
		</text>
	{/each}
	<text x={270} y={120} class="d-small d-mono" class:d-off={step < 1}>r = 4, w = 2, x = 1</text>
	<text x={270} y={136} class="d-small d-mono" class:d-off={step < 1}>rwx = 4+2+1 = 7</text>
	<text x={270} y={152} class="d-small d-mono" class:d-off={step < 1}>r-x = 4+0+1 = 5</text>

	<Box x={10} y={164} w={460} h={84} tone="card" show={step >= 2} />
	{#each commands as [cmd, what], i (cmd)}
		<text x={22} y={188 + i * 24} class="d-mono" class:d-off={step < 2}>{cmd}</text>
		<text x={210} y={188 + i * 24} class="d-small" class:d-off={step < 2}>{what}</text>
	{/each}

	<text x={240} y={278} text-anchor="middle" class:d-off={step < 3}>
		Directories: r lists the content, x lets you cd into it.
	</text>
</svg>
