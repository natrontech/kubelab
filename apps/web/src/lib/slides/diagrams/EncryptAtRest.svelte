<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
	const caption = $derived(
		step >= 2
			? 'Written again, the old Secret is sealed too.'
			: step >= 1
				? 'From now on, new Secrets are sealed.'
				: 'Whoever reads the datastore reads the password.'
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={55} w={140} h={85} label="API server" tone={step >= 1 ? 'hl' : 'plane'} />
	<text x={20} y={100} class="d-small" class:d-off={step < 1}>encrypts each Secret</text>
	<text x={20} y={118} class="d-small" class:d-off={step < 1}>as it writes it</text>
	<Arrow x1={150} y1={97} x2={223} y2={97} label="writes" />
	<Flow x1={150} y1={97} x2={223} y2={97} dur={1.5} />

	<Box x={225} y={15} w={245} h={205} label="datastore" tone="card" />
	<Box
		x={240}
		y={50}
		w={215}
		h={60}
		label="old-secret"
		sub={step >= 2 ? 'k8s:enc:aescbc:…9f2c' : 'password: plain-to-read'}
		tone={step >= 2 ? 'new' : 'bad'}
		mono
	/>
	<Box
		x={240}
		y={130}
		w={215}
		h={60}
		label="new-secret"
		sub="k8s:enc:aescbc:…71b0"
		tone="new"
		mono
		show={step >= 1}
	/>
	<text x={240} y={260} text-anchor="middle">{caption}</text>
</svg>
