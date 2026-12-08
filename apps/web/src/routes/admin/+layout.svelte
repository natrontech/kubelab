<script lang="ts">
	import SkipLink from '#lib/components/SkipLink.svelte';
	import { afterNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import {
		Activity,
		ArrowLeft,
		Banknote,
		BookOpen,
		Bot,
		Building2,
		Bug,
		ChartLine,
		Inbox,
		LayoutDashboard,
		Loader,
		Mail,
		Menu,
		Presentation,
		Server,
		Users,
		X
	} from '@lucide/svelte';
	import Logo from '#lib/components/Logo.svelte';
	import AdminAlerts from '#lib/components/admin/AdminAlerts.svelte';

	let { data, children } = $props();

	// A { heading } starts a group; the links after it belong to it.
	// ponytail: Feature flags (nothing reads one yet) and Abuse from the brief come later.
	const links: ({ heading: string } | { href: string; label: string; icon: typeof Users })[] = [
		{ href: '/admin', label: 'Overview', icon: LayoutDashboard },
		{ heading: 'Customers' },
		{ href: '/admin/users', label: 'Users', icon: Users },
		{ href: '/admin/orgs', label: 'Organizations', icon: Building2 },
		{ href: '/admin/workshops', label: 'Workshops', icon: Presentation },
		{ href: '/admin/support', label: 'Support', icon: Inbox },
		{ heading: 'Business' },
		{ href: '/admin/insights', label: 'Insights', icon: ChartLine },
		{ href: '/admin/finance', label: 'Finance', icon: Banknote },
		{ heading: 'Platform' },
		{ href: '/admin/fleet', label: 'Fleet', icon: Server },
		{ href: '/admin/system', label: 'System', icon: Activity },
		{ href: '/admin/errors', label: 'Errors', icon: Bug },
		{ href: '/admin/content', label: 'Content', icon: BookOpen },
		{ href: '/admin/newsletter', label: 'Newsletter', icon: Mail },
		{ href: '/admin/claude', label: 'Claude', icon: Bot }
	];
	type Link = Exclude<(typeof links)[number], { heading: string }>;
	const groups = links.reduce<{ heading?: string; links: Link[] }[]>(
		(gs, l) => {
			if ('heading' in l) gs.push({ heading: l.heading, links: [] });
			else gs[gs.length - 1].links.push(l);
			return gs;
		},
		[{ links: [] }]
	);

	const active = (href: string) =>
		href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname.startsWith(href);
	const current = $derived(
		links.find((l): l is Link => 'href' in l && active(l.href))?.label ?? 'Admin'
	);

	// Phones: the menu folds away and closes after each navigation.
	let menu = $state(false);
	afterNavigate(() => (menu = false));
</script>

<SkipLink />
<div class="md:flex">
	<aside
		class="sticky top-0 z-30 border-b border-line bg-surface md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-r md:border-b-0"
	>
		<div class="flex h-14 items-center gap-2 px-4">
			<Logo href="/admin" />
			<span class="rounded-xs bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">
				Admin
			</span>
			{#if navigating.to}
				<span class="ml-auto text-muted" role="status">
					<Loader class="size-4 animate-spin" aria-hidden="true" />
					<span class="sr-only">Loading</span>
				</span>
			{/if}
			<button
				class="btn-ghost btn-sm md:hidden {navigating.to ? '' : 'ml-auto'}"
				aria-expanded={menu}
				aria-controls="admin-nav"
				onclick={() => (menu = !menu)}
			>
				{#if menu}<X class="size-4" aria-hidden="true" />{:else}<Menu
						class="size-4"
						aria-hidden="true"
					/>{/if}
				<span class="sr-only">Menu:</span>
				{current}
			</button>
		</div>
		<nav
			id="admin-nav"
			class="{menu
				? ''
				: 'hidden'} max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-line px-3 pb-3 md:block md:max-h-none md:flex-1 md:border-t-0"
			aria-label="Admin"
		>
			{#each groups as g, i (g.heading ?? i)}
				{#if g.heading}
					<h2 id="nav-{i}" class="mt-5 mb-1 px-3 text-xs font-medium text-muted">{g.heading}</h2>
				{/if}
				<ul
					class="space-y-0.5 {g.heading ? '' : 'mt-3'}"
					aria-labelledby={g.heading ? `nav-${i}` : undefined}
				>
					{#each g.links as l (l.href)}
						<li>
							<a
								href={l.href}
								class="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm font-medium {active(
									l.href
								)
									? 'bg-accent-50 text-accent-700'
									: 'text-fg-2 hover:bg-subtle hover:text-fg'}"
								aria-current={active(l.href) ? 'page' : undefined}
							>
								<l.icon class="size-4" aria-hidden="true" />
								{l.label}
							</a>
						</li>
					{/each}
				</ul>
			{/each}
			<div class="mt-6 border-t border-line px-3 pt-4 md:hidden">
				<a href="/app" class="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
					<ArrowLeft class="size-4" aria-hidden="true" /> Back to the app
				</a>
			</div>
		</nav>
		<div class="hidden border-t border-line px-6 py-4 text-sm md:block">
			<p class="truncate text-muted">Signed in as <span class="text-fg">{data.me.name}</span></p>
			<a href="/app" class="mt-2 inline-flex items-center gap-1.5 text-muted hover:text-fg">
				<ArrowLeft class="size-4" aria-hidden="true" /> Back to the app
			</a>
		</div>
	</aside>
	<main id="main" class="min-w-0 flex-1 px-4 py-8 md:px-8" aria-busy={Boolean(navigating.to)}>
		<div class="mx-auto max-w-page">
			<AdminAlerts />
			{@render children()}
		</div>
	</main>
</div>
