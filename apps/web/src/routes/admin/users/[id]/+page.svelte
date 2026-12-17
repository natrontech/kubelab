<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { ArrowLeft, CircleAlert, CircleCheck, Loader } from '@lucide/svelte';
	import { ask } from '#lib/confirm.svelte.ts';
	import { duration } from '#lib/format.ts';
	import { RULES, namesLabel } from '#lib/fleet.ts';

	let { data, form } = $props();
	const u = $derived(data.user);
	let busy = $state('');
	let hours = $state('');

	const when = (ms: number | null) =>
		ms
			? new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
			: 'Never';
	const sources: Record<string, string> = {
		free: 'no paid plan',
		subscription: 'own subscription',
		team: 'team plan',
		staff: 'staff (role or email domain)',
		workshop: 'workshop'
	};

	/** Asks first when there is a question (a red `ok` button for what ends something). */
	const act =
		(name: string, question?: () => string | undefined, ok?: string): SubmitFunction =>
		async ({ cancel }) => {
			// A getter: enhance keeps the first function, and the question can change with the user.
			const title = question?.();
			if (title && !(await ask({ title, ok, danger: !!ok }))) return cancel();
			busy = name;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = '';
				if (result.type === 'success' && name === 'hours') hours = '';
			};
		};
</script>

<svelte:head><title>{u.name} · Users · Admin · KubeLab</title></svelte:head>

<a href="/admin/users" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" aria-hidden="true" /> All users
</a>

