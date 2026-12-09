<script lang="ts">
	// One point of a concept card. Backticks mark a command: `kubectl get pods`.
	let { text }: { text: string } = $props();
</script>

{#each text.split('`') as part, i (i)}{#if i % 2}<code
			class="rounded bg-subtle px-1 font-mono text-[0.9em] whitespace-nowrap"
		>
			{part}
		</code>{:else}{part}{/if}{/each}
