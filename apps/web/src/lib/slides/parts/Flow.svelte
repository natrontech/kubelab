<script lang="ts">
	// A packet that travels from one point to another, again and again.
	let {
		x1,
		y1,
		x2,
		y2,
		dur = 2,
		delay = 0,
		show = true
	}: {
		x1: number;
		y1: number;
		x2: number;
		y2: number;
		dur?: number;
		delay?: number;
		show?: boolean;
	} = $props();
</script>

<circle
	cx={x1}
	cy={y1}
	r="5"
	class="d-flow"
	class:d-off={!show}
	style="--dx:{x2 - x1}px; --dy:{y2 - y1}px; --dur:{dur}s; --delay:{delay}s"
/>
