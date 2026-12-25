<script lang="ts">
	import Chart from '#lib/components/admin/Chart.svelte';
	import { CircleAlert } from '@lucide/svelte';

	let { data } = $props();

	const cur = $derived(data.stripe.ok ? data.stripe.currency : 'CHF');
	const num = new Intl.NumberFormat('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
	/** Rappen as "1,234.50", the currency sits in the table's description. */
	const amt = (r: number) => num.format(r / 100);
	const whole = (r: number) =>
		new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: cur,
			maximumFractionDigits: 0
		}).format(r / 100);
	const monthFmt = new Intl.DateTimeFormat('en-US', {
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const label = (m: string) => monthFmt.format(new Date(`${m}-01T00:00:00Z`));
	const longMonth = (m: string) =>
		new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(
			new Date(`${m}-01T00:00:00Z`)
		);

	const mrrTotal = $derived(data.mrr && Object.values(data.mrr).reduce((a, b) => a + b, 0));
	const thisMonth = $derived(data.months[0]);
	const read = $derived(
		(
			[
				['Stripe', data.stripe],
				['Hetzner', data.hetzner]
			] as const
		).flatMap(([name, s]) => (s.ok ? [{ name, at: s.at }] : []))
	);
	const reads = $derived(read.map((r) => r.at));
	const ago = $derived(
		reads.length ? Math.max(0, Math.round((Date.now() - Math.min(...reads)) / 60_000)) : 0
	);
	const anyMoney = $derived(data.months.some((m) => m.money));
	const pct = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });
	const peak = $derived(Math.max(1, ...data.months.map((m) => Math.abs(m.profit ?? 0))));
	const n = new Intl.NumberFormat('en-US').format;
	/** A reason as one sentence: config reasons end in a period, error messages do not. */
	const said = (r: string) => r.replace(/\.?$/, '.');
	/** Secondary columns: hidden below 1024 px, the page says so once. */
	const wide = 'max-lg:hidden';
	// Without Hetzner every cost column is empty: the costs table shows lab hours only.
	const cost = $derived(data.hetzner.ok ? '' : 'hidden');
	const costWide = $derived(data.hetzner.ok ? wide : 'hidden');
</script>

