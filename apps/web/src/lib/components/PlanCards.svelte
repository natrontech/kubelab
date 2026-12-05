<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { plans } from '#lib/plans.ts';
	import { money } from '#lib/money.ts';
	import { m } from '#lib/paraglide/messages.js';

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
	let {
		pricing,
		current = null,
		signedIn = false,
		compact = false
	}: {
		pricing: Record<string, Price>;
		current?: string | null;
		signedIn?: boolean;
		compact?: boolean;
	} = $props();

	let yearly = $state(true);
	let busy = $state('');
	let error = $state('');
	const pro = $derived(pricing.pro);
	const save = $derived(
		pro?.monthly && pro?.yearly ? Math.round((1 - pro.yearly / (pro.monthly * 12)) * 100) : 0
	);

	async function buy(plan: 'pro' | 'pass') {
		const interval = plan === 'pro' ? (yearly ? 'year' : 'month') : undefined;
		if (!signedIn) return (location.href = `/signup?plan=${plan}${interval ? `-${interval}` : ''}`);
		busy = plan;
		error = '';
		const r = await fetch('/api/billing/checkout', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ plan, interval })
		});
		const j = await r.json().catch(() => ({}));
		busy = '';
		if (r.ok && j.url) location.href = j.url;
		else error = m.plan_checkout_failed();
	}
</script>

{#if pro?.monthly && pro?.yearly && !compact}
	<div class="mb-8 flex justify-center">
		<div
			class="inline-flex rounded-md bg-subtle p-1 text-sm font-medium"
			role="radiogroup"
			aria-label={m.plan_period()}
		>
			<button
				role="radio"
				aria-checked={!yearly}
				class="rounded-sm px-4 py-1.5 {!yearly ? 'bg-surface text-fg shadow-xs' : 'text-muted'}"
				onclick={() => (yearly = false)}
			>
				{m.plan_monthly()}
			</button>
			<button
				role="radio"
				aria-checked={yearly}
				class="rounded-sm px-4 py-1.5 {yearly ? 'bg-surface text-fg shadow-xs' : 'text-muted'}"
				onclick={() => (yearly = true)}
			>
				{m.plan_yearly()}
				{#if save}<span class="ml-1 rounded-xs bg-success-50 px-1.5 text-xs text-success-600">
						{m.plan_save({ percent: save })}
					</span>{/if}
			</button>
		</div>
	</div>
{/if}

<div class="grid gap-5 md:grid-cols-3">
	{#each [plans.free, plans.pro, plans.pass] as p (p.id)}
		{@const price = pricing[p.id]}
		<div
			class="flex flex-col rounded-xl bg-surface p-6 {p.id === 'pro'
				? 'border-2 border-accent-600'
				: 'border border-line'}"
		>
			<h3 class="font-semibold">{p.name}</h3>
			<p class="mt-1 text-sm text-muted">{tagline[p.id]?.() ?? p.tagline}</p>
			<p class="mt-5 flex items-baseline gap-1.5">
				{#if p.id === 'free'}
					<span class="text-4xl font-semibold tabular-nums">
						{money(0, pricing.pro?.currency ?? 'CHF')}
					</span>
				{:else if p.id === 'pro' && price?.yearly && yearly}
					<span class="text-4xl font-semibold tabular-nums">
						{money(Math.round((price.yearly / 12) * 100) / 100, price.currency)}
					</span><span class="text-sm text-muted">{m.plan_a_month()}</span>
				{:else if p.id === 'pro' && price?.monthly}
					<span class="text-4xl font-semibold tabular-nums">
						{money(price.monthly, price.currency)}
					</span><span class="text-sm text-muted">{m.plan_a_month()}</span>
				{:else if price?.once}
					<span class="text-4xl font-semibold tabular-nums">
						{money(price.once, price.currency)}
					</span><span class="text-sm text-muted">{m.plan_once()}</span>
				{:else}
					<span class="text-2xl font-semibold">{m.plan_price_at_launch()}</span>
				{/if}
			</p>
			<p class="mt-1 h-5 text-sm text-muted">
				{#if p.id === 'pro' && price?.yearly && yearly}
					{m.plan_billed_yearly({ amount: money(price.yearly, price.currency) })}
				{:else if p.id === 'pass'}
					{m.plan_one_time()}
				{:else if p.id === 'free'}
					{m.plan_no_card()}
				{/if}
			</p>
			{#if current === p.id}
				<button class="mt-6 btn-secondary w-full" disabled>{m.plan_current()}</button>
			{:else if p.id === 'free'}
				<a
					class="plausible-event-name=Choose+plan plausible-event-plan=free mt-6 btn-secondary w-full"
					href={signedIn ? '/app' : '/signup'}
				>
					{signedIn ? m.nav_open() : m.cta_start_free()}
				</a>
			{:else}
				<!-- Plausible tagged event: the class carries the plan as a custom property. -->
				<button
					class="mt-6 w-full {p.id === 'pro'
						? 'btn-primary'
						: 'btn-secondary'} plausible-event-name=Choose+plan plausible-event-plan={p.id}"
					disabled={busy !== '' || !price}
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
				<ul class="mt-6 space-y-2.5 text-sm text-fg-2">
					{#each features[p.id] ?? [] as f (f)}<li class="flex gap-2">
							<Check class="mt-0.5 size-4 shrink-0 text-accent-600" />{f}
						</li>{/each}
				</ul>
			{/if}
		</div>
	{/each}
</div>
{#if error}<p class="mt-4 text-center text-sm text-danger-600" role="alert">{error}</p>{/if}
