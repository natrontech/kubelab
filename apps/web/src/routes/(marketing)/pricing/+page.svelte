<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Check, Minus } from '@lucide/svelte';
	import { planIcon } from '#lib/plan-icons.ts';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import { hourPack, plans } from '#lib/plans.ts';
	import { money } from '#lib/money.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { data } = $props();
	let teamBusy = $state(false);
	let error = $state('');
	const team = $derived(data.pricing.team);
	const TeamIcon = planIcon.team;
	const WorkshopIcon = planIcon.workshop;
	const sizeName = { small: m.size_small, medium: m.size_medium, large: m.size_large };
	const teamFeatures = [
		m.pricing_team_f_pro(),
		m.pricing_team_f_seats(),
		m.pricing_team_f_invoice(),
		m.pricing_team_f_workshops()
	];

	async function checkout(body: object) {
		error = '';
		try {
			const r = await fetch('/api/billing/checkout', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			});
			const j = await r.json().catch(() => ({}));
			if (r.ok && j.url) location.href = j.url;
			// The server explains refusals, for example a team that already has a plan.
			else error = j.message || m.plan_checkout_failed();
		} catch {
			error = m.plan_checkout_failed();
		}
	}

	async function buyTeam() {
		if (!data.user) return (location.href = href('/signup?plan=team'));
		teamBusy = true;
		await checkout({ plan: 'team', interval: 'year', seats: plans.team.minSeats });
		teamBusy = false;
	}

	// After sign-up with ?plan=…, the verification link lands here and opens checkout.
	onMount(async () => {
		const want = page.url.searchParams.get('checkout');
		if (!want || !data.user) return;
		// Once: a reload or Back must not open checkout again.
		const url = new URL(page.url.href);
		url.searchParams.delete('checkout');
		await goto(url, { shallow: true, replace: true });
		const [plan, interval] = want.split('-');
		if (plan === 'team') buyTeam();
		else if (plan === 'pro' || plan === 'pass') checkout({ plan, interval });
	});

	type Row = [string, (p: (typeof plans)[keyof typeof plans]) => string | boolean];
	const groups: [string, Row[]][] = [
		[
			m.pricing_g_labs(),
			[
				[
					m.pricing_r_hours(),
					(p) =>
						p.once
							? m.pricing_v_hours_once({ hours: p.hours })
							: m.pricing_v_hours_month({ hours: p.hours })
				],
				[
					m.pricing_r_extra(),
					(p) => hourPack.plans.includes(p.id) && m.pricing_v_packs({ hours: hourPack.hours })
				],
				[m.pricing_r_session(), (p) => m.pricing_v_session({ hours: p.sessionMinutes / 60 })],
				[m.pricing_r_idle(), (p) => `${p.idleMinutes} min`],
				[m.pricing_r_sizes(), (p) => p.sizes.map((s) => sizeName[s]()).join(', ')],
				[m.pricing_r_saved(), (p) => p.persist]
			]
		],
		[
			m.pricing_g_learning(),
			[
				[m.pricing_r_basics(), () => true],
				[m.pricing_r_advanced(), (p) => p.allCourses],
				[m.pricing_r_checks(), () => true],
				[m.plan_f_exams(), (p) => p.exams]
			]
		],
		[
			m.pricing_g_progress(),
			[
				[m.pricing_r_xp(), () => true],
				[m.plan_f_certificates(), (p) => p.certificates]
			]
		],
		[
			m.pricing_g_teams(),
			[
				[m.pricing_r_seats(), (p) => p.id === 'team'],
				[m.pricing_r_invoice(), (p) => p.id === 'team']
			]
		]
	];
	const cols = [plans.free, plans.pro, plans.pass, plans.team];

	// One Offer per price in PRICING. Without it the page shows no numbers, and neither does this.
	const terms = { monthly: 'monthly', yearly: 'yearly', once: '' } as const;
	const offers = $derived(
		Object.entries(data.pricing).flatMap(([id, p]) =>
			cols.some((c) => c.id === id)
				? (Object.keys(terms) as (keyof typeof terms)[])
						.filter((k) => p[k] != null)
						.map((k) => ({
							'@type': 'Offer',
							name: `${plans[id as keyof typeof plans].name}${id === 'team' ? ' seat' : ''} ${terms[k]}`.trim(),
							price: p[k],
							priceCurrency: p.currency,
							// A subscription price, not a one-time one.
							...(k !== 'once' && {
								priceSpecification: {
									'@type': 'UnitPriceSpecification',
									price: p[k],
									priceCurrency: p.currency,
									billingDuration: k === 'monthly' ? 'P1M' : 'P1Y'
								}
							}),
							url: `${data.origin}${href('/pricing')}`
						}))
				: []
		)
	);
