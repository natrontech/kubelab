<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const risky = ['privileged: true', 'hostNetwork: true'];
	const hard = ['runAsNonRoot: true', 'readOnlyRootFilesystem:', '  true'];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={215} h={220} label="web.yaml" tone="card" mono />
	<text x={22} y={72} class="d-small d-mono">image: web:1.4</text>
	{#each risky as l, i (l)}
		<text x={22} y={102 + i * 24} class="d-small d-mono d-danger" class:d-off={step >= 2}>{l}</text>
	{/each}
	{#each hard as l, i (l)}
		<text
			x={22}
			y={102 + i * 24}
			class="d-small d-mono d-ok"
			class:d-off={step < 2}
			xml:space="preserve"
		>
			{l}
		</text>
	{/each}
	<Arrow x1={225} y1={130} x2={263} y2={130} show={step >= 1} />
	<Box
		x={265}
		y={20}
		w={205}
		h={220}
		label="kubesec, the spell checker"
		tone={step >= 2 ? 'new' : 'bad'}
		show={step >= 1}
	/>
	<text x={280} y={105} class="d-big d-danger" class:d-off={step !== 1}>below 0</text>
	<text x={280} y={140} class="d-small" class:d-off={step !== 1}>2 critical findings</text>
	<text x={280} y={105} class="d-big d-ok" class:d-off={step < 2}>above 0</text>
	<text x={280} y={140} class="d-small" class:d-off={step < 2}>nothing critical,</text>
	<text x={280} y={157} class="d-small" class:d-off={step < 2}>points for hardening</text>
	<text x={240} y={272} text-anchor="middle" class="d-small">Nothing runs during the scan.</text>
</svg>
