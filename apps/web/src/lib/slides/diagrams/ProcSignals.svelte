<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={180} h={50} label="$ pgrep web-app" sub="4211" tone="card" mono />
	<Box x={200} y={90} w={110} h={120} label="web-app" sub="PID 4211" tone="plane" />

	<text x={10} y={125} class="d-mono" class:d-off={step < 1}>$ kill 4211</text>
	<Arrow x1={104} y1={121} x2={198} y2={121} label="TERM" show={step >= 1} />
	<text x={10} y={143} class="d-small" class:d-off={step < 1}>may be caught or ignored</text>
	<text x={10} y={190} class="d-mono" class:d-off={step < 1}>$ kill -KILL 4211</text>
	<Arrow x1={150} y1={186} x2={198} y2={186} label="KILL" show={step >= 1} />
	<text x={10} y={208} class="d-small d-danger" class:d-off={step < 1}>
		cannot be caught or ignored
	</text>

	<Box x={294} y={132} w={60} h={34} label=":3000" tone="hl" mono show={step >= 2} />
	<Box x={400} y={124} w={70} h={50} label="curl" tone="card" show={step >= 2} />
	<Arrow x1={400} y1={149} x2={356} y2={149} show={step >= 2} />
	<Flow x1={400} y1={149} x2={356} y2={149} dur={1} show={step >= 2} />
	<text x={422} y={192} text-anchor="middle" class="d-small d-mono" class:d-off={step < 2}>
		localhost:3000
	</text>
	<Box x={10} y={226} w={460} h={64} label="$ ss -tlnp" tone="card" mono show={step >= 2} />
	<text x={22} y={272} class="d-small d-mono" class:d-off={step < 2}>
		{'LISTEN … 0.0.0.0:3000 … users:(("web-app",pid=4211,fd=3))'}
	</text>
</svg>
