<script lang="ts">
	import PasswordInput from '#lib/components/PasswordInput.svelte';
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import SocialButtons from '#lib/components/SocialButtons.svelte';
	import { noAnswer } from '#lib/net.svelte.ts';
	import { invite, plans } from '#lib/plans.ts';
	import { page } from '$app/state';
	import { safeNext } from '#lib/next.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { data, form } = $props();
	// Same target as the form action: a plan from /pricing, else ?next (a workshop invite).
	const plan = $derived(page.url.searchParams.get('plan') ?? '');
	const next = $derived(
		/^(pro-(month|year)|pass|team)$/.test(plan)
			? `/app/checkout?plan=${plan.replace('-', '&interval=')}`
			: safeNext(page.url.searchParams.get('next'))
	);
	let busy = $state(false);
	let lost = $state('');
</script>

<svelte:head><title>{m.signup_page_title()}</title></svelte:head>

<AuthShell title={m.signup_title()} subtitle={m.signup_subtitle({ hours: plans.free.hours })}>
	{#if data.invited}
		<p class="mb-6 rounded-md border border-accent-200 bg-accent-50 p-3 text-sm text-accent-700">
			{m.signup_invited({ hours: invite.hours })}
		</p>
	{/if}
	<SocialButtons providers={data.providers} {next} />
	<!-- Plausible ignores clicks inside forms. It counts the submit of a tagged form. -->
	<form
		method="POST"
		class="plausible-event-name=Sign+up plausible-event-method=email space-y-4"
		use:enhance={({ controller }) => {
			busy = true;
			lost = '';
			// enhance has no timeout and drops aborted requests silently: end both ourselves
			const t = setTimeout(() => {
				controller.abort();
				busy = false;
				lost = noAnswer();
			}, 20_000);
			return async ({ result, update }) => {
				clearTimeout(t);
				busy = false;
				// a thrown fetch would render the 500 page; say what happened instead
				if (result.type === 'error' && !(result.status && result.status >= 400))
					return void (lost = noAnswer());
				await update();
			};
		}}
	>
		<div>
			<label class="label" for="name">{m.signup_name()}</label>
			<input
				class="field"
				id="name"
				name="name"
				autocomplete="name"
				required
				value={form?.name ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="email">{m.signup_email()}</label>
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
		<div>
			<label class="label" for="password">{m.auth_password()}</label>
			<PasswordInput
				id="password"
				name="password"
				autocomplete="new-password"
				minlength={10}
				required
				aria-describedby="pw-help"
			/>
			<p id="pw-help" class="mt-1.5 text-xs text-muted">{m.signup_password_help()}</p>
		</div>
		<label class="flex items-start gap-2.5 text-sm text-muted">
			<input
				type="checkbox"
				name="terms"
				required
				class="mt-0.5 size-4 rounded border-line accent-accent-600"
			/>
			<span>
				{m.signup_accept()}
				<a class="text-fg underline" href={href('/legal/terms')}>{m.signup_terms()}</a>
				{m.signup_and()}
				<a class="text-fg underline" href={href('/legal/privacy')}>{m.signup_privacy()}</a>.
			</span>
		</label>
		<Captcha enabled={data.captcha} />
		{#if lost || form?.error}<p
				class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
				role="alert"
			>
				{lost || form?.error}
			</p>{/if}
		<button class="btn-primary w-full" disabled={busy}>
			{busy ? m.signup_busy() : m.signup_submit()}
		</button>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		{m.signup_have_account()}
		<a class="font-medium text-fg underline" href={href(`/login?next=${encodeURIComponent(next)}`)}>
			{m.auth_sign_in()}
		</a>
	</p>
</AuthShell>
