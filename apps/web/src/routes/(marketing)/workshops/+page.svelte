<script lang="ts">
	import { enhance } from '$app/forms';
	import { CircleCheck, Presentation } from '@lucide/svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { money } from '#lib/money.ts';
	import { noAnswer } from '#lib/net.svelte.ts';
	import { ogImage } from '#lib/og.ts';
	import { breadcrumbs, faqPage, org } from '#lib/seo.ts';
	import { formats, places, sizes } from './options.ts';

	let { data, form } = $props();
	let busy = $state(false);
	let lost = $state('');
	const from = $derived(data.price && money(data.price.amount, data.price.currency));

	const lengths = [
		{
			name: 'Half day',
			time: 'About 4 hours',
			text: 'Linux basics, or a first look at Kubernetes: pods, deployments and services.'
		},
		{
			name: 'One day',
			time: 'About 7 hours',
			text: 'Kubernetes basics: deploy and scale, networking, storage, config and troubleshooting.'
		},
		{
			name: 'Two days',
			time: 'About 14 hours',
			text: 'Day one as above. Day two: security and RBAC, Helm, Kustomize, autoscaling and cluster troubleshooting.'
		}
	];
	const faq: [string, string][] = [
		[
			'What do participants need?',
			'A browser and a KubeLab account. Every participant gets their own VM with Kubernetes and a terminal in the browser. Nothing to install.'
		],
		[
			'Can we choose the topics?',
			'Yes. Tell us what your team works with. Workshops use the KubeLab courses: Linux basics, Containers, Kubernetes basics (CKAD) and Kubernetes advanced (CKA).'
		],
		[
			'What stays after the workshop?',
			'Accounts, progress and certificates stay. Participants can go on with the Free plan or any other plan.'
		]
	];
	const chip =
		'cursor-pointer rounded-md border border-line px-3 py-2 text-sm font-medium text-fg-2 has-checked:border-accent-600 has-checked:bg-accent-50 has-checked:text-accent-700 has-focus-visible:outline-2 has-focus-visible:outline-accent-600';
</script>

<Seo
	title="Kubernetes workshops for teams · KubeLab"
	description="Half-day, one-day and two-day Kubernetes and Linux workshops with a trainer, remote or on site in Switzerland. Every participant works in a cluster of their own."
	image={ogImage('workshops')}
	ld={[
		{
			'@type': 'Service',
			name: 'KubeLab workshops',
			serviceType: 'Kubernetes training',
			provider: org(data.origin),
			areaServed: { '@type': 'Country', name: 'Switzerland' },
			...(data.price && {
				offers: {
					'@type': 'Offer',
					url: `${data.origin}/workshops`,
					priceSpecification: {
						'@type': 'PriceSpecification',
						minPrice: data.price.amount,
						priceCurrency: data.price.currency,
						valueAddedTaxIncluded: false
					}
				}
			})
		},
		breadcrumbs(data.origin, [['Workshops', '/workshops']]),
		faqPage(faq)
	]}
/>

