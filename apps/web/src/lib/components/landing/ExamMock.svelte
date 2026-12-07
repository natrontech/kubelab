<script lang="ts">
	// The practice exam in miniature: a running clock, a flagged task, a certificate.
	// Untimed, it is one exercise of a course, for a track without a practice exam.
	import { Award, Flag, Timer } from '@lucide/svelte';
	let {
		title = 'Kubernetes practice exam',
		course = 'Kubernetes basics',
		label = 'Task 5 of 10',
		// Text and code alternate: odd entries render as <code>.
		task = [
			'Create a ConfigMap ',
			'app-config',
			' from ',
			'~/exercise/app.env',
			' and mount it into the Deployment ',
			'web',
			' at ',
			'/etc/app',
			'.'
		],
		timed = true,
		// One tile per task of the exam.
		tasks = 10
	}: {
		title?: string;
		course?: string;
		label?: string;
		task?: string[];
		timed?: boolean;
		tasks?: number;
	} = $props();
</script>

<div class="relative" aria-hidden="true" lang="en">
	<div class="card p-5 pb-16 sm:p-6 sm:pb-16">
		<div class="flex items-center justify-between">
			<p class="font-semibold">{title}</p>
			{#if timed}<span
					class="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 font-mono text-sm tabular-nums"
				>
					<Timer class="size-4 text-accent-600" /><span>42:<span class="clock"></span></span>
				</span>{/if}
		</div>
		{#if timed}<div
				class="mt-5 grid gap-1.5"
				style:grid-template-columns="repeat({tasks}, minmax(0, 1fr))"
			>
				{#each Array.from({ length: tasks }, (_, n) => n + 1) as n (n)}
					<span
						class="relative grid aspect-square place-items-center rounded-lg text-xs font-semibold tabular-nums {n <
						4
							? 'bg-success-600 text-white'
							: n === 4
								? 'bg-warning-50 text-warning-700 ring-1 ring-warning-200'
								: n === 5
									? 'now bg-surface text-accent-700 ring-2 ring-accent-600'
									: 'bg-surface text-muted'}"
					>
						{n}
						{#if n === 4}<Flag class="absolute -top-1 -right-1 size-3 text-warning-500" />{/if}
					</span>
				{/each}
			</div>{/if}
		<div class="mt-5 rounded-xl bg-surface p-4">
			<p class="text-sm text-muted">{label}</p>
			<p class="mt-1.5 text-fg-2">
				{#each task as t, i (i)}{#if i % 2}<code>{t}</code>{:else}{t}{/if}{/each}
			</p>
		</div>
		<div class="mt-4 flex justify-end text-sm">
			<span class="rounded-full bg-accent-600 px-4 py-2 font-semibold text-white">
				{timed ? 'Next task' : 'Check'}
			</span>
		</div>
	</div>
	<div
		class="float absolute -bottom-6 -left-3 flex items-center gap-3 rounded-2xl bg-surface p-3.5 pr-5 shadow-lg ring-1 ring-line sm:-left-6"
	>
		<span class="grid size-10 place-items-center rounded-full bg-pop-yellow">
			<Award class="size-5 text-fg" />
		</span>
		<span class="text-sm">
			<span class="block font-semibold">Certificate</span>
			<span class="text-muted">{course} · completed</span>
		</span>
	</div>
</div>

<style>
	code {
		border-radius: 4px;
		background: var(--color-accent-50);
		padding: 1px 5px;
		font-family: var(--font-mono);
		font-size: 13px;
	}
	@property --s {
		syntax: '<integer>';
		initial-value: 0;
		inherits: false;
	}
	.clock {
		counter-reset: s var(--s);
		animation: tick 60s steps(60, end) infinite;
	}
	.clock::after {
		content: counter(s, decimal-leading-zero);
	}
	@keyframes tick {
		from {
			--s: 59;
		}
		to {
			--s: 0;
		}
	}
	.now {
		animation: ring 1.6s ease-in-out infinite;
	}
	@keyframes ring {
		50% {
			box-shadow: 0 0 0 5px var(--color-accent-100);
		}
	}
	.float {
		animation: rise 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.5s both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.96);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
