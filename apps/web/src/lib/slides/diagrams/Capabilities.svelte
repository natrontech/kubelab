<script lang="ts">
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	// A few capabilities and whether the runtime grants them by default.
	const caps: [string, boolean][] = [
		['CHOWN', true],
		['KILL', true],
		['SETUID', true],
		['NET_BIND_SERVICE', true],
		['NET_ADMIN', false],
		['SYS_ADMIN', false]
	];
	const granted = (name: string, byDefault: boolean) =>
		step >= 2 ? name === 'NET_BIND_SERVICE' : step === 0 && byDefault;
	const caption = $derived(
		step >= 2
			? 'only what the app needs'
			: step >= 1
				? 'nothing left'
				: "the container runtime's default set"
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={20} y={30} class="d-label">Capabilities of one container</text>
	{#each caps as [name, byDefault], i (name)}
		<Box
			x={20 + (i % 3) * 150}
			y={45 + Math.floor(i / 3) * 45}
			w={140}
			h={34}
			label={name}
			tone={granted(name, byDefault) ? 'new' : 'ns'}
			mono
		/>
	{/each}
	<text x={20} y={155} class="d-small">solid: granted, dashed: not granted</text>
	<Box x={20} y={170} w={440} h={105} label="securityContext.capabilities" tone="card" mono />
	<text x={32} y={220} class="d-small d-mono" class:d-off={step < 1}>drop: ["ALL"]</text>
	<text x={32} y={240} class="d-small d-mono" class:d-off={step < 2}>
		add: ["NET_BIND_SERVICE"]
	</text>
	<text x={448} y={260} text-anchor="end" class="d-small">{caption}</text>
</svg>
