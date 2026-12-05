<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { plans } from '#lib/plans.ts';
	import { money } from '#lib/money.ts';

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
		else
			error = 'Checkout did not open. Try again. If it fails twice, write to support@kubelab.ch.';
	}
</script>

{#if pro?.monthly && pro?.yearly && !compact}
	<div class="mb-8 flex justify-center">
		<div
			class="inline-flex rounded-md bg-subtle p-1 text-sm font-medium"
			role="radiogroup"
			aria-label="Billing period"
		>
			<button
				role="radio"
				aria-checked={!yearly}
				class="rounded-sm px-4 py-1.5 {!yearly ? 'bg-surface text-fg shadow-xs' : 'text-muted'}"
				onclick={() => (yearly = false)}
			>
				Monthly
			</button>
			<button
				role="radio"
				aria-checked={yearly}
				class="rounded-sm px-4 py-1.5 {yearly ? 'bg-surface text-fg shadow-xs' : 'text-muted'}"
				onclick={() => (yearly = true)}
			>
				Yearly {#if save}<span
						class="ml-1 rounded-xs bg-success-50 px-1.5 text-xs text-success-600"
					>
						Save {save}%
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
			<div class="flex items-center gap-2">
				<h3 class="font-semibold">{p.name}</h3>
				{#if p.id === 'pro'}<span
						class="rounded-xs bg-accent-50 px-2 text-xs font-medium text-accent-700"
					>
						For regular practice
					</span>{/if}
			</div>
			<p class="mt-1 text-sm text-muted">{p.tagline}</p>
			<p class="mt-5 flex items-baseline gap-1.5">
				{#if p.id === 'free'}
					<span class="text-4xl font-semibold tabular-nums">
						{money(0, pricing.pro?.currency ?? 'CHF')}
					</span>
				{:else if p.id === 'pro' && price?.yearly && yearly}
					<span class="text-4xl font-semibold tabular-nums">
						{money(Math.round((price.yearly / 12) * 100) / 100, price.currency)}
					</span><span class="text-sm text-muted">a month</span>
				{:else if p.id === 'pro' && price?.monthly}
					<span class="text-4xl font-semibold tabular-nums">
						{money(price.monthly, price.currency)}
					</span><span class="text-sm text-muted">a month</span>
				{:else if price?.once}
					<span class="text-4xl font-semibold tabular-nums">
						{money(price.once, price.currency)}
					</span><span class="text-sm text-muted">once</span>
				{:else}
					<span class="text-2xl font-semibold">Price at launch</span>
				{/if}
			</p>
			<p class="mt-1 h-5 text-sm text-muted">
				{#if p.id === 'pro' && price?.yearly && yearly}Billed {money(price.yearly, price.currency)} a
					year{:else if p.id === 'pass'}One-time payment, no subscription{:else if p.id === 'free'}No
					credit card{/if}
			</p>
			{#if current === p.id}
				<button class="mt-6 btn-secondary w-full" disabled>Current plan</button>
			{:else if p.id === 'free'}
				<a
					class="mt-6 btn-secondary w-full"
					href={signedIn ? '/app' : '/signup'}
					data-event="cta_clicked"
					data-cta="pricing_free"
				>
					{signedIn ? 'Open KubeLab' : 'Start free'}
				</a>
			{:else}
				<button
					class="mt-6 w-full {p.id === 'pro' ? 'btn-primary' : 'btn-secondary'}"
					disabled={busy !== '' || !price}
					onclick={() => buy(p.id as 'pro' | 'pass')}
					data-event="cta_clicked"
					data-cta="pricing_{p.id}"
				>
					{busy === p.id ? 'Opening checkout' : p.id === 'pro' ? 'Get Pro' : 'Buy Exam Pass'}
				</button>
			{/if}
			{#if !compact}
				<ul class="mt-6 space-y-2.5 text-sm text-fg-2">
					{#each p.features as f (f)}<li class="flex gap-2">
							<Check class="mt-0.5 size-4 shrink-0 text-accent-600" />{f}
						</li>{/each}
				</ul>
			{/if}
		</div>
	{/each}
</div>
{#if error}<p class="mt-4 text-center text-sm text-danger-600" role="alert">{error}</p>{/if}
