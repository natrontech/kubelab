<script module lang="ts">
	/** "Modules: 3 done, Networking 2 of 5, 10 not started": the bar in words. */
	export function modulesLabel(mods: { title: string; done: number; total: number }[]) {
		const done = mods.filter((m) => m.total && m.done >= m.total).length;
		const part = mods.filter((m) => m.done && m.done < m.total);
		const none = mods.length - done - part.length;
		return `Modules: ${[
			done && `${done} done`,
			...part.map((m) => `${m.title} ${m.done} of ${m.total}`),
			none && `${none} not started`
		]
			.filter(Boolean)
			.join(', ')}`;
	}
</script>

<script lang="ts">
	// One segment per part (a module, or a course in a plan), filled by how much of it is
	// solved. Empty parts get a 3:1 outline, and the label says it all in words.
	let {
		parts,
		label,
		tone = 'hue',
		grow = false,
		class: cls = ''
	}: {
		parts: { done: number; total: number }[];
		label: string;
		/** hue: the course's own color (set --hue). on-dark: white on the blue card. */
		tone?: 'hue' | 'on-dark' | 'accent';
		/** Size each segment by its total instead of equal widths. */
		grow?: boolean;
		class?: string;
	} = $props();
	const fill = $derived(
		tone === 'on-dark' ? 'bg-white' : tone === 'accent' ? 'bg-accent-500' : 'bg-(--hue)'
	);
	// fg/50: 3:1 against the card, also under the hover tint.
	const ring = $derived(tone === 'on-dark' ? 'ring-white/60' : 'ring-fg/50');
</script>

<div class={['flex gap-0.5', cls]} role="img" aria-label={label}>
	{#each parts as p, i (i)}
		{@const pct = p.total ? Math.min(100, (100 * p.done) / p.total) : 0}
		<span
			class={[
				'relative h-1.5 min-w-1 overflow-hidden rounded-full',
				pct < 100 && `ring-1 ${ring} ring-inset`
			]}
			style="flex: {grow ? p.total : 1} 1 0"
		>
			{#if pct}<span
					class="seg absolute inset-y-0 left-0 origin-left rounded-full {fill}"
					style="width: {pct}%; animation-delay: {i * 30}ms"
				></span>{/if}
		</span>
	{/each}
</div>

<style>
	.seg {
		animation: meter-grow 900ms var(--ease-out) both;
	}
	@media (forced-colors: active) {
		.seg {
			forced-color-adjust: none;
		}
	}
</style>
