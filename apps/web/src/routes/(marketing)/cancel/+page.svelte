<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { planName } from '#lib/contract.ts';
	import { noAnswer } from '#lib/net.svelte.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';

	// The cancel button's confirmation page (§312k BGB): only what the law asks for, no offers.
	let { data, form } = $props();
	let busy = $state(false);
	let lost = $state('');
	const locale = getLocale() === 'de' ? 'de' : 'en';
	const fmt = (d: Date, time = false) =>
		d.toLocaleString(locale === 'de' ? 'de-CH' : 'en-CH', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			...(time && { hour: '2-digit', minute: '2-digit' }),
			timeZone: 'Europe/Zurich'
		});
	const today = new Date().toISOString().slice(0, 10);
	const radio = 'mt-1 size-4 shrink-0 accent-accent-600';
</script>

<Seo title="{m.cancel_title()} · KubeLab" description={m.cancel_description()} />

<section class="mx-auto max-w-prose px-4 py-16 md:px-8">
	{#if form?.receipt}
		<div aria-live="polite">
			<h1 class="text-3xl font-semibold">{m.cancel_done_title()}</h1>
			<p class="mt-3 text-fg-2">
				{m.cancel_done_at({ at: fmt(form.receipt.at, true) })}
				{form.mailed
					? m.cancel_done_mail({ email: form.email })
					: m.cancel_done_mail_later({ email: form.email })}
			</p>
			<dl
				class="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-line p-5 text-sm"
			>
				{#each form.receipt.lines as [k, v] (k)}
					<dt class="text-muted">{k}</dt>
					<dd class="break-words whitespace-pre-line">{v}</dd>
				{/each}
			</dl>
			<p class="mt-4">{form.receipt.outcome}</p>
			<p class="mt-4 text-sm text-muted">{m.cancel_sent_with({ url: `${data.origin}/cancel` })}</p>
			<button class="mt-6 btn-ghost print:hidden" onclick={() => print()}>
				{m.cancel_print()}
			</button>
		</div>
	{:else}
		<h1 class="text-3xl font-semibold">{m.cancel_title()}</h1>
		<p class="mt-3 text-fg-2">
			{data.me ? m.cancel_signed_in({ email: data.me.email }) : m.cancel_intro()}
		</p>
		<form
			method="POST"
			class="mt-8 space-y-6"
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
					<label class="label" for="name">{m.cancel_name()}</label>
					<input
						class="field"
						id="name"
						name="name"
						autocomplete="name"
						maxlength="100"
						required
						value={form?.name ?? data.me?.name ?? ''}
					/>
				</div>
				{#if !data.me}
					<div>
						<label class="label" for="email">{m.cancel_email()}</label>
						<input
							class="field"
							id="email"
							name="email"
							type="email"
							autocomplete="email"
							maxlength="254"
							required
							value={form?.email ?? ''}
						/>
					</div>
				{/if}
			</div>

			{#if data.contracts.length}
				<fieldset>
					<legend class="label">{m.cancel_contract()}</legend>
					<div class="space-y-2">
						{#each data.contracts as c, i (c.id)}
							<label class="flex items-start gap-2 text-sm">
								<input
									type="radio"
									class={radio}
									name="contract"
									value={c.id}
									required={i === 0}
									checked={form?.contract ? form.contract === c.id : i === 0}
								/>
								{m.cancel_contract_until({ contract: planName(c.kind, locale), date: fmt(c.end) })}
							</label>
						{/each}
						<label class="flex items-start gap-2 text-sm">
							<input
								type="radio"
								class={radio}
								name="contract"
								value="other"
								checked={!!form && !form.contract}
							/>
							{m.cancel_contract_other()}
						</label>
					</div>
				</fieldset>
			{/if}
			<div class={data.contracts.length ? 'if-other' : ''}>
				<label class="label" for="other">{m.cancel_other()}</label>
				<input
					class="field"
					id="other"
					name="other"
					maxlength="500"
					aria-describedby="other-hint"
					required={!data.contracts.length}
					value={form?.other ?? ''}
				/>
				<p id="other-hint" class="mt-1 text-xs text-muted">{m.cancel_other_hint()}</p>
			</div>

			<fieldset>
				<legend class="label">{m.cancel_type()}</legend>
				<div class="space-y-2">
					{#each [['ordinary', m.cancel_ordinary()], ['extraordinary', m.cancel_extraordinary()]] as [v, l] (v)}
						<label class="flex items-start gap-2 text-sm">
							<input
								type="radio"
								class={radio}
								name="type"
								value={v}
								checked={(form?.type ?? 'ordinary') === v}
							/>
							{l}
						</label>
					{/each}
				</div>
			</fieldset>
			<div class="if-extra">
				<label class="label" for="reason">{m.cancel_reason()}</label>
				<textarea
					class="field min-h-24"
					id="reason"
					name="reason"
					maxlength="2000"
					value={form?.reason ?? ''}></textarea>
			</div>

			<fieldset>
				<legend class="label">{m.cancel_when()}</legend>
				<div class="space-y-2">
					<label class="flex items-start gap-2 text-sm">
						<input
							type="radio"
							class={radio}
							name="when"
							value="asap"
							checked={form?.when !== 'date'}
						/>
						{m.cancel_asap()}
					</label>
					<div class="flex flex-wrap items-center gap-3">
						<label class="flex items-start gap-2 text-sm">
							<input
								type="radio"
								class={radio}
								name="when"
								value="date"
								checked={form?.when === 'date'}
							/>
							{m.cancel_on()}
						</label>
						<input
							class="if-date field w-auto"
							type="date"
							name="date"
							aria-label={m.cancel_date()}
							min={today}
							value={form?.date ?? ''}
						/>
					</div>
				</div>
			</fieldset>

			<Captcha enabled={data.captcha} />
			{#if lost || form?.error}<p
					class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
					role="alert"
				>
					{lost || form?.error}
				</p>{/if}
			<button class="btn-danger" disabled={busy} aria-busy={busy}>
				{busy ? m.cancel_sending() : m.cancel_submit()}
			</button>
		</form>
	{/if}
</section>

<style>
	/* A field shows once its choice is checked. CSS, so the page works before hydration too. */
	form:not(:has([name='contract'][value='other']:checked)) .if-other,
	form:not(:has([name='type'][value='extraordinary']:checked)) .if-extra,
	form:not(:has([name='when'][value='date']:checked)) .if-date {
		display: none;
	}
</style>
