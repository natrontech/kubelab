<script lang="ts">
	import {
		ArrowLeft,
		ArrowRight,
		Check,
		ChevronDown,
		CircleDashed,
		CircleDot,
		Lock,
		Award,
		BookOpen,
		Timer
	} from '@lucide/svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import Certificate from '#lib/components/Certificate.svelte';
	import CourseProgress from '#lib/components/CourseProgress.svelte';
	import { hue } from '#lib/course-look.ts';
	import { duration } from '#lib/format.ts';
	import { seenWall } from '#lib/paywall.ts';
	import { plans } from '#lib/plans.ts';
	let { data } = $props();
	const c = $derived(data.course);
	const pct = $derived(c.total ? Math.round((c.completed / c.total) * 100) : 0);
	const finished = $derived(c.total > 0 && c.completed === c.total);
	const nextTitle = $derived(
		data.modules.flatMap((m) => m.exercises).find((e) => e.id === c.next)?.title
	);
	const doneIn = (m: (typeof data.modules)[number]) =>
		m.exercises.filter((e) => e.status === 'done').length;
	// Finished modules start folded, so a long course opens near where the learner is.
	let toggled = $state<Record<string, boolean>>({});
	const isOpen = (m: (typeof data.modules)[number]) =>
		toggled[m.id] ?? (finished || doneIn(m) < m.exercises.length);
	const STATUS = { done: 'Done', started: 'Started', new: 'Not started' } as const;
	// The certificate renders at 800px and scales to the sidebar, so it is the same design.
	// Absolute, so its 800px do not widen the grid column on phones.
	let certW = $state(0);
	const cert = $derived(data.certificate);
	// Walls this learner meets here: locked modules, and a certificate a finished course lacks.
	$effect(() => {
		if (data.locked) seenWall('course_page', c.id);
	});
	$effect(() => {
		if (data.hasCertificate && !cert && !data.certificates && finished)
			seenWall('certificate', c.id);
	});
</script>

<svelte:head><title>{c.title} · KubeLab</title></svelte:head>

<a href="/app" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" /> Home
</a>

