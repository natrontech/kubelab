<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const table = [
		['NAME', 'APIVERSION', 'KIND'],
		['pods', 'v1', 'Pod'],
		['deployments', 'apps/v1', 'Deployment'],
		['roles', 'rbac.authorization.k8s.io/v1', 'Role']
	];
	const explain = [
		['GROUP:', 'apps'],
		['KIND:', 'Deployment'],
		['VERSION:', 'v1'],
		['FIELDS:', 'apiVersion, kind, metadata, spec, status']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={120} label="$ kubectl api-resources" tone="card" mono />
	<Box x={130} y={42} w={212} h={80} tone="hl" show={step >= 1} />
	{#each table as row, r (r)}
		{#each row as cell, c (c)}
			<text x={[22, 140, 362][c]} y={58 + r * 19} class="d-small d-mono">{cell}</text>
		{/each}
	{/each}
	<text x={240} y={150} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		The APIVERSION column is what goes into your manifest.
	</text>
	<Box
		x={10}
		y={165}
		w={460}
		h={115}
		label="$ kubectl explain deployment"
		tone="card"
		mono
		show={step >= 2}
	/>
	{#each explain as [k, v], i (k)}
		<text x={22} y={208 + i * 18} class="d-small d-mono" class:d-off={step < 2}>{k}</text>
		<text x={100} y={208 + i * 18} class="d-small d-mono" class:d-off={step < 2}>{v}</text>
	{/each}
</svg>
