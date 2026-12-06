<script lang="ts">
	import Logo from './Logo.svelte';
	import { Check } from '@lucide/svelte';
	import { href } from '#lib/i18n.ts';
	import { plans } from '#lib/plans.ts';
	import { m } from '#lib/paraglide/messages.js';
	let { title, subtitle = '', children } = $props();
	const perks = [
		m.auth_perk_cluster(),
		m.auth_perk_checks(),
		m.auth_perk_free({ hours: plans.free.hours })
	];
</script>

<div class="grid min-h-dvh lg:grid-cols-[1fr_480px]">
	<main class="flex items-center justify-center px-5 py-12">
		<div class="w-full max-w-sm">
			<Logo class="mb-10" href={href('/')} />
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
			{#each perks as t (t)}
				<li class="flex items-center gap-3">
					<Check class="size-5 shrink-0 text-pop-yellow" />
					{t}
				</li>
			{/each}
		</ul>
	</aside>
</div>
