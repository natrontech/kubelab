<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={200} h={55} label="ServiceAccount" sub="builder" tone="card" />
	<Arrow x1={110} y1={108} x2={110} y2={72} />
	<text x={120} y={95} class="d-small">uses</text>
	<Box x={10} y={110} w={260} h={175} label="Pod" tone="plane" />
	<text x={22} y={152} class="d-small d-mono">serviceAccountName: builder</text>
	<Box
		x={22}
		y={170}
		w={236}
		h={100}
		label="Token"
		sub="short-lived, renewed by the kubelet"
		tone="new"
		show={step >= 1}
	/>
	<text x={34} y={235} class="d-small d-mono" class:d-off={step < 1}>
		/var/run/secrets/kubernetes.io/
	</text>
	<text x={34} y={252} class="d-small d-mono" class:d-off={step < 1}>serviceaccount/token</text>
	<Box
		x={330}
		y={120}
		w={140}
		h={70}
		label="API server"
		sub="checks RBAC"
		tone="hl"
		show={step >= 2}
	/>
	<Arrow x1={270} y1={155} x2={330} y2={155} label="token" show={step >= 2} />
	<Flow x1={270} y1={155} x2={330} y2={155} dur={1} show={step >= 2} />
	<text x={400} y={215} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		A RoleBinding grants
	</text>
	<text x={400} y={231} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		the ServiceAccount a Role.
	</text>
</svg>
