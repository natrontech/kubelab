<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={460} h={130} label="$ kube-bench run" mono tone="card" />
	<text x={22} y={62} class="d-mono d-ok">[PASS]</text>
	<text x={90} y={62} class="d-mono">1.2.1</text>
	<text x={150} y={62} class="d-small">The first setting is safe.</text>
	<text x={22} y={90} class="d-mono" class:d-danger={step < 2} class:d-ok={step >= 2}>
		{step >= 2 ? '[PASS]' : '[FAIL]'}
	</text>
	<text x={90} y={90} class="d-mono">1.2.5</text>
	<text x={150} y={90} class="d-small">
		{step >= 2 ? 'Now it is safe too.' : 'This one is not.'}
	</text>
	<text x={22} y={118} class="d-mono">[WARN]</text>
	<text x={90} y={118} class="d-mono">1.2.9</text>
	<text x={150} y={118} class="d-small">Check this one by hand.</text>

	<Arrow x1={110} y1={145} x2={110} y2={183} show={step >= 1} />
	<Box
		x={10}
		y={185}
		w={215}
		h={80}
		label="Remediation 1.2.5"
		sub="which flag to set, and where"
		tone="hl"
		show={step >= 1}
	/>
	<Arrow x1={225} y1={225} x2={253} y2={225} show={step >= 2} />
	<Box
		x={255}
		y={185}
		w={215}
		h={80}
		label="Set it, restart"
		sub="then run kube-bench again"
		tone="new"
		show={step >= 2}
	/>
	<Arrow x1={360} y1={185} x2={360} y2={147} show={step >= 2} />
</svg>
