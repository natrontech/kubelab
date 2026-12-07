<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { BookOpen, CalendarClock, CircleAlert, CircleCheck, Loader, User } from '@lucide/svelte';
	import { span, time } from '#lib/workshop.ts';
	import CodeForm from '../CodeForm.svelte';

	let { data, form } = $props();
	const w = $derived(data.workshop);
	const next = $derived(encodeURIComponent(`/join/${data.code}`));

	let busy = $state(false);
	let now = $state(Date.now());
	let waiting = $state(false);
	const started = $derived(w ? w.startsAt <= now : false);

	// The waiting room moves to the player when the workshop starts. Joining reloads the
	// data on this same page, so this runs on every change, not once on mount.
	$effect(() => {
		if (data.state === 'member' && !started) waiting = true;
	});
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 5000);
		return () => clearInterval(t);
	});
	$effect(() => {
		if (waiting && started && w?.first) goto(`/app/learn/${w.first}`);
	});
</script>

<!-- Trainers paste this link into chat: the preview names the workshop. The layout keeps it noindex. -->
<Seo
	title="{w ? w.title : 'Join a workshop'} · KubeLab"
	description="Hands-on Kubernetes and Linux labs in the browser. Every participant gets a cluster of their own."
/>

<div class="card p-6">
	{#if !w}
		<h1 class="text-2xl font-semibold">Join a workshop</h1>
		<p
			class="mt-4 mb-6 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
			role="alert"
		>
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			No workshop with this code. Check it with your trainer.
		</p>
		<CodeForm code={data.code} />
	{:else}
		<p class="font-mono text-sm tracking-wider text-muted">{data.code}</p>
		<h1 class="mt-1 text-2xl font-semibold break-words">{w.title}</h1>
		<dl class="mt-4 space-y-2 text-sm text-fg-2">
			{#if w.trainer}
				<div class="flex items-center gap-2">
					<dt class="sr-only">Trainer</dt>
					<dd class="flex items-center gap-2">
						<User class="size-4 text-faint" aria-hidden="true" />{w.trainer}
					</dd>
				</div>
			{/if}
			<div class="flex items-center gap-2">
				<dt class="sr-only">When</dt>
				<dd class="flex items-center gap-2">
					<CalendarClock class="size-4 text-faint" aria-hidden="true" />{span(w.startsAt, w.endsAt)}
				</dd>
			</div>
			{#if w.course}
				<div class="flex items-center gap-2">
					<dt class="sr-only">Course</dt>
					<dd class="flex items-center gap-2">
						<BookOpen class="size-4 text-faint" aria-hidden="true" />{w.course}
					</dd>
				</div>
			{/if}
		</dl>

		<div class="mt-6">
			{#if form?.error}
				<p
					class="mb-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
					role="alert"
				>
					<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{form.error}
				</p>
			{/if}

			{#if data.state === 'trainer' && w.console}
				<p class="text-sm text-fg-2" role="status">
					You run this workshop. Participants join on this page with the code.
				</p>
				<a class="mt-4 btn-primary w-full" href={w.console}>Open the console</a>
			{:else if data.state === 'ended'}
				<p class="rounded-md border border-line bg-subtle p-3 text-sm text-fg-2" role="status">
					{data.member
						? 'This workshop has ended. Your progress stays in your account.'
						: data.me
							? 'This workshop has ended.'
							: 'This workshop has ended. Log in to see your progress.'}
				</p>
				<a class="mt-4 btn-secondary w-full" href={data.me ? '/app' : '/login?next=%2Fapp'}>
					{data.me ? 'Go to your dashboard' : 'Log in'}
				</a>
			{:else if data.state === 'full'}
				<p
					class="flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
					role="alert"
				>
					<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					This workshop is full ({w.taken} of {w.seats}). Tell your trainer.
				</p>
			{:else if data.state === 'member'}
				<p class="flex gap-2 text-sm font-medium text-success-600" role="status">
					<CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{started
						? 'You are in. The workshop is running.'
						: `You are in. The workshop starts at ${time(w.startsAt)}.`}
				</p>
				{#if started && w.first}
					<a class="mt-4 btn-primary w-full" href="/app/learn/{w.first}">
						{w.resume ? 'Continue' : 'Open the first exercise'}
					</a>
				{:else if !started}
					<p class="mt-2 text-sm text-muted">
						Keep this page open. It moves to your lab when the workshop starts.
					</p>
				{/if}
				{#if w.agenda.length}
					<!-- Folded: a whole course is 63 lines, and the button above already says where to go. -->
					<details class="mt-6 text-sm">
						<summary class="cursor-pointer font-semibold">
							Agenda: {w.agenda.length}
							{w.agenda.length === 1 ? 'exercise' : 'exercises'}
						</summary>
						<ol class="mt-2 list-decimal space-y-1 pl-6 text-fg-2">
							{#each w.agenda as title, i (i)}<li>{title}</li>{/each}
						</ol>
					</details>
				{/if}
			{:else if data.me}
				{#if !data.me.verified}
					<p
						class="mb-4 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700"
					>
						Confirm your email first. Check your inbox for the link.
					</p>
				{/if}
				<form
					method="POST"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update();
							busy = false;
						};
					}}
				>
					<button class="btn-primary w-full" disabled={busy || !data.me.verified} aria-busy={busy}>
						{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
						Join as {data.me.name}
					</button>
				</form>
				<p class="mt-3 text-sm text-muted">
					Your trainer sees your name and your progress in this workshop.
				</p>
			{:else}
				<p class="text-sm text-fg-2">
					You need a free KubeLab account to join. Your trainer sees your name and your progress.
				</p>
				<a class="mt-4 btn-primary w-full" href="/signup?next={next}">Create an account</a>
				<a class="mt-2 btn-secondary w-full" href="/login?next={next}">Log in</a>
			{/if}
		</div>
	{/if}
</div>
