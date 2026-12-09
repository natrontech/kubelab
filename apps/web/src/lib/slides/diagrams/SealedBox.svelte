<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={270} h={245} label="Container" tone="plane" />
	<Box
		x={30}
		y={60}
		w={230}
		h={80}
		label="the image's files"
		sub={step >= 1 ? 'sealed: read-only' : 'open: anyone inside can write'}
		tone={step >= 1 ? 'new' : 'bad'}
	/>
	<Box
		x={30}
		y={165}
		w={230}
		h={80}
		label="/var/cache: an emptyDir"
		sub="the drawer the app may write to"
		tone="card"
		show={step >= 2}
	/>

	<Box x={380} y={75} w={90} h={50} label="burglar" tone="bad" />
	<Arrow x1={380} y1={100} x2={262} y2={100} show={step < 1} label="new tool" />
	<Arrow x1={380} y1={100} x2={290} y2={100} show={step >= 1} />
	<text x={335} y={122} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		refused
	</text>
	<Box x={380} y={180} w={90} h={50} label="app" tone="card" show={step >= 2} />
	<Arrow x1={380} y1={205} x2={262} y2={205} show={step >= 2} />
	<text x={335} y={227} text-anchor="middle" class="d-small d-ok" class:d-off={step < 2}>
		allowed
	</text>
</svg>
