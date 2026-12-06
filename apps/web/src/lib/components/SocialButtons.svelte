<script lang="ts">
	import { authClient } from '#lib/auth-client.ts';
	import { mark } from '#lib/goals.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	let { providers, next = '/app' }: { providers: string[]; next?: string } = $props();
	const names: Record<string, string> = { github: 'GitHub', google: 'Google' };
</script>

{#if providers.length}
	<div class="grid gap-2">
		{#each providers as p (p)}
			<button
				type="button"
				class="btn-secondary w-full"
				onclick={() =>
					authClient.signIn.social({
						provider: p as 'github' | 'google',
						callbackURL: next,
						newUserCallbackURL: mark(next, 'welcome', 'social'),
						errorCallbackURL: href('/login'),
						// A new account keeps the page language for its mails (auth.ts).
						additionalData: { locale: getLocale() }
					})}
			>
				{m.auth_continue_with({ provider: names[p] ?? p })}
			</button>
		{/each}
	</div>
	<div class="my-6 flex items-center gap-3 text-xs text-muted">
		<span class="h-px flex-1 bg-line"></span>{m.auth_or()}<span class="h-px flex-1 bg-line"></span>
	</div>
{/if}
