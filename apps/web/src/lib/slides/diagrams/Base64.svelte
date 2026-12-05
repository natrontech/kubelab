<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={220} h={100} label="Secret db" tone="card" mono />
	<text x={22} y={70} class="d-small d-mono">data:</text>
	<text x={22} y={90} class="d-small d-mono" xml:space="preserve">{'  password: czNjcmV0'}</text>
	<Arrow x1={230} y1={70} x2={318} y2={70} label="base64 -d" show={step >= 1} />
	<Box
		x={320}
		y={40}
		w={150}
		h={60}
		label="s3cret"
		sub="plain text"
		tone="bad"
		mono
		show={step >= 1}
	/>
	<text x={395} y={130} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		anyone with read access
	</text>
	<text x={395} y={146} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		can decode it
	</text>
	<Arrow x1={120} y1={120} x2={120} y2={178} show={step >= 2} />
	<text x={130} y={154} class="d-small" class:d-off={step < 2}>mounted as a volume</text>
	<Box x={10} y={180} w={220} h={100} label="Pod" tone="plane" show={step >= 2} />
	<text x={22} y={230} class="d-small d-mono" class:d-off={step < 2}> $ cat /etc/db/password </text>
	<text x={22} y={250} class="d-small d-mono" class:d-off={step < 2}>s3cret</text>
	<text x={355} y={230} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		The file holds
	</text>
	<text x={355} y={246} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		the decoded value.
	</text>
</svg>