<section class="mx-auto max-w-page px-4 pt-12 md:px-8 md:pt-20">
	<Presentation class="size-6 text-accent-600" aria-hidden="true" />
	<h1 class="mt-4 max-w-3xl text-4xl font-semibold text-balance md:text-5xl">
		Kubernetes workshops on real clusters
	</h1>
	<p class="mt-4 max-w-2xl text-lg text-fg-2">
		A trainer runs the session, remote or on site in Switzerland. Every participant works in a
		cluster of their own. The trainer sees who is stuck and answers help requests live.
	</p>
	{#if from}<p class="mt-6 text-lg">
			<span class="font-semibold">From {from}</span>
			<span class="text-muted">per workshop, excl. VAT, up to 12 people</span>
		</p>{/if}
	<a href="#request" class="mt-8 btn-primary btn-lg">Request a workshop</a>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8" aria-labelledby="formats">
	<h2 id="formats" class="text-2xl font-semibold">Formats</h2>
	<div class="mt-6 grid gap-5 md:grid-cols-3">
		{#each lengths as p (p.name)}
			<div class="card p-6">
				<h3 class="font-semibold">{p.name}</h3>
				<p class="text-sm text-muted">{p.time}</p>
				<p class="mt-3 text-fg-2">{p.text}</p>
			</div>
		{/each}
	</div>
</section>

<section class="mx-auto max-w-page px-4 md:px-8" aria-labelledby="included">
	<h2 id="included" class="text-2xl font-semibold">What your team gets</h2>
	<ul class="mt-6 grid gap-3 text-fg-2 md:grid-cols-2">
		{#each [`A trainer from Natron Tech, remote or on site`, `A VM with Kubernetes and root for every participant`, `A live progress board and a help queue for the trainer`, `The Workshop plan for every participant: ${data.hours} lab hours, every course and certificates`, `Accounts, progress and certificates that stay after the workshop`, `Exercises with automatic checks, so nobody waits for a review`] as item (item)}
			<li class="flex gap-2.5">
				<CircleCheck class="mt-0.5 size-5 shrink-0 text-accent-600" aria-hidden="true" />{item}
			</li>
		{/each}
	</ul>
	<h2 class="mt-16 text-2xl font-semibold">How booking works</h2>
	<ol class="mt-6 grid gap-5 md:grid-cols-3">
		{#each ['Send the form below. You get a confirmation by email.', 'We reply with dates and an offer.', 'On the day, your team joins with a code.'] as step, i (step)}
			<li class="card p-6">
				<span class="text-sm font-semibold text-accent-600">Step {i + 1}</span>
				<p class="mt-2 text-fg-2">{step}</p>
			</li>
		{/each}
	</ol>
</section>

<section
	id="request"
	class="mx-auto grid max-w-page scroll-mt-20 gap-10 px-4 py-16 md:px-8 md:py-24 lg:grid-cols-[1fr_24rem]"
>
	<div class="card p-6 md:p-8">
		<h2 class="text-2xl font-semibold">Request a workshop</h2>
		<div aria-live="polite">
			{#if form?.sent}
				<!-- The form and its focused button disappear: keep keyboard focus here. -->
				<p
					class="mt-6 flex gap-2.5 rounded-lg bg-success-50 px-4 py-3 text-success-600"
					tabindex="-1"
					{@attach (el) => el.focus()}
				>
					<CircleCheck class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
					Thanks. We reply by email with dates and an offer.
				</p>
			{/if}
		</div>
		{#if !form?.sent}
			<form
				method="POST"
				class="mt-6 space-y-5"
				use:enhance={({ controller }) => {
					busy = true;
					lost = '';
					const t = setTimeout(() => {
						controller.abort();
						busy = false;
						lost = noAnswer();
					}, 20_000);
					return async ({ result, update }) => {
						clearTimeout(t);
						busy = false;
						if (result.type === 'error' && !(result.status && result.status >= 400))
							return void (lost = noAnswer());
						await update({ reset: false });
					};
				}}
			>
				<div class="grid gap-5 sm:grid-cols-2">
					<div>
						<label class="label" for="name">Name</label>
						<input
							class="field"
							id="name"
							name="name"
							autocomplete="name"
							maxlength="100"
							required
							value={form?.name ?? ''}
						/>
					</div>
					<div>
						<label class="label" for="email">Work email</label>
						<input
							class="field"
							id="email"
							name="email"
							type="email"
							autocomplete="email"
							required
							value={form?.email ?? ''}
						/>
					</div>
				</div>
				<div>
					<label class="label" for="company">
						Company <span class="text-muted">(optional)</span>
					</label>
					<input
						class="field"
						id="company"
						name="company"
						autocomplete="organization"
						maxlength="150"
						value={form?.company ?? ''}
					/>
				</div>
				{#each [{ name: 'size', legend: 'Team size', items: sizes }, { name: 'format', legend: 'Format', items: formats }, { name: 'place', legend: 'Place', items: places }] as g (g.name)}
					<fieldset>
						<legend class="label">{g.legend}</legend>
						<div class="flex flex-wrap gap-2">
							{#each g.items as v, i (v)}
								<label class={chip}>
									<input
										type="radio"
										class="sr-only"
										name={g.name}
										value={v}
										required={i === 0}
										checked={form?.[g.name as 'size'] === v}
									/>
									{v}
								</label>
							{/each}
						</div>
					</fieldset>
				{/each}
				<div>
					<label class="label" for="dates">
						Preferred dates <span class="text-muted">(optional)</span>
					</label>
					<input
						class="field"
						id="dates"
						name="dates"
						maxlength="200"
						placeholder="For example: a Tuesday in March"
						value={form?.dates ?? ''}
					/>
				</div>
				<div>
					<label class="label" for="message">
						What should your team learn? <span class="text-muted">(optional)</span>
					</label>
					<textarea
						class="field min-h-28"
						id="message"
						name="message"
						maxlength="4000"
						value={form?.message ?? ''}></textarea>
				</div>
				<!-- A refused request used up the solution: start a fresh one. -->
				{#key form}<Captcha enabled={data.captcha} />{/key}
				{#if lost || form?.error}<p
						class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
						role="alert"
					>
						{lost || form?.error}
					</p>{/if}
				<p class="text-xs text-muted">
					We use your details only to answer this request. See the
					<a class="underline" href="/legal/privacy">privacy policy</a>.
				</p>
				<button class="btn-primary w-full sm:w-auto" disabled={busy}>
					{busy ? 'Sending' : 'Send request'}
				</button>
			</form>
		{/if}
	</div>
	<div>
		<h2 class="text-lg font-semibold">Questions</h2>
		<dl class="mt-4 space-y-5">
			{#each faq as [q, a] (q)}
				<div>
					<dt class="font-medium">{q}</dt>
					<dd class="mt-1 text-sm text-fg-2">{a}</dd>
				</div>
			{/each}
		</dl>
		<p class="mt-6 text-sm text-fg-2">
			Prefer email? Write to <a class="text-accent-600 underline" href="mailto:hello@kubelab.ch">
				hello@kubelab.ch
			</a>.
		</p>
	</div>
</section>
