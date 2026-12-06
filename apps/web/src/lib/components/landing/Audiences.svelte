<script lang="ts">
	import {
		ArrowRight,
		Award,
		Check,
		Flag,
		GraduationCap,
		Hand,
		Megaphone,
		Presentation,
		Timer,
		Users
	} from '@lucide/svelte';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { exercises }: { exercises: number } = $props();

	const tabs = $derived([
		{
			id: 'learners',
			Icon: GraduationCap,
			label: m.landing_for_learners(),
			title: m.landing_for_learners_title(),
			text: m.landing_for_learners_text(),
			points: [
				m.landing_for_learners_1({ exercises }),
				m.landing_for_learners_2(),
				m.landing_for_learners_3()
			],
			cta: [href('/signup'), m.cta_start_free()]
		},
		{
			id: 'teams',
			Icon: Users,
			label: m.landing_for_teams(),
			title: m.landing_for_teams_title(),
			text: m.landing_for_teams_text(),
			points: [m.landing_for_teams_1(), m.landing_for_teams_2(), m.landing_for_teams_3()],
			cta: [`${href('/pricing')}#team`, m.landing_team_pricing()]
		},
		{
			id: 'trainers',
			Icon: Presentation,
			label: m.landing_for_trainers(),
			title: m.landing_for_trainers_title(),
			text: m.landing_for_trainers_text(),
			points: [m.landing_for_trainers_1(), m.landing_for_trainers_2(), m.landing_for_trainers_3()],
			cta: [href('/workshops'), m.cta_workshop()]
		}
	]);
	let active = $state(0);
	const buttons: HTMLButtonElement[] = [];
	// Arrow keys move between tabs, as in every tab list.
	function key(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (!step) return;
		active = (active + step + tabs.length) % tabs.length;
		buttons[active]?.focus();
	}

	// Participant board for the trainer picture: 2 done, 1 working, 0 not started, 3 asks for help.
	const board: [string, number[]][] = [
		['Mara', [2, 2, 2, 1, 0, 0]],
		['Jonas', [2, 2, 2, 2, 1, 0]],
		['Lea', [2, 2, 3, 0, 0, 0]],
		['Nico', [2, 2, 2, 2, 2, 1]],
		['Sina', [2, 1, 0, 0, 0, 0]],
		['Tim', [2, 2, 2, 2, 0, 0]]
	];
	const team: [string, string, string][] = [
		['MK', 'Mara Keller', 'Owner'],
		['JW', 'Jonas Weber', 'Pro'],
		['LB', 'Lea Brunner', 'Pro'],
		['NF', 'Nico Frei', 'Pro']
	];
</script>

<div class="flex justify-center">
	<div
		class="inline-flex gap-1 rounded-full bg-subtle p-1"
		role="tablist"
		aria-label={m.landing_for_title()}
		tabindex="-1"
		onkeydown={key}
	>
		{#each tabs as t, i (t.id)}
			<button
				bind:this={buttons[i]}
				type="button"
				role="tab"
				id="for-{t.id}"
				aria-selected={active === i}
				aria-controls="for-{t.id}-panel"
				tabindex={active === i ? 0 : -1}
				class="flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors sm:px-5 {active ===
				i
					? 'bg-surface text-fg shadow-sm'
					: 'text-muted hover:text-fg'}"
				onclick={() => (active = i)}
			>
				<t.Icon class="size-4 max-sm:hidden" />
				{t.label}
			</button>
		{/each}
	</div>
</div>

