<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={170} h={90} label="etcd.yaml" mono tone="card" />
	<text x={20} y={62} class="d-small">The static pod reads</text>
	<text x={20} y={82} class="d-small d-mono d-accent">
		{step >= 2 ? '/var/lib/etcd-new' : '/var/lib/etcd'}
	</text>

	<Arrow x1={180} y1={60} x2={258} y2={60} show={step < 2} />
	<Box
		x={260}
		y={30}
		w={210}
		h={60}
		label="/var/lib/etcd"
		sub="today: release 2.0, bad"
		tone={step >= 2 ? 'ns' : 'bad'}
		mono
	/>

	<Box x={10} y={205} w={170} h={60} label="snapshot.db" sub="yesterday: 1.4" tone="plane" mono />
	<Arrow x1={180} y1={235} x2={258} y2={235} label="restore" show={step >= 1} />
	<Box
		x={260}
		y={205}
		w={210}
		h={60}
		label="/var/lib/etcd-new"
		sub="release 1.4, good"
		tone="new"
		mono
		show={step >= 1}
	/>
	<Arrow x1={160} y1={110} x2={280} y2={203} show={step >= 2} />
</svg>
