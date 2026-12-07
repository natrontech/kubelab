<script lang="ts">
	import { ArrowRight, Code, MapPin, Pause, Play, ShieldCheck, ChartLine } from '@lucide/svelte';
	import NewsletterForm from '#lib/components/NewsletterForm.svelte';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import HeroPlayer from '#lib/components/HeroPlayer.svelte';
	import Tour from '#lib/components/landing/Tour.svelte';
	import Audiences from '#lib/components/landing/Audiences.svelte';
	import CoursePath from '#lib/components/landing/CoursePath.svelte';
	import ExerciseMarquee from '#lib/components/landing/ExerciseMarquee.svelte';
	import Platform from '#lib/components/landing/Platform.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { faqPage, org } from '#lib/seo.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { ogImage } from '#lib/og.ts';

	let { data } = $props();
	// WCAG 2.2.2: the page loops longer than five seconds, so one button pauses every loop.
	let paused = $state(false);
	$effect(() => {
		document.documentElement.toggleAttribute('data-paused', paused);
		return () => document.documentElement.removeAttribute('data-paused');
	});
	const trust: [typeof MapPin, string, string][] = [
		[MapPin, m.footer_company(), m.landing_swiss_company_text()],
		[ShieldCheck, 'ISO 27001', m.landing_swiss_iso_text()],
		[ChartLine, m.landing_swiss_analytics(), m.landing_swiss_analytics_text()],
		[Code, m.landing_trust_source(), m.landing_trust_source_text()]
	];

	// Official CNCF project icons, unmodified (LF trademark guidelines): only tools the labs use.
	const tools = [
		['kubernetes', 'Kubernetes'],
		['helm', 'Helm'],
		['k3s', 'k3s'],
		['containerd', 'containerd'],
		['coredns', 'CoreDNS'],
		['falco', 'Falco'],
		['podman', 'Podman']
	] as const;

	const f = $derived(data.facts);
	const faq: [string, string][] = (
		[
			'exam',
			'like',
			'local',
			'hours',
			'pass',
			'saved',
			'docker',
			'team',
			'where',
			'cancel',
			'source'
		] as const
	).map((k) => [m[`landing_faq_${k}`](), m[`landing_faq_${k}_a`]()]);
	// Trusted messages from messages/*.json, with links in place of {ckad}, {cka} and {cks}.
	const curricula = m.landing_courses_curricula({
		ckad: '<a class="underline" href="/ckad">CKAD</a>',
		cka: '<a class="underline" href="/cka">CKA</a>',
		cks: '<a class="underline" href="/cks">CKS</a>'
	});
</script>

<Seo
	title={m.landing_seo_title()}
	description={m.landing_seo_description({ hours: f.freeHours })}
	image={getLocale() === 'de' ? ogImage('de') : undefined}
	ld={[
		org(data.origin),
		{
			'@type': 'WebSite',
			name: 'KubeLab',
			url: data.origin,
			publisher: { '@id': `${data.origin}/#org` }
		},
		faqPage(faq)
	]}
/>

