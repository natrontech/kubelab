<script lang="ts">
	import { enhance } from '$app/forms';
	import { CalendarCheck, CircleCheck, KeyRound, Presentation, Send } from '@lucide/svelte';
	import Agenda from '#lib/components/landing/Agenda.svelte';
	import BoardMock from '#lib/components/landing/BoardMock.svelte';
	import Included from '#lib/components/landing/Included.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { money } from '#lib/money.ts';
	import { noAnswer } from '#lib/net.svelte.ts';
	import { ogImage } from '#lib/og.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { breadcrumbs, faqPage, org } from '#lib/seo.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { formats, places, sizes } from './options.ts';
	import PauseAnimations from '#lib/components/PauseAnimations.svelte';

	let { data, form } = $props();
	let busy = $state(false);
	let lost = $state('');
	// The proof of work loads on the first focus in the form, not on every page view.
	let armed = $state(false);
	const from = $derived(data.price && money(data.price.amount, data.price.currency));

	const faq: [string, string][] = (['need', 'topics', 'after'] as const).map((k) => [
		m[`workshops_faq_${k}`](),
		m[`workshops_faq_${k}_a`]()
	]);
	// The form posts the English values (options.ts); the page shows them in its language.
	const label: Record<string, string> = {
		[sizes[0]]: m.workshops_size_small(),
		[sizes[1]]: m.workshops_size_medium(),
		[sizes[2]]: m.workshops_size_large(),
		[formats[0]]: m.workshops_half(),
		[formats[1]]: m.workshops_one(),
		[formats[2]]: m.workshops_two(),
		[formats[3]]: m.workshops_unsure(),
		[places[0]]: m.workshops_remote(),
		[places[1]]: m.workshops_on_site()
	};
	const steps = [
		{ Icon: Send, text: m.workshops_step_1() },
		{ Icon: CalendarCheck, text: m.workshops_step_2() },
		{ Icon: KeyRound, text: m.workshops_step_3() }
	];
	const chip =
		'cursor-pointer rounded-md border border-line px-3 py-2 text-sm font-medium text-fg-2 has-checked:border-accent-600 has-checked:bg-accent-50 has-checked:text-accent-700 has-focus-visible:outline-2 has-focus-visible:outline-accent-600';
</script>

<Seo
	title={m.workshops_seo_title()}
	description={m.workshops_seo_description()}
	image={ogImage(getLocale() === 'de' ? 'de-workshops' : 'workshops')}
	imageAlt={m.workshops_ld_name()}
	ld={[
		{
			'@type': 'Service',
			name: m.workshops_ld_name(),
			serviceType: m.workshops_service_type(),
			provider: org(data.origin),
			areaServed: { '@type': 'Country', name: 'Switzerland' },
			...(data.price && {
				offers: {
					'@type': 'Offer',
					url: `${data.origin}${href('/workshops')}`,
					priceSpecification: {
						'@type': 'PriceSpecification',
						minPrice: data.price.amount,
						priceCurrency: data.price.currency,
						valueAddedTaxIncluded: false
					}
				}
			})
		},
		breadcrumbs(data.origin, [[m.nav_workshops(), href('/workshops')]]),
		faqPage(faq)
	]}
/>

<section
	class="mx-auto grid max-w-page grid-cols-1 items-center gap-12 px-4 pt-12 md:px-8 md:pt-20 lg:grid-cols-12"
