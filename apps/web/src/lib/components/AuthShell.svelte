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
		class="relative hidden overflow-hidden bg-accent-600 p-12 text-white lg:flex lg:flex-col lg:justify-between"
		aria-hidden="true"
	>
		<div class="relative h-72">
			<div class="absolute top-4 left-6 tile size-32 -rotate-12 bg-pop-yellow text-3xl text-fg">
				pod
			</div>
			<div
				class="absolute top-0 right-6 tile size-40 rotate-[9deg] bg-white text-4xl text-accent-600"
			>
				k8s
			</div>
			<div
				class="absolute top-44 left-16 tile h-24 w-56 -rotate-[4deg] bg-term-bg font-mono text-2xl text-term-success"
			>
				✓ Ready
			</div>
		</div>
		<ul class="relative space-y-4 text-base font-medium">
			{#each ['A VM with Kubernetes and root, booted in about 20 seconds', 'Named checks that point at the broken part', '10 lab hours a month free, no credit card'] as t (t)}
				<li class="flex items-center gap-3"><Check class="size-5 text-pop-yellow" /> {t}</li>
			{/each}
		</ul>
	</aside>
</div>
