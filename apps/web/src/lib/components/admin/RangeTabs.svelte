<!-- Time range switch as links (?range=id), so every range has a URL. -->
<script lang="ts">
	let { ranges, current }: { ranges: Record<string, string>; current: string } = $props();
</script>

<nav aria-label="Time range" class="inline-flex rounded-md bg-subtle p-1">
	{#each Object.entries(ranges) as [id, name] (id)}
		<a
			href="?range={id}"
			class="rounded-sm px-3 py-1 text-sm font-medium {current === id
				? 'bg-surface text-fg shadow-xs'
				: 'text-muted hover:text-fg'}"
			aria-current={current === id ? 'page' : undefined}
		>
			{name}
		</a>
	{/each}
</nav>
