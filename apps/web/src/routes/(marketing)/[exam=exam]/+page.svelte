<script lang="ts">
	import { CircleCheck, CircleDashed, GraduationCap } from '@lucide/svelte';
	import ExamMock from '#lib/components/landing/ExamMock.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { COLORS, hue } from '#lib/course-look.ts';
	import { money } from '#lib/money.ts';
	import { ogImage } from '#lib/og.ts';
	import { breadcrumbs, faqPage } from '#lib/seo.ts';
	import { m } from '#lib/paraglide/messages.js';
	import PauseAnimations from '#lib/components/PauseAnimations.svelte';
	let { data } = $props();
	const x = $derived(data.exam);
	// The hero mock: the track's practice exam, or one exercise where the track has none.
	// Tasks are short versions of real exercises on the track.
	const TASKS: Record<string, { label: string; task: string[] }> = {
		cka: {
			label: 'Users and kubeconfigs',
			task: [
				'Issue a client certificate for the user ',
				'mara',
				' through the CertificateSigningRequest API and let ',
				'mara',
				' read pods in ',
				'user-cert-nova',
				'.'
			]
		},
		cks: {
			label: 'Task 5 of 10',
			task: [
				'Lock down the namespace ',
				'netpol-shop',
				': deny all traffic with ',
				'default-deny',
				', then let ',
				'frontend',
				' reach only ',
				'backend',
				'.'
			]
		}
	};
	// One hue per domain, shared by the weight bar and the domain cards.
	const tint = (i: number) => hue(COLORS[i % COLORS.length]);
	const share = (d: (typeof x.domains)[number]) =>
		d.competencies.filter((c) => c.exercises.length).length / d.competencies.length;
	const missing = $derived(
		x.domains.flatMap((d) => d.competencies.filter((c) => !c.exercises.length).map((c) => c.name))
	);
	const first = $derived(data.courses.find((c) => c.free) ?? data.courses[0]);
	const mock = $derived({
		...TASKS[x.id],
		title: data.practice[0]?.title ?? first?.title,
		course: first?.title,
		timed: data.practice.length > 0,
		tasks: data.practice[0]?.tasks
	});
	const target = $derived(first ? `/app/courses/${first.id}` : '/app');
	// A new account is on Free: a paid course is locked, its first exercise is not.
	const taster = $derived(
		first && !first.free && first.taster ? `/app/learn/${first.taster}` : target
	);
	const start = $derived(data.user ? target : `/signup?next=${encodeURIComponent(taster)}`);
	// As the plan cards: sign-up carries the plan to its review page.
	const buyPass = $derived(data.user ? '/app/checkout?plan=pass' : '/signup?plan=pass');
	const cost = $derived.by(() => {
		const free = data.courses
			.filter((c) => c.free)
			.map((c) => `${c.title} is in the Free plan, with ${data.freeHours} lab hours to try.`);
		// With the Week Pass for sale, the courses open with it too, the practice exam does not.
		const paid = [
			...data.courses.filter((c) => !c.free).map((c) => c.title),
			...(data.practice.length && !data.week ? ['the practice exam'] : [])
		];
		// "A and B", "A, B and C": two courses and the practice exam on /cka.
		const rest = [paid.slice(0, -1).join(', '), paid.at(-1)]
			.filter(Boolean)
			.join(' and ')
			.replace(/^./, (s) => s.toUpperCase());
		// The Free plan opens the first exercise of every paid course (plans.ts opens()).
		const tasters = data.courses.filter((c) => !c.free).length;
		return [
			...free,
			paid.length
				? `${rest} ${paid.length === 1 ? 'needs' : 'need'} ${data.week ? 'a Week Pass, Pro, Exam Pass or Team' : 'Pro, Exam Pass or Team'}.`
				: '',
			data.week && data.practice.length ? 'The practice exam needs Pro, Exam Pass or Team.' : '',
			tasters
				? data.narrow
					? `The start of ${tasters === 1 ? 'the course' : 'each course'} is free to try.`
					: `The first exercise of ${tasters === 1 ? 'the course' : 'each course'} is free to try.`
				: ''
		]
			.filter(Boolean)
			.join(' ');
	});
	const faq = $derived<[string, string][]>([
		[
			`Is this the official ${x.short} exam?`,
			`No. The Linux Foundation runs the ${x.short}. KubeLab gives you practice: exercises on a real cluster, mapped to the same curriculum.`
		],
		[
			`Does a KubeLab certificate count as the ${x.short}?`,
			'No. A KubeLab certificate says that you completed the exercises of a course. Checks run in your own VM, so it does not prove how you solved them.'
		],
		[
			'How is the lab different from the exam?',
			x.id === 'cks'
				? 'The exam runs kubeadm clusters. Your lab is one k3s cluster with a single node: API server and kubelet flags go into /etc/rancher/k3s/config.yaml instead of the static Pod manifests, and Secrets live in SQLite instead of etcd. Each exercise names both places. kubectl, YAML, AppArmor, seccomp, Falco and Trivy work the same.'
				: 'In the exam you switch between several clusters. Your lab is one k3s cluster with a single node. kubectl, YAML and the Kubernetes API work the same.'
		],
		['What does it cost?', cost]
	]);
