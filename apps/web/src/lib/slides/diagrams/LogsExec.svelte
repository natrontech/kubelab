<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={220} h={210} label="Container demo" tone="plane" />
	<Box x={25} y={45} w={190} h={50} label="nginx" sub="main process" tone="card" />
	<Box x={25} y={150} w={190} h={50} label="sh" sub="started by exec" tone="new" show={step >= 2} />

	<Box x={330} y={30} w={140} h={80} label="podman logs demo" tone="card" mono show={step >= 1} />
	<text x={342} y={74} class="d-small d-mono" class:d-off={step < 1}>GET / HTTP/1.1 200</text>
	<text x={342} y={94} class="d-small" class:d-off={step < 1}>-f follows new lines</text>
	<Arrow x1={215} y1={70} x2={328} y2={70} show={step >= 1} />
	<Flow x1={215} y1={70} x2={328} y2={70} show={step >= 1} />
	<text x={282} y={62} text-anchor="middle" class="d-small d-mono" class:d-off={step < 1}>
		stdout, stderr
	</text>
	<text x={240} y={246} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		Logs hold what the main process prints.
	</text>

	<Box
		x={330}
		y={150}
		w={140}
		h={50}
		label="podman exec"
		sub="-it demo sh"
		tone="card"
		mono
		show={step >= 2}
	/>
	<Arrow x1={330} y1={175} x2={217} y2={175} show={step >= 2} />
	<text x={240} y={266} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		exit leaves the shell, the container keeps running.
	</text>
</svg>
