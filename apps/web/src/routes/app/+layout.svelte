<script lang="ts">
	import SkipLink from '#lib/components/SkipLink.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { BookOpen, Flame, LogOut, Search, Settings, Shield, Users } from '@lucide/svelte';
	import { onMount, untrack } from 'svelte';
	import LabControl from '#lib/components/LabControl.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import SearchPalette from '#lib/components/SearchPalette.svelte';
	import Support from '#lib/components/Support.svelte';
	import WhatsNew from '#lib/components/WhatsNew.svelte';
	import { authClient } from '#lib/auth-client.ts';
	import { Env, setAppLab } from '#lib/env.svelte.ts';
	import { net } from '#lib/net.svelte.ts';
	import { xpForLevel } from '#lib/plans.ts';

	let { data, children } = $props();
	const env = setAppLab(new Env(untrack(() => data.lab)));
	onMount(() => {
		if (env.state !== 'none') env.poll();
		return env.watch();
	});
	// Reloaded page data brings the lab along: hours just bought, say.
	$effect(() => {
		const s = data.lab;
		untrack(() => env.sync(s));
	});
	const labOn = $derived(env.state !== 'none');
	// After a stop the control says so for a moment, then goes.
	let justStopped = $state(false);
	let wasOn = false;
	$effect(() => {
		if (wasOn && !labOn) justStopped = true;
		wasOn = labOn;
		if (!justStopped) return;
		const t = setTimeout(() => (justStopped = false), 8000);
		return () => clearTimeout(t);
	});
	// The dashboard shows the lab in full, so the control only appears elsewhere.
	const showLab = $derived((labOn || justStopped) && page.url.pathname !== '/app');
	const labHref = $derived(
		labOn && data.labExercise ? `/app/learn/${data.labExercise}` : undefined
	);
	let menu = $state(false);
	let trigger = $state<HTMLButtonElement>();
	let palette = $state<SearchPalette>();

	// Ctrl K or ⌘K anywhere, "/" when the learner is not typing.
	function onkeydown(e: KeyboardEvent) {
		// The menu is a disclosure of links: Escape closes it and returns to its button.
		if (e.key === 'Escape' && menu) {
			menu = false;
			trigger?.focus();
		}
		const t = e.target as HTMLElement;
		const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
		if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
			e.preventDefault();
			menu = false;
			palette?.open();
		}
	}

	const links = $derived([
		{ href: '/app', label: 'Home' },
		{ href: '/app/exams', label: 'Exams' },
		data.teach
			? { href: '/app/teach', label: 'Teach' }
			: { href: '/join', label: 'Join a workshop' }
	]);
	const active = (href: string) =>
		href === '/app' ? page.url.pathname === '/app' : page.url.pathname.startsWith(href);
	const lvlFrom = $derived(xpForLevel(data.level));
	const lvlPct = $derived(
		Math.round(((data.xp - lvlFrom) / (xpForLevel(data.level + 1) - lvlFrom)) * 100)
	);
	const initials = $derived((data.me.name || data.me.email).slice(0, 1).toUpperCase());

	async function signOut() {
		await authClient.signOut();
		// The header reads the session from the root load: run it again, so it shows the
		// real state, also when the sign-out failed.
		goto('/', { refreshAll: true });
	}
</script>

<svelte:window {onkeydown} />
<SearchPalette bind:this={palette} />
<SkipLink />

