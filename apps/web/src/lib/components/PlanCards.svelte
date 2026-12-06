<script lang="ts">
	import { CalendarCheck, Check, Receipt, ShieldCheck } from '@lucide/svelte';
	import { plans } from '#lib/plans.ts';
	import { planIcon } from '#lib/plan-icons.ts';
	import { money } from '#lib/money.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { href } from '#lib/i18n.ts';

	// Plan names stay as they are; the tagline follows the page language.
	const tagline: Record<string, () => string> = {
		free: m.plan_free_tagline,
		pro: m.plan_pro_tagline,
		pass: m.plan_pass_tagline
	};
	const { free, pro: proPlan, pass } = plans;
	const features: Record<string, string[]> = {
		free: [
			m.plan_f_free_hours({ hours: free.hours }),
			m.plan_f_basics(),
			m.plan_f_session({ hours: free.sessionMinutes / 60 }),
			m.plan_f_checks(),
			m.plan_f_saved()
		],
		pro: [
			m.plan_f_month_hours({ hours: proPlan.hours }),
			m.plan_f_all_courses(),
			m.plan_f_larger(),
			m.plan_f_session({ hours: proPlan.sessionMinutes / 60 }),
			m.plan_f_exams(),
			m.plan_f_certificates()
		],
		pass: [
			m.plan_f_pass_pro({ days: pass.passDays ?? 90 }),
			m.plan_f_no_sub(),
			m.plan_f_exams(),
			m.plan_f_all_courses(),
			m.plan_f_certificates()
		]
	};

	type Price = { monthly?: number; yearly?: number; once?: number; currency: string };
	type Shown = 'free' | 'pro' | 'pass';
	let {
		pricing,
		current = null,
		signedIn = false,
		compact = false,
		show = ['free', 'pro', 'pass']
	}: {
		pricing: Record<string, Price | null | undefined>;
		current?: string | null;
		signedIn?: boolean;
		compact?: boolean;
		show?: Shown[];
	} = $props();

	let yearly = $state(true);
	let busy = $state('');
	let error = $state('');
	const pro = $derived(pricing.pro);
	const save = $derived(
		pro?.monthly && pro?.yearly ? Math.round((1 - pro.yearly / (pro.monthly * 12)) * 100) : 0
	);
	// Fewest months of Pro monthly that cost more than the pass. Shown only when the pass
	// covers that many months, so the comparison is true for the real prices.
	const passBeats = $derived.by(() => {
		const once = pricing.pass?.once;
		if (!once || !pro?.monthly) return 0;
		const months = Math.floor(once / pro.monthly) + 1;
		return months * 30 <= (plans.pass.passDays ?? 0) ? months : 0;
	});

	async function buy(plan: 'pro' | 'pass') {
		// The card shows the monthly price when no yearly one is set: buy what it shows.
		const interval =
			plan === 'pro' ? ((yearly || !pro?.monthly) && pro?.yearly ? 'year' : 'month') : undefined;
		if (!signedIn)
			return (location.href = href(`/signup?plan=${plan}${interval ? `-${interval}` : ''}`));
		busy = plan;
		error = '';
		try {
			const r = await fetch('/api/billing/checkout', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ plan, interval })
			});
			const j = await r.json().catch(() => ({}));
			if (r.ok && j.url) return (location.href = j.url);
			// The server explains refusals, for example a team plan that already includes Pro.
			error = j.message || m.plan_checkout_failed();
		} catch {
			error = m.plan_checkout_failed();
		}
		busy = '';
	}
</script>

<!-- Back from Stripe, the browser may restore this page as it was: buttons still busy. -->
<svelte:window onpageshow={(e) => e.persisted && (busy = '')} />

