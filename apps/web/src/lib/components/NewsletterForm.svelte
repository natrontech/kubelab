<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { href } from '#lib/i18n.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';

	// Double opt-in sign-up. Posts to /newsletter, which also answers without JavaScript
	// when the captcha is off.
	// The proof of work loads on the first focus, not on every page view.
	let { id, captcha }: { id: string; captcha: boolean } = $props();
	let sent = $state(false);
	let busy = $state(false);
	let error = $state('');
	let armed = $state(false);
</script>

<div aria-live="polite">
	{#if sent}<p class="text-sm text-fg-2" tabindex="-1" {@attach (el) => el.focus()}>
			{m.newsletter_sent()}
		</p>{/if}
</div>
{#if !sent}
	<form
		method="POST"
		action="/newsletter"
		onfocusin={() => (armed = true)}
		use:enhance={({ controller }) => {
			busy = true;
			error = '';
			const t = setTimeout(() => {
				controller.abort();
				busy = false;
				error = noAnswer();
			}, 20_000);
			// Messages in the page's language; the server's text is English.
			const noAnswer = () => (navigator.onLine ? m.newsletter_no_answer() : m.newsletter_offline());
			return async ({ result }) => {
				clearTimeout(t);
				busy = false;
				if (result.type === 'success') sent = true;
				else if (result.type === 'failure') {
					const d = result.data ?? {};
					error =
						d.code === 'email'
							? m.newsletter_err_email()
							: d.code === 'captcha'
								? m.newsletter_err_captcha()
								: d.code === 'busy'
									? m.newsletter_err_busy()
									: noAnswer();
				} else error = noAnswer();
			};
		}}
	>
		<!-- The form posts to the English /newsletter: this names the language for the mail. -->
		<input type="hidden" name="locale" value={getLocale()} />
		<label for="{id}-email" class="sr-only">{m.newsletter_label()}</label>
		<div class="flex gap-2">
			<input
				id="{id}-email"
				name="email"
				type="email"
				autocomplete="email"
				required
				placeholder={m.newsletter_placeholder()}
				class="field min-w-0"
			/>
			<button class="btn-primary shrink-0" disabled={busy}>
				{busy ? m.newsletter_subscribing() : m.newsletter_subscribe()}
			</button>
		</div>
		{#if armed}<div class="mt-2"><Captcha enabled={captcha} /></div>{/if}
		{#if captcha}<noscript>
				<p class="mt-2 text-sm text-danger-600">{m.captcha_noscript()}</p>
			</noscript>{/if}
		{#if error}<p class="mt-2 text-sm text-danger-600" role="alert">{error}</p>{/if}
		<p class="mt-2 text-xs text-muted">
			{m.newsletter_privacy()}
			<a class="underline" href={href('/legal/privacy')}>{m.newsletter_privacy_link()}</a>
		</p>
	</form>
{/if}
