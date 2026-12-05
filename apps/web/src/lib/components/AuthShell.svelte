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
		class="hidden bg-accent-600 p-12 text-white lg:flex lg:flex-col lg:justify-center"
		aria-hidden="true"
	>
		<ul class="space-y-4 text-base font-medium">
			{#each ['A VM with Kubernetes and root, booted in about 20 seconds', 'Named checks that point at the broken part', '10 lab hours a month free, no credit card'] as t (t)}
				<li class="flex items-center gap-3">
					<Check class="size-5 shrink-0 text-pop-yellow" />
					{t}
				</li>
			{/each}
		</ul>
	</aside>
</div>
