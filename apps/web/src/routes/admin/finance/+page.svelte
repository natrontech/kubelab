<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';

	let { data } = $props();

	const cur = $derived(data.stripe.ok ? data.stripe.currency : 'CHF');
	const num = new Intl.NumberFormat('en-CH', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
	/** Rappen as "1'234.50", the currency sits in the column header. */
	const amt = (r: number) => num.format(r / 100);
	const whole = (r: number) =>
		new Intl.NumberFormat('en-CH', {
			style: 'currency',
			currency: cur,
			maximumFractionDigits: 0
		}).format(r / 100);
	const monthFmt = new Intl.DateTimeFormat('en-GB', {
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const label = (m: string) => monthFmt.format(new Date(`${m}-01T00:00:00Z`));
	const longMonth = (m: string) =>
		new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(
			new Date(`${m}-01T00:00:00Z`)
		);

	const mrrTotal = $derived(data.mrr && Object.values(data.mrr).reduce((a, b) => a + b, 0));
	const thisMonth = $derived(data.months[0]);
	const ago = $derived(
		data.stripe.ok ? Math.max(0, Math.round((Date.now() - data.stripe.at) / 60_000)) : 0
	);
	const anyMoney = $derived(data.months.some((m) => m.money));
</script>

<svelte:head><title>Finance · Admin · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
	<h1 class="text-2xl font-semibold">Finance</h1>
	<p class="text-sm text-muted">
		{#if data.stripe.ok}
			Stripe read {ago === 0 ? 'just now' : `${ago} min ago`}, again after 10 minutes
		{:else}
			Stripe not connected
		{/if}
	</p>
</div>

{#if !data.stripe.ok}
	<p
		class="mt-6 flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700"
		role="status"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>Money is missing: Stripe did not answer ({data.stripe.reason}).</span>
	</p>
{:else if thisMonth?.money}
	{@const m = thisMonth.money}
	<p class="mt-6 max-w-prose text-lg text-fg-2">
		{longMonth(thisMonth.month)} so far: customers paid
		<strong class="font-semibold text-fg tabular-nums">{whole(m.gross)}</strong>, and
		<strong class="font-semibold text-fg tabular-nums">{whole(m.net)}</strong> is left after refunds,
		fees and tax.
	</p>
{/if}

<dl class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
	<div class="card p-5">
		<dt class="text-sm text-muted">MRR</dt>
		<dd class="mt-1 text-2xl font-semibold whitespace-nowrap tabular-nums">
			{mrrTotal === null ? '–' : whole(mrrTotal)}
		</dd>
		{#if mrrTotal !== null}<dd class="mt-1 text-sm text-muted tabular-nums">
				ARR {whole(mrrTotal * 12)}
			</dd>{/if}
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Pro subscribers</dt>
		<dd class="mt-1 text-2xl font-semibold whitespace-nowrap tabular-nums">{data.active.pro}</dd>
		{#if data.mrr?.pro}<dd class="mt-1 text-sm text-muted tabular-nums">
				{whole(data.mrr.pro)} a month
			</dd>{/if}
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Team seats</dt>
		<dd class="mt-1 text-2xl font-semibold whitespace-nowrap tabular-nums">{data.active.seats}</dd>
		<dd class="mt-1 text-sm text-muted tabular-nums">
			{data.active.teams}
			{data.active.teams === 1 ? 'team' : 'teams'}{#if data.mrr?.team}, {whole(data.mrr.team)} a month{/if}
		</dd>
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Exam Passes running</dt>
		<dd class="mt-1 text-2xl font-semibold whitespace-nowrap tabular-nums">{data.active.passes}</dd>
	</div>
</dl>
<p class="mt-2 text-sm text-muted">
	MRR counts live Pro and Team subscriptions at their price incl. VAT, after discounts. ARR is 12
	times MRR.
</p>

<section class="mt-8 card p-5" aria-labelledby="money-title">
	<h2 id="money-title" class="text-base font-semibold">Money per month</h2>
	<p class="mt-1 text-sm text-muted">
		From Stripe's balance. Paid includes VAT. Under Managed Payments Stripe withholds the VAT and
		pays it for us; fees are Stripe's and Managed Payments' fees.
	</p>
	{#if !data.stripe.ok}
		<p class="mt-6 text-sm text-muted">Stripe is not connected.</p>
	{:else if !anyMoney}
		<p class="mt-6 text-sm text-muted">No payments in the last 12 months.</p>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Money table">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-3 py-2 text-left font-medium">Month (UTC)</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Paid, {cur}</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Refunds and disputes</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Fees</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Tax withheld</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Net, {cur}</th>
					</tr>
				</thead>
				<tbody>
					{#each data.months as m (m.month)}
						<tr class="border-b border-line">
							<th scope="row" class="px-3 py-2.5 text-left font-medium whitespace-nowrap">
								{label(m.month)}
							</th>
							{#if m.money}
								<td class="px-3 text-right tabular-nums">{amt(m.money.gross)}</td>
								<td class="px-3 text-right text-fg-2 tabular-nums">{amt(m.money.refunds)}</td>
								<td class="px-3 text-right text-fg-2 tabular-nums">{amt(m.money.fees)}</td>
								<td class="px-3 text-right text-fg-2 tabular-nums">{amt(m.money.tax)}</td>
								<td
									class="px-3 text-right font-semibold tabular-nums {m.money.net < 0
										? 'text-danger-700'
										: ''}"
								>
									{amt(m.money.net)}
								</td>
							{:else}
								<td colspan="5" class="px-3 text-right text-muted">No payments</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="customers-title">
	<h2 id="customers-title" class="text-base font-semibold">Customers per month</h2>
	<p class="mt-1 text-sm text-muted">
		From our records. Churned counts Pro and Team plans that ended. Active learners started at least
		one lab.
	</p>
	{#if data.months.length === 0}
		<p class="mt-6 text-sm text-muted">No customers or labs in the last 12 months.</p>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Customers table">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-3 py-2 text-left font-medium">Month (UTC)</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">New Pro</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">New Team seats</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Exam Passes sold</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Hour packs sold</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Churned</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Active learners</th>
					</tr>
				</thead>
				<tbody>
					{#each data.months as m (m.month)}
						<tr class="border-b border-line">
							<th scope="row" class="px-3 py-2.5 text-left font-medium whitespace-nowrap">
								{label(m.month)}
							</th>
							<td class="px-3 text-right tabular-nums">{m.newPro}</td>
							<td class="px-3 text-right whitespace-nowrap tabular-nums">
								{m.newSeats}{#if m.newTeams}<span class="ml-1 text-muted">
										in {m.newTeams}
										{m.newTeams === 1 ? 'team' : 'teams'}
									</span>{/if}
							</td>
							<td class="px-3 text-right tabular-nums">{m.passes}</td>
							<td class="px-3 text-right tabular-nums">{m.packs}</td>
							<td class="px-3 text-right tabular-nums {m.churned ? 'text-danger-700' : ''}">
								{m.churned}
							</td>
							<td class="px-3 text-right tabular-nums">{m.learners}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>