<svelte:head><title>Finance · Admin · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
	<h1 class="text-2xl font-semibold">Finance</h1>
	<p class="text-sm text-muted">
		{#if reads.length}
			{read.map((r) => r.name).join(' and ')} read {ago === 0 ? 'just now' : `${ago} min ago`}.
			Reload after 10 min for fresh data.
		{/if}
	</p>
</div>

{#if !data.stripe.ok}
	<p
		class="mt-6 flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700"
		role="status"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>Money is missing: Stripe did not answer. {said(data.stripe.reason)}</span>
	</p>
{:else if thisMonth?.money}
	{@const m = thisMonth.money}
	<p class="mt-6 max-w-prose text-lg text-fg-2">
		{longMonth(thisMonth.month)} so far: customers paid
		<strong class="font-semibold text-fg tabular-nums">{whole(m.gross)}</strong>, and
		<strong class="font-semibold text-fg tabular-nums">{whole(m.net)}</strong> is left after
		refunds, fees and tax{#if thisMonth.profit !== null}, and
			<strong
				class="font-semibold tabular-nums {thisMonth.profit < 0 ? 'text-danger-700' : 'text-fg'}"
			>
				{whole(thisMonth.profit)}
			</strong> after costs{/if}.
	</p>
{/if}

{#if !data.hetzner.ok}
	<p
		class="mt-6 flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700"
		role="status"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>
			{#if data.hetzner.reason === 'HCLOUD_READ_TOKEN is not set.'}
				Costs and margin need Hetzner. Set <code>HCLOUD_READ_TOKEN</code> to a read-only API token of
				the platform project.
			{:else}
				Costs and margin need Hetzner, which did not answer: {said(data.hetzner.reason)}
			{/if}
		</span>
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
		<dd class="mt-1 text-sm text-muted tabular-nums">
			{data.active.weeks}
			{data.active.weeks === 1 ? 'Week Pass' : 'Week Passes'}
		</dd>
	</div>
</dl>
<p class="mt-2 text-sm text-muted">
	MRR counts live Pro and Team subscriptions at their price incl. VAT, after discounts. ARR is 12
	times MRR.
</p>
<p class="mt-1 text-sm text-muted lg:hidden">
	The tables show their main columns here. A wider window shows all of them.
</p>

<section class="mt-8 card p-5" aria-labelledby="money-title">
	<h2 id="money-title" class="text-base font-semibold">Money per month</h2>
	<p class="mt-1 text-sm text-muted">
		From Stripe's balance, in {cur}. Paid includes VAT. Under Managed Payments Stripe withholds the
		VAT and pays it for us; fees are Stripe's and Managed Payments' fees.
	</p>
	{#if !data.stripe.ok}
		<p class="mt-6 text-sm text-muted">Stripe is not connected.</p>
	{:else if !anyMoney}
		<p class="mt-6 text-sm text-muted">No payments in the last 12 months.</p>
	{:else}
		<div class="mt-4">
			<Chart
				label="Paid, {cur}"
				month
				format={whole}
				points={[...data.months].reverse().map((m) => ({
					date: `${m.month}-01`,
					value: m.money?.gross ?? null
				}))}
			/>
		</div>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Money table">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-3 py-2 text-left font-medium">Month (UTC)</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Paid</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">
							Refunds and disputes
						</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">Fees</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">Tax withheld</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Net</th>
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
								<td class="px-3 text-right text-fg-2 tabular-nums {wide}">
									{amt(m.money.refunds)}
								</td>
								<td class="px-3 text-right text-fg-2 tabular-nums {wide}">{amt(m.money.fees)}</td>
								<td class="px-3 text-right text-fg-2 tabular-nums {wide}">{amt(m.money.tax)}</td>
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
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">New Team seats</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">Exam Passes sold</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">Week Passes sold</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">Hour packs sold</th>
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
							<td class="px-3 text-right whitespace-nowrap tabular-nums {wide}">
								{m.newSeats}{#if m.newTeams}<span class="ml-1 text-muted">
										in {m.newTeams}
										{m.newTeams === 1 ? 'team' : 'teams'}
									</span>{/if}
							</td>
							<td class="px-3 text-right tabular-nums {wide}">{m.passes}</td>
							<td class="px-3 text-right tabular-nums {wide}">{m.weeks}</td>
							<td class="px-3 text-right tabular-nums {wide}">{m.packs}</td>
							<td class="px-3 text-right tabular-nums {m.churned ? 'text-danger-700' : ''}">
								{m.churned}
							</td>
							<td class="px-3 text-right tabular-nums">{n(m.learners)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="costs-title">
	<h2 id="costs-title" class="text-base font-semibold">Costs and margin per month</h2>
	<p class="mt-1 text-sm text-muted">
		In CHF. Learner VMs: every started hour of a lab machine, warm or in use, at Hetzner's net
		price. Servers: the platform project's servers, capped at their monthly price, with backups.
		Profit is net minus costs; margin is profit over what customers paid after refunds and tax.
	</p>
	<ul class="mt-3 space-y-1 text-sm">
		{#if data.hetzner.ok}
			<li>
				<span class="font-medium">Hetzner:</span>
				<span class="text-fg-2">
					connected, {data.hetzner.servers}
					{data.hetzner.servers === 1 ? 'server' : 'servers'}{#if data.hetzner.rateDay}, 1 EUR = {data
							.hetzner.rate} CHF (ECB, {data.hetzner
							.rateDay}){/if}{#if data.hetzner.unpriced.length}. No price for the lab sizes {data.hetzner.unpriced.join(
							', '
						)}: check HCLOUD_TYPES{/if}
				</span>
			</li>
		{/if}
		<li>
			<span class="font-medium">Object Storage:</span>
			<span class="text-fg-2">left out, Hetzner's API has no prices or usage for it</span>
		</li>
	</ul>
	{#if data.months.length === 0}
		<p class="mt-6 text-sm text-muted">No labs or payments in the last 12 months.</p>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Costs table">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-3 py-2 text-left font-medium">Month (UTC)</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Lab hours</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {costWide}">Learner VMs</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {costWide}">Servers</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {costWide}">Costs</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {cost}">Profit</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {cost}">Margin</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {costWide}">
							Cost per learner
						</th>
					</tr>
				</thead>
				<tbody>
					{#each data.months as m (m.month)}
						<tr class="border-b border-line">
							<th scope="row" class="px-3 py-2.5 text-left font-medium whitespace-nowrap">
								{label(m.month)}
							</th>
							<td class="px-3 text-right tabular-nums">
								{m.labHours === null ? '–' : n(m.labHours)}
							</td>
							<td class="px-3 text-right text-fg-2 tabular-nums {costWide}">
								{m.lab === null ? '–' : amt(m.lab)}
							</td>
							<td class="px-3 text-right text-fg-2 tabular-nums {costWide}">
								{m.servers === null ? '–' : amt(m.servers)}
							</td>
							<td class="px-3 text-right tabular-nums {costWide}">
								{m.costs === null ? '–' : amt(m.costs)}
							</td>
							<td class="px-3 text-right tabular-nums {cost}">
								{#if m.profit === null}
									–
								{:else}
									<span class="flex items-center justify-end gap-2">
										<span
											class="h-2 rounded-xs max-sm:hidden {m.profit < 0
												? 'bg-danger-600'
												: 'bg-success-600'}"
											style="width: {(Math.abs(m.profit) / peak) * 48}px"
											aria-hidden="true"
										></span>
										<span class="font-semibold {m.profit < 0 ? 'text-danger-700' : ''}">
											{amt(m.profit)}
										</span>
									</span>
								{/if}
							</td>
							<td class="px-3 text-right tabular-nums {cost}">
								{m.margin === null ? '–' : pct.format(m.margin)}
							</td>
							<td class="px-3 text-right tabular-nums {costWide}">
								{m.perLearner === null ? '–' : amt(m.perLearner)}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="mt-2 text-sm text-muted">
			Lab machine records are kept {data.vmDays} days, so older months show no lab hours. Costs are converted
			from Hetzner's EUR. Cost per learner divides costs by the active learners of the month.
		</p>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="plans-title">
	<h2 id="plans-title" class="text-base font-semibold">Per plan, last 30 days</h2>
	<p class="mt-1 text-sm text-muted">
		In CHF. Learner VM costs split by each plan's share of lab hours, by the learner's plan today. A
		lab started during a Week Pass counts as Week. Revenue and margin are a month. Revenue is MRR,
		and passes spread over their days, after fees, tax and refunds at the share of net above. Hour
		packs are left out: their hours run on the buyer's plan. Workshops are invoiced by hand.
	</p>
	{#if !data.hasUsage}
		<p class="mt-6 text-sm text-muted">No lab hours in the last 30 days.</p>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Plans table">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-3 py-2 text-left font-medium">Plan</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {wide}">Learners with labs</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Lab hours</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {costWide}">VM cost</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {costWide}">
							Cost per learner
						</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Revenue</th>
						<th scope="col" class="px-3 py-2 text-right font-medium {cost}">Margin</th>
					</tr>
				</thead>
				<tbody>
					{#each data.perPlan as p (p.plan)}
						<tr class="border-b border-line">
							<th scope="row" class="px-3 py-2.5 text-left font-medium whitespace-nowrap">
								{p.plan}
							</th>
							<td class="px-3 text-right tabular-nums {wide}">{n(p.learners)}</td>
							<td class="px-3 text-right tabular-nums">{n(Math.round(p.hours))}</td>
							<td class="px-3 text-right text-fg-2 tabular-nums {costWide}">
								{p.cost === null ? '–' : amt(p.cost)}
							</td>
							<td class="px-3 text-right text-fg-2 tabular-nums {costWide}">
								{p.perLearner === null ? '–' : amt(p.perLearner)}
							</td>
							<td class="px-3 text-right tabular-nums">
								{p.revenue === null ? '–' : amt(p.revenue)}
							</td>
							<td
								class="px-3 text-right tabular-nums {cost} {p.margin === null
									? ''
									: p.margin < 0
										? 'font-semibold text-danger-700'
										: 'font-semibold'}"
							>
								{p.margin === null ? '–' : amt(p.margin)}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>
