<script lang="ts">
	// One control for the lab: its state and time on the bar, the session and the plan's hours
	// inside, and Stop. The exercise header and the app header show the same one.
	import { ChevronDown, Clock, Square } from '@lucide/svelte';
	import { Popover } from 'bits-ui';
	import { tick } from 'svelte';
	import { fmtMin, type Env } from '#lib/env.svelte.ts';
	import { hourPack } from '#lib/plans.ts';

	let {
		env,
		pill = env.pill,
		ready = env.state === 'ready',
		href,
		wide = false,
		onstop = () => env.stop()
	}: {
		env: Env;
		pill?: Env['pill'];
		/** The lab runs and holds what this page needs. */
		ready?: boolean;
		/** The exercise in the lab, where the page is not that exercise. */
		href?: string;
		/** A line of its own: phones show the text too. */
		wide?: boolean;
		onstop?: () => unknown;
	} = $props();

	const uid = $props.id();
	let open = $state(false);
	let trigger = $state<HTMLElement | null>(null);
	// Stop goes away with the click: focus moves to the control, which says what happens now.
	async function stop() {
		await onstop();
		await tick();
		if (env.state === 'stopping' && document.activeElement === document.body) trigger?.focus();
	}
	const lab = $derived(env.status?.env);
	// This lab's time and the plan's hours, each as a share of its whole.
	const sessionTotal = $derived(
		lab?.readyAt
			? Math.max(
					1,
					Math.round((new Date(lab.expiresAt).getTime() - new Date(lab.readyAt).getTime()) / 60_000)
				)
			: 1
	);
	const stopsAt = $derived(
		lab
			? new Date(lab.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
			: ''
	);
	// Under an hour of plan time the bar shows it too, in warning colours.
	const hoursLow = $derived(!!env.status && env.minutesLeft < 60);
	// Free buys the Week Pass instead of packs while it is for sale (mayBuyPacks in lab.ts).
	const canAdd = $derived(
		env.status?.plan.packs ?? hourPack.plans.includes(env.status?.plan.id ?? '')
	);
</script>

<div class="flex items-center">
	<Popover.Root bind:open>
		<Popover.Trigger
			bind:ref={trigger}
			class="inline-flex h-7 items-center gap-2 border border-line bg-canvas px-2.5 font-mono text-xs whitespace-nowrap text-fg-2 tabular-nums hover:bg-subtle data-[state=open]:bg-subtle {env.state ===
			'ready'
				? 'rounded-l-full'
				: 'rounded-full'}"
			aria-label="Lab: {pill.text}{pill.detail
				? `, ${pill.detail}`
				: ''}. Show session and lab hours"
		>
			<!-- Under 380 px the dot says it: the text would push Stop off the screen. -->
			<span class="size-2 rounded-full {pill.dot}" aria-hidden="true"></span>
			<span class={[!wide && 'max-[380px]:hidden']} aria-hidden="true">{pill.text}</span>
			{#if pill.detail}<span class={[!wide && 'max-sm:hidden']} aria-hidden="true">
					·&nbsp;{pill.detail}
				</span>{/if}
			{#if hoursLow}<span
					class={['inline-flex items-center gap-1 text-warning-700', !wide && 'max-sm:hidden']}
					aria-hidden="true"
				>
					·&nbsp;<Clock class="size-3" />{fmtMin(env.minutesLeft)}
				</span>{/if}
			<ChevronDown class="size-3 text-muted max-sm:hidden" aria-hidden="true" />
		</Popover.Trigger>
		<Popover.Portal>
			<Popover.Content
				sideOffset={6}
				align="end"
				collisionPadding={8}
				aria-labelledby="{uid}-title"
				class="z-50 w-88 max-w-[calc(100vw-1rem)] animate-fade-up rounded-xl border border-line bg-surface p-4 text-sm shadow-md"
			>
				<h2 id="{uid}-title" class="flex items-center gap-2 font-semibold">
					<span class="size-2 rounded-full {pill.dot}" aria-hidden="true"></span>
					{ready ? 'Lab running' : pill.text}
				</h2>
				{#if ready}
					<div class="mt-4">
						<div class="flex items-baseline justify-between gap-3">
							<span class="text-muted">This session</span>
							<span class="font-mono text-xs tabular-nums">{fmtMin(env.sessionLeft)} left</span>
						</div>
						<div class="mt-1.5 h-1.5 rounded-full bg-subtle" aria-hidden="true">
							<div
								class="h-full rounded-full bg-success-600"
								style="width: {Math.min(100, (env.sessionLeft / sessionTotal) * 100)}%"
							></div>
						</div>
						<p class="mt-1.5 text-xs text-muted">
							Stops at {stopsAt}{lab?.idleMinutes
								? `, or after ${lab.idleMinutes} min without activity`
								: ''}.
						</p>
					</div>
				{/if}
				{#if env.status}
					<div class="mt-4">
						<div class="flex items-baseline justify-between gap-3">
							<span class="text-muted">
								Lab hours{env.status.plan.once
									? ''
									: env.status.plan.until
										? ` in your ${env.status.plan.name}`
										: ' this month'}
							</span>
							<span class="font-mono text-xs tabular-nums {hoursLow ? 'text-warning-700' : ''}">
								{fmtMin(env.minutesLeft)} left
							</span>
						</div>
						<div class="mt-1.5 h-1.5 rounded-full bg-subtle" aria-hidden="true">
							<div
								class="h-full rounded-full {hoursLow ? 'bg-warning-500' : 'bg-accent-600'}"
								style="width: {env.status.plan.minutesTotal
									? Math.min(100, (env.minutesLeft / env.status.plan.minutesTotal) * 100)
									: 0}%"
							></div>
						</div>
						<p class="mt-1.5 text-xs text-muted">
							Lab hours count only while a lab runs, not while it is stopped.
						</p>
					</div>
				{/if}
				{#if href || env.state === 'ready' || canAdd}
					<div class="mt-4 flex items-center gap-3">
						{#if href}<a class="btn-primary btn-sm" {href} onclick={() => (open = false)}>
								Open lab
							</a>{/if}
						{#if env.state === 'ready'}
							<button
								class="btn-secondary btn-sm"
								onclick={() => {
									open = false;
									onstop();
								}}
								disabled={env.busy}
							>
								<Square class="size-3.5" />
								{env.saves ? 'Stop and save' : 'Stop lab'}
							</button>
						{/if}
						{#if canAdd}
							<a
								class="ml-auto text-sm whitespace-nowrap underline underline-offset-4 hover:text-fg"
								href="/app/settings/billing#hours-h"
							>
								Add hours
							</a>
						{/if}
					</div>
				{/if}
			</Popover.Content>
		</Popover.Portal>
	</Popover.Root>
	{#if env.state === 'ready'}
		<button
			class="inline-flex h-7 items-center gap-1.5 rounded-r-full border border-l-0 border-line bg-canvas px-2.5 text-xs font-medium text-fg-2 hover:bg-subtle hover:text-fg disabled:opacity-50"
			onclick={stop}
			disabled={env.busy}
			title={env.saves ? 'Stop the lab and save your work' : 'Stop the lab'}
		>
			<Square class="size-3" aria-hidden="true" />
			<span class={[!wide && 'max-sm:sr-only']}>Stop</span>
		</button>
	{/if}
</div>
