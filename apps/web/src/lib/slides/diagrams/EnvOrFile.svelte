<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={90} w={160} h={120} label="ConfigMap" sub="shop" tone="card" />
	<text x={22} y={160} class="d-small d-mono">theme: dark</text>
	<text x={22} y={180} class="d-small d-mono">lang: en</text>
	<Box x={250} y={15} w={220} h={270} label="Container" tone="plane" />
	<Box
		x={262}
		y={50}
		w={196}
		h={95}
		label="Env variable"
		sub="valueFrom.configMapKeyRef"
		tone="card"
		mono
		show={step >= 1}
	/>
	<text x={274} y={122} class="d-mono" class:d-off={step < 1}>THEME=dark</text>
	<Box
		x={262}
		y={165}
		w={196}
		h={105}
		label="Volume"
		sub="mountPath: /etc/shop"
		tone="card"
		mono
		show={step >= 2}
	/>
	<text x={274} y={230} class="d-small d-mono" class:d-off={step < 2}>/etc/shop/theme</text>
	<text x={274} y={250} class="d-small d-mono" class:d-off={step < 2}>/etc/shop/lang</text>
	<Arrow x1={170} y1={130} x2={260} y2={100} show={step >= 1} />
	<Arrow x1={170} y1={175} x2={260} y2={215} show={step >= 2} />
</svg>
