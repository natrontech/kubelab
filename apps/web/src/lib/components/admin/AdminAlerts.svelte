<!-- Red system checks: a banner on every admin page, and a notification while the tab is hidden.
	Overview and System list the red checks themselves, so the banner stays off there. -->
<script lang="ts">
	import { page } from '$app/state';
	import { OctagonX } from '@lucide/svelte';
	import type { Check } from '#lib/server/system.ts';
	import { notify } from '#lib/notify.ts';
	import NotifyToggle from '#lib/components/NotifyToggle.svelte';

	let red = $state<Check[]>([]);
	const listed = $derived(['/admin', '/admin/system'].includes(page.url.pathname));

	$effect(() => {
		// Names that were red at the last answer. Null before the first: what is red on
		// arrival shows in the banner, and only a check that turns red later notifies.
		let seen: Set<string> | null = null;
		async function poll() {
			try {
				const r = await fetch('/admin/system', { headers: { accept: 'application/json' } });
				if (!r.ok) return;
				const checks: Check[] = (await r.json()).checks;
				red = checks.filter((c) => c.level === 'bad');
			} catch {
				return; // offline or signed out: keep the last answer
			}
			for (const c of red)
				if (seen && !seen.has(c.name))
					notify(`System check red: ${c.name}`, c.value, `admin-${c.name}`);
			seen = new Set(red.map((c) => c.name));
		}
		poll();
		const t = setInterval(poll, 30_000);
		return () => clearInterval(t);
	});
</script>

<div role="status">
	{#if red.length && !listed}
		<div
			class="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-danger-200 bg-danger-50 px-4 py-2.5 text-sm text-danger-700"
		>
			<OctagonX class="size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0 flex-1">
				Red {red.length === 1 ? 'check' : 'checks'}: {red.map((c) => c.name).join(', ')}.
				<a href="/admin/system" class="font-medium underline underline-offset-4">Open System</a>
			</span>
			<div class="max-sm:basis-full max-sm:pl-7">
				<NotifyToggle
					label="Notify me when a check turns red"
					on="Notifications are on."
					class="font-medium underline underline-offset-4"
				/>
			</div>
		</div>
	{/if}
</div>
