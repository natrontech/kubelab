<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { money } from '#lib/money.ts';
	import { contractName } from '#lib/contract.ts';
	import { toStripe } from '../settings/stripe.ts';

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
					: data.note === 'team_over_pro'
						? m.checkout_note_team_over_pro({}, loc)
						: ''
	);
	// Where the purchase started: hour packs on Billing, Team on its page, Pro and the pass on pricing.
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
	<section class="mt-6 card p-5" aria-label={name}>
		<p class="font-semibold">{name}</p>
		{#if price}<p class="mt-1 text-fg-2">{terms}</p>{/if}
		{#if note}<p class="mt-3 text-sm text-fg-2">{note}</p>{/if}

		{#if !team}
			<label class="mt-5 flex items-start gap-3 border-t border-line pt-4 text-sm">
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

		<p class="mt-5 text-sm text-muted">{m.checkout_next({}, loc)}</p>
		<div class="mt-4 flex flex-wrap items-center justify-end gap-3">
			<a class="btn-secondary btn-sm" href={back}>{m.checkout_back({}, loc)}</a>
			<button
				class="btn-primary btn-sm"
				disabled={busy || (!team && !start)}
				aria-busy={busy}
				onclick={pay}
			>
				{busy ? m.plan_opening_checkout({}, loc) : m.checkout_continue({}, loc)}
			</button>
		</div>
		{#if error}<p class="mt-3 text-sm text-danger-600" role="alert">{error}</p>{/if}
	</section>
</div>
