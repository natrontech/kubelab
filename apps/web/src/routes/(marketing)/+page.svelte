<script lang="ts">
	import {
		ArrowRight,
		CircleCheck,
		CircleX,
		Lightbulb,
		Server,
		ShieldCheck,
		ChartLine,
		Award,
		Flame,
		Users,
		Presentation,
		MapPin,
		Lock
	} from '@lucide/svelte';
	import HeroWindow from '#lib/components/HeroWindow.svelte';
	import PlanCards from '#lib/components/PlanCards.svelte';
	import { duration } from '#lib/format.ts';

	let { data } = $props();
	const vmFacts: [typeof Server, string, string][] = [
		[Server, 'Your own VM', 'Root access. No neighbours on your cluster.'],
		[ShieldCheck, 'Clean every time', 'Rebuilt from a fresh image before the next learner.'],
		[Lock, 'Saved on stop', 'Cluster state and home directory come back.']
	];
	const progressFacts: [typeof Server, string, string][] = [
		[ChartLine, 'Level 4', '340 of 500 XP'],
		[Flame, '6 day streak', 'One exercise a day'],
		[Award, 'Certificate', 'Kubernetes basics, completed']
	];
	const whereFacts: [typeof Server, string, string][] = [
		[Server, 'Labs', 'Hetzner, Falkenstein, Germany'],
		[MapPin, 'Company', 'Natron Tech AG, Bern, Switzerland'],
		[ChartLine, 'Analytics', 'Plausible, no tracking cookies']
	];

	const f = $derived(data.facts);
	const faq = $derived([
		[
			'Is this the official CKA, CKAD or CKS exam?',
			'No. Exercises follow the public curricula. KubeLab is not affiliated with The Linux Foundation. Certificates confirm that you completed a course.'
		],
		[
			'What happens when my lab hours run out?',
			'Your lab stops and your progress stays. Hours reset on the 1st of every month.'
		],
		[
			'Is my lab saved between sessions?',
			'Yes. When you stop a lab, we save your cluster and your home directory and restore them the next time you start.'
		],
		[
			'What do I need?',
			'A current browser. The terminal works best on screens at least 1024 pixels wide.'
		],
		[
			'Where does my lab run?',
			'On a VM at Hetzner in Germany. Every VM is rebuilt from a clean image before anyone else uses it.'
		],
		['Is the source code public?', 'Yes. KubeLab is open source on GitHub.']
	]);
</script>

<svelte:head>
	<title>KubeLab: learn Kubernetes on a cluster of your own</title>
	<meta
		name="description"
		content="Hands-on Kubernetes and Linux labs in the browser. Your own VM with root, a terminal and checks that tell you what went wrong. {f.freeHours} free lab hours a month."
	/>
</svelte:head>