<header class="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
	<div class="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
		<Logo href="/app" />
		<nav class="hidden gap-1 sm:flex" aria-label="Main">
			{#each links as l (l.href)}
				<a
					href={l.href}
					class="rounded-md px-3 py-1.5 text-sm font-medium {active(l.href)
						? 'bg-subtle text-fg'
						: 'text-muted hover:text-fg'}"
					aria-current={active(l.href) ? 'page' : undefined}
				>
					{l.label}
				</a>
			{/each}
		</nav>
		<div class="ml-auto flex items-center gap-2 text-sm">
			<button
				class="flex h-8 items-center gap-2 rounded-md border border-line px-2 text-muted hover:border-line-strong hover:text-fg {showLab
					? ''
					: 'md:w-56'}"
				onclick={() => palette?.open()}
				aria-label="Search courses and exercises"
				aria-keyshortcuts="Control+K Meta+K /"
			>
				<Search class="size-4" aria-hidden="true" />
				{#if !showLab}
					<span class="hidden md:inline">Search</span>
					<kbd class="ml-auto hidden kbd md:inline">/</kbd>
				{/if}
			</button>
			<!-- The dashboard shows the same in full, so the chip only appears elsewhere. -->
			{#if page.url.pathname !== '/app'}
				<a
					href="/app#progress"
					class="hidden h-8 items-center gap-2.5 rounded-full border border-line py-1 pr-3 pl-1 text-xs font-medium text-fg-2 transition-colors hover:border-accent-200 hover:bg-accent-50 hover:text-fg sm:inline-flex"
				>
					<span class="sr-only">
						Level {data.level}, {lvlPct}% to the next level, streak {data.streak}
						{data.streak === 1 ? 'day' : 'days'}
					</span>
					<span
						class="grid size-6 place-items-center rounded-full font-mono text-[11px] font-semibold text-accent-700"
						style="background: radial-gradient(var(--color-surface) 58%, transparent 60%), conic-gradient(var(--color-accent-500) {lvlPct}%, var(--color-accent-100) 0)"
						aria-hidden="true"
					>
						{data.level}
					</span>
					<span class="flex items-center gap-1 tabular-nums" aria-hidden="true">
						<Flame class="size-3.5 {data.streak ? 'text-warning-500' : 'text-faint'}" />
						{data.streak}
					</span>
				</a>
			{/if}
			{#if showLab}<div class="max-xl:hidden"><LabControl {env} href={labHref} /></div>{/if}
			<Support
				class="flex h-8 items-center gap-1.5 rounded-md border border-line px-2 text-muted hover:border-line-strong hover:text-fg"
			/>
			<WhatsNew items={data.whatsNew.items} unseen={data.whatsNew.unseen} />
			<div class="relative">
				<button
					class="flex size-9 items-center justify-center rounded-full border border-line bg-canvas font-semibold"
					bind:this={trigger}
					onclick={() => (menu = !menu)}
					aria-expanded={menu}
					aria-controls="account-menu"
					aria-label="Account menu"
				>
					{#if data.me.image}<img
							src={data.me.image}
							alt=""
							class="size-9 rounded-full"
						/>{:else}{initials}{/if}
				</button>
				{#if menu}
					<!-- A click outside closes the menu. Keyboards use Escape, so it stays out of the tab order. -->
					<button
						class="fixed inset-0 z-10 cursor-default"
						tabindex="-1"
						aria-hidden="true"
						onclick={() => (menu = false)}
					></button>
					<div
						id="account-menu"
						class="absolute right-0 z-20 mt-2 w-60 animate-fade-up card p-1.5 shadow-md"
						{@attach (el) => el.querySelector('a')?.focus()}
					>
						<div class="px-3 py-2">
							<p class="truncate text-sm font-medium">{data.me.name}</p>
							<p class="truncate text-xs text-muted">{data.me.email}</p>
							<p class="mt-1 text-xs text-muted">{data.planName} plan</p>
						</div>
						<hr class="my-1 border-line" />
						<a
							href="/app/settings"
							class="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-subtle"
							onclick={() => (menu = false)}
						>
							<Settings class="size-4" /> Settings and billing
						</a>
						{#if data.teamAdmin}<a
								href="/app/team"
								class="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-subtle"
								onclick={() => (menu = false)}
							>
								<Users class="size-4" /> Team
							</a>{/if}
						<a
							href="/help"
							class="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-subtle"
							onclick={() => (menu = false)}
						>
							<BookOpen class="size-4" /> Docs
						</a>
						{#if data.me.role === 'admin'}<a
								href="/admin"
								class="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-subtle"
								onclick={() => (menu = false)}
							>
								<Shield class="size-4" /> Admin
							</a>{/if}
						<button
							class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-subtle"
							onclick={signOut}
						>
							<LogOut class="size-4" /> Sign out
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>
	<nav class="flex gap-1 border-t border-line px-3 py-1.5 sm:hidden" aria-label="Main mobile">
		{#each links as l (l.href)}
			<a
				href={l.href}
				class="rounded-md px-3 py-1.5 text-sm font-medium {active(l.href)
					? 'bg-canvas text-fg'
					: 'text-muted'}"
			>
				{l.label}
			</a>
		{/each}
	</nav>
</header>
<!-- Below xl the header has no room for it. -->
{#if showLab}
	<div class="flex justify-center border-b border-line bg-surface px-5 py-2 xl:hidden">
		<LabControl {env} href={labHref} wide />
	</div>
{/if}
<!-- In the page from the start, so a screen reader announces each change. -->
<p class="sr-only" role="status">{labOn || justStopped ? `Lab: ${env.pill.text}` : ''}</p>

{#if !data.me.verified}
	<div
		class="border-b border-warning-200 bg-warning-50 px-5 py-2 text-center text-sm text-warning-700"
	>
		Confirm your email to start a lab. Check your inbox for the link.
	</div>
{/if}
<!-- Offline, the root layout says so. -->
{#if env.error && labOn && net.online}
	<div
		class="border-b border-danger-200 bg-danger-50 px-5 py-2 text-center text-sm text-danger-700"
		role="alert"
	>
		{env.error}
	</div>
{/if}
{#if data.paymentFailed}
	<div
		class="border-b border-danger-200 bg-danger-50 px-5 py-2 text-center text-sm text-danger-700"
		role="alert"
	>
		Your last payment failed. Update your payment method to keep your plan.
		<a class="ml-1 font-medium underline" href="/app/settings/billing">Update</a>
	</div>
{/if}

<main id="main" class="mx-auto max-w-6xl px-5 py-8">
	{@render children()}
</main>
