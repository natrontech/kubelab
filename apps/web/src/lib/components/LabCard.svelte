<script lang="ts">
	// The dashboard's lab: what it is doing and what it costs, from the boot to the saved stop.
	import { CircleCheck, Loader, Square, TriangleAlert } from '@lucide/svelte';
	import { invalidateAll } from '$app/navigation';
	import Flask from '#lib/components/Flask.svelte';
	import { fmtMin, type Env } from '#lib/env.svelte.ts';
	import { stopNotice } from '#lib/lab-notices.ts';

	let {
		env,
		exercise,
		left
	}: {
		env: Env;
		exercise: { id: string | null; title: string | null } | null;
		/** Lab time left on the plan. */
		left: string;
	} = $props();

	const on = $derived(env.state !== 'none');
	// A lab that ends while the page is open says how, until the learner leaves.
	let ended = $state(false);
	let was: boolean | undefined;
	$effect(() => {
		if (was !== undefined && was !== on) {
			ended = !on;
			// The Continue card names the running lab's exercise.
			invalidateAll();
		}
		was = on;
	});

	const lab = $derived(env.status?.env);
	// A canceled boot saved nothing and used no lab time.
	let ran = $state(false);
	$effect(() => {
		if (lab) ran = !!lab.readyAt;
	});
	const notice = $derived(
		stopNotice(env.status, env.minutesLeft) ??
			(ran
				? {
						title: 'Lab stopped',
						body: env.status?.saved ? 'Your work is saved.' : 'This lab was not saved.'
					}
				: { title: 'Lab start canceled', body: 'It used no lab time.' })
	);
	const idleMin = $derived(Math.max(1, Math.ceil(env.idleLeft / 60)));
	const view = $derived.by(() => {
		switch (env.state) {
			case 'none':
				return { title: notice.title, text: `${notice.body} ${left} of lab time left.` };
			case 'ready':
				return {
					title: 'Your lab is running',
					text: `${exercise?.title ? `With ${exercise.title}. ` : ''}It has used ${fmtMin(env.minutesRun)} of your lab time, ${left} left. ${
						idleMin <= env.sessionLeft
							? `Without activity it stops in ${fmtMin(idleMin)}.`
							: `The session ends in ${fmtMin(env.sessionLeft)}.`
					}`
				};
			case 'stopping':
				return {
					title: env.saves ? 'Saving your lab' : 'Stopping your lab',
					seconds: env.stopSeconds,
					text: !lab?.readyAt
						? 'It used no lab time.'
						: `Lab time stopped counting.${env.saves ? ' We save your cluster and files.' : ''}`
				};
			default:
				return {
					title: 'Booting your lab',
					seconds: env.bootSeconds,
					text: `${
						lab?.queue
							? `Every lab VM is busy. You are number ${lab.queue} in line.`
							: env.state === 'requested'
								? 'Claiming a VM.'
								: 'Starting Kubernetes.'
					} Lab time does not count yet.`
				};
		}
	});

	// Stop goes away with the click: focus moves to the title, which says what happens now.
	let title = $state<HTMLElement>();
	async function stop() {
		await env.stop();
		if (env.state === 'stopping') title?.focus();
	}
</script>

{#if on || ended}
	<section class="mt-6 flex flex-wrap items-center gap-4 card p-5" aria-labelledby="lab-title">
		<span class="grid w-5 flex-none place-items-center" aria-hidden="true">
			{#if env.state === 'ready'}<span class="size-2.5 rounded-full bg-success-600"></span>
			{:else if env.state === 'stopping'}<Loader class="size-5 animate-spin text-accent-600" />
			{:else if on}<Flask
					loading
					liquid
					level={env.state === 'requested' ? 0.25 : 0.47}
					class="-mx-1.5 size-8 max-w-none"
				/>
			{:else if env.status?.lastError}<TriangleAlert class="size-5 text-warning-700" />
			{:else}<CircleCheck class="size-5 text-success-600" />{/if}
		</span>
		<!-- A 14rem basis, here and in the passkey prompt: on a phone the buttons wrap below the
		     text. With flex-1 (basis 0) the text shrank to one word per line instead. -->
		<div class="min-w-0 grow basis-56">
			<h2 id="lab-title" class="font-semibold outline-none" tabindex="-1" bind:this={title}>
				{view.title}
				{#if view.seconds !== undefined}<span class="font-normal text-muted tabular-nums">
						{view.seconds} s
					</span>{/if}
			</h2>
			<p class="mt-1 text-sm text-fg-2">{view.text}</p>
		</div>
		{#if on && env.state !== 'stopping'}
			<div class="flex gap-2">
				{#if exercise?.id}<a class="btn-primary btn-sm" href="/app/learn/{exercise.id}">
						Open lab
					</a>{/if}
				<button class="btn-ghost btn-sm" onclick={stop} disabled={env.busy} aria-busy={env.busy}>
					{#if env.busy}<Loader class="size-3.5 animate-spin" aria-hidden="true" /> Stopping
					{:else if env.state === 'ready'}<Square class="size-3.5" aria-hidden="true" />
						{env.saves ? 'Stop and save' : 'Stop lab'}
					{:else}Cancel{/if}
				</button>
			</div>
		{/if}
	</section>
{/if}