<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
	<!-- min-w-0: a flex item is as wide as its longest word, and a name can be one. -->
	<h1 class="min-w-0 text-2xl font-semibold">{u.name}</h1>
	<span class="flex flex-wrap gap-1">
		{#if u.role === 'admin'}<span
				class="rounded-xs bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700"
			>
				Admin
			</span>{:else if u.role === 'trainer'}<span
				class="rounded-xs bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700"
			>
				Trainer
			</span>{/if}
		{#if u.banned}<span
				class="rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium text-danger-700"
			>
				Suspended
			</span>{:else if !u.verified}<span
				class="rounded-xs bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-700"
			>
				Unconfirmed
			</span>{:else}<span class="rounded-xs bg-subtle px-2 py-0.5 text-xs font-medium text-fg-2">
				Active
			</span>{/if}
	</span>
</div>
<p class="mt-1 text-fg-2">{u.email}</p>

<div aria-live="polite">
	{#if form?.done}
		<p class="mt-4 flex gap-2 text-sm text-success-600">
			<CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.done}
		</p>
	{/if}
</div>
{#if form?.error && form.field !== 'hours'}
	<p
		class="mt-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
	</p>
{/if}

<dl class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
	<div class="card p-5">
		<dt class="text-sm text-muted">Plan</dt>
		<dd class="mt-1 text-xl font-semibold">{data.plan.name}</dd>
		<dd class="text-sm text-muted">{sources[data.plan.source] ?? data.plan.source}</dd>
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">
			{data.plan.once ? 'Lab time since sign-up' : 'Lab time this month'}
		</dt>
		<dd class="mt-1 text-xl font-semibold tabular-nums">
			{duration(data.lab.used)} of {duration(data.lab.total)}
		</dd>
		<dd class="text-sm text-muted tabular-nums">
			{[
				data.lab.bonus && `Includes ${data.lab.bonus / 60} h added by support`,
				data.lab.packs && `${duration(data.lab.packs)} left in hour packs`
			]
				.filter(Boolean)
				.join('. ') || 'Plan hours only'}
		</dd>
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Lab now</dt>
		<dd class="mt-1 text-xl font-semibold first-letter:uppercase">
			{data.env ? `${data.env.state}, ${data.env.size}` : 'Not running'}
		</dd>
		<dd class="text-sm text-muted">
			{data.env ? `Requested ${when(data.env.requestedAt)}` : 'Nothing to stop'}
		</dd>
	</div>
	<div class="card p-5">
		<dt class="text-sm text-muted">Last active</dt>
		<dd class="mt-1 text-xl font-semibold">{when(u.lastActive)}</dd>
		<dd class="text-sm text-muted">Joined {when(u.createdAt)}</dd>
	</div>
</dl>

{#if data.lastError}
	<p class="mt-4 text-sm text-danger-700">
		The last lab start failed: <span class="font-mono text-xs">{data.lastError}</span>
	</p>
{/if}

{#if data.flags.length}
	<section class="mt-8" aria-labelledby="flags-title">
		<h2 id="flags-title" class="text-base font-semibold">Flags</h2>
		<p class="mt-0.5 text-sm text-muted">
			From the rules over this account's lab traffic, last 90 days. Dismiss open flags on the
			<a class="underline" href="/admin/fleet">Fleet</a> page.
		</p>
		<ul class="mt-3 card-list text-sm">
			{#each data.flags as f (f.id)}
				<li class="px-5 py-3">
					<span class="flex flex-wrap items-center gap-2">
						<span
							class="rounded-xs px-2 py-0.5 text-xs font-medium capitalize {f.dismissedAt
								? 'bg-subtle text-fg-2'
								: f.severity === 'high'
									? 'bg-danger-50 text-danger-700'
									: f.severity === 'medium'
										? 'bg-warning-50 text-warning-700'
										: 'bg-subtle text-fg-2'}"
						>
							{f.severity}
						</span>
						<span class="font-medium">{RULES[f.rule] ?? f.rule}</span>
						<span class="text-xs text-muted tabular-nums">
							{when(f.lastSeen)}{f.dismissedAt ? `, dismissed ${when(f.dismissedAt)}` : ''}
						</span>
					</span>
					<span class="mt-1 block break-words text-fg-2">{f.evidence}</span>
					{#if f.names.length}
						<span class="mt-1 flex flex-wrap items-baseline gap-1 text-xs">
							<span class="text-muted">{namesLabel(f.rule)}</span>
							{#each f.names as n, i (i)}
								<code class="rounded-xs bg-subtle px-1.5 py-0.5 break-all text-fg-2">{n}</code>
							{/each}
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="mt-8" aria-labelledby="orgs-title">
	<h2 id="orgs-title" class="text-base font-semibold">Organizations</h2>
	{#if data.orgs.length}
		<ul class="mt-3 card-list text-sm">
			{#each data.orgs as o (o.id)}
				<li class="flex justify-between gap-4 px-5 py-3">
					<a href="/admin/orgs/{o.id}" class="font-medium text-accent-600 hover:underline">
						{o.name}
					</a>
					<span class="text-muted capitalize">{o.role}</span>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mt-3 text-sm text-muted">Not a member of any organization.</p>
	{/if}
</section>

<section class="mt-8 card" aria-labelledby="mail-title">
	<h2 id="mail-title" class="px-5 pt-5 text-base font-semibold">Email</h2>
	<p class="max-w-prose px-5 pt-1 text-sm text-muted">
		A personal mail from {data.mail.from}, for example to ask how KubeLab works for them. Replies
		land in <a class="underline" href="/admin/support">Support</a>. Product news:
		{data.mail.news ? 'subscribed' : 'not subscribed'}.
	</p>
	{#if data.mail.sent.length}
		<ul class="mt-4 border-t border-line text-sm" aria-label="Mails sent">
			{#each data.mail.sent as m, i (i)}
				<li class="flex flex-wrap justify-between gap-x-4 px-5 py-2">
					<span class="min-w-0 break-words">{m.subject}</span>
					<span class="text-muted tabular-nums">{when(m.at)}{m.by ? `, ${m.by}` : ''}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="mt-4 border-t border-line p-5">
		{#if u.banned}
			<p class="text-sm text-muted">The account is suspended.</p>
		{:else if !u.verified}
			<p class="text-sm text-muted">The email is not confirmed, so it may not be theirs.</p>
		{:else if data.mail.next}
			<p class="text-sm text-muted">
				One mail a day per account. The next can go out on {when(data.mail.next)}.
			</p>
		{:else}
			<form
				method="POST"
				action="?/mail"
				class="grid max-w-2xl gap-3"
				use:enhance={act('mail', () => `Send this mail to ${u.email} from ${data.mail.from}?`)}
			>
				<div>
					<label class="label" for="mail-subject">Subject</label>
					<input
						id="mail-subject"
						name="subject"
						class="field w-full"
						maxlength={data.mail.maxSubject}
						required
						value={data.mail.subject}
					/>
				</div>
				<div>
					<label class="label" for="mail-text">Message</label>
					<textarea
						id="mail-text"
						name="text"
						class="field h-auto min-h-72 w-full resize-y py-2"
						rows="12"
						maxlength={data.mail.maxText}
						required
						value={data.mail.text}></textarea>
					<p class="mt-1 text-sm text-muted">Plain text, sent as you see it. Edit it first.</p>
				</div>
				<div>
					<button class="btn-primary" disabled={busy === 'mail'} aria-busy={busy === 'mail'}>
						{#if busy === 'mail'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
						{busy === 'mail' ? 'Sending' : 'Send mail'}
					</button>
				</div>
			</form>
		{/if}
	</div>
</section>

<section class="mt-8 card" aria-labelledby="support-title">
	<h2 id="support-title" class="px-5 pt-5 text-base font-semibold">Support actions</h2>
	<p class="px-5 pt-1 text-sm text-muted">Each action is logged with your account.</p>

	<div class="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line p-5">
		<div>
			<h3 class="text-sm font-medium">Confirmation mail</h3>
			<p class="mt-1 text-sm text-muted">
				{u.verified
					? 'The email is confirmed. Nothing to send.'
					: 'Sends a new confirmation link to the address on file.'}
			</p>
		</div>
		{#if !u.verified && !u.banned}
			<form method="POST" action="?/verify" use:enhance={act('verify')}>
				<button class="btn-secondary" disabled={busy === 'verify'} aria-busy={busy === 'verify'}>
					{#if busy === 'verify'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
					{busy === 'verify' ? 'Sending' : 'Resend confirmation mail'}
				</button>
			</form>
		{/if}
	</div>

	<div class="flex flex-wrap items-center justify-between gap-4 border-t border-line p-5">
		<div>
			<h3 class="text-sm font-medium">Stop the lab</h3>
			<p class="mt-1 text-sm text-muted">
				Closes the terminal and frees the machine. The work is saved like at a normal stop.
			</p>
		</div>
		{#if data.env?.state === 'stopping'}
			<p class="text-sm text-muted">The lab is stopping.</p>
		{:else if data.env}
			<form
				method="POST"
				action="?/stop"
				use:enhance={act(
					'stop',
					() => `Stop the lab of ${u.email}? Their terminal closes and their session ends.`,
					'Stop lab'
				)}
			>
				<button class="btn-danger" disabled={busy === 'stop'} aria-busy={busy === 'stop'}>
					{#if busy === 'stop'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
					{busy === 'stop' ? 'Stopping' : 'Stop lab'}
				</button>
			</form>
		{:else}
			<p class="text-sm text-muted">No lab running.</p>
		{/if}
	</div>

	<div class="flex flex-wrap items-center justify-between gap-4 border-t border-line p-5">
		<div>
			<h3 class="text-sm font-medium">Quarantine the machine</h3>
			<p class="mt-1 max-w-prose text-sm text-muted">
				For abuse. Stops the lab and cuts the machine off the internet at once. The machine is
				archived as evidence and deleted after 24 h. The learner's saved lab stays as it was.
			</p>
		</div>
		{#if data.env?.onVM && data.env.state !== 'stopping'}
			<form
				method="POST"
				action="?/quarantine"
				use:enhance={act(
					'quarantine',
					() =>
						`Quarantine the machine of ${u.email}? Their lab stops, the machine loses internet access and is deleted after 24 h. Until then they cannot start labs. The machine archives its own files as evidence, so treat them as unverified.`,
					'Quarantine'
				)}
			>
				<button
					class="btn-danger"
					disabled={busy === 'quarantine'}
					aria-busy={busy === 'quarantine'}
				>
					{#if busy === 'quarantine'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
					{busy === 'quarantine' ? 'Quarantining' : 'Quarantine machine'}
				</button>
			</form>
		{:else}
			<p class="text-sm text-muted">No running lab on a machine.</p>
		{/if}
	</div>

	<form
		method="POST"
		action="?/hours"
		class="flex flex-wrap items-end justify-between gap-4 border-t border-line p-5"
		use:enhance={act(
			'hours',
			() => `Add ${hours} lab hours for ${u.email}? They count for this month only.`
		)}
	>
		<div>
			<h3 class="text-sm font-medium">Add lab hours</h3>
			<p id="hours-help" class="mt-1 text-sm text-muted">
				Whole hours, 1 to {data.maxHours}. They count for this month (UTC) only.
			</p>
		</div>
		<div class="flex items-end gap-2">
			<div>
				<label class="label" for="hours">Hours to add</label>
				<input
					id="hours"
					name="hours"
					class="field w-28 tabular-nums"
					inputmode="numeric"
					pattern="[0-9]*"
					autocomplete="off"
					required
					bind:value={hours}
					aria-describedby="hours-help{form?.field === 'hours' ? ' hours-error' : ''}"
					aria-invalid={form?.field === 'hours' ? 'true' : undefined}
				/>
			</div>
			<button class="btn-secondary" disabled={busy === 'hours'} aria-busy={busy === 'hours'}>
				{#if busy === 'hours'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
				{busy === 'hours' ? 'Adding' : 'Add hours'}
			</button>
		</div>
		{#if form?.field === 'hours'}
			<p id="hours-error" class="w-full text-sm text-danger-700" role="alert">{form.error}</p>
		{/if}
	</form>

	<div class="flex flex-wrap items-center justify-between gap-4 border-t border-line p-5">
		<div>
			<h3 class="text-sm font-medium">Trainer</h3>
			<p class="mt-1 max-w-xl text-sm text-muted">
				A trainer runs the workshops an admin assigns to them under Teach. No admin pages, no
				workshop creation.
			</p>
		</div>
		{#if u.role === 'admin'}
			<p class="text-sm text-muted">Admins run every workshop already.</p>
		{:else}
			{@const on = u.role === 'trainer'}
			<form
				method="POST"
				action="?/trainer"
				use:enhance={act(
					'trainer',
					() =>
						on
							? `Remove the trainer role from ${u.email}? Their workshop assignments end, also in running workshops. Making them a trainer again does not bring them back.`
							: undefined,
					'Remove trainer role'
				)}
			>
				<input type="hidden" name="on" value={on ? '' : '1'} />
				<button class="btn-secondary" disabled={busy === 'trainer'} aria-busy={busy === 'trainer'}>
					{#if busy === 'trainer'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
					{on ? 'Remove trainer' : 'Make trainer'}
				</button>
			</form>
		{/if}
	</div>
	<div class="flex flex-wrap items-center justify-between gap-4 border-t border-line p-5">
		<div>
			<h3 class="text-sm font-medium">Impersonate</h3>
			<p class="mt-1 max-w-xl text-sm text-muted">
				See KubeLab as this user for up to one hour. Their lab terminal stays closed to you. A
				banner at the bottom of every page ends it.
			</p>
		</div>
		{#if data.self}
			<p class="text-sm text-muted">This is your account.</p>
		{:else if u.role === 'admin'}
			<p class="text-sm text-muted">Admins cannot impersonate another admin.</p>
		{:else if u.banned}
			<p class="text-sm text-muted">Unsuspend the account first.</p>
		{:else}
			<form
				method="POST"
				action="?/impersonate"
				use:enhance={act(
					'impersonate',
					() =>
						`Impersonate ${u.email}? You see the app as they do, for up to an hour. You can look but not change anything, and the visit is on record.`
				)}
			>
				<button
					class="btn-secondary"
					disabled={busy === 'impersonate'}
					aria-busy={busy === 'impersonate'}
				>
					{#if busy === 'impersonate'}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
					Impersonate
				</button>
			</form>
		{/if}
	</div>
</section>
