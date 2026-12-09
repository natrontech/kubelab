<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={110} h={50} label="kubectl" tone="card" />
	<Arrow x1={120} y1={35} x2={178} y2={35} />
	<Box x={180} y={10} w={120} h={50} label="API server" sub="front desk" tone="plane" />

	<Box x={10} y={95} w={460} h={195} label="node" />
	<Arrow x1={215} y1={60} x2={95} y2={133} />
	<Box x={30} y={135} w={100} h={45} label="kubelet" tone="plane" />
	<Arrow x1={130} y1={157} x2={178} y2={157} />
	<Box x={180} y={135} w={120} h={45} label="containerd" tone="hl" />
	<Arrow x1={300} y1={157} x2={343} y2={157} />
	<Box x={345} y={115} w={112} h={160} label="sandbox" tone="ns" />
	<Box
		x={357}
		y={145}
		w={88}
		h={48}
		label="web"
		sub={step >= 2 ? 'stopped' : 'running'}
		tone={step >= 2 ? 'bad' : 'card'}
	/>
	<Box x={357} y={208} w={88} h={48} label="web" sub="new, running" tone="new" show={step >= 2} />

	<Box x={180} y={230} w={120} h={45} label="crictl" tone="card" mono show={step >= 1} />
	<Arrow x1={240} y1={230} x2={240} y2={182} show={step >= 1} />
	<text x={30} y={250} class="d-small d-ok" class:d-off={step < 2}>The kubelet starts a</text>
	<text x={30} y={266} class="d-small d-ok" class:d-off={step < 2}>new container.</text>
</svg>
