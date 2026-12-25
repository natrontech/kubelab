<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { CircleAlert, ExternalLink, Receipt } from '@lucide/svelte';
	import CheckoutDone from '#lib/components/CheckoutDone.svelte';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import { money } from '#lib/money.ts';
	import { planIcon } from '#lib/plan-icons.ts';
	import { hourPack, invite } from '#lib/plans.ts';
	import { goal } from '#lib/goals.ts';
	import { toStripe } from '../stripe.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { contractName } from '#lib/contract.ts';

	let { data } = $props();
	let busy = $state('');
	let error = $state('');
	let copied = $state(false);
	async function copyInvite() {
		await navigator.clipboard.writeText(data.invite.url);
		copied = true;
		goal('Copy invite link');
	}

	const day = (d: Date) =>
		d.toLocaleDateString('en-CH', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Europe/Zurich'
		});
	const hours = (min: number) => Math.round(min / 6) / 10;

	const checkout = $derived(page.url.searchParams.get('checkout'));
	// Read once: the layout drops plan= from the URL after counting the goal.
	const bought = page.url.searchParams.get('plan');
	// Back from Stripe before the webhook: no second pass or Pro until the first one shows.
	const arrived = $derived(
		checkout !== 'done' ||
			!bought ||
			(bought === 'hours' ? data.packArrived : data.plan.id === bought)
	);
	const usedH = $derived(hours(data.usedMinutes));
	const totalH = $derived(data.plan.hours + data.extraHours);
	const packH = $derived(hours(data.packs.reduce((s, p) => s + p.minutes, 0)));
	const pct = $derived(Math.min(100, Math.round((data.usedMinutes / 60 / totalH) * 100)));
	const now = new Date();
	const month1 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
	// A Week Pass's hours end with the pass; other plans' reset on the 1st.
	const resets = $derived(data.plan.until ? new Date(data.plan.until) : month1);
	const failed = $derived(data.sub?.status === 'past_due' || data.sub?.status === 'unpaid');
	const PlanIcon = $derived(planIcon[data.plan.id]);
	const HoursIcon = planIcon.hours;
	const packPrice = $derived(data.prices.hours?.once);

	// Withdrawal (withdrawal.ts): a button per purchase, then a confirmation step.
	let asking = $state('');
	let withdrawn = $state<{ refund: number; currency: string } | null>(null);
	// The withdrawal section follows the learner's language; the rest of the page is English for now.
	const loc = $derived({ locale: data.me.locale });
	const ends = {
		pro: m.wd_ends_pro,
		pass: m.wd_ends_pass,
		week: m.wd_ends_week,
		hours: m.wd_ends_hours
	};
	const wday = (d: Date) =>
		d.toLocaleDateString(data.me.locale === 'de' ? 'de-CH' : 'en-CH', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Europe/Zurich'
		});
	async function withdrawNow(id: string) {
		busy = 'withdraw';
		error = '';
		const failed = m.wd_failed({}, loc);
		try {
			const r = await fetch('/api/billing/withdraw', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id })
			});
			const b = await r.json().catch(() => ({}));
			if (r.ok) {
				withdrawn = b;
				asking = '';
				await invalidateAll();
			} else error = b.message || failed;
		} catch {
			error = failed;
		}
		busy = '';
	}

	async function go(
		name: string,
		path: '/api/billing/checkout' | '/api/billing/portal',
		body: object
	) {
		busy = name;
		error = '';
		error = (await toStripe(path, body)) ?? '';
		if (error) busy = '';
	}
</script>

<svelte:head><title>Billing · Settings · KubeLab</title></svelte:head>
<!-- Back from Stripe, the browser may restore this page as it was: buttons still busy. -->
<svelte:window onpageshow={(e) => e.persisted && (busy = '')} />

