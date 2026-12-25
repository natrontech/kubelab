<script lang="ts">
	import { ArrowRight, Award, Flag, Flame, KeyRound, Lock, X } from '@lucide/svelte';
	import { appLab } from '#lib/env.svelte.ts';
	import LabCard from '#lib/components/LabCard.svelte';
	import { onMount, tick } from 'svelte';
	import CourseCard from '#lib/components/CourseCard.svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import WhatsNewCard from '#lib/components/WhatsNewCard.svelte';
	import SegmentBar, { modulesLabel } from '#lib/components/SegmentBar.svelte';
	import { GOALS, goalName, onDay } from '#lib/next-step.ts';
	import GoalPicker, { savedNote } from '#lib/components/GoalPicker.svelte';
	import { hue } from '#lib/course-look.ts';
	import { authClient } from '#lib/auth-client.ts';
	import { codeOf } from '#lib/mfa.ts';
	import { badgeLabel, hourPack, milestones, plans, xpForLevel } from '#lib/plans.ts';
	import { dismissWall } from '#lib/paywall.ts';

	let { data, form } = $props();
	const first = $derived(data.me.name?.split(' ')[0] || 'there');
	const lvlTo = $derived(xpForLevel(data.level + 1));
	const env = appLab();
	const labLeft = $derived(env.minutesLeft);
	const labTotal = $derived(env.status?.plan.minutesTotal || 1);
	const longDay = (d: Date | string) =>
		new Date(d).toLocaleDateString('en-CH', {
			day: 'numeric',
			month: 'long',
			timeZone: 'Europe/Zurich'
		});
	// The Week Pass cards: the ending one hides for good on its X, the ended one shows once.
	let weekHidden = $state(false);
	$effect(() => {
		const c = data.weekCard;
		if (c?.kind === 'ended') dismissWall(`week_ended:${c.id}`);
	});
	const labText = $derived(
		[
			Math.floor(labLeft / 60) && `${Math.floor(labLeft / 60)} h`,
			labLeft % 60 && `${labLeft % 60} min`
		]
			.filter(Boolean)
			.join(' ') || '0 min'
	);
	// Counted on the plan: a Free learner does not see the locked courses in the total.
	const open = $derived(data.courses.filter((c) => !c.locked));
	const solved = $derived(open.reduce((n, c) => n + c.completed, 0));
	const exercises = $derived(open.reduce((n, c) => n + c.total, 0));
	const streakHint = $derived(
		data.streakToday
			? 'Today counts. Solve one tomorrow to keep it.'
			: 'A day counts when you solve an exercise. Solve one today to keep it.'
	);
	// The earned count badges and the next one, dashed until it is earned.
	const earned = $derived(milestones.filter(([, id]) => data.badges.includes(id)));
	const upcoming = $derived(milestones.find(([, id]) => !data.badges.includes(id)));

	// The Continue card: what it continues, where that sits, and why this one.
	const next = $derived(data.next);
	const kind = $derived(next?.why.kind);
	const action = $derived(
		kind === 'running' || kind === 'started'
			? 'Continue'
			: data.fresh
				? 'Start my first lab'
				: 'Start exercise'
	);
	const reason = $derived.by(() => {
		const w = next?.why;
		if (!next || !w) return '';
		if (w.kind === 'goal' && data.goal && planAt)
			return `${next.course} is step ${planAt} of your plan for ${goalName(data.goal)}.`;
		return [why(next, w), inPlan].filter(Boolean).join(' ');
	});
	const why = (n: NonNullable<typeof next>, w: NonNullable<typeof next>['why']) => {
		if (w.kind === 'running') return 'Your lab is running with it.';
		if (w.kind === 'started') return `You started it ${onDay(w.at)}.`;
		if (w.kind === 'course') return `Next in ${n.course}, the course you are working in.`;
		if (w.kind === 'path') return `${n.course} is next on your path. You finished ${w.after}.`;
		if (w.kind === 'start') return `${n.course} is where the Kubernetes path starts.`;
		return `The first exercise of ${n.course}.`;
	};
	// The goal's courses in order; the Continue card's foot shows them instead of modules.
	const planned = $derived(
		(data.plan?.courses ?? []).map((id) => data.courses.find((c) => c.id === id)!).filter(Boolean)
	);
	const planAt = $derived(planned.findIndex((c) => c.id === data.current) + 1);
	// With a goal, every reason also says where the course sits in the plan.
	const inPlan = $derived(
		data.goal && planAt ? `Step ${planAt} of your plan for ${goalName(data.goal)}.` : ''
	);
	const others = $derived(
		data.plan ? data.courses.filter((c) => !data.plan!.courses.includes(c.id)) : data.courses
	);
	// From the action's result, so it also shows after a plain form post without JS.
	const goalNote = $derived(
		form?.goalError ??
			(form && 'goalSaved' in form ? savedNote(data.goals, form.goalSaved, form.skipped) : '')
	);
	let picking = $state(false);
	// A save from the panel shows its note by the courses, not at the top of the page.
	let fromPanel = $state(false);
	// The pressed option goes away on save: focus moves to what replaced it (WCAG 2.4.3).
	async function saved(panel: boolean) {
		fromPanel = panel;
		picking = false;
		await tick();
		document.querySelector<HTMLElement>(panel ? '#goal-toggle' : 'a.stretch')?.focus();
	}
	const lockedSteps = $derived(planned.flatMap((c, i) => (c.locked || c.partly ? [i + 1] : [])));
	// Narrowed Free starts every course free: those steps open fully with Pro.
	const partlySteps = $derived(planned.some((c) => c.partly));
	const where = $derived(next && `Exercise ${next.n} of ${next.of} · ${next.minutes} min`);
	const modsDone = $derived(next ? next.mods.filter((m) => m.done >= m.total).length : 0);
	// Nothing solved yet: the path's first course, in case Kubernetes is too far a jump.
	const pathStart = $derived(
		kind === 'start'
			? data.courses.find((c) => c.step === 1 && c.id !== data.current && !c.locked)
			: undefined
	);
	// Before the start course while nothing is solved: Linux basics and Containers.
	const startStep = $derived(data.courses.find((c) => c.id === data.current)?.step ?? 0);
	const optional = (c: (typeof data.courses)[number]) =>
		kind === 'start' && c.step !== null && c.step < startStep;
	const sharedStep = (c: (typeof data.courses)[number]) =>
		c.step !== null && data.courses.filter((x) => x.step === c.step).length > 1;
	// The first course this one follows that is not finished: "After Kubernetes advanced".
	const afterOf = (c: (typeof data.courses)[number]) =>
		c.after.map((a) => data.courses.find((x) => x.id === a)).find((x) => x && x.completed < x.total)
			?.title ?? null;

	// "Also open" can be hidden per exercise on this device.
	const HIDDEN = 'kl-also-hidden';
	let alsoHidden = $state(false);
	onMount(() => {
		alsoHidden = Boolean(data.also && localStorage[HIDDEN] === data.also.id);
	});
	function hideAlso() {
		if (data.also) localStorage[HIDDEN] = data.also.id;
		alsoHidden = true;
	}
	// One medal per finished course, in the course's own icon and color.
	const courseBadges = $derived(
		data.badges
			.filter((b) => b.startsWith('course:'))
			.map((b) => ({ id: b, course: data.courses.find((c) => `course:${c.id}` === b) }))
	);
	// The next count badge; past 50, the badge for finishing the course in the continue card.
	const nextBadge = $derived.by(() => {
		const m = milestones.find(([n]) => n > data.done);
		if (m) return `${badgeLabel(m[1])}, ${m[0] - data.done} to go`;
		if (data.next?.total)
			return `Finished ${data.next.course}, ${data.next.total - data.next.done} to go`;
		return '';
	});

	// A passkey instead of a code from the inbox next time. Only where the browser can make
	// one, and not again on this device after "Not now".
	const DISMISSED = 'kl-passkey-prompt';
	let prompt = $state(false);
	let adding = $state(false);
	let added = $state(false);
	let keyError = $state('');
	onMount(() => {
		prompt = data.passkeyPrompt && 'PublicKeyCredential' in window && !localStorage[DISMISSED];
	});
	function notNow() {
		localStorage[DISMISSED] = '1';
		prompt = false;
	}
	async function addKey() {
		adding = true;
		keyError = '';
		const { error } = await authClient.passkey.addPasskey();
		adding = false;
		if (!error) {
			prompt = false;
			added = true;
			return;
		}
		const aborted = [
			'ERROR_CEREMONY_ABORTED',
			'AUTH_CANCELLED',
			'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY'
		].includes(codeOf(error));
		keyError = aborted
			? 'Adding the passkey was canceled.'
			: 'We could not add the passkey. Try again in Settings, Security.';
	}
