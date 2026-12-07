<script lang="ts">
	import SkipLink from '#lib/components/SkipLink.svelte';
	import { navigating, page } from '$app/state';
	import {
		Activity,
		ArrowLeft,
		Banknote,
		BookOpen,
		Building2,
		Bug,
		ChartLine,
		Inbox,
		LayoutDashboard,
		Loader,
		Mail,
		Presentation,
		Server,
		Users
	} from '@lucide/svelte';
	import Logo from '#lib/components/Logo.svelte';

	let { children } = $props();

	// ponytail: Feature flags (nothing reads one yet) and Abuse from the brief come later.
	const links = [
		{ href: '/admin', label: 'Overview', icon: LayoutDashboard },
		{ href: '/admin/insights', label: 'Insights', icon: ChartLine },
		{ href: '/admin/users', label: 'Users', icon: Users },
		{ href: '/admin/orgs', label: 'Organizations', icon: Building2 },
		{ href: '/admin/finance', label: 'Finance', icon: Banknote },
		{ href: '/admin/workshops', label: 'Workshops', icon: Presentation },
		{ href: '/admin/content', label: 'Content', icon: BookOpen },
		{ href: '/admin/fleet', label: 'Fleet', icon: Server },
		{ href: '/admin/system', label: 'System', icon: Activity },
		{ href: '/admin/errors', label: 'Errors', icon: Bug },
		{ href: '/admin/support', label: 'Support', icon: Inbox },
		{ href: '/admin/newsletter', label: 'Newsletter', icon: Mail }
	];
	const active = (href: string) =>
		href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname.startsWith(href);
</script>

<SkipLink />
<header class="sticky top-0 z-30 border-b border-line bg-surface">
	<div class="flex h-14 items-center gap-4 px-4 md:px-6">
		<Logo href="/app" />
		<span class="rounded-xs bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">
			Admin
		</span>
		{#if navigating.to}
			<span class="flex items-center gap-1.5 text-sm text-muted" role="status">
				<Loader class="size-4 animate-spin" aria-hidden="true" /> Loading
			</span>
		{/if}
		<a href="/app" class="ml-auto inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
			<ArrowLeft class="size-4" aria-hidden="true" /> Back to the app
		</a>
	</div>
</header>

<div class="md:flex">
	<nav
		class="border-b border-line bg-surface p-3 md:sticky md:top-14 md:h-[calc(100dvh-3.5rem)] md:w-60 md:shrink-0 md:border-r md:border-b-0"
		aria-label="Admin"
	>
		<ul class="flex gap-1 overflow-x-auto md:flex-col">
			{#each links as l (l.href)}
				<li>
					<a
						href={l.href}
						class="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap {active(
							l.href
						)
							? 'bg-accent-50 text-accent-700'
							: 'text-fg-2 hover:bg-subtle hover:text-fg'}"
						aria-current={active(l.href) ? 'page' : undefined}
					>
						<l.icon class="size-5" aria-hidden="true" />
						{l.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
	<main id="main" class="min-w-0 flex-1 px-4 py-8 md:px-8" aria-busy={Boolean(navigating.to)}>
		<div class="mx-auto max-w-page">
			{@render children()}
		</div>
	</main>
</div>