>
	<div class="lg:col-span-6">
		<Presentation class="size-6 text-accent-600" aria-hidden="true" />
		<h1 class="mt-4 max-w-3xl text-4xl font-semibold text-balance md:text-5xl">
			{m.workshops_title()}
		</h1>
		<p class="mt-4 max-w-2xl text-lg text-fg-2">{m.workshops_intro()}</p>
		{#if from}<p class="mt-6 text-lg">
				<span class="font-semibold">{m.workshops_from({ price: from })}</span>
				<span class="text-muted">{m.workshops_from_note()}</span>
			</p>{/if}
		<a href="#request" class="mt-8 btn-primary btn-lg">{m.workshops_request()}</a>
		<div class="mt-4"><PauseAnimations class="text-fg-2 hover:text-fg" /></div>
	</div>
	<!-- What the trainer sees during the workshop. -->
	<div class="lg:col-span-6"><BoardMock /></div>
</section>

<section class="mx-auto max-w-page px-4 py-16 md:px-8" aria-labelledby="formats">
	<h2 id="formats" class="text-2xl font-semibold">{m.workshops_formats()}</h2>
	<div class="mt-6"><Agenda /></div>
</section>

<section class="mx-auto max-w-page px-4 md:px-8" aria-labelledby="included">
	<h2 id="included" class="text-2xl font-semibold">{m.workshops_gets()}</h2>
	<div class="mt-6"><Included hours={data.hours} /></div>
	<h2 class="mt-16 text-2xl font-semibold">{m.workshops_booking()}</h2>
	<!-- One line runs through the three steps on wide screens. -->
	<ol class="relative mt-8 grid gap-8 md:grid-cols-3 md:gap-5">
		<span
			class="absolute top-6 right-[16%] left-[16%] hidden border-t-2 border-dashed border-line-strong md:block"
			aria-hidden="true"
		></span>
		{#each steps as { Icon, text }, i (text)}
			<li class="relative flex gap-4 md:flex-col md:items-center md:text-center">
				<span
					class="grid size-12 shrink-0 place-items-center rounded-full bg-accent-600 text-white ring-8 ring-canvas"
				>
					<Icon class="size-5" aria-hidden="true" />
				</span>
				<div>
					<p class="text-sm font-semibold text-accent-600">{m.workshops_step({ n: i + 1 })}</p>
					<p class="mt-1 text-fg-2">{text}</p>
					{#if i === 2}<p
							class="mt-3 inline-block rounded-lg bg-subtle px-3 py-1.5 font-mono text-sm font-semibold tracking-widest"
							aria-hidden="true"
						>
							7QXF-M4KD
						</p>{/if}
				</div>
			</li>
		{/each}
	</ol>
</section>

<section
	id="request"
	class="mx-auto grid max-w-page scroll-mt-20 gap-10 px-4 py-16 md:px-8 md:py-24 lg:grid-cols-[1fr_24rem]"
>
	<div class="card p-6 md:p-8">
		<h2 class="text-2xl font-semibold">{m.workshops_request()}</h2>
		<div aria-live="polite">
			{#if form?.sent}
				<!-- The form and its focused button disappear: keep keyboard focus here. -->
				<p
					class="mt-6 flex gap-2.5 rounded-lg bg-success-50 px-4 py-3 text-success-600"
					tabindex="-1"
					{@attach (el) => el.focus()}
				>
					<CircleCheck class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
					{m.workshops_sent()}
				</p>
			{/if}
		</div>
		{#if !form?.sent}
			<form
				method="POST"
				class="mt-6 space-y-5"
				onfocusin={() => (armed = true)}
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
						<label class="label" for="name">{m.workshops_name()}</label>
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
						<label class="label" for="email">{m.workshops_email()}</label>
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
						{m.workshops_company()} <span class="text-muted">{m.workshops_optional()}</span>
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
				{#each [{ name: 'size', legend: m.workshops_size(), items: sizes }, { name: 'format', legend: m.workshops_format(), items: formats }, { name: 'place', legend: m.workshops_place(), items: places }] as g (g.name)}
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
									{label[v] ?? v}
								</label>
							{/each}
						</div>
					</fieldset>
				{/each}
				<div>
					<label class="label" for="dates">
						{m.workshops_dates()} <span class="text-muted">{m.workshops_optional()}</span>
					</label>
					<input
						class="field"
						id="dates"
						name="dates"
						maxlength="200"
						placeholder={m.workshops_dates_example()}
						value={form?.dates ?? ''}
					/>
				</div>
				<div>
					<label class="label" for="message">
						{m.workshops_topics()} <span class="text-muted">{m.workshops_optional()}</span>
					</label>
					<textarea
						class="field min-h-28"
						id="message"
						name="message"
						maxlength="4000"
						value={form?.message ?? ''}></textarea>
				</div>
				{#if armed}<Captcha enabled={data.captcha} />{/if}
				{#if data.captcha}<noscript>
						<p class="text-sm text-danger-600">{m.captcha_noscript()}</p>
					</noscript>{/if}
				{#if lost || form?.error}<p
						class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
						role="alert"
					>
						{lost || form?.error}
					</p>{/if}
				<p class="text-xs text-muted">
					{m.workshops_privacy()}
					<a class="underline" href="/legal/privacy">{m.newsletter_privacy_link()}</a>
				</p>
				<button class="btn-primary w-full sm:w-auto" disabled={busy}>
					{busy ? m.workshops_sending() : m.workshops_send()}
				</button>
			</form>
		{/if}
	</div>
	<!-- lg:pt-8 is the card's padding: both headings start on one line. -->
	<div class="lg:pt-8">
		<h2 class="text-2xl font-semibold">{m.landing_faq_title()}</h2>
		<dl class="mt-4 space-y-5">
			{#each faq as [q, a] (q)}
				<div>
					<dt class="font-medium">{q}</dt>
					<dd class="mt-1 text-sm text-fg-2">{a}</dd>
				</div>
			{/each}
		</dl>
		<p class="mt-6 text-sm text-fg-2">
			{m.workshops_mail()}
			<a class="text-accent-600 underline" href="mailto:hello@kubelab.ch"> hello@kubelab.ch </a>.
		</p>
	</div>
</section>
