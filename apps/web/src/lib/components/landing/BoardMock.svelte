<script lang="ts">
	// The trainer's live board in miniature.
	import { Check, Hand, Megaphone } from '@lucide/svelte';
	// 2 done, 1 working, 0 not started, 3 asks for help.
	const board: [string, number[]][] = [
		['Mara', [2, 2, 2, 1, 0, 0]],
		['Jonas', [2, 2, 2, 2, 1, 0]],
		['Lea', [2, 2, 3, 0, 0, 0]],
		['Nico', [2, 2, 2, 2, 2, 1]],
		['Sina', [2, 1, 0, 0, 0, 0]],
		['Tim', [2, 2, 2, 2, 0, 0]]
	];
</script>

<div class="relative" aria-hidden="true" lang="en">
	<div class="card p-5 pb-16 sm:p-6 sm:pb-16">
		<div class="flex items-center justify-between">
			<p class="flex items-center gap-2 font-semibold">
				<span class="size-2 animate-pulse rounded-full bg-danger-600"></span> Live · Kubernetes basics
			</p>
			<span class="text-sm text-muted">6 participants</span>
		</div>
		<div class="mt-4 overflow-hidden rounded-xl bg-surface">
			{#each board as [name, row], r (name)}
				<div class="flex items-center gap-3 px-4 py-2 text-sm {r ? 'border-t border-line' : ''}">
					<span class="w-14 font-medium">{name}</span>
					<span class="flex flex-1 justify-between gap-1.5 sm:justify-start sm:gap-3">
						{#each row as s, c (c)}
							<span
								class="dot grid size-6 place-items-center rounded-full {s === 2
									? 'bg-success-600'
									: s === 1
										? 'animate-pulse bg-accent-200'
										: s === 3
											? 'bg-pop-yellow'
											: 'bg-subtle'}"
								style:--d="{(r * 6 + c) * 0.04}s"
							>
								{#if s === 2}<Check class="size-3.5 text-white" />{:else if s === 3}<Hand
										class="size-3.5 text-fg"
									/>{/if}
							</span>
						{/each}
					</span>
				</div>
			{/each}
		</div>
		<div class="mt-4 flex items-center gap-2 rounded-xl bg-surface px-4 py-2.5 text-sm text-muted">
			<Megaphone class="size-4" /> Break until 10:30, then Services.
		</div>
	</div>
	<div
		class="float absolute -right-2 -bottom-10 w-64 rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-line sm:-right-5"
	>
		<p class="flex items-center gap-2 text-sm font-semibold">
			<Hand class="size-4 text-warning-500" /> Lea asks for help
		</p>
		<p class="mt-1 text-sm text-muted">Expose the Deployment · task 3</p>
		<p class="mt-3 text-sm font-semibold text-accent-600">Mark resolved</p>
	</div>
</div>

<style>
	.float {
		animation: rise 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.5s both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.96);
		}
	}
	.dot {
		animation: rise 0.35s ease-out var(--d) both;
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
