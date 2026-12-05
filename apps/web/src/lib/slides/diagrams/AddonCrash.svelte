<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const clients = ['shop', 'blog', 'ci'];
	const commands = [
		'$ kubectl get pods -n kube-system',
		'$ kubectl -n kube-system logs <pod> --previous'
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={110} y={10} w={360} h={180} label="kube-system" tone="ns" />
	{#each clients as ns, i (ns)}
		<Pod x={15} y={25 + i * 80} label={ns} />
		<Arrow x1={57} y1={45 + i * 80} x2={133} y2={110 + i * 12} dashed={step >= 1} />
		<Flow
			x1={57}
			y1={45 + i * 80}
			x2={133}
			y2={110 + i * 12}
			delay={i * 0.6}
			dur={1.6}
			show={step < 1}
		/>
	{/each}
	<Box x={135} y={95} w={115} h={55} label="kube-dns" sub="10.43.0.10" tone="plane" mono />
	<Box x={290} y={30} w={165} h={45} label="ConfigMap coredns" sub="Corefile" tone="card" />
	<Arrow x1={372} y1={75} x2={372} y2={98} />
	<Pod x={352} y={100} label="coredns" tone={step >= 1 ? 'bad' : ''} />
	<Arrow x1={250} y1={122} x2={350} y2={120} dashed={step >= 1} />
	<Flow x1={250} y1={122} x2={350} y2={120} dur={1.2} delay={1} show={step < 1} />
	<text x={372} y={172} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		CrashLoopBackOff
	</text>

	<Box x={110} y={205} w={360} h={85} label="Find the cause" tone="card" show={step >= 2} />
	{#each commands as line, i (line)}
		<text x={122} y={246 + i * 20} class="d-small d-mono" class:d-off={step < 2}>{line}</text>
	{/each}
</svg>