<div class="space-y-6">
	{#if checkout === 'done'}
		<CheckoutDone plan={bought} {arrived} />
	{:else if checkout === 'canceled'}
		<p class="rounded-md border border-line bg-subtle p-3 text-sm text-fg-2" role="status">
			Checkout was canceled. We charged nothing.
		</p>
	{/if}
	<!-- In the page from the start, so screen readers announce what appears in it.
	     Empty, it adds no gap: the plan card starts level with the settings menu. -->
	<div role="status" class="empty:mb-0">
		{#if withdrawn}
			<p
				class="rounded-md border border-line bg-success-50 p-3 text-sm text-success-600"
				tabindex="-1"
				{@attach (el) => el.focus()}
			>
				{m.wd_done({}, loc)}
				{withdrawn.refund
					? m.wd_done_refund({ amount: money(withdrawn.refund, withdrawn.currency) }, loc)
					: ''}
				{m.wd_done_mail({}, loc)}
			</p>
		{/if}
	</div>
	{#if error}
		<p
			class="flex items-start gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
			role="alert"
			tabindex="-1"
			{@attach (el) => el.focus()}
		>
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			{error}
		</p>
	{/if}

	<section class="card" aria-labelledby="plan-h">
		<div class="p-5">
			<div class="flex items-center gap-2.5">
				<span
					class="flex size-8 items-center justify-center rounded-lg {data.plan.id === 'pro'
						? 'bg-accent-600 text-white'
						: data.plan.id === 'team'
							? 'bg-term-bg text-term-fg'
							: 'bg-surface text-accent-600'}"
				>
					<PlanIcon class="size-4" aria-hidden="true" />
				</span>
				<h2 id="plan-h" class="font-semibold">
					{data.plan.name} plan{data.source === 'staff' ? ' (staff)' : ''}
				</h2>
				<span class="badge h-5 px-2">Current</span>
			</div>
			<p class="mt-1 text-sm text-fg-2">
				{#if data.source === 'team' && !data.sub?.team}
					Your team pays for this plan.
					{#if data.sub?.plan === 'pro'}
						{#await data.stripe then s}
							{s.canceling
								? `Your own Pro ends on ${day(data.sub.end)}.`
								: `Your own Pro still renews on ${day(data.sub.end)}. Cancel it under Manage billing so you do not pay twice.`}
						{:catch}
							Your own Pro is paid until {day(data.sub.end)}. Check under Manage billing that it
							does not renew.
						{/await}
					{/if}
				{:else if data.source === 'staff'}
					Included with your staff account. Nothing to pay.
					{#if data.sub?.plan === 'pro'}
						{#await data.stripe then st}
							{st.canceling
								? `Your own Pro ends on ${day(data.sub.end)}.`
								: `Your own Pro still renews on ${day(data.sub.end)}. Cancel it under Manage billing so you do not pay twice.`}
						{:catch}
							Your own Pro is paid until {day(data.sub.end)}. Check under Manage billing that it
							does not renew.
						{/await}
					{/if}
				{:else if data.source === 'workshop'}
					Granted while your workshop runs.
				{:else if data.sub?.plan === 'pass'}
					Your Exam Pass ends on {day(data.sub.end)}. It does not renew.
				{:else if data.sub?.plan === 'week'}
					<!-- currentSub is the last queued pass; the running one ends at plan.until. -->
					{@const runs = data.plan.until ? new Date(data.plan.until) : new Date(data.sub.end)}
					Your Week Pass ends on {day(runs)}. It does not renew.{#if new Date(data.sub.end) > runs}
						Your next Week Pass then runs to {day(data.sub.end)}.{/if}
				{:else if data.sub}
					{data.sub.team ? `${data.sub.seats} seats. ` : ''}{#await data.stripe}Paid until {day(
							data.sub.end
						)}.{:then s}{s.canceling ? 'Ends' : 'Renews'} on {day(data.sub.end)}.{:catch}Paid until {day(
							data.sub.end
						)}.{/await}
				{:else}
					{data.plan.label}, free. They do not reset.
				{/if}
			</p>
			{#if failed}
				<p
					class="mt-3 flex items-start gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
				>
					<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					Your last payment failed. Update your payment method to keep {data.plan.name === 'Free'
						? 'your plan'
						: data.plan.name}.
				</p>
			{/if}
		</div>
		<!-- Staff Pro has nothing to cancel or change; an own purchase still shows Stripe. -->
		{#if data.hasCustomer || (data.plan.id !== 'free' && data.source !== 'staff')}
			<div class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
				<a
					class="mr-auto btn btn-sm bg-surface text-fg hover:bg-accent-100"
					href={data.me.locale === 'de' ? '/de/cancel' : '/cancel'}
				>
					{m.footer_cancel({}, loc)}
				</a>
				<a class="btn-ghost btn-sm" href="/pricing">Change plan</a>
				{#if data.hasCustomer}
					<button
						class="btn-primary btn-sm"
						disabled={!!busy}
						aria-busy={busy === 'portal'}
						onclick={() => go('portal', '/api/billing/portal', {})}
					>
						{busy === 'portal' ? 'Opening Stripe' : 'Manage billing'}
					</button>
				{/if}
			</div>
		{/if}
	</section>

	{#await data.withdrawals then list}
		{#if list.length}
			<section class="card p-5" aria-labelledby="wd-h">
				<h2 id="wd-h" class="font-semibold">{m.wd_title({}, loc)}</h2>
				<p class="mt-1 text-sm text-fg-2">
					{m.wd_intro({}, loc)}
				</p>
				<ul class="mt-2 divide-y divide-line">
					{#each list as w (w.id)}
						<li class="py-3">
							<div class="flex flex-wrap items-center justify-between gap-3">
								<p class="text-sm" id="wd-name-{w.id}">
									<span class="font-medium">{contractName(w.kind, w.name, data.me.locale)}</span>
									<span class="text-muted">
										{m.wd_dates(
											{
												bought: wday(w.boughtAt),
												until: wday(new Date(+w.until - 86_400_000))
											},
											loc
										)}
									</span>
								</p>
								<button
									id="wd-btn-{w.id}"
									class="btn btn-sm bg-surface text-fg hover:bg-accent-100"
									disabled={!!busy}
									aria-expanded={asking === w.id}
									aria-controls="wd-{w.id}"
									aria-describedby="wd-name-{w.id}"
									onclick={() => (asking = asking === w.id ? '' : w.id)}
								>
									{m.wd_button({}, loc)}
								</button>
							</div>
							{#if asking === w.id}
								<div
									id="wd-{w.id}"
									class="mt-3 rounded-md border border-line bg-subtle p-4 text-sm"
								>
									<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
										<dt class="text-muted">{m.wd_name({}, loc)}</dt>
										<dd>{data.me.name}</dd>
										<dt class="text-muted">{m.wd_contract({}, loc)}</dt>
										<dd>
											{m.wd_contract_value(
												{
													contract: contractName(w.kind, w.name, data.me.locale),
													bought: wday(w.boughtAt)
												},
												loc
											)}
										</dd>
										<dt class="text-muted">{m.wd_mail_to({}, loc)}</dt>
										<dd class="break-all">{data.me.email}</dd>
										<dt class="text-muted">{m.wd_refund({}, loc)}</dt>
										<dd>
											{w.refund
												? m.wd_refund_some({ amount: money(w.refund, w.currency) }, loc)
												: m.wd_refund_none({}, loc)}
										</dd>
									</dl>
									<p class="mt-3 text-fg-2">{ends[w.kind]({}, loc)}</p>
									<div class="mt-3 flex flex-wrap gap-2">
										<button
											class="btn-danger btn-sm"
											disabled={!!busy}
											aria-busy={busy === 'withdraw'}
											onclick={() => withdrawNow(w.id)}
										>
											{busy === 'withdraw' ? m.wd_busy({}, loc) : m.wd_confirm({}, loc)}
										</button>
										<button
											class="btn-ghost btn-sm"
											disabled={!!busy}
											onclick={() => {
												asking = '';
												document.getElementById(`wd-btn-${w.id}`)?.focus();
											}}
										>
											{m.wd_keep({}, loc)}
										</button>
									</div>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{:catch}
		<p class="rounded-md border border-line bg-subtle p-3 text-sm text-fg-2" role="alert">
			{m.wd_check_failed({}, loc)}
			<a class="font-medium text-accent-600 underline" href="mailto:{data.support}">
				{data.support}
			</a>.
		</p>
	{/await}

	{#if data.plan.id === 'free' && arrived}
		<section aria-labelledby="up-h">
			<h2 id="up-h" class="mb-4 font-semibold">Get more lab time</h2>
			<PlanCards
				pricing={data.prices}
				current="free"
				signedIn
				show={data.prices.week?.once ? ['week', 'pro', 'pass'] : ['pro', 'pass']}
			/>
			<p class="mt-3 text-sm text-muted">
				Training a team? <a
					class="font-medium text-accent-600 underline underline-offset-2"
					href="/app/settings/team"
				>
					Start a team plan
				</a>.
			</p>
		</section>
	{/if}

	<section class="card p-5" aria-labelledby="hours-h">
		<div class="flex items-baseline justify-between gap-3">
			<h2 id="hours-h" class="font-semibold">Lab hours</h2>
			{#if data.plan.until}<p class="text-sm text-muted">
					Ends with this pass on {day(resets)}
				</p>
			{:else if !data.plan.once}<p class="text-sm text-muted">Resets on {day(resets)}</p>{/if}
		</div>
		<p class="mt-3 text-sm tabular-nums">
			<span class="font-medium">{usedH} of {totalH} h used</span>
			{#if data.plan.until}<span class="text-muted">this pass</span>
			{:else if !data.plan.once}<span class="text-muted">this month</span>{/if}
		</p>
		{#if data.extraHours}
			<p class="mt-1 text-sm text-muted">
				Includes {data.extraHours} h our support team added for this month.
			</p>
		{/if}
		<div
			class="mt-2 meter"
			role="progressbar"
			aria-label="Lab hours used"
			aria-valuenow={usedH}
			aria-valuemin={0}
			aria-valuemax={totalH}
			aria-valuetext="{usedH} of {totalH} hours"
		>
			<div
				class={pct >= 100 ? 'bg-danger-600' : pct >= 90 ? 'bg-warning-500' : 'bg-accent-500'}
				style="width: {pct}%"
			></div>
		</div>
		{#if data.packs.length}
			<div class="mt-5 border-t border-line pt-4">
				<p class="text-sm tabular-nums">
					<span class="font-medium">{packH} h left in hour packs</span>
					<span class="text-muted">used after your plan's hours</span>
				</p>
				<ul class="mt-1 space-y-0.5 text-sm text-muted tabular-nums">
					{#each data.packs as p, i (i)}
						<li>
							{hours(p.minutes)} h{p.invite ? ' from an invite,' : ''} valid until {day(
								new Date(p.expiresAt)
							)}
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if data.pack && !data.pack.left}
			<p class="mt-5 border-t border-line pt-4 text-sm text-fg-2">
				You added the most extra hours we sell this month. You can add more on {day(month1)}.
			</p>
		{:else if data.pack}
			<div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
				<p class="flex items-start gap-2 text-sm text-fg-2">
					<HoursIcon class="mt-0.5 size-4 shrink-0 text-accent-600" aria-hidden="true" />
					Need more? Add {data.pack.hours} hours{packPrice && data.prices.hours
						? ` for ${money(packPrice, data.prices.hours.currency)}`
						: ''}. They stay valid for {data.pack.days} days and count after your plan's hours.
				</p>
				<a class="btn-primary btn-sm" href="/app/checkout?plan=hours">
					Add {data.pack.hours} hours
				</a>
			</div>
		{/if}
	</section>

	<section class="card p-5" aria-labelledby="invite-h">
		<h2 id="invite-h" class="font-semibold">Invite a friend</h2>
		<p class="mt-1 text-sm text-fg-2">
			When a friend signs up with your link and finishes their first exercise, you both get {invite.hours}
			lab hours. They count after your plan's hours and stay valid for {hourPack.days} days. An account
			gets up to {invite.cap} hours from invites.
		</p>
		<div class="mt-3 flex gap-2">
			<label class="sr-only" for="invite-link">Your invite link</label>
			<input
				id="invite-link"
				class="field font-mono text-sm"
				readonly
				value={data.invite.url}
				onfocus={(e) => e.currentTarget.select()}
			/>
			<button class="btn-secondary btn-sm shrink-0" onclick={copyInvite}>
				{copied ? 'Link copied' : 'Copy link'}
			</button>
		</div>
		<p class="mt-2 text-sm text-muted tabular-nums">
			{#if data.invite.hours >= invite.cap}
				You got the most hours invites give. Your friends still get theirs.
			{:else}
				{data.invite.hours} of {invite.cap} h received from invites.
			{/if}
		</p>
	</section>

	<section class="card" aria-labelledby="inv-h">
		<div class="p-5 pb-3">
			<h2 id="inv-h" class="font-semibold">Invoices</h2>
		</div>
		{#await data.stripe}
			<div class="space-y-2 px-5 pb-5" aria-busy="true" aria-label="Loading invoices">
				{#each [1, 2] as i (i)}<div
						class="h-9 rounded-md bg-subtle motion-safe:animate-pulse"
					></div>{/each}
			</div>
		{:then s}
			{#if s.invoices.length}
				<div class="overflow-x-auto">
					<table class="w-full text-sm">
						<thead class="bg-subtle text-left text-xs font-medium text-muted">
							<tr>
								<th class="px-5 py-2 font-medium">Date</th>
								<th class="px-3 py-2 font-medium">Number</th>
								<th class="px-3 py-2 text-right font-medium">Amount</th>
								<th class="px-3 py-2 font-medium">Status</th>
								<th class="px-5 py-2"><span class="sr-only">Download</span></th>
							</tr>
						</thead>
						<tbody>
							{#each s.invoices as i (i.id)}
								<tr class="h-11 border-b border-line last:border-0">
									<td class="px-5 whitespace-nowrap">{day(i.date)}</td>
									<td class="px-3 font-mono text-xs">{i.number ?? 'Draft'}</td>
									<td class="px-3 text-right tabular-nums">{money(i.amount, i.currency)}</td>
									<td class="px-3">
										<span
											class="inline-flex h-5 items-center rounded-xs px-2 text-xs font-medium {i.status ===
											'paid'
												? 'bg-success-50 text-success-600'
												: i.status === 'open'
													? 'bg-warning-50 text-warning-700'
													: 'bg-subtle text-fg-2'}"
										>
											{i.status[0].toUpperCase() + i.status.slice(1)}
										</span>
									</td>
									<td class="px-5 text-right">
										{#if i.url}
											<a
												class="inline-flex items-center gap-1 text-accent-600 hover:underline"
												href={i.url}
												target="_blank"
												rel="noopener noreferrer"
											>
												View <ExternalLink class="size-3.5" aria-hidden="true" />
												<span class="sr-only">invoice {i.number ?? ''} (opens in a new tab)</span>
											</a>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<div class="flex flex-col items-center px-5 pt-2 pb-8 text-center">
					<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
						<Receipt class="size-5 text-faint" aria-hidden="true" />
					</span>
					<p class="mt-3 text-sm font-semibold">No invoices yet</p>
					<p class="mt-0.5 text-sm text-muted">Invoices appear here after your first payment.</p>
				</div>
			{/if}
		{:catch}
			<p class="mx-5 mb-5 rounded-md bg-danger-50 p-3 text-sm text-danger-700" role="alert">
				Invoices did not load. Reload the page or open Manage billing.
			</p>
		{/await}
	</section>
</div>
