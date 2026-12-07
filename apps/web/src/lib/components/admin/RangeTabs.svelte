<!-- Time range switch as links (?range=id), so every range has a URL. -->
<script lang="ts">
	let {
		ranges,
		current,
		label = 'Time range'
	}: { ranges: Record<string, string>; current: string; label?: string } = $props();
</script>

<nav aria-label={label} class="inline-flex rounded-md bg-fg/5 p-1">
	{#each Object.entries(ranges) as [id, name] (id)}
		<a
			href="?range={id}"
			class="rounded-sm px-2.5 py-0.5 text-sm font-medium {current === id
				? 'bg-surface text-fg shadow-xs'
				: 'text-muted hover:text-fg'}"
			aria-current={current === id ? 'page' : undefined}
		>
			{name}
		</a>
	{/each}
</nav>
