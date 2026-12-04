<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';
	import { formatCode } from '#lib/workshop.ts';

	let { code = '', error = '' }: { code?: string; error?: string } = $props();
	let value = $derived(code);
</script>

<form method="GET" action="/join" class="space-y-4">
	<div>
		<label class="label" for="code">Workshop code</label>
		<input
			id="code"
			name="code"
			class="field text-center font-mono text-2xl tracking-widest uppercase"
			placeholder="ABCD-EFGH"
			autocomplete="off"
			autocapitalize="characters"
			spellcheck="false"
			maxlength="12"
			required
			{value}
			oninput={(e) => (value = e.currentTarget.value = formatCode(e.currentTarget.value))}
			aria-invalid={error ? true : undefined}
			aria-describedby={error ? 'code-error' : undefined}
		/>
		{#if error}
			<p id="code-error" class="mt-1.5 flex gap-1.5 text-sm text-danger-600" role="alert">
				<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				{error}
			</p>
		{/if}
	</div>
	<button class="btn-primary w-full">Continue</button>
</form>