<section class="on-dark relative -mt-topbar overflow-hidden bg-accent-600 pt-topbar text-white">
	<div
		class="relative mx-auto grid max-w-page grid-cols-1 gap-12 px-4 pt-16 pb-20 md:px-8 md:pt-24 md:pb-28 lg:grid-cols-[1.1fr_1fr]"
	>
		<div>
			<p class="text-sm font-semibold text-accent-100">
				{m.landing_kicker({ exercises: f.exercises })}
			</p>
			<h1
				class="mt-5 text-6xl leading-[0.88] font-extrabold tracking-[-0.05em] md:text-[8rem] lg:text-[5.5rem] xl:text-[7rem]"
			>
				<span class="block">{m.landing_hero_1()}</span>
				<span class="block">{m.landing_hero_2()}</span>
				<span class="block">{m.landing_hero_3()}</span>
			</h1>
			<p class="mt-8 max-w-md text-lg text-pretty text-accent-100 md:text-xl">
				{m.landing_hero_lead()}
			</p>
			<div class="mt-9 flex flex-wrap gap-3">
				<a
					href={href('/signup')}
					class="plausible-event-name=Start+free plausible-event-position=hero btn btn-lg bg-white text-accent-700 hover:bg-accent-50"
				>
					{m.cta_start_free()}
				</a>
				<a
					href={href('/workshops')}
					class="btn btn-lg text-white ring-2 ring-white ring-inset hover:bg-white/10"
				>
					{m.cta_workshop()}
				</a>
			</div>
			<div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-accent-100">
				<p>{m.landing_free_note({ hours: f.freeHours })}</p>
				<!-- Under reduced motion nothing moves, so the button would do nothing. -->
				<button
					class="inline-flex items-center gap-1.5 hover:text-white hover:underline motion-reduce:hidden"
					onclick={() => (paused = !paused)}
				>
					{#if paused}
						<Play class="size-3.5" aria-hidden="true" />{m.landing_play_animations()}
					{:else}
						<Pause class="size-3.5" aria-hidden="true" />{m.landing_pause_animations()}
					{/if}
				</button>
			</div>
		</div>
		<!-- The player runs past the right edge on purpose: the section crops it. Phones get it
		     smaller, below the text. -->
		<div class="relative -mb-8 [zoom:0.5] sm:[zoom:0.7] lg:mb-0 lg:[zoom:1]">
			<div class="lg:absolute lg:top-24 lg:left-0"><HeroPlayer /></div>
		</div>
	</div>
</section>

<section aria-labelledby="tools" class="mx-auto max-w-page px-4 pt-14 md:px-8 md:pt-20">
	<h2 id="tools" class="text-center text-sm font-semibold text-fg-2">{m.landing_tools_title()}</h2>
	<ul
		class="mt-6 grid grid-cols-4 gap-x-2 gap-y-6 sm:flex sm:flex-wrap sm:justify-center sm:gap-x-12"
	>
		{#each tools as [file, name] (file)}
			<li class="flex flex-col items-center gap-2 text-sm text-fg-2">
				<img
					src="/logos/{file}.svg"
					alt=""
					width="56"
					height="40"
					class="h-10 w-14 object-contain"
				/>
				{name}
			</li>
		{/each}
	</ul>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-28">
	<p class="eyebrow">{m.landing_tour_eyebrow()}</p>
	<h2 class="mt-2 max-w-3xl text-3xl font-semibold text-balance md:text-5xl">
		{m.landing_tour_title()}
	</h2>
	<div class="mt-10 md:mt-14"><Tour /></div>
</section>

<section id="teams" class="scroll-mt-20 bg-subtle/60 py-16 md:py-28">
	<div class="mx-auto max-w-page px-4 md:px-8">
		<h2 class="mx-auto max-w-3xl text-center text-3xl font-semibold text-balance md:text-5xl">
			{m.landing_for_title()}
		</h2>
		<div class="mt-8 md:mt-10"><Audiences exercises={f.exercises} /></div>
	</div>
</section>

<section class="mx-auto max-w-page px-4 pt-16 pb-10 md:px-8 md:pt-28 md:pb-14">
	<div class="flex flex-wrap items-end justify-between gap-6">
		<div class="max-w-2xl">
			<h2 class="text-3xl font-semibold text-balance md:text-5xl">{m.landing_courses_title()}</h2>
			<p class="mt-4 text-lg text-fg-2">
				{m.landing_courses_text({ courses: f.courses.length, exercises: f.exercises })}
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html curricula}
			</p>
		</div>
		<a
			href={href('/courses')}
			class="inline-flex items-center gap-1 text-sm font-medium text-accent-600 hover:underline"
		>
			{m.landing_courses_all()}
			<ArrowRight class="size-4" />
		</a>
	</div>
	<div class="mt-10 md:mt-14"><CoursePath courses={f.courses} /></div>
</section>
<div class="pb-16 md:pb-28"><ExerciseMarquee exercises={data.all} /></div>

<section class="mx-auto max-w-page px-4 pb-16 md:px-8 md:pb-28"><Platform /></section>

<section class="mx-auto max-w-page px-4 pb-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-5xl">{m.landing_pricing_title()}</h2>
	<div class="mt-10">
		<PlanCards pricing={data.pricing} signedIn={Boolean(data.user)} compact />
	</div>
	<a
		href={href('/pricing')}
		class="mt-6 inline-flex items-center gap-1 text-sm font-medium text-accent-600 hover:underline"
	>
		{m.landing_pricing_all()}
		<ArrowRight class="size-4" />
	</a>
</section>

<section class="mx-auto max-w-page px-4 py-12 md:px-8" aria-labelledby="trust">
	<h2 id="trust" class="sr-only">{m.landing_swiss_title()}</h2>
	<ul class="grid gap-6 border-y border-line py-8 sm:grid-cols-2 lg:grid-cols-4">
		{#each trust as [Icon, t, d] (t)}
			<li class="flex gap-3">
				<Icon class="mt-0.5 size-5 flex-none text-accent-600" />
				<div>
					<p class="font-semibold">{t}</p>
					<p class="text-sm text-fg-2">{d}</p>
				</div>
			</li>
		{/each}
	</ul>
</section>

<section class="mx-auto grid max-w-page gap-8 px-4 py-16 md:px-8 lg:grid-cols-12">
	<h2 class="text-3xl font-semibold md:text-4xl lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
		{m.landing_faq_title()}
	</h2>
	<div class="divide-y divide-line border-y border-line lg:col-span-8">
		{#each faq as [q, a] (q)}
			<details class="group py-4">
				<summary class="flex cursor-pointer list-none items-center justify-between font-medium">
					{q}<span class="text-faint transition group-open:rotate-45" aria-hidden="true">+</span>
				</summary>
				<p class="mt-2 text-fg-2">{a}</p>
			</details>
		{/each}
	</div>
</section>

<section class="mx-auto max-w-page px-4 pb-16 md:px-8" aria-labelledby="newsletter">
	<div class="grid gap-6 card p-6 md:grid-cols-2 md:items-center md:p-10">
		<div>
			<h2 id="newsletter" class="text-2xl font-semibold">{m.landing_newsletter_title()}</h2>
			<p class="mt-2 text-fg-2">{m.landing_newsletter_text()}</p>
		</div>
		<NewsletterForm id="landing" captcha={data.captcha} />
	</div>
</section>

<section class="mx-auto max-w-page px-4 md:px-8">
	<div
		class="on-dark relative overflow-hidden rounded-[2rem] bg-accent-600 px-6 py-20 text-center text-white"
	>
		<div class="relative">
			<h2 class="text-4xl font-extrabold tracking-tight md:text-6xl">
				{m.landing_final_title()}
			</h2>
			<p class="mt-3 text-lg text-accent-100">
				{m.landing_final_text({ hours: f.freeHours })}
			</p>
			<div class="mt-8 flex flex-wrap justify-center gap-3">
				<a
					href={href('/signup')}
					class="plausible-event-name=Start+free plausible-event-position=final btn btn-lg bg-white text-accent-700 hover:bg-accent-50"
				>
					{m.cta_start_free()}
				</a>
				<!-- Outlined as in the hero: one filled button is the main action. -->
				<a
					href={href('/workshops')}
					class="btn btn-lg text-white ring-2 ring-white ring-inset hover:bg-white/10"
				>
					{m.cta_workshop()}
				</a>
			</div>
		</div>
	</div>
</section>
