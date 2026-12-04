<script lang="ts">
	import Logo from './Logo.svelte';
	import { Check } from '@lucide/svelte';
	let { title, subtitle = '', children } = $props();
</script>

<div class="grid min-h-dvh lg:grid-cols-[1fr_480px]">
	<main class="flex items-center justify-center px-5 py-12">
		<div class="w-full max-w-sm">
			<Logo class="mb-10" />
			<h1 class="text-2xl font-semibold">{title}</h1>
			{#if subtitle}<p class="mt-2 text-sm text-muted">{subtitle}</p>{/if}
			<div class="mt-8">{@render children()}</div>
		</div>
	</main>
	<aside
		class="on-dark relative hidden overflow-hidden bg-term-bg p-12 text-term-fg lg:flex lg:flex-col lg:justify-between"
		aria-hidden="true"
	>
		<div class="absolute inset-0 grid-dots opacity-60"></div>
		<div
			class="relative rounded-xl border border-term-line bg-black/30 p-5 font-mono text-[13px] leading-6 text-term-fg"
		>
			<p><span class="text-term-accent">kubelab</span>:~# kubectl get nodes</p>
			<p class="text-term-muted">NAME STATUS ROLES AGE</p>
			<p>kubelab <span class="text-term-success">Ready</span> control-plane 9s</p>
			<p class="mt-3">
				<span class="text-term-accent">kubelab</span>:~# kubectl run web --image nginx
			</p>
			<p>pod/web created</p>
		</div>
		<ul class="relative space-y-4 text-sm text-term-fg">
			{#each ['A VM with Kubernetes and root, booted in about 20 seconds', 'Named checks that point at the broken part', '10 lab hours a month free, no credit card'] as t (t)}
				<li class="flex items-center gap-3"><Check class="size-4 text-term-success" /> {t}</li>
			{/each}
		</ul>
	</aside>
</div>
