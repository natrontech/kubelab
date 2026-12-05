<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<line x1={24} y1={38} x2={24} y2={276} class="d-arrow" />
	{#each [66, 108, 150, 276] as y (y)}
		<line x1={24} y1={y} x2={40} y2={y} class="d-arrow" />
	{/each}
	<line x1={54} y1={164} x2={54} y2={192} class="d-arrow" />
	<line x1={54} y1={192} x2={70} y2={192} class="d-arrow" />
	<line x1={84} y1={206} x2={84} y2={234} class="d-arrow" />
	<line x1={84} y1={234} x2={100} y2={234} class="d-arrow" />
	<Box x={10} y={10} w={36} h={28} label="/" tone="card" mono />
	<Box x={40} y={52} w={56} h={28} label="etc" tone="card" mono />
	<Box x={40} y={94} w={64} h={28} label="home" tone="card" mono />
	<Box x={40} y={136} w={64} h={28} label="root" tone="plane" mono />
	<text x={112} y={155} class="d-small">← you are here</text>
	<Box x={70} y={178} w={56} h={28} label="app" tone="card" mono />
	<Box x={100} y={220} w={100} h={28} label="notes.txt" tone={step >= 1 ? 'hl' : 'card'} mono />
	<Box x={40} y={262} w={56} h={28} label="tmp" tone="card" mono />

	<Box x={232} y={10} w={238} h={44} label="$ pwd" sub="/root" tone="card" mono />
	<Box x={232} y={66} w={238} h={66} label="Absolute path" tone="card" show={step >= 1} />
	<text x={244} y={106} class="d-small d-mono" class:d-off={step < 1}>/root/app/notes.txt</text>
	<text x={244} y={123} class="d-small" class:d-off={step < 1}>
		starts at /, works from any directory
	</text>
	<Box x={232} y={144} w={238} h={82} label="Relative path" tone="card" show={step >= 2} />
	<text x={244} y={184} class="d-small d-mono" class:d-off={step < 2}>app/notes.txt</text>
	<text x={244} y={200} class="d-small" class:d-off={step < 2}>starts where you are</text>
	<text x={244} y={218} class="d-small d-mono" class:d-off={step < 2}>../etc</text>
	<text x={300} y={218} class="d-small" class:d-off={step < 2}>is /etc: .. is the parent</text>
	<Box
		x={232}
		y={238}
		w={238}
		h={52}
		label="~ is your home directory"
		tone="card"
		show={step >= 3}
	/>
	<text x={244} y={278} class="d-small d-mono" class:d-off={step < 3}>~/app/notes.txt</text>
	<text x={352} y={278} class="d-small" class:d-off={step < 3}>for root: /root</text>
</svg>
