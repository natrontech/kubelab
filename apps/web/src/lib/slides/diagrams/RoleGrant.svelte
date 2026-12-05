<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={5} y={5} w={470} h={240} label="namespace shop" tone="ns" />
	<Box x={25} y={45} w={150} h={55} label="ServiceAccount" sub="monitor" tone="card" />
	<Box x={285} y={40} w={175} h={95} label="Role read-pods" tone="card" />
	{#each ['apiGroups: [""]', 'resources: [pods]', 'verbs: [get, list]'] as l, i (l)}
		<text x={297} y={80 + i * 18} class="d-small d-mono">{l}</text>
	{/each}
	<Box
		x={150}
		y={180}
		w={180}
		h={55}
		label="RoleBinding"
		sub="monitor-read-pods"
		tone="hl"
		show={step >= 1}
	/>
	<Arrow x1={200} y1={180} x2={110} y2={102} show={step >= 1} />
	<text x={148} y={150} text-anchor="end" class="d-small d-mono" class:d-off={step < 1}>
		subjects
	</text>
	<Arrow x1={290} y1={180} x2={350} y2={137} show={step >= 1} />
	<text x={332} y={170} class="d-small d-mono" class:d-off={step < 1}>roleRef</text>
	<text x={20} y={276} class="d-small d-mono d-ok" class:d-off={step < 2}>
		monitor lists pods in shop: yes
	</text>
	<text x={260} y={276} class="d-small d-mono d-danger" class:d-off={step < 2}>
		lists pods in dev: no
	</text>
</svg>