{#snippet unlock(position: string, style: string)}
	<!-- Plausible tagged events, as on the plan cards: the classes carry plan and place. -->
	{#if data.offer.week}
		<div class="grid w-full gap-2">
			<a
				href="/app/checkout?plan=week"
				class="plausible-event-name=Choose+plan plausible-event-plan=week plausible-event-position={position} {style} w-full"
			>
				Get {plans.week.passDays} days for {data.offer.week}
			</a>
			{#if data.offer.pro}<a
					href="/app/checkout?plan=pro"
					class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position={position} btn-ghost w-full"
				>
					{plans.pro.name}, {data.offer.pro} a month
				</a>{/if}
			<p class="text-xs text-fg-2">
				{data.narrow
					? data.freeModules === 1
						? 'Module 1 is free.'
						: data.freeModules === 2
							? 'Modules 1 and 2 are free.'
							: `Modules 1 to ${data.freeModules} are free.`
					: 'The first exercise is free.'}
				The others open with a {plans.week.name} ({data.offer.week}, {plans.week.passDays} days, paid
				once) or {plans.pro.name}.
			</p>
		</div>
	{:else}
		<a
			href="/app/checkout?plan=pro"
			class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position={position} {style} w-full"
		>
			Unlock with Pro
		</a>
	{/if}
{/snippet}

{#snippet cta(extra: string)}
	<!-- Narrowed Free: the free modules continue as usual, Pro sits under the button. -->
	{#if data.locked && !(data.narrow && c.next)}
		<!-- One block, so lg:hidden hides the taster link with the button. -->
		<div class="grid w-full gap-2 {extra}">
			{@render unlock('course-wall', 'btn-primary')}
			{#if data.taster}<a href="/app/learn/{data.taster}" class="btn-secondary w-full">
					Try the first exercise free
				</a>{/if}
		</div>
	{:else if c.next}
		<!-- With the button, so on a phone the hero says where it leads too. -->
		<div class="w-full {extra}">
			<!-- A finished course hands the primary button to the next course on the path. -->
			<a
				href="/app/learn/{c.next}"
				class="w-full {finished && data.following.length ? 'btn-secondary' : 'btn-primary'}"
			>
				{finished ? 'Review from the start' : c.completed ? 'Continue' : 'Start course'}
				<ArrowRight class="size-4" />
			</a>
			{#if nextTitle && !finished}<p class="mt-2 truncate text-xs text-fg-2">
					Up next: {nextTitle}
				</p>{/if}
			{#if data.locked}<div class="mt-3">
					{@render unlock('chapter-list', 'btn-secondary')}
				</div>{/if}
		</div>
	{/if}
{/snippet}

<!-- grid-cols-1 is minmax(0, 1fr): the implicit track would grow to the truncated Up next line. -->
<div class="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_300px]">
	<div class="min-w-0">
		<header
			class="relative isolate overflow-hidden rounded-lg bg-(--hue-soft) p-6"
			style={hue(c.color)}
		>
			<CourseGlyph
				icon={c.icon}
				class="absolute -right-6 -bottom-10 -z-10 size-48 text-(--hue) opacity-10"
			/>
			<CourseProgress icon={c.icon} color={c.color} done={c.completed} total={c.total} size="lg" />
			<h1 class="mt-4 text-2xl font-semibold">{c.title}</h1>
			<p class="mt-2 max-w-2xl text-fg-2">{c.summary}</p>
			<div class="mt-4 flex items-center gap-2 text-xs">
				<span class="badge capitalize">{c.level}</span>
				{#if c.track}<span class="badge">{c.track.toUpperCase()} track</span>{/if}
				{#if finished}<span
						class="inline-flex h-6 items-center gap-1 rounded-full bg-success-50 px-2.5 font-semibold text-success-600"
					>
						<Award class="size-3.5" aria-hidden="true" /> Completed
					</span>{/if}
			</div>
			<!-- On phones the progress card comes after every module: the button goes up here too. -->
			{#if !finished}{@render cta('mt-5 lg:hidden')}{/if}
		</header>

		{#each data.modules as m, mi (m.id)}
			{@const done = doneIn(m)}
			{@const open = isOpen(m)}
			<!-- Narrowed Free: a label on the free modules, a lock on the others. Titles stay. -->
			{@const shutMod = data.narrow && data.locked && m.exercises.every((e) => e.locked)}
			{@const freeMod = data.narrow && data.locked && m.exercises.every((e) => !e.locked)}
			<section class="mt-8">
				<p class="eyebrow">Module {String(mi + 1).padStart(2, '0')}</p>
				<h2 class="mt-1 text-sm font-semibold">
					<button
						class="flex w-full items-center gap-3 rounded-xs text-left"
						aria-expanded={open}
						aria-controls="module-{mi}"
						onclick={() => (toggled[m.id] = !open)}
					>
						{#if shutMod}<Lock class="size-4 shrink-0 text-muted" aria-hidden="true" /><span
								class="sr-only"
							>
								Locked:
							</span>{/if}
						<span class="min-w-0 flex-1">{m.title}</span>
						{#if freeMod}<span
								class="rounded-xs bg-accent-50 px-2 font-mono text-2xs font-medium text-accent-700 uppercase"
							>
								Free
							</span>{:else if shutMod}<span class="text-xs font-normal text-muted">Pro</span>{/if}
						{#if m.exercises.length && done === m.exercises.length}<span
								class="inline-flex items-center gap-1 text-xs font-medium text-success-600"
							>
								<Check class="size-3.5" aria-hidden="true" /> Done
							</span>
						{:else}<span class="font-mono text-xs font-normal text-muted tabular-nums">
								{done} of {m.exercises.length}
							</span>{/if}
						<ChevronDown
							class="size-4 shrink-0 text-muted transition-transform duration-(--duration-fast) {open
								? 'rotate-180'
								: ''}"
							aria-hidden="true"
						/>
					</button>
				</h2>
				<ol id="module-{mi}" class="mt-3 card-list" hidden={!open}>
					{#if m.concepts}
						<li>
							<a
								href="/app/concepts/{m.id}"
								class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-3 text-sm transition-colors hover:bg-accent-50"
							>
								<BookOpen class="size-4 shrink-0 text-accent-600" aria-hidden="true" />
								<span class="min-w-0 flex-1 text-pretty">
									Concepts <span class="text-muted">· {m.concepts} cards</span>
								</span>
								<span
									class="font-mono text-2xs font-medium text-muted uppercase max-sm:order-last max-sm:w-full max-sm:pl-7"
								>
									No lab
								</span>
								<span class="w-14 text-right text-xs text-muted">
									{Math.max(1, Math.round(m.concepts / 2))} min
								</span>
							</a>
						</li>
					{/if}
					{#each m.exercises as e (e.id)}
						{@const shut = e.locked}
						{@const upNext = (!data.locked || data.narrow) && !finished && e.id === c.next}
						<li>
							<a
								href={shut ? '/pricing' : `/app/learn/${e.id}`}
								class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-3 text-sm transition-colors {upNext
									? 'bg-accent-50 hover:bg-accent-100'
									: 'hover:bg-accent-50'}"
								aria-current={upNext ? 'step' : undefined}
							>
								{#if shut}<Lock class="size-4 shrink-0 text-muted" aria-hidden="true" />
								{:else if e.status === 'done'}<Check
										class="size-4 shrink-0 text-success-600"
										aria-hidden="true"
									/>
								{:else if e.status === 'started'}<CircleDot
										class="size-4 shrink-0 text-accent-600"
										aria-hidden="true"
									/>
								{:else}<CircleDashed class="size-4 shrink-0 text-muted" aria-hidden="true" />{/if}
								<span class="sr-only">{shut ? 'Locked' : STATUS[e.status]}:</span>
								<span class="min-w-0 flex-1 text-pretty {e.status === 'done' ? 'text-muted' : ''}">
									{e.title}
								</span>
								{#if upNext}<span
										class="font-mono text-2xs font-medium text-accent-700 uppercase max-sm:order-last max-sm:w-full max-sm:pl-7"
									>
										Up next
									</span>{:else if data.locked && !shut && !data.narrow}<span
										class="font-mono text-2xs font-medium text-accent-700 uppercase max-sm:order-last max-sm:w-full max-sm:pl-7"
									>
										Free to try
									</span>{/if}
								{#if e.difficulty !== c.level}<span
										class="hidden text-xs text-muted capitalize sm:inline"
									>
										{e.difficulty}
									</span>{/if}
								<span class="w-14 text-right text-xs text-muted">{e.minutes} min</span>
							</a>
						</li>
					{/each}
				</ol>
			</section>
		{/each}
	</div>

	<aside class="lg:sticky lg:top-20 lg:self-start" style={hue(c.color)}>
		<div class="card p-5">
			<p class="text-sm font-medium">{pct}% complete</p>
			<div class="mt-2 h-1.5 rounded-full bg-subtle">
				<div class="h-full rounded-full bg-(--hue)" style="width: {pct}%"></div>
			</div>
			<p class="mt-2 text-xs text-muted">
				{c.completed} of {c.total} exercises · {c.modules}
				{c.modules === 1 ? 'module' : 'modules'} · {duration(c.minutes)}
			</p>
			{@render cta('mt-5')}
		</div>
		{#if finished && (data.following.length || data.practice)}
			<section class="mt-4 card p-5 text-sm" aria-labelledby="path-h">
				<h2 id="path-h" class="eyebrow">Next in your path</h2>
				<ul class="mt-3 space-y-2">
					{#each data.following as n, i (n.id)}
						<li>
							<a
								href="/app/courses/{n.id}"
								class="w-full justify-start {i === 0 ? 'btn-primary' : 'btn-secondary'}"
							>
								<CourseMark icon={n.icon} color={n.color} size="sm" />
								{n.title}
								<ArrowRight class="ml-auto size-4" aria-hidden="true" />
							</a>
						</li>
					{/each}
					{#if data.practice}
						<li>
							<a href="/app/exams/{data.practice.id}" class="btn-secondary w-full justify-start">
								<Timer class="size-4" aria-hidden="true" />
								{data.practice.title}
							</a>
						</li>
					{/if}
				</ul>
			</section>
		{/if}
		{#if data.hasCertificate}
			<section class="mt-4 card p-5 text-sm" aria-labelledby="cert-h">
				<h2 id="cert-h" class="flex items-center gap-2 font-semibold">
					<Award class="size-4 text-warning-700" aria-hidden="true" /> Certificate
				</h2>
				<div
					class="relative mt-3 aspect-[1.414] overflow-hidden rounded-md"
					bind:clientWidth={certW}
					role="img"
					aria-label={cert
						? `Your certificate for ${c.title}`
						: `Preview of your certificate for ${c.title}`}
				>
					<div
						class="absolute top-0 left-0 w-[800px] origin-top-left {certW ? '' : 'invisible'}"
						style="transform: scale({certW / 800})"
						inert
					>
						<Certificate
							name={cert?.name || data.me.name || 'Your name'}
							course={{ ...c, exercises: c.total }}
							short={cert?.short}
							date={cert
								? new Date(cert.issuedAt).toLocaleDateString('en-GB', {
										day: 'numeric',
										month: 'long',
										year: 'numeric',
										// As on /c: the date must not move by viewer.
										timeZone: 'Europe/Zurich'
									})
								: ''}
							preview={!cert}
						/>
					</div>
				</div>
				{#if cert}
					<p class="mt-3">
						You completed this course. <a class="font-medium text-accent-600" href="/c/{cert.id}">
							View certificate
						</a>
					</p>
				{:else if !data.certificates && finished && data.offer.week}
					<p class="mt-3 text-fg-2">
						You finished {c.title}. A {plans.week.name} issues your certificate and opens every course
						for {plans.week.passDays} days.
					</p>
					<a
						href="/app/checkout?plan=week"
						class="plausible-event-name=Choose+plan plausible-event-plan=week plausible-event-position=certificate-wall mt-3 btn-primary btn-sm"
					>
						Get {plans.week.passDays} days for {data.offer.week}
					</a>
					{#if data.offer.pro}<a
							href="/app/checkout?plan=pro"
							class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position=certificate-wall mt-3 ml-2 btn-ghost btn-sm"
						>
							{plans.pro.name}, {data.offer.pro} a month
						</a>{/if}
				{:else if !data.certificates}
					<p class="mt-3 flex gap-2 text-muted">
						<Lock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>
							{finished
								? 'You solved every exercise. Upgrade and this certificate is issued at once.'
								: 'Certificates come with Pro and the Exam Pass. Exercises you solve now count toward it.'}
							<a class="font-medium text-accent-600" href="/pricing"> See plans </a>
						</span>
					</p>
				{:else}
					<p class="mt-3 text-muted">
						Solve all {c.total} exercises to get it. {c.completed} done.
					</p>
				{/if}
			</section>
		{/if}
	</aside>
</div>