{#each tabs as t, i (t.id)}
	<div
		id="for-{t.id}-panel"
		role="tabpanel"
		aria-labelledby="for-{t.id}"
		hidden={active !== i}
		class="mt-10 grid grid-cols-1 items-center gap-10 lg:grid-cols-12"
	>
		<div class="lg:col-span-5">
			<h3 class="text-2xl font-semibold md:text-3xl">{t.title}</h3>
			<p class="mt-3 text-lg text-fg-2">{t.text}</p>
			<ul class="mt-6 space-y-2.5">
				{#each t.points as p (p)}
					<li class="flex items-start gap-3">
						<span class="mt-0.5 grid size-5 flex-none place-items-center rounded-full bg-accent-50">
							<Check class="size-3.5 text-accent-600" />
						</span>
						{p}
					</li>
				{/each}
			</ul>
			<a href={t.cta[0]} class="mt-8 btn-primary btn-lg">
				{t.cta[1]}
				<ArrowRight class="size-4" />
			</a>
		</div>

		<div class="relative lg:col-span-7" aria-hidden="true" lang="en">
			{#if t.id === 'learners'}
				<div class="card p-5 pb-16 sm:p-6 sm:pb-16">
					<div class="flex items-center justify-between">
						<p class="font-semibold">Kubernetes practice exam</p>
						<span
							class="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 font-mono text-sm tabular-nums"
						>
							<Timer class="size-4 text-accent-600" /><span>42:<span class="clock"></span></span>
						</span>
					</div>
					<div class="mt-5 grid grid-cols-10 gap-1.5">
						{#each Array.from({ length: 10 }, (_, n) => n + 1) as n (n)}
							<span
								class="relative grid aspect-square place-items-center rounded-lg text-xs font-semibold tabular-nums {n <
								4
									? 'bg-success-600 text-white'
									: n === 4
										? 'bg-warning-50 text-warning-700 ring-1 ring-warning-200'
										: n === 5
											? 'now bg-surface text-accent-700 ring-2 ring-accent-600'
											: 'bg-surface text-muted'}"
							>
								{n}
								{#if n === 4}<Flag class="absolute -top-1 -right-1 size-3 text-warning-500" />{/if}
							</span>
						{/each}
					</div>
					<div class="mt-5 rounded-xl bg-surface p-4">
						<p class="text-sm text-muted">Task 5 of 10</p>
						<p class="mt-1.5 text-fg-2">
							Create a ConfigMap <code>app-config</code> from <code>~/exercise/app.env</code> and
							mount it into the Deployment <code>web</code> at <code>/etc/app</code>.
						</p>
					</div>
					<div class="mt-4 flex justify-end text-sm">
						<span class="rounded-full bg-accent-600 px-4 py-2 font-semibold text-white">
							Next task
						</span>
					</div>
				</div>
				<div
					class="float absolute -bottom-6 -left-3 flex items-center gap-3 rounded-2xl bg-surface p-3.5 pr-5 shadow-lg ring-1 ring-line sm:-left-6"
				>
					<span class="grid size-10 place-items-center rounded-full bg-pop-yellow">
						<Award class="size-5 text-fg" />
					</span>
					<span class="text-sm">
						<span class="block font-semibold">Certificate</span>
						<span class="text-muted">Kubernetes basics · completed</span>
					</span>
				</div>
			{:else if t.id === 'teams'}
				<div class="card p-5 pb-16 sm:p-6 sm:pb-16">
					<p class="font-semibold">Team</p>
					<div class="mt-4 rounded-xl bg-surface p-4">
						<p class="flex justify-between text-sm">
							<span class="font-medium">Seats</span><span class="text-muted tabular-nums">
								5 of 10 used
							</span>
						</p>
						<div class="mt-2.5 meter"><div class="w-1/2 bg-accent-500"></div></div>
					</div>
					<ul class="mt-4 divide-y divide-line rounded-xl bg-surface">
						{#each team as [ini, name, role], i (ini)}
							<li class="flex items-center gap-3 px-4 py-2.5 text-sm">
								<span
									class="grid size-8 place-items-center rounded-full text-xs font-semibold {[
										'bg-accent-100 text-accent-700',
										'bg-success-50 text-success-600',
										'bg-warning-50 text-warning-700',
										'bg-danger-50 text-danger-700'
									][i]}"
								>
									{ini}
								</span>
								<span class="flex-1 font-medium">{name}</span>
								<span class="badge">{role}</span>
							</li>
						{/each}
						<li class="join flex items-center gap-3 px-4 py-2.5 text-sm">
							<span
								class="grid size-8 place-items-center rounded-full bg-subtle text-xs font-semibold text-muted"
							>
								SG
							</span>
							<span class="flex-1 font-medium">Sina Graf</span>
							<span class="text-muted">Invite pending</span>
						</li>
					</ul>
				</div>
				<div
					class="float absolute -right-2 -bottom-6 rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-line sm:-right-5"
				>
					<p class="text-sm font-semibold">Every seat gets Pro</p>
					<p class="text-sm text-muted">One invoice for the team</p>
				</div>
			{:else}
				<div class="card p-5 pb-16 sm:p-6 sm:pb-16">
					<div class="flex items-center justify-between">
						<p class="flex items-center gap-2 font-semibold">
							<span class="size-2 animate-pulse rounded-full bg-danger-600"></span> Live · Kubernetes
							basics
						</p>
						<span class="text-sm text-muted">6 participants</span>
					</div>
					<div class="mt-4 overflow-hidden rounded-xl bg-surface">
						{#each board as [name, row], r (name)}
							<div
								class="flex items-center gap-3 px-4 py-2 text-sm {r ? 'border-t border-line' : ''}"
							>
								<span class="w-14 font-medium">{name}</span>
								<span class="flex flex-1 justify-between gap-1.5 sm:justify-start sm:gap-3">
									{#each row as s, c (c)}
										<span
											class="dot grid size-6 place-items-center rounded-full {s === 2
												? 'bg-success-600'
												: s === 1
													? 'animate-pulse bg-accent-200'
													: s === 3
														? 'bg-pop-yellow'
														: 'bg-subtle'}"
											style:--d="{(r * 6 + c) * 0.04}s"
										>
											{#if s === 2}<Check class="size-3.5 text-white" />{:else if s === 3}<Hand
													class="size-3.5 text-fg"
												/>{/if}
										</span>
									{/each}
								</span>
							</div>
						{/each}
					</div>
					<div
						class="mt-4 flex items-center gap-2 rounded-xl bg-surface px-4 py-2.5 text-sm text-muted"
					>
						<Megaphone class="size-4" /> Break until 10:30, then Services.
					</div>
				</div>
				<div
					class="float absolute -right-2 -bottom-10 w-64 rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-line sm:-right-5"
				>
					<p class="flex items-center gap-2 text-sm font-semibold">
						<Hand class="size-4 text-warning-500" /> Lea asks for help
					</p>
					<p class="mt-1 text-sm text-muted">Expose the Deployment · task 3</p>
					<p class="mt-3 text-sm font-semibold text-accent-600">Mark resolved</p>
				</div>
			{/if}
		</div>
	</div>
{/each}

<style>
	code {
		border-radius: 4px;
		background: var(--color-accent-50);
		padding: 1px 5px;
		font-family: var(--font-mono);
		font-size: 13px;
	}
	@property --s {
		syntax: '<integer>';
		initial-value: 0;
		inherits: false;
	}
	.clock {
		counter-reset: s var(--s);
		animation: tick 60s steps(60, end) infinite;
	}
	.clock::after {
		content: counter(s, decimal-leading-zero);
	}
	@keyframes tick {
		from {
			--s: 59;
		}
		to {
			--s: 0;
		}
	}
	.now {
		animation: ring 1.6s ease-in-out infinite;
	}
	@keyframes ring {
		50% {
			box-shadow: 0 0 0 5px var(--color-accent-100);
		}
	}
	.float {
		animation: rise 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.5s both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.96);
		}
	}
	.join {
		animation: rise 0.5s ease-out 1.2s both;
	}
	.dot {
		animation: rise 0.35s ease-out var(--d) both;
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
