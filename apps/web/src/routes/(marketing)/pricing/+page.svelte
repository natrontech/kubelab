<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { Check, Minus, Users, Presentation } from '@lucide/svelte';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import { hourPack, plans } from '#lib/plans.ts';
	import { money } from '#lib/money.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';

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
		else
			error = 'Checkout did not open. Try again. If it fails twice, write to support@kubelab.ch.';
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
			'Labs',
			[
				['Lab hours', (p) => `${p.hours} h ${p.once ? 'once' : 'a month'}`],
				['Extra hours', (p) => hourPack.plans.includes(p.id) && `${hourPack.hours} h packs`],
				['Session length', (p) => `up to ${p.sessionMinutes / 60} h`],
				['Idle stop after', (p) => `${p.idleMinutes} min`],
				['Lab sizes', (p) => p.sizes.join(', ')],
				['Saved lab state', (p) => p.persist]
			]
		],
		[
			'Learning',
			[
				['Linux, containers and Kubernetes basics', () => true],
				['Advanced course', (p) => p.allCourses],
				['Checks, hints, solutions', () => true],
				['Timed practice exams', (p) => p.exams]
			]
		],
		[
			'Progress',
			[
				['XP, levels and streaks', () => true],
				['Completion certificates', (p) => p.certificates]
			]
		],
		[
			'Teams',
			[
				['Seat management', (p) => p.id === 'team'],
				['Central invoice', (p) => p.id === 'team']
			]
		]
	];
	const cols = [plans.free, plans.pro, plans.pass, plans.team];

	// One Offer per price in PRICING. Without it the page shows no numbers, and neither does this.
	const terms = { monthly: 'monthly', yearly: 'yearly', once: '' } as const;
	const offers = $derived(
		Object.entries(data.pricing).flatMap(([id, p]) =>
			id in plans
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
	title="Pricing · KubeLab"
	description="Try it free with {plans.free
		.hours} lab hours. Pro, Exam Pass and Team plans when you need more."
	image={ogImage('pricing')}
	imageAlt="KubeLab pricing"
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
		<p class="eyebrow">Pricing</p>
		<h1 class="mt-3 text-4xl font-semibold text-balance md:text-5xl">
			Start free. Pay for more lab hours.
		</h1>
		<p class="mt-4 text-lg text-fg-2">
			The basics courses are free. Plans add lab hours, the advanced course, practice exams and
			certificates.
		</p>
	</div>
</section>

<section class="mx-auto max-w-page px-4 md:px-8">
	<h2 class="sr-only">Plans</h2>
	<PlanCards pricing={data.pricing} current={data.current} signedIn={Boolean(data.user)} />

	<div id="team" class="mt-5 grid scroll-mt-24 gap-5 md:grid-cols-2">
		<div class="rounded-xl border border-line bg-surface p-6">
			<Users class="size-5 text-accent-600" />
			<h2 class="mt-3 font-semibold">Team</h2>
			<p class="mt-1 text-sm text-fg-2">{plans.team.tagline} From {plans.team.minSeats} seats.</p>
			<p class="mt-4 text-2xl font-semibold tabular-nums">
				{#if team?.yearly}{money(team.yearly, team.currency)}
					<span class="text-sm font-normal text-muted">per seat a year</span>{:else}Price at launch{/if}
			</p>
			<div class="mt-5 flex flex-wrap gap-2">
				<button
					class="plausible-event-name=Choose+plan plausible-event-plan=team btn-primary"
					onclick={buyTeam}
					disabled={teamBusy || !team || data.current === 'team'}
				>
					{data.current === 'team'
						? 'Current plan'
						: teamBusy
							? 'Opening checkout'
							: 'Start a team'}
				</button>
				<a class="btn-secondary" href="mailto:hello@kubelab.ch?subject=KubeLab%20team">
					Talk to us
				</a>
			</div>
		</div>
		<div class="rounded-xl border border-line bg-surface p-6">
			<Presentation class="size-5 text-accent-600" />
			<h2 class="mt-3 font-semibold">Workshops</h2>
			<p class="mt-1 text-sm text-fg-2">
				Half day, one day or two days with a Natron trainer, remote or on site. Every participant
				gets a lab and the trainer sees all of them live.
			</p>
			<a class="mt-5 btn-secondary" href="mailto:hello@kubelab.ch?subject=KubeLab%20workshop">
				Book a workshop
			</a>
		</div>
	</div>
	{#if error}<p class="mt-4 text-center text-sm text-danger-600" role="alert">{error}</p>{/if}
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-2xl font-semibold">Compare plans</h2>
	<div class="mt-6 overflow-x-auto rounded-lg border border-line bg-surface">
		<table class="w-full min-w-[40rem] text-sm">
			<thead class="sticky top-0 bg-subtle text-left">
				<tr>
					<th class="px-4 py-3 font-medium text-muted" scope="col">
						<span class="sr-only">Feature</span>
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
											aria-label="Included"
										/>{:else if v === false}<Minus
											class="size-4 text-faint"
											aria-label="Not included"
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
		Exam Pass limits apply for 90 days. Team values are per seat.
	</p>
	<p id="hours" class="mt-2 text-sm text-muted">
		Need more hours? Paid plans add {hourPack.hours} lab hours{data.pricing.hours?.once
			? ` for ${money(data.pricing.hours.once, data.pricing.hours.currency)}`
			: ''} under Settings → Billing. A pack stays valid for {hourPack.days} days and counts after the
		plan's monthly hours.
	</p>
</section>
