<script lang="ts">
	import { page } from '$app/state';
	import { Bell, CreditCard, KeyRound, ShieldCheck, User, Users } from '@lucide/svelte';

	let { data, children } = $props();
	const items = $derived([
		{ href: '/app/settings/profile', label: 'Profile', icon: User },
		{ href: '/app/settings/account', label: 'Account', icon: KeyRound },
		{ href: '/app/settings/security', label: 'Security', icon: ShieldCheck },
		{ href: '/app/settings/notifications', label: 'Notifications', icon: Bell },
		{ href: '/app/settings/billing', label: 'Billing', icon: CreditCard },
		// Billing links a learner without a team here too: the menu then shows where they are.
		...(data.teamAdmin || page.url.pathname.startsWith('/app/settings/team')
			? [{ href: '/app/settings/team', label: 'Team', icon: Users }]
			: [])
	]);
</script>

<h1 class="text-2xl font-semibold">Settings</h1>

<div class="mt-6 flex flex-col gap-6 md:flex-row md:gap-10">
	<nav aria-label="Settings" class="md:w-[200px] md:shrink-0">
		<ul class="flex flex-wrap gap-1 md:flex-col">
			{#each items as i (i.href)}
				{@const current = page.url.pathname.startsWith(i.href)}
				<li>
					<a
						href={i.href}
						aria-current={current ? 'page' : undefined}
						class="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap {current
							? 'bg-accent-50 text-accent-700'
							: 'text-fg-2 hover:bg-subtle hover:text-fg'}"
					>
						<i.icon class="size-4" aria-hidden="true" />
						{i.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
	<div class="min-w-0 flex-1 md:max-w-2xl">
		{@render children()}
	</div>
</div>
