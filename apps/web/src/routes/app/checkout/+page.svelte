<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { money } from '#lib/money.ts';
	import { contractName } from '#lib/contract.ts';
	import { toStripe } from '../settings/stripe.ts';
	import { Check } from '@lucide/svelte';
	import { planIcon } from '#lib/plan-icons.ts';
	import { hourPack, plans } from '#lib/plans.ts';

	let { data } = $props();
	const locale = $derived(data.me.locale);
	const loc = $derived({ locale });
	let start = $state(false);
	let busy = $state(false);
	let error = $state('');

	const team = $derived(data.plan === 'team');
	const name = $derived(
		data.plan === 'team'
			? m.checkout_team({ seats: data.seats }, loc)
			: contractName(data.plan, data.interval === 'month' ? 'Pro, monthly' : 'Pro, yearly', locale)
	);
	const Icon = $derived(planIcon[data.plan]);
	// The same lines as the plan cards on pricing, so the learner sees what they picked.
	const features = $derived(
		data.plan === 'hours'
			? [m.checkout_f_hours({ hours: hourPack.hours }, loc)]
			: data.plan === 'pass'
				? [
						m.plan_f_pass_pro({ days: plans.pass.passDays ?? 90 }, loc),
						m.plan_f_no_sub({}, loc),
						m.plan_f_exams({}, loc),
						m.plan_f_all_courses({}, loc),
						m.plan_f_certificates({}, loc)
					]
				: data.plan === 'week'
					? [
							m.plan_f_week_days({ days: plans.week.passDays ?? 7 }, loc),
							m.plan_f_week_hours({ hours: plans.week.hours }, loc),
							m.plan_f_no_sub({}, loc),
							m.plan_f_certificates({}, loc)
						]
					: [
							...(team ? [m.pricing_team_f_seats({}, loc)] : []),
							m.plan_f_month_hours({ hours: plans.pro.hours }, loc),
							m.plan_f_all_courses({}, loc),
							m.plan_f_larger({}, loc),
							m.plan_f_exams({}, loc),
							m.plan_f_certificates({}, loc)
						]
	);
	const price = $derived(data.amount ? money(data.amount, data.currency) : '');
	const terms = $derived(
		data.plan === 'team'
			? m.checkout_per_year({ price }, loc)
			: data.plan === 'pro'
				? data.interval === 'month'
					? m.checkout_per_month({ price }, loc)
					: m.checkout_per_year({ price }, loc)
				: m.checkout_once({ price }, loc)
	);
	const until = $derived(
		new Date(data.until).toLocaleDateString(locale === 'de' ? 'de-CH' : 'en-CH', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Europe/Zurich'
		})
	);
	const note = $derived(
		data.note === 'hours_free'
			? m.checkout_note_hours_free({ until }, loc)
			: data.note === 'hours_plan'
				? m.checkout_note_hours_plan({ until }, loc)
				: data.note === 'pro_over_pass'
					? m.checkout_note_pro_over_pass({}, loc)
					: data.note === 'pro_over_week'
						? m.checkout_note_pro_over_week({}, loc)
						: data.note === 'pass_over_week'
							? m.checkout_note_pass_over_week({}, loc)
							: data.note === 'week_queued'
								? m.checkout_note_week_queued({ date: until }, loc)
								: data.note === 'team_over_pro'
									? m.checkout_note_team_over_pro({}, loc)
									: ''
	);
	// Where the purchase started: hour packs on Billing, Team on its page, Pro and the passes on pricing.
	const back = $derived(
		data.plan === 'hours'
			? '/app/settings/billing'
			: team
				? '/app/settings/team'
				: locale === 'de'
					? '/de/pricing'
					: '/pricing'
	);

	async function pay() {
		busy = true;
		error = '';
		error =
			(await toStripe('/api/billing/checkout', {
				plan: data.plan,
				interval: data.interval,
				seats: data.seats,
				startNow: start
			})) ?? '';
		if (error) busy = false;
	}
</script>

<svelte:head><title>{m.checkout_title({}, loc)} · KubeLab</title></svelte:head>
<!-- Back from Stripe, the browser may restore this page as it was: the button still busy. -->
<svelte:window onpageshow={(e) => e.persisted && (busy = false)} />

<div class="mx-auto max-w-lg">
	<h1 class="text-2xl font-semibold">{m.checkout_title({}, loc)}</h1>
	<section
		class="mt-6 overflow-hidden rounded-xl border border-line bg-surface shadow-sm"
		aria-label={name}
	>
		<div class="flex items-center gap-3 p-5">
			<span
				class="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-50 text-accent-600"
			>
				<Icon class="size-5" aria-hidden="true" />
			</span>
			<p class="text-lg font-semibold">{name}</p>
		</div>

		<div class="border-t border-line p-5">
			<p class="text-sm font-medium text-muted">{m.checkout_includes({}, loc)}</p>
			<ul class="mt-3 space-y-2 text-sm text-fg-2">
				{#each features as f (f)}
					<li class="flex gap-2">
						<Check class="mt-0.5 size-4 shrink-0 text-accent-600" aria-hidden="true" />{f}
					</li>
				{/each}
			</ul>
			{#if note}<p class="mt-4 text-sm text-fg-2">{note}</p>{/if}
		</div>

		{#if price}
			<div class="flex items-baseline justify-between gap-4 border-t border-line bg-subtle p-5">
				<div>
					<p class="text-sm font-medium">{m.checkout_total({}, loc)}</p>
					<p class="text-sm text-muted">{terms}</p>
				</div>
				<p class="text-2xl font-semibold tabular-nums">{price}</p>
			</div>
		{/if}

		<div class="border-t border-line p-5">
			{#if !team}
				<label class="flex items-start gap-3 text-sm">
					<input
						type="checkbox"
						class="mt-0.5 size-4 shrink-0 rounded-xs border-control accent-accent-600"
						bind:checked={start}
					/>
					<span>{m.checkout_start_now({}, loc)}</span>
				</label>
				<p class="mt-2 pl-7 text-sm text-muted">
					{m.checkout_withdraw_info({}, loc)}
					<a
						class="font-medium text-accent-600 underline"
						href={locale === 'de' ? '/de/legal/terms' : '/legal/terms'}
					>
						{m.checkout_terms_link({}, loc)}
					</a>
				</p>
			{/if}

			<p class="text-sm text-muted {team ? '' : 'mt-5'}">{m.checkout_next({}, loc)}</p>
			<div class="mt-4 flex flex-wrap items-center justify-end gap-3">
				<!-- The pay button is disabled until the box is ticked: say so next to it. -->
				{#if !team && !start}
					<p id="tick-first" class="w-full text-sm text-fg-2 sm:mr-auto sm:w-auto">
						{m.checkout_tick_first({}, loc)}
					</p>
				{/if}
				<a class="btn-secondary btn-sm" href={back}>{m.checkout_back({}, loc)}</a>
				<button
					class="btn-primary btn-sm"
					disabled={busy || (!team && !start)}
					aria-busy={busy}
					aria-describedby={!team && !start ? 'tick-first' : undefined}
					onclick={pay}
				>
					{busy ? m.plan_opening_checkout({}, loc) : m.checkout_continue({}, loc)}
				</button>
			</div>
			{#if error}<p class="mt-3 text-sm text-danger-600" role="alert">{error}</p>{/if}
		</div>
	</section>
</div>
