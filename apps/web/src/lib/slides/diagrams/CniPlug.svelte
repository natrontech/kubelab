<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={280} label="node-2" mono />
	<text x={458} y={29} text-anchor="end" class="d-small">
		pod CIDR <tspan class="d-mono">10.42.1.0/24</tspan>
	</text>

	<Box x={30} y={48} w={120} h={50} label="containerd" sub="starts the pod" tone="plane" />
	<Arrow x1={150} y1={73} x2={238} y2={73} label="reads" show={step >= 1} />
	<Box
		x={240}
		y={48}
		w={210}
		h={50}
		label="CNI config file"
		sub="names the plugin"
		tone="hl"
		show={step >= 1}
	/>

	<Pod x={80} y={130} label="web" tone={step >= 2 ? 'new' : 'old'} />
	<text x={132} y={154} class="d-small" class:d-off={step >= 2}>no network yet</text>
	<text x={132} y={154} class="d-small d-mono d-ok" class:d-off={step < 2}>10.42.1.8</text>
	<line x1={100} y1={190} x2={100} y2={235} class="d-arrow" class:d-off={step < 2} />
	<text x={110} y={216} class="d-small" class:d-off={step < 2}>the plugin adds cable and IP</text>

	<Pod x={320} y={130} label="db" />
	<text x={372} y={154} class="d-small d-mono">10.42.1.7</text>
	<line x1={340} y1={190} x2={340} y2={235} class="d-arrow" />
	<Box x={30} y={235} w={420} h={38} label="bridge" tone="plane" />
</svg>
