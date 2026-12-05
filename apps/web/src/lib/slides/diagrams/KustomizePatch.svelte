<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={10}
		y={20}
		w={190}
		h={100}
		label="Deployment web"
		sub="base/deployment.yaml"
		tone="card"
		mono
	/>
	<text x={22} y={80} class="d-small d-mono">replicas: 2</text>
	<text x={22} y={98} class="d-small d-mono">image: nginx:1.29</text>
	<text x={22} y={145} class="d-small" class:d-off={step < 2}>The base stays as it is.</text>
	<Box
		x={10}
		y={165}
		w={190}
		h={80}
		label="Deployment web"
		sub="overlays/prod/patch.yaml"
		tone="hl"
		mono
		show={step >= 1}
	/>
	<text x={22} y={225} class="d-small d-mono" class:d-off={step < 1}>replicas: 4</text>
	<text x={10} y={272} class="d-small" class:d-off={step < 1}>
		Kind and name tell Kustomize which object to patch.
	</text>
	<Arrow x1={200} y1={70} x2={280} y2={115} show={step >= 2} />
	<Arrow x1={200} y1={205} x2={280} y2={155} show={step >= 2} />
	<Box
		x={280}
		y={75}
		w={190}
		h={110}
		label="Deployment web"
		sub="prod result"
		tone="new"
		mono
		show={step >= 2}
	/>
	<text x={292} y={140} class="d-small d-mono d-ok" class:d-off={step < 2}>replicas: 4</text>
	<text x={292} y={158} class="d-small d-mono" class:d-off={step < 2}>image: nginx:1.29</text>
	<text x={375} y={210} text-anchor="middle" class="d-small d-mono" class:d-off={step < 2}>
		kubectl kustomize
	</text>
	<text x={375} y={226} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		prints the merged result
	</text>
</svg>
