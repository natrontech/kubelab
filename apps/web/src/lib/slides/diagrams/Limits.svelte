<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={20} y={30} class="d-label">Memory of one container</text>
	<rect x={20} y={50} width={440} height={60} rx={8} class="d-box card" />
	<rect x={20} y={50} width={130} height={60} rx={8} class="d-box new" class:d-off={step < 1} />
	<text x={30} y={138} class="d-small" class:d-off={step < 1}>
		request 256Mi: reserved on the node
	</text>
	<line x1={330} y1={40} x2={330} y2={120} class="d-arrow dashed" class:d-off={step < 2} />
	<text x={330} y={164} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		limit 512Mi: hard cap
	</text>
	<rect x={20} y={62} height={36} rx={6} class="d-usage" class:d-off={step < 2} />
	<text x={330} y={228} text-anchor="middle" class="d-big d-danger" class:d-off={step < 2}>
		OOMKilled
	</text>
	<text x={330} y={252} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		above the limit, the container is killed
	</text>
</svg>
