<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { Check, Minus, Users, Presentation } from '@lucide/svelte';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import { hourPack, plans } from '#lib/plans.ts';
	import { money } from '#lib/money.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { data } = $props();
	let teamBusy = $state(false);
	let error = $state('');
	const team = $derived(data.pricing.team);

	async function checkout(body: object) {
		error = '';
		const r = await fetch('/api/billing/checkout', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const j = await r.json().catch(() => ({}));
		if (r.ok && j.url) location.href = j.url;
		else error = m.plan_checkout_failed();
	}

	async function buyTeam() {
		if (!data.user) return (location.href = '/signup?plan=team');
		teamBusy = true;
		await checkout({ plan: 'team', interval: 'year', seats: plans.team.minSeats });
		teamBusy = false;
	}

	// After sign-up with ?plan=…, the verification link lands here and opens checkout.
	onMount(() => {
		const want = page.url.searchParams.get('checkout');
		if (!want || !data.user) return;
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
				[m.pricing_r_sizes(), (p) => p.sizes.join(', ')],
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
							url: `${data.origin}/pricing`
						}))
				: []
		)
	);
</script>

<Seo
	title={m.pricing_seo_title()}
	description={m.pricing_seo_description({ hours: plans.free.hours })}
	image={ogImage('pricing')}
	imageAlt={m.pricing_image_alt()}
	ld={offers.length
		? [
				{
					'@type': 'Product',
					name: 'KubeLab',
					description: 'Hands-on Linux, container and Kubernetes labs in the browser.',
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

	<div id="team" class="mt-5 grid scroll-mt-24 gap-5 md:grid-cols-2">
		<div class="rounded-xl border border-line bg-surface p-6">
			<Users class="size-5 text-accent-600" />
			<h2 class="mt-3 font-semibold">Team</h2>
			<p class="mt-1 text-sm text-fg-2">
				{m.pricing_team_text({ seats: plans.team.minSeats ?? 5 })}
			</p>
			<p class="mt-4 text-2xl font-semibold tabular-nums">
				{#if team?.yearly}{money(team.yearly, team.currency)}
					<span class="text-sm font-normal text-muted">
						{m.pricing_per_seat_year()}
					</span>{:else}{m.plan_price_at_launch()}{/if}
			</p>
			<div class="mt-5 flex flex-wrap gap-2">
				<button
					class="plausible-event-name=Choose+plan plausible-event-plan=team btn-primary"
					onclick={buyTeam}
					disabled={teamBusy || !team || data.current === 'team'}
				>
					{data.current === 'team'
						? m.plan_current()
						: teamBusy
							? m.plan_opening_checkout()
							: m.pricing_team_start()}
				</button>
				<a class="btn-secondary" href="mailto:hello@kubelab.ch?subject=KubeLab%20team">
					{m.pricing_talk()}
				</a>
			</div>
		</div>
		<div class="rounded-xl border border-line bg-surface p-6">
			<Presentation class="size-5 text-accent-600" />
			<h2 class="mt-3 font-semibold">{m.nav_workshops()}</h2>
			<p class="mt-1 text-sm text-fg-2">{m.pricing_workshops_text()}</p>
			<a class="mt-5 btn-secondary" href={href('/workshops')}>{m.pricing_book_workshop()}</a>
		</div>
	</div>
	{#if error}<p class="mt-4 text-center text-sm text-danger-600" role="alert">{error}</p>{/if}
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-2xl font-semibold">{m.pricing_compare()}</h2>
	<div class="mt-6 overflow-x-auto rounded-lg border border-line bg-surface">
		<table class="w-full min-w-[40rem] text-sm">
			<thead class="sticky top-0 bg-subtle text-left">
				<tr>
					<th class="px-4 py-3 font-medium text-muted" scope="col">
						<span class="sr-only">{m.pricing_feature()}</span>
					</th>
					{#each cols as p (p.id)}<th class="px-4 py-3 font-semibold" scope="col">
							{p.name}
						</th>{/each}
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
							{title}
						</th>
					</tr>
					{#each rows as [label, fn] (label)}
						<tr class="border-t border-line">
							<th scope="row" class="px-4 py-3 text-left font-normal text-fg-2">{label}</th>
							{#each cols as p (p.id)}
								{@const v = fn(p)}
								<td class="px-4 py-3 tabular-nums">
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
