<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={145} h={225} label="mia's laptop" tone="plane" />
	<Box x={22} y={42} w={121} h={50} label="mia.key" sub="stays here" tone="card" mono />
	<Box x={22} y={104} w={121} h={50} label="mia.csr" sub="CN=mia" tone="card" mono />
	<Box
		x={22}
		y={172}
		w={121}
		h={50}
		label="mia.crt"
		sub="the ID card"
		tone="new"
		mono
		show={step >= 2}
	/>

	<Arrow x1={143} y1={129} x2={198} y2={129} show={step >= 1} />
	<Box
		x={200}
		y={90}
		w={130}
		h={78}
		label="Request"
		sub="waits in the API"
		tone={step >= 2 ? 'new' : 'card'}
		show={step >= 1}
	/>
	<text x={210} y={152} class="d-small" class:d-ok={step >= 2} class:d-off={step < 1}>
		{step >= 2 ? 'approved by an admin' : 'not approved yet'}
	</text>

	<Arrow x1={330} y1={129} x2={373} y2={129} show={step >= 2} />
	<Box x={375} y={90} w={95} h={78} label="Cluster CA" sub="signs it" tone="hl" show={step >= 2} />
	<line x1={422} y1={168} x2={422} y2={197} class="d-arrow" class:d-off={step < 2} />
	<Arrow x1={422} y1={197} x2={145} y2={197} show={step >= 2} />

	<Box
		x={10}
		y={252}
		w={460}
		h={36}
		label="RoleBinding: mia may read the namespace shop"
		tone="hl"
		show={step >= 3}
	/>
</svg>
