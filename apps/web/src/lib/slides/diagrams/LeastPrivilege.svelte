<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// Doors the app's account opens. It needs the first two.
	const doors = ['Pods', 'ConfigMap app', 'Secrets', 'Deployments', 'Nodes'];
	const tone = (i: number) => (i < 2 ? 'new' : step >= 2 ? 'ns' : 'bad');
	const caption = $derived(
		step >= 2
			? 'The big key is gone. Two doors are left.'
			: step >= 1
				? 'A second, smaller key: all doors stay open.'
				: 'The master key opens every door.'
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={105} w={110} h={50} label="app" sub="ServiceAccount" tone="card" />
	<Arrow x1={120} y1={120} x2={163} y2={80} show={step < 2} />
	<Box
		x={165}
		y={45}
		w={125}
		h={50}
		label="cluster-admin"
		sub="every right"
		tone="bad"
		show={step < 2}
	/>
	<Arrow x1={120} y1={140} x2={163} y2={185} show={step >= 1} />
	<Box
		x={165}
		y={165}
		w={125}
		h={50}
		label="Role"
		sub="the two it needs"
		tone="new"
		show={step >= 1}
	/>
	<Arrow x1={290} y1={70} x2={348} y2={110} show={step < 2} />
	<Arrow x1={290} y1={190} x2={348} y2={90} show={step >= 2} />
	{#each doors as d, i (d)}
		<Box x={350} y={20 + i * 45} w={120} h={34} label={d} tone={tone(i)} />
	{/each}
	<text x={240} y={282} text-anchor="middle">{caption}</text>
</svg>