</script>

<Seo
	title="{x.short} practice exercises on a real cluster · KubeLab"
	description="Practice for the {x.short} on a Kubernetes cluster of your own. Exercises for {x.covered} of {x.total} competencies of the {x.short} {x.version} curriculum, with automatic checks."
	image={ogImage(x.id)}
	imageAlt="{x.short} practice on KubeLab"
	ld={[faqPage(faq), breadcrumbs(data.origin, [[`${x.short} practice`, `/${x.id}`]])]}
/>

<section
	class="mx-auto grid max-w-page grid-cols-1 items-center gap-12 px-4 pt-12 md:px-8 md:pt-20 lg:grid-cols-12"
>
	<div class="lg:col-span-6">
		<p class="eyebrow">{x.short} preparation</p>
		<h1 class="mt-3 max-w-3xl text-4xl font-semibold text-balance md:text-5xl">
			Practice for the {x.short} on a real cluster
		</h1>
		<p class="mt-4 max-w-2xl text-lg text-fg-2">
			Hands-on exercises for the {x.name} curriculum {x.version}. Each one runs on a VM of your own
			with a k3s cluster, and checks tell you when the task is done.
		</p>
		<p class="mt-6 text-lg">
			<span class="font-semibold">Exercises for {x.covered} of {x.total} competencies</span>
			<span class="text-muted">in the {x.short} curriculum</span>
		</p>
		<div class="mt-8 flex flex-wrap gap-3">
			<a href={start} class="btn-primary btn-lg">{data.user ? 'Open course' : 'Start free'}</a>
			<a href="#curriculum" class="btn-secondary btn-lg">See the curriculum</a>
		</div>
		<div class="mt-4"><PauseAnimations class="text-fg-2 hover:text-fg" /></div>
	</div>
	<!-- The timed practice exam that comes with Pro and the Exam Pass, or an exercise. -->
	<div class="lg:col-span-6"><ExamMock {...mock} /></div>
</section>

