<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const files = [
		{
			name: 'kubectl',
			real: '3f9a…c1e7',
			mine: '3f9a…c1e7',
			ok: true,
			verdict: 'the same: keep it'
		},
		{
			name: 'kubelet',
			real: '91d2…08aa',
			mine: '77b0…4e12',
			ok: false,
			verdict: 'not the same: delete it'
		}
	];
	const tone = (ok: boolean) => (step < 2 ? 'card' : ok ? 'new' : 'bad');
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={25} y={35} class="d-small">downloaded file</text>
	<text x={180} y={35} class="d-small" class:d-off={step < 1}>its fingerprint</text>
	<text x={335} y={35} class="d-small" class:d-off={step < 2}>the published one</text>
	{#each files as f, i (f.name)}
		<Box x={10} y={50 + i * 110} w={460} h={85} tone={tone(f.ok)} />
		<text x={25} y={88 + i * 110} class="d-label d-mono">{f.name}</text>
		<text x={180} y={88 + i * 110} class="d-mono" class:d-off={step < 1}>{f.mine}</text>
		<text x={335} y={88 + i * 110} class="d-mono" class:d-off={step < 2}>{f.real}</text>
		<text
			x={25}
			y={116 + i * 110}
			class="d-small"
			class:d-ok={f.ok}
			class:d-danger={!f.ok}
			class:d-off={step < 2}
		>
			{f.verdict}
		</text>
	{/each}
</svg>
