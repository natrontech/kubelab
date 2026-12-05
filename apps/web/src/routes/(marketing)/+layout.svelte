<script lang="ts">
	import { Menu, X } from '@lucide/svelte';
	import Logo from '#lib/components/Logo.svelte';
	import NewsletterForm from '#lib/components/NewsletterForm.svelte';
	import { page } from '$app/state';

	let { data, children } = $props();
	let scrolled = $state(false);
	let open = $state(false);
	// Over the blue hero the header goes white until the page scrolls.
	const onBlue = $derived(page.url.pathname === '/' && !scrolled && !open);
	const links = [
		{ href: '/courses', label: 'Courses' },
		{ href: '/pricing', label: 'Pricing' },
		{ href: '/workshops', label: 'Workshops' }
	];
	$effect(() => {
		void page.url.pathname;
		open = false;
	});
</script>

<svelte:window
	onscroll={() => (scrolled = scrollY > 8)}
	onkeydown={(e) => e.key === 'Escape' && (open = false)}
/>

<header
	class="sticky top-0 z-40 transition-colors {scrolled || open
		? 'bg-surface/80 shadow-[inset_0_-1px_0_var(--color-line)] backdrop-blur'
		: ''} {onBlue ? 'on-dark text-white' : ''}"
>
	<div class="mx-auto flex h-topbar max-w-page items-center gap-8 px-4 md:px-8">
		<Logo inverse={onBlue} />
		<nav
			class="hidden gap-6 text-sm font-medium md:flex {onBlue ? 'text-white' : 'text-fg-2'}"
			aria-label="Main"
		>
			{#each links as l (l.href)}<a
					href={l.href}
					class={onBlue ? 'hover:underline' : 'hover:text-fg'}
				>
					{l.label}
				</a>{/each}
		</nav>
		<div class="ml-auto flex items-center gap-2">
			{#if data.user}
				<a href="/app" class="btn-primary btn-sm">Open KubeLab</a>
			{:else}
				<a
					href="/login"
					class="btn-ghost hidden btn-sm sm:inline-flex {onBlue
						? 'text-white hover:bg-white/10 hover:text-white'
						: ''}"
				>
					Log in
				</a>
				<a
					href="/signup"
					class="btn-sm {onBlue
						? 'btn bg-white text-accent-700 hover:bg-accent-50'
						: 'btn-primary'} plausible-event-name=Start+free plausible-event-position=nav"
				>
					Start free
				</a>
			{/if}
			<button
				class="btn-ghost btn-sm md:hidden"
				onclick={() => (open = !open)}
				aria-expanded={open}
				aria-label="Menu"
			>
				{#if open}<X class="size-5" />{:else}<Menu class="size-5" />{/if}
			</button>
		</div>
	</div>
	{#if open}
		<nav class="border-t border-line bg-surface px-4 py-3 md:hidden" aria-label="Mobile">
			{#each links as l (l.href)}<a
					href={l.href}
					class="block rounded-md px-3 py-2.5 font-medium hover:bg-subtle"
				>
					{l.label}
				</a>{/each}
			{#if !data.user}<a
					href="/login"
					class="block rounded-md px-3 py-2.5 font-medium hover:bg-subtle"
				>
					Log in
				</a>{/if}
		</nav>
	{/if}
</header>

<main>{@render children()}</main>

<footer class="mt-24 border-t border-line bg-surface">
	<div class="mx-auto grid max-w-page gap-8 px-4 py-12 sm:grid-cols-2 md:grid-cols-6 md:px-8">
		<div class="sm:col-span-2">
			<Logo />
			<p class="mt-6 text-sm font-medium">Newsletter</p>
			<p class="mt-1 text-sm text-fg-2">New labs and one practice tip, at most once a month.</p>
			<div class="mt-3 max-w-sm"><NewsletterForm id="footer" captcha={data.captcha} /></div>
		</div>
		{#each [['Product', [['Courses', '/courses'], ['Pricing', '/pricing'], ['Workshops', '/workshops'], ['Help', '/help'], ['Changelog', '/changelog']]], ['Company', [['Natron Tech AG', 'https://natron.ch'], ['Contact', 'mailto:hello@kubelab.ch'], ['Support', 'mailto:support@kubelab.ch']]], ['Legal', [['Privacy', '/legal/privacy'], ['Terms', '/legal/terms'], ['Imprint', '/legal/imprint'], ['Subprocessors', '/legal/subprocessors']]], ['Source', [['GitHub', 'https://github.com/natrontech/kubelab']]]] as [title, items] (title)}
			<div>
				<p class="text-xs font-medium text-muted">{title}</p>
				<ul class="mt-3 space-y-2 text-sm">
					{#each items as [label, href] (label)}<li>
							<a {href} class="text-fg-2 hover:text-fg">{label}</a>
						</li>{/each}
				</ul>
			</div>
		{/each}
	</div>
	<div
		class="mx-auto max-w-page space-y-1 border-t border-line px-4 py-6 text-xs text-muted md:px-8"
	>
		<p>© 2026 Natron Tech AG, Bern, Switzerland</p>
		<p>
			CKA, CKAD and CKS are trademarks of The Linux Foundation. KubeLab is not affiliated with The
			Linux Foundation.
		</p>
	</div>
</footer>