<section class="relative -mt-topbar overflow-hidden pt-topbar">
	<div
		class="absolute inset-0 grid-dots [mask-image:radial-gradient(60rem_32rem_at_50%_0%,black,transparent_75%)] text-fg"
		aria-hidden="true"
	></div>
	<div class="relative mx-auto max-w-page px-4 pt-20 md:px-8 md:pt-28">
		<p class="flex justify-center">
			<span class="badge">
				<span class="size-1.5 rounded-full bg-accent-500" aria-hidden="true"></span>
				{f.exercises} exercises · CKAD and CKS tracks
			</span>
		</p>
		<h1
			class="mx-auto mt-6 max-w-4xl text-center text-5xl font-semibold text-balance md:text-7xl md:leading-[0.98]"
		>
			Learn Kubernetes on a cluster that is <span class="display-accent text-accent-600">
				yours
			</span>.
		</h1>
		<p class="mx-auto mt-6 max-w-xl text-center text-lg text-pretty text-fg-2">
			Every exercise boots a real VM with root and a browser terminal. Checks tell you what is still
			broken, not just that something is.
		</p>
		<div class="mt-8 flex flex-wrap justify-center gap-3">
			<a
				href="/signup"
				class="btn-primary btn-lg"
				data-event="cta_clicked"
				data-cta="hero_start_free"
			>
				Start free
			</a>
			<a
				href="#teams"
				class="btn-secondary btn-lg"
				data-event="cta_clicked"
				data-cta="hero_workshop"
			>
				Book a team workshop
			</a>
		</div>
		<p class="mt-4 text-center font-mono text-xs text-muted">
			{f.freeHours} lab hours a month free · no credit card
		</p>
	</div>
	<div class="relative mx-auto mt-16 max-w-page px-4 pb-16 md:px-8">
		<div
			class="on-dark relative overflow-hidden rounded-2xl bg-term-bg px-4 pt-12 pb-0 md:px-14 md:pt-16"
		>
			<div class="glow-accent absolute inset-x-0 bottom-0 h-2/3" aria-hidden="true"></div>
			<div class="absolute inset-0 grid-dots text-white opacity-40" aria-hidden="true"></div>
			<div class="grain absolute inset-0" aria-hidden="true"></div>
			<p class="relative mb-6 text-center font-mono text-xs text-term-muted">
				<span class="text-term-accent">●</span> live: a real exercise, played back
			</p>
			<div class="relative mx-auto max-w-5xl translate-y-px"><HeroWindow /></div>
		</div>
	</div>
</section>

