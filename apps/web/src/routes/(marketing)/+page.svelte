<script lang="ts">
	import {
		ArrowRight,
		CircleCheck,
		CircleX,
		Lightbulb,
		Server,
		ShieldCheck,
		ChartLine,
		Award,
		Flame,
		Users,
		Presentation,
		MapPin,
		Lock
	} from '@lucide/svelte';
	import NewsletterForm from '#lib/components/NewsletterForm.svelte';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import HeroPlayer from '#lib/components/HeroPlayer.svelte';
	import { duration } from '#lib/format.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { faqPage, org } from '#lib/seo.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { data } = $props();
	const vmFacts: [typeof Server, string, string][] = [
		[Server, m.landing_vm_own(), m.landing_vm_own_text()],
		[ShieldCheck, m.landing_vm_clean(), m.landing_vm_clean_text()],
		[Lock, m.landing_vm_saved(), m.landing_vm_saved_text()]
	];
	// A picture of the learner app, which is English for now (ADR 0013).
	const progressFacts: [typeof Server, string, string][] = [
		[ChartLine, 'Level 4', '340 of 500 XP'],
		[Flame, '6 day streak', 'One exercise a day'],
		[Award, 'Certificate', 'Kubernetes basics, completed']
	];
	const whereFacts: [typeof Server, string, string][] = [
		[MapPin, m.footer_company(), m.landing_swiss_company_text()],
		[ShieldCheck, 'ISO 27001', m.landing_swiss_iso_text()],
		[ChartLine, m.landing_swiss_analytics(), m.landing_swiss_analytics_text()]
	];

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
	// Trusted messages from messages/*.json, with links in place of {ckad} and {cka}.
	const curricula = m.landing_courses_curricula({
		ckad: '<a class="underline" href="/ckad">CKAD</a>',
		cka: '<a class="underline" href="/cka">CKA</a>'
	});
</script>

