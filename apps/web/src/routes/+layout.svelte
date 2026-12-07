<script lang="ts">
	import './layout.css';
	import { LAB_GATEWAY_WS, PUBLIC_PLAUSIBLE_DOMAIN } from '$app/env/public';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import Feedback from '#lib/components/Feedback.svelte';
	import ImpersonationBanner from '#lib/components/ImpersonationBanner.svelte';
	import { afterNavigate, beforeNavigate, goto, onNavigate } from '$app/navigation';
	import { goal, tracked, urlGoals } from '#lib/goals.ts';
	import { navigating, page } from '$app/state';
	import { WifiOff } from '@lucide/svelte';
	import { net } from '#lib/net.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { children, data } = $props();
	void LAB_GATEWAY_WS;

	// Streaks and reminder mails use the browser's time zone until the learner picks one.
	// Posted here, not in /app: a workshop participant may only see /join and the exercise page.
	const me = $derived(data.impersonating ? undefined : data.user?.id);
	$effect(() => {
		if (me)
			fetch('/app/timezone', {
				method: 'POST',
				body: Intl.DateTimeFormat().resolvedOptions().timeZone
			}).catch(() => {});
	});

	// A thin bar when page data takes longer than 150 ms, so a click never looks ignored.
	let slow = $state(false);
	$effect(() => {
		if (!navigating.to) return void (slow = false);
		const t = setTimeout(() => (slow = true), 150);
		return () => clearTimeout(t);
	});

	// The language comes from the URL during server rendering only (ADR 0013). A link to the
	// other language loads the page fresh, so its text and <html lang> follow.
	const german = (u: URL) => /^\/de(\/|$)/.test(u.pathname);
	beforeNavigate(({ to, from, cancel, willUnload }) => {
		if (willUnload || !to?.url || !from?.url || german(to.url) === german(from.url)) return;
		cancel();
		location.href = to.url.href;
	});

	// Offline, a page whose data cannot load falls back to a full load: the browser's error
	// page replaces a working one. Stay put instead; the banner says why.
	beforeNavigate(({ to, willUnload, cancel }) => {
		if (!net.online && !willUnload && to && to.url.pathname !== page.url.pathname) cancel();
	});

	// Funnel goals that a redirect marked in the URL (welcome=…, plan=…), counted once.
	afterNavigate(({ to }) => {
		if (!to) return;
		const { goals, clean } = urlGoals(to.url);
		for (const [name, props] of goals) goal(name, props);
		if (clean) goto(clean, { state: page.state, shallow: true, replace: true });
	});

	// Cross-fade between pages where the browser supports it. Reduced motion skips it.
	onNavigate((nav) => {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
			return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await nav.complete;
			});
		});
	});
</script>

<svelte:head>
	<!-- A file, not inlined: search engines fetch the icon by URL. -->
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	{#if PUBLIC_PLAUSIBLE_DOMAIN && tracked(page.url.pathname)}
		<script
			defer
			data-domain={PUBLIC_PLAUSIBLE_DOMAIN}
			src="https://plausible.io/js/script.tagged-events.js"
		></script>
	{/if}
</svelte:head>

{#if slow}
	<div
		class="fixed inset-x-0 top-0 z-60 h-0.5 overflow-hidden bg-accent-100"
		role="progressbar"
		aria-label={m.nav_loading()}
	>
		<div class="nav-bar h-full w-1/3 bg-accent-600"></div>
	</div>
{/if}

{@render children()}

<ConfirmDialog />

<!-- The lab page shows the same in its status pill. pointer-events-none: never blocks a click. -->
{#if !net.online && !page.route.id?.startsWith('/app/learn')}
	<p
		class="pointer-events-none fixed bottom-4 left-1/2 z-60 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm shadow-md"
		role="status"
	>
		<WifiOff class="size-4 text-warning-500" aria-hidden="true" />
		{m.net_offline_banner()}
	</p>
{/if}

{#if data.impersonating && data.user}
	<ImpersonationBanner name={data.user.name} email={data.user.email} />
{/if}

{#if data.feedback}
	<Feedback />
{/if}

<style>
	.nav-bar {
		animation: nav 1.1s ease-in-out infinite;
	}
	@keyframes nav {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(300%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.nav-bar {
			width: 100%;
			animation: none;
		}
	}
</style>
