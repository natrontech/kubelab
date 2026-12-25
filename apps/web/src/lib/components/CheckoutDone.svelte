<script lang="ts">
	// Shown once after Stripe sends the buyer back. The webhook may land a few seconds
	// later, so the copy promises the change, not that it already happened.
	import { refreshAll } from '$app/navigation';
	import { planIcon } from '#lib/plan-icons.ts';
	import { hourPack } from '#lib/plans.ts';

	// arrived: the page shows the purchase. Until then it reloads its data, for up to 30 s.
	let { plan, arrived = false }: { plan: string | null; arrived?: boolean } = $props();
	let late = $state(false);

	const title: Record<string, string> = {
		pro: 'Welcome to Pro',
		pass: 'Your Exam Pass is ready',
		week: 'Your Week Pass is ready',
		team: 'Your team plan is ready',
		hours: `${hourPack.hours} lab hours added`
	};
	$effect(() => {
		if (arrived) return;
		let tries = 0;
		const t = setInterval(() => {
			if (++tries > 10) {
				late = true;
				return clearInterval(t);
			}
			refreshAll();
		}, 3000);
		return () => clearInterval(t);
	});
	const Icon = $derived(planIcon[plan as keyof typeof planIcon] ?? planIcon.pro);
</script>

<div
	class="on-dark flex flex-wrap items-center gap-4 rounded-xl bg-accent-600 p-5 text-white shadow-lg motion-safe:animate-fade-up"
	role="status"
>
	<span
		class="burst relative flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 [--burst-color:var(--color-pop-yellow)] motion-safe:animate-pop"
	>
		<Icon class="size-5 text-pop-yellow" aria-hidden="true" />
	</span>
	<div class="min-w-0 flex-1">
		<p class="font-semibold">{title[plan ?? ''] ?? 'Thanks for your purchase'}</p>
		<p class="text-sm text-white/85">
			{arrived
				? 'Payment received.'
				: late
					? 'Payment received. It takes longer than usual to show here: reload in a minute.'
					: 'Payment received. It shows here within a few seconds.'}
		</p>
	</div>
	<a class="btn bg-white text-accent-700 hover:bg-accent-50" href="/app">Start a lab</a>
</div>