<Seo
	title={m.landing_seo_title()}
	description={m.landing_seo_description({ hours: f.freeHours })}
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
		class="relative mx-auto grid max-w-page gap-12 px-4 pt-16 pb-20 md:px-8 md:pt-24 md:pb-28 lg:grid-cols-[1.1fr_1fr]"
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
			<p class="mt-4 text-sm text-accent-100">
				{m.landing_free_note({ hours: f.freeHours })}
			</p>
		</div>
		<!-- The player runs past the right edge on purpose: the section crops it. -->
		<div class="relative hidden lg:block">
			<div class="absolute top-24 left-0"><HeroPlayer /></div>
		</div>
	</div>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_checks_title()}</h2>
		<p class="mt-4 text-lg text-fg-2">{m.landing_checks_text()}</p>
	</div>
	<div class="space-y-2 card p-5 md:col-span-7" aria-hidden="true" lang="en">
		<p class="flex justify-between text-sm font-semibold">
			Checks <span class="font-normal text-muted">1 of 2</span>
		</p>
		<p class="flex items-center gap-3 rounded-lg bg-surface px-3.5 py-3 text-sm">
			<CircleCheck class="size-4 text-success-600" /> Deployment web has 3 ready replicas
		</p>
		<div class="rounded-lg border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm">
			<p class="flex items-center gap-3">
				<CircleX class="size-4 text-danger-600" /> Service web selects the app pods
			</p>
			<p class="mt-1.5 pl-7 font-mono text-xs text-danger-700">
				Service web has no endpoints. Its selector app=frontend matches no pod.
			</p>
		</div>
	</div>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="space-y-3 card p-5 md:order-1 md:col-span-7" aria-hidden="true" lang="en">
		<div class="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm">
			<p class="font-medium text-warning-700">Hint 1</p>
			<p class="mt-1 text-fg-2">
				A Service finds pods by their labels. Compare the selector with the labels on your pods.
			</p>
		</div>
		<div class="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm">
			<p class="font-medium text-warning-700">Hint 2</p>
			<p class="mt-1 text-fg-2">
				<code class="rounded-xs bg-surface/70 px-1 font-mono text-xs">
					kubectl get pods --show-labels
				</code> lists them next to each other.
			</p>
		</div>
		<p class="flex items-center gap-2 text-sm text-muted">
			<Lightbulb class="size-4" /> Show hint 3
		</p>
	</div>
	<div class="md:order-2 md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_hints_title()}</h2>
		<p class="mt-4 text-lg text-fg-2">{m.landing_hints_text()}</p>
	</div>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_vm_title()}</h2>
		<p class="mt-4 text-lg text-fg-2">{m.landing_vm_text()}</p>
	</div>
	<div class="grid gap-3 sm:grid-cols-3 md:col-span-7">
		{#each vmFacts as [Icon, t, d] (t)}
			<div class="card p-5">
				<Icon class="size-5 text-accent-600" />
				<p class="mt-3 font-semibold">{t}</p>
				<p class="mt-1 text-sm text-fg-2">{d}</p>
			</div>
		{/each}
	</div>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-3xl font-semibold md:text-4xl">
		{m.landing_courses_title()}
	</h2>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		{m.landing_courses_text({ courses: f.courses.length, exercises: f.exercises })}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html curricula}
	</p>
	<div class="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
		{#each f.courses as c (c.id)}
			<a href={href(`/courses/${c.id}`)} class="group flex flex-col card p-6 hover:bg-accent-50">
				<!-- Course text stays English (ADR 0013). -->
				<span class="badge w-fit capitalize" lang="en">
					{c.level}
				</span>
				<h3 class="mt-3 font-semibold group-hover:text-accent-600" lang="en">{c.title}</h3>
				<p class="mt-1 text-sm text-fg-2" lang="en">{c.summary}</p>
				<p class="mt-auto pt-5 text-sm text-muted">
					{m.courses_count({ exercises: c.exercises })} · {duration(c.minutes)}
				</p>
				{#if c.track}<p class="mt-1 text-sm text-muted">
						{m.courses_track({ track: c.track.toUpperCase() })}
					</p>{/if}
			</a>
		{/each}
	</div>
	<a
		href={href('/courses')}
		class="mt-6 inline-flex items-center gap-1 text-sm font-medium text-accent-600 hover:underline"
	>
		{m.landing_courses_all()}
		<ArrowRight class="size-4" />
	</a>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">
			{m.landing_progress_title()}
		</h2>
		<p class="mt-4 text-lg text-fg-2">{m.landing_progress_text()}</p>
	</div>
	<div class="grid gap-3 sm:grid-cols-3 md:col-span-7" aria-hidden="true" lang="en">
		{#each progressFacts as [Icon, t, d] (t)}
			<div class="card p-5">
				<Icon class="size-5 text-accent-600" />
				<p class="mt-3 font-semibold">{t}</p>
				<p class="mt-1 text-sm text-fg-2">{d}</p>
			</div>
		{/each}
	</div>
</section>

<section id="teams" class="mx-auto max-w-page scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_teams_title()}</h2>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">{m.landing_teams_text()}</p>
	<div class="mt-10 grid gap-5 md:grid-cols-2">
		<div class="card p-6">
			<Presentation class="size-5 text-accent-600" />
			<h3 class="mt-3 font-semibold">{m.nav_workshops()}</h3>
			<p class="mt-1 text-fg-2">{m.landing_workshops_text()}</p>
			<a href={href('/workshops')} class="mt-5 btn-primary">{m.cta_workshop()}</a>
		</div>
		<div class="card p-6">
			<Users class="size-5 text-accent-600" />
			<h3 class="mt-3 font-semibold">{m.landing_team_plan()}</h3>
			<p class="mt-1 text-fg-2">{m.landing_team_plan_text()}</p>
			<a href="{href('/pricing')}#team" class="mt-5 btn-secondary">{m.landing_team_pricing()}</a>
		</div>
	</div>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_pricing_title()}</h2>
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

<section class="mx-auto max-w-page px-4 py-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_swiss_title()}</h2>
	<ul class="mt-8 grid gap-5 md:grid-cols-3">
		{#each whereFacts as [Icon, t, d] (t)}
			<li class="flex gap-3">
				<Icon class="mt-0.5 size-5 text-accent-600" />
				<div>
					<p class="font-semibold">{t}</p>
					<p class="text-sm text-fg-2">{d}</p>
				</div>
			</li>
		{/each}
	</ul>
</section>

<section class="mx-auto max-w-prose px-4 py-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-4xl">{m.landing_faq_title()}</h2>
	<div class="mt-8 divide-y divide-line border-y border-line">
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
				<a href={href('/workshops')} class="btn-secondary btn-lg">{m.cta_workshop()}</a>
			</div>
		</div>
	</div>
</section>
