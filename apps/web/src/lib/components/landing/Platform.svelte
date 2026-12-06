<!-- Private courses for a customer's platform. The picture: an exercise folder in git, checked
     against the CRDs of the tools in the lab. Decoration only; the tools light up in turn.
     Phones skip the YAML: its lines do not fit, and the text says the same. -->
<script lang="ts">
	import { ArrowRight, CircleCheck, Server } from '@lucide/svelte';
	import { m } from '#lib/paraglide/messages.js';

	const tools = [
		'Argo CD',
		'Flux',
		'Helm',
		'Cilium',
		'cert-manager',
		'Kyverno',
		'Prometheus',
		'CloudNativePG',
		'Crossplane',
		'Your operators'
	];
</script>

<div
	class="grid grid-cols-1 items-center gap-12 rounded-[2rem] bg-subtle/60 p-6 md:p-12 lg:grid-cols-12"
>
	<div class="lg:col-span-5">
		<p class="eyebrow">{m.landing_platform_eyebrow()}</p>
		<h2 class="mt-2 text-3xl font-semibold text-balance md:text-5xl">
			{m.landing_platform_title()}
		</h2>
		<p class="mt-4 text-lg text-fg-2">{m.landing_platform_text()}</p>
		<p class="mt-4 flex gap-3 text-fg-2">
			<Server class="mt-0.5 size-5 flex-none text-accent-600" aria-hidden="true" />
			{m.landing_platform_compute()}
		</p>
		<a
			href="mailto:hello@kubelab.ch?subject={encodeURIComponent(m.landing_platform_subject())}"
			class="mt-8 btn-primary btn-lg"
		>
			{m.landing_platform_cta()}
			<ArrowRight class="size-4" />
		</a>
	</div>
	<div class="relative lg:col-span-7" aria-hidden="true" lang="en">
		<pre
			class="overflow-hidden rounded-[20px] bg-term-bg p-5 font-mono text-xs leading-relaxed text-term-fg shadow-[0_30px_60px_-24px_rgb(13_14_13/0.45)] max-sm:hidden sm:p-6 sm:text-[13px]"><span
				class="text-term-muted">courses/our-platform/ship-with-argo-cd/task.yaml</span
			>

<span class="text-term-accent">title</span>: Ship the shop with Argo CD
<span class="text-term-accent">checks</span>:
  - <span class="text-term-accent">id</span>: synced
    <span class="text-term-accent">title</span>: The Application shop is Synced
    <span class="text-term-accent">k8s</span>:
      <span class="text-term-accent">kind</span>: application
      <span class="text-term-accent">name</span>: shop
      <span class="text-term-accent">namespace</span>: argocd
    <span class="text-term-accent">expect</span>: <span class="text-term-success"
				>object.status.sync.status == 'Synced'</span
			></pre>

		<div class="mx-auto h-10 w-0.5 overflow-hidden max-sm:hidden">
			<span class="flow block h-full w-full"></span>
		</div>

		<div class="rounded-2xl bg-surface p-5 ring-1 ring-line sm:p-6">
			<p class="flex items-center justify-between text-sm">
				<span class="font-semibold">Your lab</span>
				<span class="text-muted">k3s · kubectl · Helm</span>
			</p>
			<ul class="mt-4 flex flex-wrap gap-2">
				{#each tools as t, i (t)}
					<li
						class:chip={i < tools.length - 1}
						class="rounded-full bg-subtle px-3 py-1.5 text-sm font-medium ring-1 ring-line {i ===
						tools.length - 1
							? 'border border-dashed border-line-strong bg-transparent text-muted ring-0'
							: ''}"
						style:--d="{i * 0.5}s"
					>
						{t}
					</li>
				{/each}
			</ul>
			<p class="pass mt-5 flex items-center gap-3 rounded-xl bg-success-50 px-3.5 py-3 text-sm">
				<CircleCheck class="size-4 flex-none text-success-600" /> The Application shop is Synced
			</p>
		</div>
	</div>
</div>

<style>
	.flow {
		background: repeating-linear-gradient(
			to bottom,
			var(--color-accent-500) 0 6px,
			transparent 6px 12px
		);
		background-size: 100% 24px;
		animation: flow 0.8s linear infinite;
	}
	@keyframes flow {
		to {
			background-position: 0 24px;
		}
	}
	.chip {
		animation: lit 5s ease-in-out var(--d) infinite;
	}
	@keyframes lit {
		0%,
		30%,
		100% {
			background: var(--color-subtle);
			color: inherit;
		}
		8%,
		18% {
			background: var(--color-accent-600);
			color: #fff;
		}
	}
	.pass {
		animation: show 0.4s ease-out 1.2s both;
	}
	@keyframes show {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