{#if pro?.monthly && pro?.yearly && !compact && show.includes('pro')}
	<div class="mb-10 flex justify-center">
		<div
			class="inline-flex rounded-full bg-subtle p-1 text-sm font-medium"
			role="group"
			aria-label={m.plan_period()}
		>
			<button
				aria-pressed={!yearly}
				class="rounded-full px-4 py-1.5 transition-colors {!yearly
					? 'bg-surface text-fg shadow-xs'
					: 'text-muted hover:text-fg'}"
				onclick={() => (yearly = false)}
			>
				{m.plan_monthly()}
			</button>
			<button
				aria-pressed={yearly}
				class="rounded-full px-4 py-1.5 transition-colors {yearly
					? 'bg-surface text-fg shadow-xs'
					: 'text-muted hover:text-fg'}"
				onclick={() => (yearly = true)}
			>
				{m.plan_yearly()}
				{#if save}<span class="ml-1 badge h-5 px-2">{m.plan_save({ percent: save })}</span>{/if}
			</button>
		</div>
	</div>
{/if}

<div class="grid gap-5 {show.length === 2 ? 'sm:grid-cols-2' : 'md:grid-cols-3'}">
	{#each show.map((id) => plans[id]) as p, i (p.id)}
		{@const price = pricing[p.id]}
		{@const featured = p.id === 'pro'}
		{@const Icon = planIcon[p.id as Shown]}
		<div
			class="relative flex flex-col rounded-xl p-6 motion-safe:animate-fade-up {featured
				? 'on-dark bg-accent-600 text-white shadow-lg md:-my-3 md:py-9'
				: 'border border-line bg-surface'}"
			style="animation-delay: {i * 70}ms; animation-fill-mode: both"
		>
			{#if featured && current !== 'pro'}
				<span
					class="absolute -top-3 right-6 inline-flex h-6 items-center rounded-full bg-pop-yellow px-2.5 text-xs font-semibold text-fg shadow-sm"
				>
					{m.plan_recommended()}
				</span>
			{/if}
			<div class="flex items-center gap-2.5">
				<span
					class="flex size-8 items-center justify-center rounded-lg {featured
						? 'bg-white/15'
						: 'bg-accent-50 text-accent-600'}"
				>
					<Icon class="size-4" aria-hidden="true" />
				</span>
				<h3 class="text-lg font-semibold">{p.name}</h3>
			</div>
			<p class="mt-2 text-sm {featured ? 'text-white/85' : 'text-muted'}">
				{tagline[p.id]?.() ?? p.tagline}
			</p>
			<p class="mt-5 flex flex-wrap items-baseline gap-x-1.5">
				{#if p.id === 'free'}
					<span class="text-4xl font-semibold tabular-nums">
						{money(0, pricing.pro?.currency ?? 'CHF')}
					</span>
				{:else if p.id === 'pro' && (price?.monthly || price?.yearly)}
					{@const perMonth =
						(yearly || !price.monthly) && price.yearly
							? Math.round((price.yearly / 12) * 100) / 100
							: price.monthly}
					{#key perMonth}
						<span class="text-4xl font-semibold tabular-nums motion-safe:animate-fade-up">
							{money(perMonth ?? 0, price.currency)}
						</span>
					{/key}
					<span class="text-sm text-white/85">{m.plan_a_month()}</span>
				{:else if price?.once}
					<span class="text-4xl font-semibold tabular-nums">
						{money(price.once, price.currency)}
					</span><span class="text-sm text-muted">{m.plan_once()}</span>
				{:else}
					<span class="text-2xl font-semibold">{m.plan_price_at_launch()}</span>
				{/if}
			</p>
			<div class="mt-1 min-h-10 text-sm {featured ? 'text-white/85' : 'text-muted'}">
				{#if p.id === 'pro' && price?.yearly && yearly}
					{m.plan_billed_yearly({ amount: money(price.yearly, price.currency) })}
				{:else if p.id === 'pass'}
					<p>{m.plan_one_time()}</p>
					{#if passBeats}<p class="font-medium text-accent-700">
							{m.plan_pass_vs_pro({ months: passBeats })}
						</p>{/if}
				{:else if p.id === 'free'}
					{m.plan_no_card()}
				{/if}
			</div>
			{#if current === p.id}
				<button
					class="mt-5 btn w-full {featured ? 'bg-white/15 text-white' : 'bg-subtle text-fg'}"
					disabled
				>
					{m.plan_current()}
				</button>
			{:else if p.id === 'free'}
				<a
					class="plausible-event-name=Choose+plan plausible-event-plan=free mt-5 btn-secondary w-full"
					href={signedIn ? '/app' : href('/signup')}
				>
					{signedIn ? m.nav_open() : m.cta_start_free()}
				</a>
			{:else}
				<!-- Plausible tagged event: the class carries the plan as a custom property. -->
				<button
					class="mt-5 w-full {featured
						? 'btn bg-white text-accent-700 hover:bg-accent-50'
						: 'btn-secondary'} plausible-event-name=Choose+plan plausible-event-plan={p.id}"
					disabled={busy !== '' || !price}
					aria-busy={busy === p.id}
					onclick={() => buy(p.id as 'pro' | 'pass')}
				>
					{busy === p.id
						? m.plan_opening_checkout()
						: p.id === 'pro'
							? m.plan_get_pro()
							: m.plan_buy_pass()}
				</button>
			{/if}
			{#if !compact}
				<ul class="mt-6 space-y-2.5 text-sm {featured ? 'text-white' : 'text-fg-2'}">
					{#each features[p.id] ?? [] as f (f)}<li class="flex gap-2">
							<Check
								class="mt-0.5 size-4 shrink-0 {featured ? 'text-pop-yellow' : 'text-accent-600'}"
								aria-hidden="true"
							/>{f}
						</li>{/each}
				</ul>
			{/if}
		</div>
	{/each}
</div>
{#if error}<p class="mt-4 text-center text-sm text-danger-600" role="alert">{error}</p>{/if}
{#if !compact}
	<!-- One per row on a phone: a wrapped line in a centered row looks misaligned. -->
	<ul class="mt-8 grid gap-2 text-sm text-muted sm:flex sm:flex-wrap sm:justify-center sm:gap-x-6">
		<li class="flex items-start gap-1.5">
			<CalendarCheck
				class="mt-0.5 size-4 shrink-0 text-faint"
				aria-hidden="true"
			/>{m.plan_trust_cancel()}
		</li>
		<li class="flex items-start gap-1.5">
			<ShieldCheck
				class="mt-0.5 size-4 shrink-0 text-faint"
				aria-hidden="true"
			/>{m.plan_trust_stripe()}
		</li>
		<li class="flex items-start gap-1.5">
			<Receipt
				class="mt-0.5 size-4 shrink-0 text-faint"
				aria-hidden="true"
			/>{m.plan_trust_invoice()}
		</li>
	</ul>
{/if}
