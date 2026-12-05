<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { noAnswer } from '#lib/net.svelte.ts';

	// Double opt-in sign-up. Posts to /newsletter, which also answers without JavaScript.
	// The proof of work loads on the first focus, not on every page view.
	let { id, captcha }: { id: string; captcha: boolean } = $props();
	let sent = $state(false);
	let busy = $state(false);
	let error = $state('');
	let armed = $state(false);
</script>

<div aria-live="polite">
	{#if sent}<p class="text-sm text-fg-2" tabindex="-1" {@attach (el) => el.focus()}>
			Check your inbox and confirm with the link. Nothing arrives until you do.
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
			return async ({ result }) => {
				clearTimeout(t);
				busy = false;
				if (result.type === 'success') sent = true;
				else if (result.type === 'failure') error = String(result.data?.error ?? noAnswer());
				else error = noAnswer();
			};
		}}
	>
		<label for="{id}-email" class="sr-only">Email for the newsletter</label>
		<div class="flex gap-2">
			<input
				id="{id}-email"
				name="email"
				type="email"
				autocomplete="email"
				required
				placeholder="you@example.com"
				class="field min-w-0"
			/>
			<button class="btn-primary shrink-0" disabled={busy}>
				{busy ? 'Subscribing' : 'Subscribe'}
			</button>
		</div>
		{#if armed}<div class="mt-2"><Captcha enabled={captcha} /></div>{/if}
		{#if error}<p class="mt-2 text-sm text-danger-600" role="alert">{error}</p>{/if}
		<p class="mt-2 text-xs text-muted">
			We keep your address, when you asked and when you confirmed. Unsubscribe any time. See the
			<a class="underline" href="/legal/privacy">privacy policy</a>.
		</p>
	</form>
{/if}