<section class="mx-auto max-w-page px-4 pt-16 md:px-8" aria-labelledby="courses">
	<h2 id="courses" class="text-2xl font-semibold">Courses on the {x.short} track</h2>
	<div class="mt-6 grid gap-5 md:grid-cols-2">
		{#each data.courses as c (c.id)}
			<a href="/courses/{c.id}" class="group flex flex-col card p-6 hover:border-line-strong">
				<h3 class="text-lg font-semibold group-hover:text-accent-600">{c.title}</h3>
				<p class="mt-1 text-sm text-fg-2">{c.summary}</p>
				<p class="mt-auto pt-5 text-sm text-muted">
					{c.exercises} exercises · {c.free
						? 'Free plan'
						: data.week
							? 'Week Pass, Pro, Exam Pass and Team'
							: 'Pro, Exam Pass and Team'}
				</p>
			</a>
		{/each}
		{#each data.practice as p (p.id)}
			<div class="flex flex-col card p-6">
				<h3 class="text-lg font-semibold">{p.title}</h3>
				<p class="mt-1 text-sm text-fg-2">
					{p.tasks} tasks in {p.minutes} minutes on your own cluster, scored by the checks.
				</p>
				<p class="mt-auto pt-5 text-sm text-muted">Pro, Exam Pass and Team</p>
			</div>
		{/each}
	</div>
</section>

<section
	id="curriculum"
	class="mx-auto max-w-page scroll-mt-20 px-4 pt-16 md:px-8"
	aria-labelledby="curriculum-h"
>
	<h2 id="curriculum-h" class="text-2xl font-semibold">
		The {x.short} curriculum, competency by competency
	</h2>
	<p class="mt-2 max-w-2xl text-fg-2">
		Each domain's width is its share of the exam. The filled part is the share of its competencies
		that have exercises. Open a competency to see the exercises that practice it.
	</p>
	<!-- The cards below say the same in words, so the bar is decoration. -->
	<div class="weights mt-6" aria-hidden="true">
		<div class="flex h-6 gap-1">
			{#each x.domains as d, i (d.name)}
				<div
					class="overflow-hidden rounded-full bg-(--hue-soft)"
					style="{tint(i)}; flex: {d.weight}"
				>
					<div class="fill h-full rounded-full bg-(--hue)" style:width="{share(d) * 100}%"></div>
				</div>
			{/each}
		</div>
		<div class="mt-2 flex gap-1 text-xs font-medium text-muted tabular-nums">
			{#each x.domains as d (d.name)}<span style:flex={d.weight}>{d.weight}%</span>{/each}
		</div>
	</div>
	<div class="mt-6 grid gap-5 lg:grid-cols-2">
		{#each x.domains as d, i (d.name)}
			<div class="card p-5" style={tint(i)}>
				<h3 class="flex items-baseline justify-between gap-4 font-semibold">
					<span class="flex items-center gap-2.5">
						<span class="size-2.5 shrink-0 rounded-full bg-(--hue)" aria-hidden="true"></span>
						{d.name}
					</span>
					<span class="shrink-0 text-sm font-medium text-muted">{d.weight}%</span>
				</h3>
				<ul class="mt-3 space-y-2 text-sm">
					{#each d.competencies as c (c.name)}
						<li>
							{#if c.exercises.length}
								<details>
									<summary class="flex cursor-pointer gap-2">
										<CircleCheck
											class="mt-0.5 size-4 shrink-0 text-success-600"
											aria-hidden="true"
										/>
										<span class="flex-1">{c.name}</span>
										<span class="text-muted">
											{c.exercises.length} exercise{c.exercises.length === 1 ? '' : 's'}
										</span>
									</summary>
									<ul class="mt-1 mb-2 ml-6 space-y-1">
										{#each c.exercises as e (e.id)}
											<li>
												<a class="text-accent-600 hover:underline" href="/courses/{e.id}">
													{e.title}
												</a>
											</li>
										{/each}
									</ul>
								</details>
							{:else}
								<p class="flex gap-2">
									<CircleDashed class="mt-0.5 size-4 shrink-0 text-faint" aria-hidden="true" />
									<span class="flex-1">{c.name}</span>
									<span class="text-muted">No exercise yet</span>
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
	{#if missing.length}
		<p class="mt-5 max-w-2xl text-sm text-fg-2">
			Not in the courses yet: {missing.join('; ')}. Practice these on a cluster you build yourself,
			for example with kubeadm.
		</p>
	{/if}
</section>

<section class="mx-auto max-w-page px-4 pt-16 md:px-8">
	<div class="flex flex-col gap-4 card p-6 md:flex-row md:items-center md:p-8">
		<GraduationCap class="size-8 shrink-0 text-accent-600" aria-hidden="true" />
		<div class="flex-1">
			<h2 class="text-xl font-semibold">Exam date coming up?</h2>
			<p class="mt-1 text-fg-2">
				The Exam Pass gives you everything in Pro for {data.pass.days} days, paid once{#if data.pass.price}:
					{money(data.pass.price.amount, data.pass.price.currency)}{/if}. No subscription to cancel.
			</p>
		</div>
		{#if data.pass.price}
			<a
				href={buyPass}
				class="plausible-event-name=Choose+plan plausible-event-plan=pass plausible-event-position=exam-page btn-primary"
			>
				{m.plan_buy_pass()}
			</a>
		{:else}
			<a href="/pricing" class="btn-secondary">See pricing</a>
		{/if}
	</div>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8" aria-labelledby="faq">
	<h2 id="faq" class="text-2xl font-semibold">Questions</h2>
	<dl class="mt-6 grid max-w-3xl gap-6">
		{#each faq as [q, a] (q)}
			<div>
				<dt class="font-semibold">{q}</dt>
				<dd class="mt-1 text-fg-2">{a}</dd>
			</div>
		{/each}
	</dl>
</section>

<style>
	/* The fills grow in while the bar scrolls into view. */
	@supports (animation-timeline: view()) {
		.fill {
			transform-origin: left;
			animation: grow linear both;
			animation-timeline: view();
			animation-range: entry 20% cover 40%;
		}
	}
	@keyframes grow {
		from {
			transform: scaleX(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			animation: none;
		}
	}
</style>
