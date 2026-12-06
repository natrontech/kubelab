<script lang="ts">
	import { ArrowRight, Check, GraduationCap, Presentation, Users } from '@lucide/svelte';
	import { href } from '#lib/i18n.ts';
	import ExamMock from './ExamMock.svelte';
	import TeamMock from './TeamMock.svelte';
	import BoardMock from './BoardMock.svelte';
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

		<div class="relative lg:col-span-7">
			{#if t.id === 'learners'}<ExamMock />{:else if t.id === 'teams'}<TeamMock />{:else}<BoardMock
				/>{/if}
		</div>
	</div>
{/each}