</script>

<!-- Back from Stripe, the browser may restore this page as it was: the button still busy. -->
<svelte:window onpageshow={(e) => e.persisted && (teamBusy = false)} />

<Seo
	title={m.pricing_seo_title()}
	description={m.pricing_seo_description({ hours: plans.free.hours })}
	image={ogImage(getLocale() === 'de' ? 'de-pricing' : 'pricing')}
	imageAlt={m.pricing_image_alt()}
	ld={offers.length
		? [
				{
					'@type': 'Product',
					name: 'KubeLab',
					description: m.pricing_seo_description({ hours: plans.free.hours }),
					brand: { '@type': 'Brand', name: 'KubeLab' },
					offers
				}
			]
		: []}
/>

<section class="relative -mt-topbar overflow-hidden pt-topbar">
	<div class="relative mx-auto max-w-page px-4 pt-16 pb-12 text-center md:px-8 md:pt-24">
		<p class="eyebrow">{m.nav_pricing()}</p>
		<h1 class="mt-3 text-4xl font-semibold text-balance md:text-5xl">{m.pricing_title()}</h1>
		<p class="mt-4 text-lg text-fg-2">{m.pricing_intro()}</p>
	</div>
</section>

<section class="mx-auto max-w-page px-4 md:px-8">
	<h2 class="sr-only">{m.pricing_plans()}</h2>
	<PlanCards pricing={data.pricing} current={data.current} signedIn={Boolean(data.user)} />

	<div id="team" class="mt-8 grid scroll-mt-24 gap-5 md:grid-cols-3">
		<div
			class="on-dark relative flex flex-col rounded-xl bg-term-bg p-6 text-term-fg shadow-lg motion-safe:animate-fade-up md:col-span-2 md:p-8"
			style="animation-delay: 210ms; animation-fill-mode: both"
		>
			<div class="flex items-center gap-2.5">
				<span class="flex size-8 items-center justify-center rounded-lg bg-white/10">
					<TeamIcon class="size-4" aria-hidden="true" />
				</span>
				<h2 class="text-lg font-semibold">Team</h2>
			</div>
			<p class="mt-2 text-sm text-term-muted">
				{m.pricing_team_text({ seats: plans.team.minSeats ?? 5 })}
			</p>
			<div class="mt-5 grid gap-6 sm:grid-cols-2">
				<div>
					<p class="flex flex-wrap items-baseline gap-x-1.5">
						{#if team?.yearly}
							<span class="text-4xl font-semibold tabular-nums">
								{money(team.yearly, team.currency)}
							</span>
							<span class="text-sm whitespace-nowrap text-term-muted">
								{m.pricing_per_seat_year()}
							</span>
						{:else}<span class="text-2xl font-semibold">{m.plan_price_at_launch()}</span>{/if}
					</p>
					<div class="mt-5 flex flex-wrap gap-2">
						<button
							class="plausible-event-name=Choose+plan plausible-event-plan=team btn bg-white text-fg hover:bg-accent-50"
							onclick={buyTeam}
							disabled={teamBusy || !team || data.current === 'team'}
							aria-busy={teamBusy}
						>
							{data.current === 'team'
								? m.plan_current()
								: teamBusy
									? m.plan_opening_checkout()
									: m.pricing_team_start()}
						</button>
						<a
							class="btn bg-white/10 text-white hover:bg-white/15"
							href="mailto:hello@kubelab.ch?subject=KubeLab%20team"
						>
							{m.pricing_talk()}
						</a>
					</div>
				</div>
				<ul class="space-y-2.5 text-sm">
					{#each teamFeatures as f (f)}<li class="flex gap-2">
							<Check class="mt-0.5 size-4 shrink-0 text-term-accent" aria-hidden="true" />{f}
						</li>{/each}
				</ul>
			</div>
		</div>
		<div
			class="flex flex-col rounded-xl border border-line bg-surface p-6 motion-safe:animate-fade-up md:p-8"
			style="animation-delay: 280ms; animation-fill-mode: both"
		>
			<div class="flex items-center gap-2.5">
				<span
					class="flex size-8 items-center justify-center rounded-lg bg-accent-50 text-accent-600"
				>
					<WorkshopIcon class="size-4" aria-hidden="true" />
				</span>
				<h2 class="text-lg font-semibold">{m.nav_workshops()}</h2>
			</div>
			<p class="mt-2 text-sm text-fg-2">{m.pricing_workshops_text()}</p>
			<a class="mt-auto btn-secondary self-start" href={href('/workshops')}>
				{m.pricing_book_workshop()}
			</a>
		</div>
	</div>
	{#if error}<p class="mt-4 text-center text-sm text-danger-600" role="alert">{error}</p>{/if}
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-2xl font-semibold">{m.pricing_compare()}</h2>
	<!-- Focusable so keyboard users can scroll the table on a phone (WCAG 2.1.1). -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="mt-6 overflow-x-auto rounded-lg border border-line bg-surface"
		tabindex="0"
		role="region"
		aria-label={m.pricing_compare()}
	>
		<table class="w-full min-w-[40rem] text-sm">
			<thead class="sticky top-0 bg-subtle text-left">
				<tr>
					<th
						class="sticky left-0 z-10 bg-subtle px-4 py-3 font-medium text-muted max-sm:border-r max-sm:border-line"
						scope="col"
					>
						<span class="sr-only">{m.pricing_feature()}</span>
					</th>
					{#each cols as p (p.id)}
						{@const Icon = planIcon[p.id]}
						<th
							class="px-4 py-3 font-semibold {p.id === 'pro' ? 'bg-accent-50 text-accent-700' : ''}"
							scope="col"
						>
							<span class="inline-flex items-center gap-1.5">
								<Icon class="size-4" aria-hidden="true" />{p.name}
							</span>
						</th>
					{/each}
				</tr>
			</thead>
			{#each groups as [title, rows] (title)}
				<tbody>
					<tr>
						<th
							colspan={cols.length + 1}
							scope="colgroup"
							class="border-t border-line px-4 pt-5 pb-2 text-left text-xs font-medium text-muted"
						>
							<span class="sticky left-4">{title}</span>
						</th>
					</tr>
					{#each rows as [label, fn] (label)}
						<tr class="border-t border-line">
							<!-- Sticky on phones: the plans scroll sideways under their labels. -->
							<th
								scope="row"
								class="sticky left-0 z-10 bg-surface px-4 py-3 text-left font-normal text-fg-2 max-sm:w-36 max-sm:border-r max-sm:border-line"
							>
								{label}
							</th>
							{#each cols as p (p.id)}
								{@const v = fn(p)}
								<td class="px-4 py-3 tabular-nums {p.id === 'pro' ? 'bg-accent-50/60' : ''}">
									{#if v === true}<Check
											class="size-4 text-accent-600"
											aria-label={m.pricing_included()}
										/>{:else if v === false}<Minus
											class="size-4 text-faint"
											aria-label={m.pricing_not_included()}
										/>{:else}{v}{/if}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			{/each}
		</table>
	</div>
	<p class="mt-4 text-sm text-muted">
		{m.pricing_limits({ days: plans.pass.passDays ?? 90 })}
	</p>
	<p id="hours" class="mt-2 text-sm text-muted">
		{data.pricing.hours?.once
			? m.pricing_pack_price({
					hours: hourPack.hours,
					price: money(data.pricing.hours.once, data.pricing.hours.currency)
				})
			: m.pricing_pack({ hours: hourPack.hours })}
		{m.pricing_pack_valid({ days: hourPack.days })}
	</p>
</section>
