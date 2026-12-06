<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import Captcha from '#lib/components/Captcha.svelte';
	import SocialButtons from '#lib/components/SocialButtons.svelte';
	import { noAnswer } from '#lib/net.svelte.ts';
	import { invite } from '#lib/plans.ts';
	import { page } from '$app/state';
	import { safeNext } from '#lib/next.ts';

	let { data, form } = $props();
	// Same target as the form action: a plan from /pricing, else ?next (a workshop invite).
	const plan = $derived(page.url.searchParams.get('plan') ?? '');
	const next = $derived(
		/^(pro-(month|year)|pass|team)$/.test(plan)
			? `/pricing?checkout=${plan}`
			: safeNext(page.url.searchParams.get('next'))
	);
	let busy = $state(false);
	let lost = $state('');
</script>

<svelte:head><title>Create your account · KubeLab</title></svelte:head>

<AuthShell title="Create your account" subtitle="2 free lab hours to try. No credit card.">
	{#if data.invited}
		<p class="mb-6 rounded-md border border-accent-200 bg-accent-50 p-3 text-sm text-accent-700">
			A friend invited you. You both get {invite.hours} extra lab hours when you finish your first exercise.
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
			<label class="label" for="name">Name</label>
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
			<label class="label" for="email">Work or personal email</label>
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
			<label class="label" for="password">Password</label>
			<input
				class="field"
				id="password"
				name="password"
				type="password"
				autocomplete="new-password"
				minlength="10"
				required
				aria-describedby="pw-help"
			/>
			<p id="pw-help" class="mt-1.5 text-xs text-muted">10 characters or more.</p>
		</div>
		<label class="flex items-start gap-2.5 text-sm text-muted">
			<input
				type="checkbox"
				name="terms"
				required
				class="mt-0.5 size-4 rounded border-line accent-accent-600"
			/>
			<span>
				I accept the <a class="text-fg underline" href="/legal/terms">terms</a> and the
				<a class="text-fg underline" href="/legal/privacy">privacy policy</a>.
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
			{busy ? 'Creating your account' : 'Create account'}
		</button>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		Already have an account? <a
			class="font-medium text-fg underline"
			href="/login?next={encodeURIComponent(next)}"
		>
			Sign in
		</a>
	</p>
</AuthShell>