<section class="mx-auto max-w-page px-4 py-12 md:px-8" aria-label="Facts">
	<dl class="grid grid-cols-2 gap-8 md:grid-cols-4">
		{#each [[`${f.exercises}`, 'exercises, from shell basics to troubleshooting'], ['1 VM', 'per learner, with root and no shared cluster'], ['k3s', 'the full Kubernetes API, not a simulator'], ['Open source', 'every line on GitHub']] as [v, l] (v)}
			<div>
				<dt class="sr-only">{l}</dt>
				<dd class="text-2xl font-semibold tabular-nums">{v}</dd>
				<dd class="mt-1 text-sm text-muted">{l}</dd>
			</div>
		{/each}
	</dl>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-3xl font-semibold md:text-4xl">From zero to a passing check in five minutes</h2>
	<p class="mt-3 text-lg text-fg-2">Nothing to install. Open a tab, get a shell.</p>
	<ol class="mt-12 grid gap-8 md:grid-cols-3">
		{#each [['Pick an exercise.', 'Start with Linux basics or go straight to Kubernetes. Most exercises take about 5 minutes.'], ['Work in your own cluster.', 'We start a VM with Kubernetes for you. You get root and a terminal in the browser.'], ['Run the checks.', 'Press Check. Each check tests one part of the task and says what is missing.']] as [t, d], i (t)}
			<li class="border-t border-line pt-5">
				<p class="font-mono text-sm text-accent-600">0{i + 1}</p>
				<p class="mt-2 font-semibold">{t}</p>
				<p class="mt-1 text-fg-2">{d}</p>
			</li>
		{/each}
	</ol>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">Checks that point at the broken part</h2>
		<p class="mt-4 text-lg text-fg-2">
			Each exercise has named checks. A failing one shows the cluster's own output, so you fix the
			task instead of guessing.
		</p>
	</div>
	<div class="space-y-2 card p-5 md:col-span-7" aria-hidden="true">
		<p class="flex justify-between text-sm font-semibold">
			Checks <span class="font-normal text-muted">1 of 2</span>
		</p>
		<p class="flex items-center gap-3 rounded-lg border border-line px-3.5 py-3 text-sm">
			<CircleCheck class="size-4 text-success-600" /> Deployment web has 3 ready replicas
		</p>
		<div class="rounded-lg border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm">
			<p class="flex items-center gap-3">
				<CircleX class="size-4 text-danger-600" /> Service web selects the app pods
			</p>
			<p class="mt-1.5 pl-7 font-mono text-xs text-danger-700">
				Service web has no endpoints. Its selector app=frontend matches no pod.
			</p>
		</div>
	</div>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="space-y-3 card p-5 md:order-1 md:col-span-7" aria-hidden="true">
		<div class="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm">
			<p class="font-medium text-warning-700">Hint 1</p>
			<p class="mt-1 text-fg-2">
				A Service finds pods by their labels. Compare the selector with the labels on your pods.
			</p>
		</div>
		<div class="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm">
			<p class="font-medium text-warning-700">Hint 2</p>
			<p class="mt-1 text-fg-2">
				<code class="rounded-xs bg-surface/70 px-1 font-mono text-xs">
					kubectl get pods --show-labels
				</code> lists them next to each other.
			</p>
		</div>
		<p class="flex items-center gap-2 text-sm text-muted">
			<Lightbulb class="size-4" /> Show hint 3
		</p>
	</div>
	<div class="md:order-2 md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">Hints, one at a time</h2>
		<p class="mt-4 text-lg text-fg-2">
			The first hint nudges. The last one is the command. The solution explains why it works.
		</p>
	</div>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">k3s on your own VM</h2>
		<p class="mt-4 text-lg text-fg-2">
			Each learner gets a VM with k3s, kubectl, Helm, jq and yq. You are root. When you stop, we
			save your cluster and home directory and restore them next time.
		</p>
	</div>
	<div class="grid gap-3 sm:grid-cols-3 md:col-span-7">
		{#each vmFacts as [Icon, t, d] (t)}
			<div class="card p-5">
				<Icon class="size-5 text-accent-600" />
				<p class="mt-3 font-semibold">{t}</p>
				<p class="mt-1 text-sm text-fg-2">{d}</p>
			</div>
		{/each}
	</div>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-3xl font-semibold md:text-4xl">
		{f.courses.length} courses, {f.exercises} exercises
	</h2>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		Start with the shell and finish with cluster troubleshooting. Exercises follow the public CKAD
		and CKA curricula.
	</p>
	<div class="mt-10 grid gap-5 md:grid-cols-3">
		{#each f.courses as c (c.id)}
			<a href="/courses/{c.id}" class="group flex flex-col card p-6 hover:border-line-strong">
				<span class="badge w-fit capitalize">
					{c.level}
				</span>
				<h3 class="mt-3 font-semibold group-hover:text-accent-600">{c.title}</h3>
				<p class="mt-1 text-sm text-fg-2">{c.summary}</p>
				<p class="mt-auto pt-5 text-sm text-muted">
					{c.exercises} exercises · {duration(c.minutes)}
				</p>
				{#if c.track}<p class="mt-1 text-sm text-muted">
						Aligned with the {c.track.toUpperCase()} curriculum
					</p>{/if}
			</a>
		{/each}
	</div>
	<a
		href="/courses"
		class="mt-6 inline-flex items-center gap-1 text-sm font-medium text-accent-600 hover:underline"
	>
		Browse all exercises <ArrowRight class="size-4" />
	</a>
</section>

<section
	class="mx-auto grid max-w-page items-center gap-12 px-4 py-16 md:grid-cols-12 md:px-8 md:py-24"
>
	<div class="md:col-span-5">
		<h2 class="text-3xl font-semibold md:text-4xl">
			XP, streaks and a certificate you can link to
		</h2>
		<p class="mt-4 text-lg text-fg-2">
			XP, levels and a daily streak show how far you got. Finish a course and get a completion
			certificate with a public page anyone can check.
		</p>
	</div>
	<div class="grid gap-3 sm:grid-cols-3 md:col-span-7" aria-hidden="true">
		{#each progressFacts as [Icon, t, d] (t)}
			<div class="card p-5">
				<Icon class="size-5 text-accent-600" />
				<p class="mt-3 font-semibold">{t}</p>
				<p class="mt-1 text-sm text-fg-2">{d}</p>
			</div>
		{/each}
	</div>
</section>

<section id="teams" class="mx-auto max-w-page scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
	<h2 class="text-3xl font-semibold md:text-4xl">Workshops on real clusters</h2>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		A trainer runs the session, remote or on site. Everyone joins with a code. The trainer sees
		every terminal live.
	</p>
	<div class="mt-10 grid gap-5 md:grid-cols-2">
		<div class="card p-6">
			<Presentation class="size-5 text-accent-600" />
			<h3 class="mt-3 font-semibold">Workshops</h3>
			<p class="mt-1 text-fg-2">
				Half day, one day or two days. Join with a code. A live progress board and a help queue for
				the trainer.
			</p>
			<a
				href="mailto:hello@kubelab.ch?subject=KubeLab%20workshop"
				class="mt-5 btn-primary"
				data-event="cta_clicked"
				data-cta="teams_workshop"
			>
				Book a team workshop
			</a>
		</div>
		<div class="card p-6">
			<Users class="size-5 text-accent-600" />
			<h3 class="mt-3 font-semibold">Team plan</h3>
			<p class="mt-1 text-fg-2">
				From 5 seats. Every engineer gets Pro. Admins manage seats and get one invoice.
			</p>
			<a
				href="/pricing#team"
				class="mt-5 btn-secondary"
				data-event="cta_clicked"
				data-cta="teams_pricing"
			>
				See team pricing
			</a>
		</div>
	</div>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-4xl">Free to start. Pay for more lab hours.</h2>
	<div class="mt-10">
		<PlanCards pricing={data.pricing} signedIn={Boolean(data.user)} compact />
	</div>
	<a
		href="/pricing"
		class="mt-6 inline-flex items-center gap-1 text-sm font-medium text-accent-600 hover:underline"
	>
		Compare all plans <ArrowRight class="size-4" />
	</a>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-4xl">Made in Switzerland. Labs in Germany.</h2>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		Natron Tech AG in Bern builds and runs KubeLab. Each lab is a VM at Hetzner in Germany.
	</p>
	<ul class="mt-8 grid gap-5 md:grid-cols-3">
		{#each whereFacts as [Icon, t, d] (t)}
			<li class="flex gap-3">
				<Icon class="mt-0.5 size-5 text-accent-600" />
				<div>
					<p class="font-semibold">{t}</p>
					<p class="text-sm text-fg-2">{d}</p>
				</div>
			</li>
		{/each}
	</ul>
</section>

<section class="mx-auto max-w-prose px-4 py-16 md:px-8">
	<h2 class="text-3xl font-semibold md:text-4xl">Questions</h2>
	<div class="mt-8 divide-y divide-line border-y border-line">
		{#each faq as [q, a] (q)}
			<details class="group py-4">
				<summary class="flex cursor-pointer list-none items-center justify-between font-medium">
					{q}<span class="text-faint transition group-open:rotate-45" aria-hidden="true">+</span>
				</summary>
				<p class="mt-2 text-fg-2">{a}</p>
			</details>
		{/each}
	</div>
</section>

<section class="mx-auto max-w-page px-4 md:px-8">
	<div
		class="on-dark relative overflow-hidden rounded-2xl bg-term-bg px-6 py-16 text-center text-term-fg"
	>
		<div class="absolute inset-0 grid-dots opacity-60" aria-hidden="true"></div>
		<div class="relative">
			<h2 class="text-3xl font-semibold md:text-4xl">Your cluster is 20 seconds away</h2>
			<p class="mt-3 text-lg text-fg-2">
				Free account, {f.freeHours} lab hours a month, no credit card.
			</p>
			<div class="mt-8 flex flex-wrap justify-center gap-3">
				<a
					href="/signup"
					class="btn-primary btn-lg"
					data-event="cta_clicked"
					data-cta="final_start_free"
				>
					Start free
				</a>
				<a href="mailto:hello@kubelab.ch?subject=KubeLab%20workshop" class="btn-secondary btn-lg">
					Book a team workshop
				</a>
			</div>
		</div>
	</div>
</section>
