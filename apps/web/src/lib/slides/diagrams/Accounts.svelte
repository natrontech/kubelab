<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// What each account has. `gone` is the step that takes it away.
	const accounts: { name: string; job: string; has: { what: string; gone?: number }[] }[] = [
		{
			name: 'anna, a developer',
			job: 'logs in and reads logs',
			has: [{ what: 'login' }, { what: 'sudo: act as root', gone: 1 }]
		},
		{
			name: 'nightly, a job account',
			job: 'runs a job every night',
			has: [
				{ what: 'run its job' },
				{ what: 'login shell', gone: 2 },
				{ what: 'password', gone: 2 }
			]
		}
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each accounts as a, i (a.name)}
		<Box x={10 + i * 240} y={20} w={220} h={225} label={a.name} sub={a.job} tone="card" />
		{#each a.has as h, k (h.what)}
			<Box
				x={25 + i * 240}
				y={75 + k * 54}
				w={190}
				h={40}
				label={h.what}
				tone={!h.gone ? 'new' : step >= h.gone ? 'ns' : 'bad'}
			/>
		{/each}
	{/each}
	<text x={240} y={275} text-anchor="middle" class="d-small">
		green: needed, red: too much, dashed: taken away
	</text>
</svg>