</script>

<svelte:head><title>Home · KubeLab</title></svelte:head>

<!-- min-w-0: a name without spaces (an email address, often) breaks instead of widening the page. -->
<div class="min-w-0">
	<p class="eyebrow">Home</p>
	<h1 class="mt-1 text-2xl font-semibold">
		{data.fresh ? `Welcome, ${first}` : `Welcome back, ${first}`}
	</h1>
</div>

<LabCard {env} exercise={data.running} left={labText} />
{#if data.weekCard && !weekHidden}
	{@const c = data.weekCard}
	<section class="mt-6 flex flex-wrap items-start gap-4 card p-5" aria-labelledby="week-card">
		<div class="min-w-0 grow basis-64">
			<h2 id="week-card" class="font-semibold">
				{c.kind === 'ending'
					? `Your ${plans.week.name} ends on ${longDay(c.end)}`
					: `Your ${plans.week.name} ended`}
			</h2>
			<p class="mt-1 text-sm text-fg-2">
				{c.kind === 'ending'
					? c.prices.pro
						? `${plans.pro.name} is ${c.prices.pro} a month, cancel any time.`
						: ''
					: 'Your progress and certificates stay.'}
				{c.kind === 'ending' && c.prices.week
					? `Or take another week for ${c.prices.week}.`
					: c.kind === 'ended' && c.prices.pro
						? `${plans.pro.name} is ${c.prices.pro} a month, cancel any time.`
						: ''}
			</p>
			<div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
				<!-- Plausible tagged events, as on the plan cards: the classes carry plan and place. -->
				{#if c.prices.pro}<a
						href="/app/checkout?plan=pro"
						class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position=week-{c.kind} btn-primary btn-sm"
					>
						Get {plans.pro.name}
					</a>{/if}
				{#if c.prices.week}<a
						href="/app/checkout?plan=week"
						class="plausible-event-name=Choose+plan plausible-event-plan=week plausible-event-position=week-{c.kind} btn-secondary btn-sm"
					>
						Another week for {c.prices.week}
					</a>{/if}
			</div>
		</div>
		<button
			class="btn-ghost btn-sm"
			aria-label="Hide this"
			onclick={() => {
				weekHidden = true;
				if (c.kind === 'ending') dismissWall('week_ending');
			}}
		>
			<X class="size-4" aria-hidden="true" />
		</button>
	</section>
{/if}
{#if prompt}
	<section class="mt-6 flex flex-wrap items-center gap-4 card p-5" aria-labelledby="passkey-prompt">
		<KeyRound class="size-5 flex-none text-accent-600" aria-hidden="true" />
		<div class="min-w-0 grow basis-56">
			<h2 id="passkey-prompt" class="font-semibold">Sign in with a passkey next time</h2>
			<p class="mt-1 text-sm text-fg-2">
				Your fingerprint, face or device PIN instead of a code from your inbox.
			</p>
			{#if keyError}<p class="mt-1 text-sm text-danger-700" role="alert">{keyError}</p>{/if}
		</div>
		<div class="flex gap-2">
			<button class="btn-primary btn-sm" onclick={addKey} disabled={adding}>Add a passkey</button>
			<button class="btn-ghost btn-sm" onclick={notNow}>Not now</button>
		</div>
	</section>
{/if}
<!-- In the page from the start, so a screen reader announces the change. -->
<p class={['text-sm', (added || (goalNote && !fromPanel)) && 'mt-6']} role="status">
	{added ? 'Passkey added. Next time, choose "Sign in with a passkey".' : fromPanel ? '' : goalNote}
</p>

{#snippet picker()}
	<!-- Hidden rather than removed, so the toggle's aria-controls always points at it. -->
	<div id="goal-panel" class="mb-6 card p-4" hidden={!picking}>
		<p id="goal-h" class="mb-3 text-sm font-semibold">What are you working toward?</p>
		<GoalPicker
			goals={data.goals}
			current={data.goal}
			labelledby="goal-h"
			onsaved={() => saved(true)}
		/>
	</div>
{/snippet}

<!-- The Continue card and "Also open" on the left, progress on the right, courses under both.
     On a phone the courses come before the progress card: the next step first. -->
<div class="mt-6 grid gap-4 lg:grid-cols-3 lg:items-start">
	<div class="flex min-w-0 flex-col gap-4 lg:col-span-2">
		{#if data.ask}
			<!-- Before the first solve: one question, never in the way. Skipping keeps the default. -->
			<section
				class="on-dark rounded-2xl bg-hero p-5 text-white lg:p-7 [&_:focus-visible]:outline-white"
				aria-labelledby="goal-q"
			>
				<p class="text-sm font-semibold text-white/85">Your plan</p>
				<h2
					id="goal-q"
					class="mt-2 font-display text-2xl font-extrabold tracking-tight text-balance sm:mt-3 sm:text-3xl lg:text-4xl"
				>
					What are you working toward?
				</h2>
				<!-- Skip sits up here, not under the options: on a phone it stays above the fold. -->
				<p class="mt-2 text-sm text-white/85">
					Pick one and we order the courses for it. Not sure yet?
					<button
						form="goal-form"
						name="goal"
						value="skip"
						class="font-semibold text-white underline underline-offset-2"
					>
						Skip for now
					</button>
				</p>
				<div class="mt-5 sm:mt-6">
					<GoalPicker
						id="goal-form"
						goals={data.goals}
						tone="hero"
						labelledby="goal-q"
						onsaved={() => saved(false)}
					/>
				</div>
			</section>
		{:else if next?.locked}
			<!-- The plan shuts the next exercise: the card names the wall, never a link that bounces. -->
			<section class="card p-7" aria-labelledby="next-h">
				<p class="text-sm font-semibold text-accent-600">{next.course} · {next.module.title}</p>
				<h2 id="next-h" class="mt-4 flex items-center gap-2 text-2xl font-semibold">
					<Lock class="size-5 shrink-0 text-muted" aria-hidden="true" />
					<span class="sr-only">Locked:</span>
					{next.title}
				</h2>
				<p class="mt-2 text-sm text-fg-2">
					{#if data.offer.week}
						{data.narrow
							? `You finished the free modules of ${next.course}.`
							: `The next exercise in ${next.course} is not part of Free.`}
						A {plans.week.name} opens every course for {plans.week.passDays} days with {plans.week
							.hours} lab hours, paid once. Your progress stays.
					{:else}
						The next exercise in {next.course} opens with {plans.pro.name}. Your progress stays.
					{/if}
				</p>
				<div class="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
					<!-- Plausible tagged event, as on the plan cards: the classes carry plan and place. -->
					{#if data.offer.week}
						<a
							href="/app/checkout?plan=week"
							class="plausible-event-name=Choose+plan plausible-event-plan=week plausible-event-position=continue-wall btn-primary"
						>
							Get {plans.week.passDays} days for {data.offer.week}
						</a>
						{#if data.offer.pro}<a
								href="/app/checkout?plan=pro"
								class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position=continue-wall btn-secondary"
							>
								{plans.pro.name}, {data.offer.pro} a month
							</a>{/if}
					{:else}
						<a
							href="/app/checkout?plan=pro"
							class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position=continue-wall btn-primary"
						>
							Get {plans.pro.name}
						</a>
					{/if}
					<a
						href="/app/courses/{data.current}"
						class="text-sm font-medium text-accent-600 hover:underline"
					>
						See the course
					</a>
				</div>
			</section>
		{:else if next}
			<!-- One link stretched over the card, so "Start with Linux basics" can be a link too. -->
			<section
				class="group on-dark relative flex flex-col overflow-hidden rounded-2xl bg-hero p-5 text-white transition-[background-color,scale] duration-(--duration-fast) has-[.stretch:active]:scale-[0.995] has-[.stretch:hover]:bg-hero-hover lg:p-7 [&_:focus-visible]:outline-white"
				aria-labelledby="next-h"
			>
				<p class="text-sm font-semibold text-white/85">{next.course} · {next.module.title}</p>
				<h2
					id="next-h"
					class="mt-3 font-display text-3xl font-extrabold tracking-tight text-balance lg:text-4xl"
				>
					{next.title}
				</h2>
				<p class="mt-2 text-sm text-white/85">{where}</p>
				<p class="mt-5 max-w-xl text-sm">
					<span class="font-semibold">Why this one:</span>
					{reason}
				</p>
				{#if pathStart}<p class="relative mt-1 text-sm text-white/85">
						New to the shell? <a
							class="font-semibold text-white underline underline-offset-2"
							href="/app/courses/{pathStart.id}"
						>
							Start with {pathStart.title}
						</a>
					</p>{/if}
				<div class="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
					<a
						href="/app/learn/{next.id}"
						class="stretch inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-hero-hover after:absolute after:inset-0 after:content-['']"
						aria-label="{action}: {next.title}"
					>
						{action}
						<ArrowRight
							class="size-4 transition-transform duration-(--duration-base) ease-(--ease-out) group-has-[.stretch:hover]:translate-x-0.5"
						/>
					</a>
					{#if next.then}<span class="text-sm text-white/85">Then: {next.then}</span>{/if}
				</div>
				<div class="mt-8">
					{#if data.goal && planAt}
						<!-- With a goal, the foot is the plan: one segment per course, sized by it. -->
						<div class="flex justify-between gap-3 font-mono text-xs text-white/85 tabular-nums">
							<span>
								{GOALS[data.goal].exam ?? 'Basics'} plan · step {planAt} of {planned.length}
							</span>
							<span class="whitespace-nowrap">
								{planned.reduce((n, c) => n + c.completed, 0)} of {planned.reduce(
									(n, c) => n + c.total,
									0
								)} solved
							</span>
						</div>
						<SegmentBar
							class="mt-2"
							parts={planned.map((c) => ({ done: c.completed, total: c.total }))}
							grow
							tone="on-dark"
							label="Plan: {planned
								.map((c) => `${c.title} ${c.completed} of ${c.total}`)
								.join(', ')}"
						/>
					{:else}
						<div class="flex justify-between gap-3 font-mono text-xs text-white/85 tabular-nums">
							{#if next.done}
								<span>{modsDone} of {next.module.of} modules done</span>
								<span>{next.done} of {next.total} solved</span>
							{:else}
								<span>{next.module.of} modules</span>
								<span>{next.total} exercises</span>
							{/if}
						</div>
						{#if next.done}<SegmentBar
								class="mt-2"
								parts={next.mods}
								grow
								tone="on-dark"
								label={modulesLabel(next.mods)}
							/>{/if}
					{/if}
				</div>
			</section>
		{:else}
			<div class="card p-7">
				<p class="text-sm font-semibold text-accent-600">All done</p>
				<h2 class="mt-4 text-2xl font-semibold">
					{data.locked ? 'You finished every course on your plan' : 'You finished every course'}
				</h2>
				<p class="mt-2 text-sm text-fg-2">
					{data.locked
						? `${data.locked} more course${data.locked === 1 ? '' : 's'} open with a paid plan.`
						: 'New exercises land here. Practice for the exam in the meantime.'}
				</p>
				<a class="mt-6 btn-primary" href={data.locked ? '/pricing' : '/app/exams'}>
					{data.locked ? 'See plans' : 'Practice exams'}
				</a>
			</div>
		{/if}
		{#if data.streak}
			<!-- On a phone the progress card comes after the courses: the streak, the one line
			     that matters today, stays up here. -->
			<a
				href="#progress"
				class="flex items-center gap-4 card px-5 py-3 text-sm tabular-nums lg:hidden"
			>
				<span class="inline-flex items-center gap-1.5 font-medium">
					<Flame class="size-4 text-warning-500" aria-hidden="true" />
					{data.streak}-day streak
				</span>
				<span class="text-fg-2">{solved} solved</span>
				<span class="ml-auto text-fg-2">{labText} left</span>
			</a>
		{/if}
		{#if data.also && !alsoHidden}
			<!-- An exercise started outside the course above: there, but not in the way. -->
			<section
				class="flex flex-wrap items-center gap-x-4 gap-y-3 card py-3.5 pr-3 pl-5"
				aria-labelledby="also-h"
			>
				<div class="min-w-0 grow basis-56">
					<h2 id="also-h" class="text-sm">
						<span class="font-semibold">Also open:</span>
						{data.also.title}
					</h2>
					<p class="mt-0.5 text-xs text-muted">
						{data.also.course}, opened {onDay(data.also.at).replace(/^on /, '')}.{data.also.after
							? ` Comes after ${data.also.after}.`
							: ''}
					</p>
				</div>
				<div class="flex items-center gap-1">
					<a
						class="btn btn-sm bg-surface text-fg hover:bg-accent-100"
						href="/app/learn/{data.also.id}"
					>
						Open
					</a>
					<button
						class="btn-ghost btn-sm px-2"
						aria-label="Hide {data.also.title} from Home"
						onclick={hideAlso}
					>
						<X class="size-4" aria-hidden="true" />
					</button>
				</div>
			</section>
		{/if}
	</div>

	<div class="flex flex-col gap-4 max-lg:order-last">
		<!-- One number leads: exercises solved. Level, streak and badges follow it, and only
		     once there is something to show: a new learner sees no wall of zeros. -->
		<section id="progress" class="scroll-mt-24 card p-5" aria-label="Your progress">
			<p class="eyebrow">Your progress</p>
			{#if solved}
				<p class="mt-2 flex flex-wrap items-baseline gap-x-2">
					<span
						class="xp-count font-display text-4xl leading-none font-semibold"
						style="--xp: {solved}"
						aria-hidden="true"
					></span>
					<span class="text-sm text-fg-2" aria-hidden="true">of {exercises} exercises solved</span>
					<span class="sr-only">{solved} of {exercises} exercises solved</span>
				</p>
				<p class="mt-2 text-xs text-muted">
					Level {data.level} · {data.xp.toLocaleString('en-US')} XP · {(
						lvlTo - data.xp
					).toLocaleString('en-US')} XP to level {data.level + 1}
				</p>
			{:else}
				<!-- Nothing solved: what the first solve brings and what a lab is, not a row of zeros. -->
				<div class="mt-3 flex items-center gap-3">
					<span
						class="grid size-9 flex-none place-items-center rounded-full border-2 border-dashed border-line-strong font-display text-sm font-extrabold text-muted"
						aria-hidden="true"
					>
						1
					</span>
					<p class="text-sm">
						<span class="font-semibold">Your first solve</span><br />
						<span class="text-fg-2">Earns XP and the First steps badge.</span>
					</p>
				</div>
				<p class="mt-3 text-sm text-fg-2">
					Each exercise gives you a VM with Kubernetes. It boots in about a minute. Type commands,
					press Check, and the checks tell you what is still missing.
				</p>
			{/if}
			{#if data.streak || data.badges.length}
				<ul class="mt-4 text-sm">
					{#if data.streak}
						<li class="flex gap-3 border-t border-canvas py-3">
							<Flame
								class="mt-0.5 size-4 flex-none origin-bottom animate-flame text-warning-500"
								aria-hidden="true"
							/>
							<div class="min-w-0 flex-1">
								<p class="flex justify-between gap-3">
									<span class="font-medium">Streak</span>
									<span class="tabular-nums">
										{data.streak}
										{data.streak === 1 ? 'day' : 'days'}
									</span>
								</p>
								<p class="mt-0.5 text-xs text-muted">{streakHint}</p>
							</div>
						</li>
					{/if}
					{#if data.badges.length}
						<li class="flex gap-3 border-t border-canvas pt-3">
							<Award class="mt-0.5 size-4 flex-none text-warning-500" aria-hidden="true" />
							<div class="min-w-0 flex-1">
								<p class="font-medium">Badges</p>
								<!-- Coins only, the name on hover and for screen readers: one row, the next one
								     dashed at its end. -->
								<ul class="mt-2.5 flex flex-wrap gap-2" aria-label="Badges">
									{#each earned as [count, id] (id)}
										<li title={badgeLabel(id)}>
											<span
												class="grid size-9 place-items-center rounded-full bg-pop-yellow font-display text-sm font-extrabold text-fg tabular-nums shadow-[inset_0_-3px_0_rgb(0_0_0/0.12)]"
												aria-hidden="true"
											>
												{count}
											</span><span class="sr-only">{badgeLabel(id)}</span>
										</li>
									{/each}
									{#each courseBadges as { id, course } (id)}
										<li title={course ? `Finished ${course.title}` : badgeLabel(id)}>
											{#if course}<span
													class="grid size-9 place-items-center rounded-full bg-(--hue) text-(--hue-glyph) shadow-[inset_0_-3px_0_rgb(0_0_0/0.15)]"
													style={hue(course.color)}
													aria-hidden="true"
												>
													<CourseGlyph icon={course.icon} class="size-4.5" />
												</span>{:else}<span
													class="grid size-9 place-items-center rounded-full bg-pop-yellow text-fg"
													aria-hidden="true"
												>
													<Award class="size-4.5" />
												</span>{/if}<span class="sr-only">
												{course ? `Finished ${course.title}` : badgeLabel(id)}
											</span>
										</li>
									{/each}
									{#if upcoming}
										<li title="{badgeLabel(upcoming[1])}, not earned yet">
											<span
												class="grid size-9 place-items-center rounded-full border-2 border-dashed border-line-strong font-display text-sm font-extrabold text-muted tabular-nums"
												aria-hidden="true"
											>
												{upcoming[0]}
											</span><span class="sr-only">{badgeLabel(upcoming[1])}, not earned yet</span>
										</li>
									{/if}
								</ul>
								{#if nextBadge}<p class="mt-2.5 text-xs text-muted">
										Next badge: {nextBadge}.
									</p>{/if}
							</div>
						</li>
					{/if}
				</ul>
			{/if}
			<!-- Lab hours are a budget, not progress: the last row, in gray, not in a fill that
			     reads as "complete". -->
			<div class="mt-4 border-t border-canvas pt-3">
				<div class="flex items-baseline justify-between">
					<p class="text-sm font-medium">Lab time</p>
					<p class="text-sm tabular-nums">{labText} left</p>
				</div>
				<div
					class="mt-3 meter"
					role="progressbar"
					aria-label="Lab time left"
					aria-valuenow={labLeft}
					aria-valuemin={0}
					aria-valuemax={labTotal}
					aria-valuetext="{labText} left"
				>
					<div
						class={labLeft < 60 ? 'bg-warning-500' : 'bg-fg/25'}
						style="width: {Math.round((labLeft / labTotal) * 100)}%"
					></div>
				</div>
				<p class="mt-2 text-xs text-muted">
					{data.planName} plan. {data.planId === 'free'
						? 'These hours do not reset.'
						: env.status?.plan.until
							? `The hours end with it on ${longDay(env.status.plan.until)}.`
							: 'Resets on the 1st.'}
					{#if data.planId === 'free'}<a
							href="/pricing"
							class="font-medium text-accent-600 underline underline-offset-2"
						>
							Get more hours
						</a>{:else if hourPack.plans.includes(data.planId)}<a
							href="/app/settings/billing#hours-h"
							class="font-medium text-accent-600 underline underline-offset-2"
						>
							Add hours
						</a>{/if}
				</p>
			</div>
		</section>
	</div>
	{#if data.whatsNew.unseen && data.whatsNew.items[0]}
		<div class="*:mt-0 lg:col-span-3">
			<WhatsNewCard item={data.whatsNew.items[0]} unseen={data.whatsNew.unseen} />
		</div>
	{/if}
	<div class="mt-8 lg:col-span-3">
		<p class={['text-sm', goalNote && fromPanel && 'mb-3']} role="status">
			{fromPanel ? goalNote : ''}
		</p>
		{#if data.plan && data.goal}
			<div class="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="courses" class="scroll-mt-20 text-lg font-semibold">
					Your plan for {goalName(data.goal)}
				</h2>
				<button
					id="goal-toggle"
					class="text-sm font-medium text-accent-600 underline-offset-2 hover:text-accent-700 hover:underline"
					aria-expanded={picking}
					aria-controls="goal-panel"
					onclick={() => (picking = !picking)}
				>
					Change goal
				</button>
			</div>
			{#if lockedSteps.length}<p class="mb-4 flex items-center gap-1.5 text-sm text-fg-2">
					<Lock class="size-3.5 flex-none" aria-hidden="true" />
					{lockedSteps.length === 1 ? 'Step' : 'Steps'}
					{lockedSteps.join(lockedSteps.length === 2 ? ' and ' : ', ')} open
					{partlySteps ? 'fully ' : ''}with Pro.
					<a href="/pricing" class="font-medium text-accent-600 hover:underline">See Pro</a>
				</p>{/if}
			{@render picker()}
			<ol class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each planned as c, i (c.id)}
					<!-- Steps count the plan here, not the whole path. -->
					<li class="grid">
						<CourseCard
							course={{ ...c, step: i + 1, track: null }}
							href="/app/courses/{c.id}"
							locked={c.locked}
							partly={c.partly}
							current={c.id === data.current}
							after={afterOf(c)}
						/>
					</li>
				{/each}
				{#if data.plan.exam}
					<!-- The plan ends with the practice exam of its track. -->
					<li class="grid sm:col-span-full">
						<a
							href="/app/exams/{data.plan.exam.id}"
							class="flex flex-wrap items-center gap-x-4 gap-y-2 card border-2 border-dashed border-line p-5 transition-colors duration-(--duration-fast) hover:bg-accent-100/50"
						>
							<span class="grid size-10 flex-none place-items-center rounded-xl bg-surface">
								<Flag class="size-5 text-fg-2" aria-hidden="true" />
							</span>
							<div class="min-w-0 flex-1">
								<p class="font-mono text-2xs text-muted">Last step</p>
								<h3 class="mt-0.5 font-semibold">{data.plan.exam.title}</h3>
								<p class="mt-1 text-sm text-muted">
									{data.plan.exam.tasks} tasks against the clock, on your own cluster. Take it when
									{planned.length === 1 ? 'step 1 is' : `steps 1 to ${planned.length} are`} done.
								</p>
							</div>
							<span class="font-mono text-xs text-muted tabular-nums">
								{data.plan.exam.minutes} min
							</span>
						</a>
					</li>
				{/if}
			</ol>
			{#if data.topics}
				{@const done = data.topics.reduce((n, d) => n + d.done, 0)}
				{@const total = data.topics.reduce((n, d) => n + d.total, 0)}
				{@const exam = GOALS[data.goal].exam}
				{@const gaps = data.topics.filter((d) => d.uncovered)}
				<!-- Where work is missing, in the exam's terms. Never "ready": checks can be faked. -->
				<section class="mt-8 card p-5 lg:p-6" aria-labelledby="topics-h">
					<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
						<h3 id="topics-h" class="font-semibold">{exam} topics you practiced</h3>
						<p class="font-mono text-sm tabular-nums">
							{done} of {total}<span class="sr-only">{' topics practiced'}</span>
						</p>
					</div>
					<p class="mt-1 text-sm text-muted">
						A topic counts once you solve one exercise on it. Heaviest exam domain first. Open a
						domain for a topic you have not practiced.
					</p>
					<ul class="mt-5 grid gap-4 sm:gap-3">
						{#each data.topics as d (d.name)}
							<li
								class="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,24rem)_3rem_1fr_6rem] sm:items-center"
							>
								<span class="text-sm">
									{#if d.next}<a
											href="/app/learn/{d.next}"
											class="underline decoration-fg/30 underline-offset-4 hover:decoration-fg"
											aria-label="{d.name}: practice a missing topic"
										>
											{d.name}
										</a>{:else}{d.name}{/if}
									<span class="text-muted sm:hidden">{d.weight}%</span>
								</span>
								<!-- The weight gets its own column on wider screens, so the numbers line up. -->
								<span class="text-right text-sm text-muted tabular-nums max-sm:hidden">
									{d.weight}%
								</span>
								<span
									class="col-span-2 row-start-2 meter h-1.5 sm:col-span-1 sm:col-start-3 sm:row-start-1"
									aria-hidden="true"
								>
									{#if d.done}<span
											class="block bg-accent-500"
											style:width="{(d.done / d.total) * 100}%"
										></span>{/if}
								</span>
								<span
									class={[
										'col-start-2 row-start-1 text-right font-mono text-xs tabular-nums sm:col-start-4',
										d.done ? 'text-muted' : 'text-fg'
									]}
								>
									{d.done} of {d.total}<span class="sr-only">{' topics practiced'}</span>
								</span>
							</li>
						{/each}
					</ul>
					{#if gaps.length}<p class="mt-5 text-xs text-muted">
							No KubeLab exercise yet, so not counted: {new Intl.ListFormat('en-US').format(
								gaps.map(
									(d) => `${d.uncovered} ${d.uncovered === 1 ? 'topic' : 'topics'} in ${d.name}`
								)
							)}.
						</p>{/if}
				</section>
			{/if}
		{:else}
			<div class="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="courses" class="scroll-mt-20 text-lg font-semibold">Courses</h2>
				{#if !data.ask}<button
						id="goal-toggle"
						class="text-sm font-medium text-accent-600 underline-offset-2 hover:text-accent-700 hover:underline"
						aria-expanded={picking}
						aria-controls="goal-panel"
						onclick={() => (picking = !picking)}
					>
						Working toward an exam? Set a goal
					</button>{/if}
			</div>
			{@render picker()}
		{/if}
		{#if others.length}
			{#if data.plan}<h2 class="mt-10 mb-1 text-lg font-semibold">Other courses</h2>
				<p class="mb-4 text-sm text-muted">Not in your plan. Open any time.</p>{/if}
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each others as c (c.id)}
					<CourseCard
						course={data.plan ? { ...c, step: null } : c}
						href="/app/courses/{c.id}"
						locked={c.locked}
						partly={c.partly}
						current={c.id === data.current}
						after={afterOf(c)}
						optional={optional(c)}
						either={sharedStep(c)}
					/>
				{/each}
			</div>
		{/if}
	</div>
</div>
