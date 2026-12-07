<script lang="ts">
	import {
		ArrowRight,
		Award,
		ChevronRight,
		CircleCheck,
		Flame,
		KeyRound,
		Square
	} from '@lucide/svelte';
	import { invalidateAll } from '$app/navigation';
	import { request } from '#lib/net.svelte.ts';
	import { onMount } from 'svelte';
	import CourseCard from '#lib/components/CourseCard.svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import WhatsNewCard from '#lib/components/WhatsNewCard.svelte';
	import { hue } from '#lib/course-look.ts';
	import { authClient } from '#lib/auth-client.ts';
	import { codeOf } from '#lib/mfa.ts';
	import { badgeLabel, hourPack, milestones, xpForLevel } from '#lib/plans.ts';

	let { data } = $props();
	const first = $derived(data.me.name?.split(' ')[0] || 'there');
	const lvlFrom = $derived(xpForLevel(data.level));
	const lvlTo = $derived(xpForLevel(data.level + 1));
	const lvlPct = $derived(Math.round(((data.xp - lvlFrom) / (lvlTo - lvlFrom)) * 100));
	const labLeft = $derived(Math.max(0, data.lab.total - data.lab.used));
	const labText = $derived(`${Math.floor(labLeft / 60)} h ${labLeft % 60} min`);
	const solved = $derived(data.courses.reduce((n, c) => n + c.completed, 0));
	const exercises = $derived(data.courses.reduce((n, c) => n + c.total, 0));
	const streakHint = $derived(
		data.streak && data.streakToday
			? 'Today counts. Solve one tomorrow to keep it.'
			: `A day counts when you solve an exercise. Solve one today to ${data.streak ? 'keep it' : 'start'}.`
	);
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
	let stopping = $state(false);
	async function stopLab() {
		stopping = true;
		await request('/api/env', { method: 'DELETE' });
		await invalidateAll();
		stopping = false;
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

{#if data.running}
	<section class="mt-6 flex flex-wrap items-center gap-4 card p-5" aria-labelledby="lab-running">
		<span class="size-2.5 flex-none rounded-full bg-success-600" aria-hidden="true"></span>
		<!-- A 14rem basis, here and in the passkey prompt: on a phone the buttons wrap below the
		     text. With flex-1 (basis 0) the text shrank to one word per line instead. -->
		<div class="min-w-0 grow basis-56">
			<h2 id="lab-running" class="font-semibold">Your lab is running</h2>
			<p class="mt-1 text-sm text-fg-2">
				It uses lab hours until you stop it. {labText} left. Stopping saves your work.
			</p>
		</div>
		<div class="flex gap-2">
			{#if data.running.exercise}<a
					class="btn-primary btn-sm"
					href="/app/learn/{data.running.exercise}"
				>
					Open lab
				</a>{/if}
			<button class="btn-ghost btn-sm" onclick={stopLab} disabled={stopping}>
				<Square class="size-3.5" /> Stop
			</button>
		</div>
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
{#if data.whatsNew.unseen && data.whatsNew.items[0]}
	<WhatsNewCard item={data.whatsNew.items[0]} unseen={data.whatsNew.unseen} />
{/if}
<!-- In the page from the start, so a screen reader announces the change. -->
<p class={['text-sm', added && 'mt-6']} role="status">
	{added ? 'Passkey added. Next time, choose "Sign in with a passkey".' : ''}
</p>

<!-- Desktop: the progress card spans the hero and the lab time card; extra height goes to the hero. -->
<div class="mt-6 grid gap-4 lg:grid-cols-3 lg:grid-rows-[1fr_auto]">
	{#if data.next}
		<a
			href="/app/learn/{data.next.id}"
			class="group on-dark relative flex flex-col overflow-hidden rounded-lg bg-accent-600 p-7 text-white lg:col-span-2"
		>
			<div class="relative">
				<p class="text-sm font-semibold text-accent-100">
					{data.fresh ? 'Start here' : data.next.started ? 'Continue' : 'Up next'}
				</p>
				<h2 class="mt-4 text-4xl font-extrabold tracking-tight">{data.next.title}</h2>
				<p class="mt-1 text-sm text-accent-100">{data.next.course} · {data.next.minutes} min</p>
				{#if data.fresh}<p class="mt-4 max-w-md text-sm text-accent-100">
						You get a VM with Kubernetes. It boots in about a minute. Type commands, press Check,
						and the checks tell you what is still missing.
					</p>{/if}
				<span
					class="mt-8 inline-flex h-9 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-accent-700 transition-[gap] duration-(--duration-base) group-hover:gap-3"
				>
					{data.fresh ? 'Start my first lab' : data.next.started ? 'Continue' : 'Start exercise'}
					<ArrowRight class="size-4" />
				</span>
			</div>
			<!-- The card is as tall as the progress column: the course's progress fills its foot. -->
			{#if !data.fresh && data.next.total}
				<div class="relative mt-8 lg:mt-auto">
					<p class="font-mono text-xs text-accent-100 tabular-nums">
						{data.next.done}/{data.next.total} solved
					</p>
					<div
						class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"
						role="progressbar"
						aria-label="{data.next.course} progress"
						aria-valuenow={data.next.done}
						aria-valuemin={0}
						aria-valuemax={data.next.total}
					>
						<div
							class="h-full min-w-1.5 rounded-full bg-white"
							style="width: {(100 * data.next.done) / data.next.total}%"
						></div>
					</div>
				</div>
			{/if}
		</a>
	{:else}
		<div class="card p-7 lg:col-span-2">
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

	<section
		id="progress"
		class="relative flex scroll-mt-24 flex-col card lg:row-span-2"
		aria-label="Your progress"
	>
		<div class="p-5">
			<p class="eyebrow">Level {data.level}</p>
			<p class="mt-2 flex items-baseline gap-1.5">
				<span
					class="xp-count text-4xl leading-none font-semibold"
					style="--xp: {data.xp}"
					aria-hidden="true"
				></span><span class="sr-only">{data.xp}</span>
				<span class="font-mono text-xs text-muted tabular-nums">/ {lvlTo} XP</span>
			</p>
			<div
				class="mt-3 meter"
				role="progressbar"
				aria-label="XP to level {data.level + 1}"
				aria-valuenow={lvlPct}
				aria-valuemin={0}
				aria-valuemax={100}
			>
				<div class="bg-accent-500" style="width: {lvlPct}%"></div>
			</div>
			<p class="mt-2 text-xs text-muted">
				Each solved exercise earns XP. {lvlTo - data.xp} XP to level {data.level + 1}.
			</p>
		</div>
		<!-- Each number with what it means and what to do next. Values line up on the right. When
		     the hero column is taller, the rows share the spare height instead of leaving a gap. -->
		<ul class="flex flex-1 flex-col border-t border-white text-sm">
			<li class="flex flex-1 basis-0 flex-col">
				<a
					href="#courses"
					class="group flex flex-1 flex-col justify-center px-5 py-3 transition-colors hover:bg-accent-50 focus-visible:-outline-offset-2"
				>
					<span class="flex gap-3">
						<CircleCheck class="mt-0.5 size-4 flex-none text-accent-600" aria-hidden="true" />
						<span class="min-w-0 flex-1">
							<span class="flex justify-between gap-3">
								<span class="font-medium">Solved</span>
								<span class="tabular-nums">{solved} of {exercises} exercises</span>
							</span>
							<span
								class="mt-0.5 flex items-center gap-0.5 text-xs font-medium text-accent-600 group-hover:text-accent-700"
							>
								See your courses<ChevronRight class="size-3.5" aria-hidden="true" />
							</span>
						</span>
					</span>
				</a>
			</li>
			<li class="flex flex-1 basis-0 flex-col justify-center border-t border-white">
				<div class="flex gap-3 px-5 py-3">
					<Flame
						class="mt-0.5 size-4 flex-none {data.streak
							? 'origin-bottom animate-flame text-warning-500'
							: 'text-faint'}"
						aria-hidden="true"
					/>
					<div class="min-w-0 flex-1">
						<p class="flex justify-between gap-3">
							<span class="font-medium">Streak</span>
							<span class="tabular-nums">{data.streak} {data.streak === 1 ? 'day' : 'days'}</span>
						</p>
						<p class="mt-0.5 text-xs text-muted">{streakHint}</p>
					</div>
				</div>
			</li>
			<li class="flex flex-1 basis-0 flex-col justify-center border-t border-white">
				<div class="flex gap-3 px-5 py-3">
					<Award
						class="mt-0.5 size-4 flex-none {data.badges.length ? 'text-warning-500' : 'text-faint'}"
						aria-hidden="true"
					/>
					<div class="min-w-0 flex-1">
						<p class="flex justify-between gap-3">
							<span class="font-medium">Badges</span>
							<span class="tabular-nums">{data.badges.length}</span>
						</p>
						<!-- The count badges show before they are earned, so the next one is in view. -->
						<ul class="mt-2.5 flex flex-wrap gap-x-1.5 gap-y-2.5" aria-label="Badges">
							{#each milestones as [n, id] (id)}
								{@const earned = data.badges.includes(id)}
								<li class="flex min-w-15 flex-col items-center gap-1 text-center">
									<span
										class={[
											'grid size-10 place-items-center rounded-full font-display text-base font-extrabold tabular-nums',
											earned
												? 'bg-pop-yellow text-fg shadow-[inset_0_-3px_0_rgb(0_0_0/0.12)]'
												: 'border-2 border-dashed border-line-strong text-muted'
										]}
										aria-hidden="true"
									>
										{n}
									</span>
									<span
										class={[
											'text-2xs leading-tight whitespace-nowrap',
											earned ? 'text-fg-2' : 'text-muted'
										]}
									>
										{badgeLabel(id)}{#if !earned}<span class="sr-only">, not earned yet</span>{/if}
									</span>
								</li>
							{/each}
							{#each courseBadges as { id, course } (id)}
								<li class="flex w-15 flex-col items-center gap-1 text-center">
									{#if course}<span
											class="grid size-10 place-items-center rounded-full bg-(--hue) text-(--hue-glyph) shadow-[inset_0_-3px_0_rgb(0_0_0/0.15)]"
											style={hue(course.color)}
											aria-hidden="true"
										>
											<CourseGlyph icon={course.icon} class="size-5" />
										</span>{:else}<span
											class="grid size-10 place-items-center rounded-full bg-pop-yellow text-fg"
											aria-hidden="true"
										>
											<Award class="size-5" />
										</span>{/if}
									<span class="text-2xs leading-tight text-fg-2">
										{#if course}<span class="sr-only">Finished</span>
											{course.title}{:else}{badgeLabel(id)}{/if}
									</span>
								</li>
							{/each}
						</ul>
						{#if nextBadge}<p class="mt-2.5 text-xs text-muted">Next badge: {nextBadge}.</p>{/if}
					</div>
				</div>
			</li>
		</ul>
	</section>
	<!-- Lab hours are a budget, not progress: they sit under the lab they pay for. -->
	<div class="card p-5 lg:col-span-2">
		<div class="flex items-baseline justify-between">
			<p class="eyebrow">Lab time</p>
			<p class="font-mono text-xs text-muted tabular-nums">{labText} left</p>
		</div>
		<div
			class="mt-3 meter"
			role="progressbar"
			aria-label="Lab time left"
			aria-valuenow={labLeft}
			aria-valuemin={0}
			aria-valuemax={data.lab.total}
			aria-valuetext="{labText} left"
		>
			<div
				class={labLeft < 60 ? 'bg-warning-500' : 'bg-success-600'}
				style="width: {Math.round((labLeft / data.lab.total) * 100)}%"
			></div>
		</div>
		<p class="mt-2 text-xs text-muted">
			{data.planName} plan. {data.planId === 'free'
				? 'These hours do not reset.'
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
</div>

<div class="mt-12 mb-4 flex items-baseline justify-between">
	<h2 id="courses" class="scroll-mt-20 text-lg font-semibold">Courses</h2>
	<p class="eyebrow">{data.courses.length} courses</p>
</div>
<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
	{#each data.courses as c (c.id)}
		<CourseCard
			course={c}
			href="/app/courses/{c.id}"
			locked={c.locked}
			recommended={c.id === data.path}
		/>
	{/each}
</div>
