<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={230} h={180} label="Pod web" tone="plane" />
	<Box
		x={25}
		y={50}
		w={200}
		h={55}
		label="init: setup"
		sub={step >= 1 ? 'Error, exit code 1' : 'runs first'}
		tone={step >= 1 ? 'bad' : 'card'}
	/>
	<Box
		x={25}
		y={120}
		w={200}
		h={55}
		label="app"
		sub={step >= 1 ? 'Waiting: PodInitializing' : 'starts when init succeeds'}
		tone="card"
	/>
	<text x={10} y={225} class="d-small d-mono" class:d-off={step < 1} xml:space="preserve">
		{'NAME  READY  STATUS'}
	</text>
	<text x={10} y={243} class="d-small d-mono" class:d-off={step < 1} xml:space="preserve">
		{'web   0/1    Init:CrashLoopBackOff'}
	</text>
	<Arrow x1={225} y1={77} x2={263} y2={77} show={step >= 2} />
	<Box x={265} y={45} w={205} h={95} label="Logs of setup" tone="card" show={step >= 2} />
	<text x={275} y={90} class="d-small d-mono" class:d-off={step < 2}>
		kubectl logs web -c setup
	</text>
	<text x={275} y={118} class="d-small d-mono d-danger" class:d-off={step < 2}>
		error: config file missing
	</text>
</svg>
