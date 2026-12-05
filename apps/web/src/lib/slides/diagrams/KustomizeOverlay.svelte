<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={150} y={10} w={180} h={95} label="base/" tone="card" mono />
	{#each ['deployment.yaml', 'service.yaml', 'kustomization.yaml'] as f, i (f)}
		<text x={162} y={52 + i * 18} class="d-small d-mono">{f}</text>
	{/each}
	{#each ['dev', 'prod'] as env, i (env)}
		<Box
			x={10 + i * 240}
			y={140}
			w={220}
			h={90}
			label="overlays/{env}"
			tone="card"
			mono
			show={step >= 1}
		/>
		{#each ['resources: [../../base]', `namePrefix: ${env}-`, `namespace: ${env}`] as l, j (j)}
			<text x={22 + i * 240} y={182 + j * 18} class="d-small d-mono" class:d-off={step < 1}>
				{l}
			</text>
		{/each}
		<Arrow x1={120 + i * 240} y1={140} x2={190 + i * 100} y2={107} show={step >= 1} />
		<text x={22 + i * 240} y={256} class="d-small d-mono" class:d-off={step < 2}>
			kubectl apply -k overlays/{env}
		</text>
		<text x={22 + i * 240} y={274} class="d-small" class:d-off={step < 2}>
			{env}-web in namespace {env}
		</text>
	{/each}
</svg>
