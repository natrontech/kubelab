<script lang="ts">
	import SkipLink from '#lib/components/SkipLink.svelte';
	import { Menu, X } from '@lucide/svelte';
	import Logo from '#lib/components/Logo.svelte';
	import NewsletterForm from '#lib/components/NewsletterForm.svelte';
	import { page } from '$app/state';
	import { href, versions } from '#lib/i18n.ts';
	import { EXAM_PAGES } from '#lib/curriculum.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	let { data, children } = $props();
	let scrolled = $state(false);
	let open = $state(false);
	let menu = $state<HTMLElement>();
	const v = $derived(versions(page.url.pathname));
	// The other language of this page, when it has one. A full load switches the language.
	const de = getLocale() === 'de';
	const other = $derived(
		v.de &&
			(de
				? { href: v.en, lang: 'en', label: 'English' }
				: { href: v.de, lang: 'de', label: 'Deutsch' })
	);
	// The landing and the newsletter page have their own form: no second one in the footer.
	const ownForm = $derived(v.en === '/' || v.en === '/newsletter');
	// Over the blue hero the header goes white until the page scrolls.
	const onBlue = $derived(v.en === '/' && !scrolled && !open);
	const links = [
		{ href: href('/courses'), label: m.nav_courses() },
		{ href: href('/pricing'), label: m.nav_pricing() },
		{ href: href('/workshops'), label: m.nav_workshops() }
	];
	const footer: [string, [string, string][]][] = [
		[
			m.footer_product(),
			[
				[m.nav_courses(), href('/courses')],
				// /ckad, /cka and /cks: English only, linked from both languages.
				...EXAM_PAGES.map((x): [string, string] => [
					m.footer_exam({ exam: x.toUpperCase() }),
					`/${x}`
				]),
				[m.nav_pricing(), href('/pricing')],
				[m.nav_workshops(), href('/workshops')],
				[m.nav_help(), href('/help')],
				[m.nav_changelog(), href('/changelog')]
			]
		],
		[
			m.footer_company(),
			[
				['Natron Tech AG', 'https://natron.ch'],
				[m.footer_contact(), 'mailto:hello@kubelab.ch'],
				[m.footer_support(), 'mailto:support@kubelab.ch']
			]
		],
		[
			m.footer_legal(),
			[
				[m.footer_privacy(), href('/legal/privacy')],
				[m.footer_terms(), href('/legal/terms')],
				[m.footer_imprint(), href('/legal/imprint')],
				[m.footer_subprocessors(), href('/legal/subprocessors')],
				[m.footer_cancel(), href('/cancel')]
			]
		],
		[m.footer_source(), [['GitHub', 'https://github.com/natrontech/kubelab']]]
	];
	// A link in the menu navigates without a page load: close it then.
	$effect(() => {
		void page.url.pathname;
		if (menu?.matches(':popover-open')) menu.hidePopover();
	});
</script>

<svelte:window onscroll={() => (scrolled = scrollY > 8)} />
<SkipLink />

<header
	class="sticky top-0 z-40 transition-colors {scrolled || open
		? 'bg-surface/80 shadow-[inset_0_-1px_0_var(--color-line)] backdrop-blur'
		: ''} {onBlue ? 'on-dark text-white' : ''}"
>
	<div class="mx-auto flex h-topbar max-w-page items-center gap-2 px-4 md:gap-8 md:px-8">
		<Logo href={href('/')} inverse={onBlue} />
		<nav
			class="hidden gap-6 text-sm font-medium md:flex {onBlue ? 'text-white' : 'text-fg-2'}"
			aria-label={m.nav_main()}
		>
			{#each links as l (l.href)}<a
					href={l.href}
					class={onBlue ? 'hover:underline' : 'hover:text-fg'}
				>
					{l.label}
				</a>{/each}
		</nav>
		<div class="ml-auto flex items-center gap-2">
			{#if other}<a
					href={other.href}
					hreflang={other.lang}
					lang={other.lang}
					class="btn-ghost hidden btn-sm sm:inline-flex {onBlue
						? 'text-white hover:bg-white/10 hover:text-white'
						: ''}"
				>
					{other.label}
				</a>{/if}
			{#if data.user}
				<a href="/app" class="btn-primary btn-sm">{m.nav_open()}</a>
			{:else}
				<a
					href={href('/login')}
					class="btn-ghost hidden btn-sm sm:inline-flex {onBlue
						? 'text-white hover:bg-white/10 hover:text-white'
						: ''}"
				>
					{m.nav_login()}
				</a>
				<a
					href={href('/signup')}
					class="btn-sm {onBlue
						? 'btn bg-white text-accent-700 hover:bg-accent-50'
						: 'btn-primary'} plausible-event-name=Start+free plausible-event-position=nav"
				>
					{m.cta_start_free()}
				</a>
			{/if}
			<!-- A native popover: it opens before the page script has loaded, and
			     closes on Escape and on a tap outside. -->
			<button
				popovertarget="mobile-nav"
				class="btn-ghost btn-sm md:hidden {onBlue
					? 'text-white hover:bg-white/10 hover:text-white'
					: ''}"
				aria-label={m.nav_menu()}
			>
				{#if open}<X class="size-5" />{:else}<Menu class="size-5" />{/if}
			</button>
		</div>
	</div>
	<nav
		id="mobile-nav"
		popover
		bind:this={menu}
		ontoggle={(e) => (open = e.newState === 'open')}
		class="inset-x-0 top-topbar bottom-auto m-0 w-full border-0 border-t border-line bg-surface px-4 py-3 text-fg shadow-md md:hidden"
		aria-label={m.nav_mobile()}
	>
		{#each links as l (l.href)}<a
				href={l.href}
				class="block rounded-md px-3 py-2.5 font-medium hover:bg-subtle"
			>
				{l.label}
			</a>{/each}
		{#if !data.user}<a
				href={href('/login')}
				class="block rounded-md px-3 py-2.5 font-medium hover:bg-subtle"
			>
				{m.nav_login()}
			</a>{/if}
		{#if other}<a
				href={other.href}
				hreflang={other.lang}
				lang={other.lang}
				class="block rounded-md px-3 py-2.5 font-medium hover:bg-subtle"
			>
				{other.label}
			</a>{/if}
	</nav>
</header>

<main id="main">{@render children()}</main>

<footer class="mt-24 border-t border-line bg-surface">
	<!-- Six columns only from lg: on a tablet the newsletter gets its own row, else its field shrinks to 105 px.
	     Two link groups a row on a phone: one column made the footer taller than the screen. -->
	<div
		class="mx-auto grid max-w-page grid-cols-2 gap-8 px-4 py-12 md:grid-cols-4 md:px-8 lg:grid-cols-6"
	>
		<div class="col-span-2 md:col-span-4 lg:col-span-2">
			<Logo href={href('/')} />
			{#if !ownForm}
				<p class="mt-6 text-sm font-medium">{m.footer_newsletter()}</p>
				<p class="mt-1 text-sm text-fg-2">{m.footer_newsletter_text()}</p>
				<div class="mt-3 max-w-sm"><NewsletterForm id="footer" captcha={data.captcha} /></div>
			{/if}
		</div>
		{#each footer as [title, items] (title)}
			<div>
				<p class="text-xs font-medium text-muted">{title}</p>
				<ul class="mt-3 space-y-2 text-sm hyphens-auto">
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
		<p>{m.footer_copyright()}</p>
		<p>{m.footer_trademark()}</p>
		{#if other}<p>
				<a href={other.href} hreflang={other.lang} lang={other.lang} class="underline">
					{other.label}
				</a>
			</p>{/if}
	</div>
</footer>
