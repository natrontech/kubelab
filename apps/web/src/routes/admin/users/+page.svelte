<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { navigating, page } from '$app/state';
	import {
		ArrowDown,
		ArrowUp,
		ChevronLeft,
		ChevronRight,
		CircleAlert,
		Search
	} from '@lucide/svelte';
	import { ask } from '#lib/confirm.svelte.ts';
	import { plans, rank } from '#lib/plans.ts';

	let { data, form } = $props();
	let busy = $state('');

	const counts = $derived([
		{ label: 'Accounts', value: data.counts.total },
		{ label: 'Email confirmed', value: data.counts.verified },
		{ label: 'Admins', value: data.counts.admins },
		{ label: 'Suspended', value: data.counts.banned }
	]);
	const f = $derived(data.filters);
	const filtered = $derived(!!(f.q || f.plan || f.role || f.verified));
	const first = $derived((data.page - 1) * data.perPage + 1);
	const last = $derived(first + data.users.length - 1);
	const order = $derived(
		f.sort === 'signin'
			? f.dir === 'desc'
				? 'last signed in first'
				: 'longest without sign-in first'
			: f.dir === 'desc'
				? 'newest first'
				: 'oldest first'
	);
	const summary = $derived(
		`${first} to ${last} of ${data.total} ${filtered ? 'matching accounts' : 'accounts'}, ${order}`
	);

	const day = (ms: number) =>
		new Date(ms).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });
	const when = (ms: number | null) =>
		ms
			? new Date(ms).toLocaleString('en-GB', {
					dateStyle: 'medium',
					timeStyle: 'short',
					timeZone: 'Europe/Zurich'
				})
			: 'Never';
	const hours = (min: number) => (min ? (Math.round(min / 6) / 10).toLocaleString('en-US') : '0');

	/** This list's URL with `change` applied; a new filter or sort starts on page 1. */
	const link = (change: Record<string, string | number | null>) => {
		const u = new URL(page.url.href);
		if (!('page' in change)) u.searchParams.delete('page');
		for (const [k, v] of Object.entries(change))
			if (v === null || v === '') u.searchParams.delete(k);
			else u.searchParams.set(k, String(v));
		return u.pathname + u.search;
	};
	/** A column header sorts newest first, a second click flips it. */
	const sortLink = (by: 'signup' | 'signin') =>
		link({
			sort: by === 'signup' ? null : by,
			dir: f.sort === by && f.dir === 'desc' ? 'asc' : null
		});
	const ariaSort = (by: 'signup' | 'signin') =>
		f.sort === by ? (f.dir === 'asc' ? 'ascending' : 'descending') : undefined;

	// SvelteKit goes to the action URL without its /name after a success: keep the list as it was.
	const at = (name: string) => `?/${name}${page.url.search.replace(/^\?/, '&')}`;

	/** Asks first (a red `ok` button for what takes rights away), then marks the row busy. */
	const act =
		(id: string, question?: string, ok?: string): SubmitFunction =>
		async ({ cancel }) => {
			if (question && !(await ask({ title: question, ok, danger: !!ok }))) return cancel();
			busy = id;
			return async ({ update }) => {
				await update();
				busy = '';
			};
		};
</script>

<svelte:head><title>Users · Admin · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Users</h1>

<dl class="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
	{#each counts as c (c.label)}
		<div class="card p-5">
			<dt class="text-sm text-muted">{c.label}</dt>
			<dd class="mt-1 text-3xl font-semibold tabular-nums">{c.value}</dd>
		</div>
	{/each}
</dl>

<form
	method="GET"
	class="mt-8 grid grid-cols-3 items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]"
	role="search"
	aria-label="Filter users"
>
	<div class="col-span-3 lg:col-span-1">
		<label class="label" for="q">Search</label>
		<div class="relative">
			<Search
				class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
				aria-hidden="true"
			/>
			<input
				id="q"
				name="q"
				type="search"
				class="field pl-9"
				value={f.q}
				placeholder="Name, email or user ID"
				autocomplete="off"
			/>
		</div>
	</div>
	{#snippet choice(id: string, label: string, options: [string, string][], value: string | null)}
		<div>
			<label class="label" for={id}>{label}</label>
			<select
				{id}
				name={id}
				class="field pr-8"
				onchange={(e) => e.currentTarget.form?.requestSubmit()}
			>
				<option value="" selected={!value}>Any</option>
				{#each options as [v, text] (v)}
					<option value={v} selected={value === v}>{text}</option>
				{/each}
			</select>
		</div>
	{/snippet}
	{@render choice(
		'plan',
		'Plan',
		rank.map((id) => [id, plans[id].name]),
		f.plan
	)}
	{@render choice(
		'role',
		'Role',
		[
			['admin', 'Admin'],
			['trainer', 'Trainer'],
			['user', 'Learner']
		],
		f.role
	)}
	{@render choice(
		'verified',
		'Email',
		[
			['yes', 'Confirmed'],
			['no', 'Unconfirmed']
		],
		f.verified
	)}
	{#if f.sort !== 'signup'}<input type="hidden" name="sort" value={f.sort} />{/if}
	{#if f.dir !== 'desc'}<input type="hidden" name="dir" value={f.dir} />{/if}
	<div class="col-span-3 flex gap-2 lg:col-span-1">
		<button class="btn-secondary">Apply</button>
		{#if filtered}
			<a class="btn-ghost" href="/admin/users">Clear</a>
		{/if}
	</div>
</form>

<div aria-live="polite">
	<!-- Focus lands here after a row action: the row's buttons change or go. -->
	{#if form?.done}<p
			class="mt-4 text-sm text-success-600 outline-none"
			tabindex="-1"
			{@attach (el) => el.focus()}
		>
			{form.done}
		</p>{/if}
</div>
{#if form?.error}
	<p
		class="mt-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
		tabindex="-1"
		{@attach (el) => el.focus()}
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
	</p>
{/if}

{#if data.users.length}
	<p class="mt-6 text-sm text-muted" aria-live="polite">
		{summary}
	</p>
	<div
		class="mt-2 overflow-x-auto card transition-opacity {navigating.to ? 'opacity-60' : ''}"
		aria-busy={Boolean(navigating.to)}
	>
		<table class="w-full text-sm">
			<caption class="sr-only">Accounts</caption>
			<thead class="text-xs text-muted">
				<tr class="border-b border-line">
					<th scope="col" class="px-3 py-2.5 text-left font-medium">Name and email</th>
					<th scope="col" class="px-3 py-2.5 text-left font-medium">Plan</th>
					{#each [['signup', 'Signed up'], ['signin', 'Last sign-in']] as const as [by, label] (by)}
						<th scope="col" class="px-3 py-2.5 text-left font-medium" aria-sort={ariaSort(by)}>
							<a
								href={sortLink(by)}
								class="inline-flex items-center gap-1 whitespace-nowrap hover:text-fg {f.sort === by
									? 'text-fg'
									: ''}"
							>
								{label}
								{#if f.sort === by}
									{@const Arrow = f.dir === 'asc' ? ArrowUp : ArrowDown}
									<Arrow class="size-3.5" aria-hidden="true" />
								{/if}
							</a>
						</th>
					{/each}
					<th scope="col" class="px-3 py-2.5 text-right font-medium">Exercises solved</th>
					<th scope="col" class="px-3 py-2.5 text-right font-medium">Lab hours this month</th>
					<th scope="col" class="px-3 py-2.5 text-right font-medium">
						<span class="sr-only">Actions</span>
					</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each data.users as u (u.id)}
					<tr class="hover:bg-surface/60">
						<th scope="row" class="max-w-56 px-3 py-2.5 text-left font-normal">
							<span class="flex items-center gap-1.5">
								<a
									href="/admin/users/{u.id}"
									class="truncate font-medium text-accent-600 hover:underline"
								>
									{u.name || 'No name'}
								</a>
								{#if u.role === 'admin'}<span
										class="rounded-xs bg-accent-50 px-1.5 text-xs font-medium text-accent-700"
									>
										Admin
									</span>{:else if u.role === 'trainer'}<span
										class="rounded-xs bg-accent-50 px-1.5 text-xs font-medium text-accent-700"
									>
										Trainer
									</span>{/if}
								{#if u.banned}<span
										class="rounded-xs bg-danger-50 px-1.5 text-xs font-medium text-danger-700"
									>
										Suspended
									</span>{:else if !u.verified}<span
										class="rounded-xs bg-warning-50 px-1.5 text-xs font-medium text-warning-700"
									>
										Unconfirmed
									</span>{/if}
							</span>
							<span class="block truncate text-muted" title={u.email}>{u.email}</span>
						</th>
						<td class="px-3 whitespace-nowrap">{u.plan}</td>
						<td class="px-3 whitespace-nowrap text-fg-2 tabular-nums">{day(u.created)}</td>
						<td class="px-3 whitespace-nowrap text-fg-2 tabular-nums">{when(u.signIn)}</td>
						<td class="px-3 text-right tabular-nums">{u.solved}</td>
						<td class="px-3 text-right tabular-nums">{hours(u.minutes)}</td>
						<td class="px-3">
							<div class="flex justify-end gap-2">
								{#if u.id === data.self}
									<span class="text-muted">You</span>
								{:else}
									<!-- enhance keeps its first function: a new form when the role changes asks the right question. -->
									{#key u.role}
										<form
											method="POST"
											action={at('role')}
											use:enhance={act(
												u.id,
												u.role === 'admin'
													? `Remove admin rights from ${u.email}? They become a plain user. They stop teaching workshops they were assigned to and lose the admin workshops they created.`
													: `Make ${u.email} an admin? Admins see every user and can stop all labs.`,
												u.role === 'admin' ? 'Remove admin' : undefined
											)}
										>
											<input type="hidden" name="id" value={u.id} />
											<input
												type="hidden"
												name="role"
												value={u.role === 'admin' ? 'user' : 'admin'}
											/>
											<button class="btn-ghost btn-sm whitespace-nowrap" disabled={busy === u.id}>
												{u.role === 'admin' ? 'Remove admin' : 'Make admin'}
												<span class="sr-only">{u.email}</span>
											</button>
										</form>
									{/key}
									{#if u.banned}
										<form method="POST" action={at('unban')} use:enhance={act(u.id)}>
											<input type="hidden" name="id" value={u.id} />
											<button class="btn-secondary btn-sm" disabled={busy === u.id}>
												Unsuspend <span class="sr-only">{u.email}</span>
											</button>
										</form>
									{:else if u.role !== 'admin'}
										<form
											method="POST"
											action={at('ban')}
											use:enhance={act(
												u.id,
												`Suspend ${u.email}? They are signed out, their lab stops, and they cannot sign in until you unsuspend them. A subscription they pay for themselves stops renewing.`,
												'Suspend'
											)}
										>
											<input type="hidden" name="id" value={u.id} />
											<button
												class="btn btn-sm border border-danger-200 bg-surface text-danger-700 hover:bg-danger-50"
												disabled={busy === u.id}
											>
												Suspend <span class="sr-only">{u.email}</span>
											</button>
										</form>
									{/if}
								{/if}
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if data.pages > 1}
		<nav class="mt-4 flex items-center justify-between gap-2" aria-label="Pages">
			{#if data.page > 1}
				<a class="btn-secondary btn-sm" href={link({ page: data.page - 1 })} rel="prev">
					<ChevronLeft class="size-4" aria-hidden="true" /> Previous
				</a>
			{:else}<span></span>{/if}
			<span class="text-sm text-muted">Page {data.page} of {data.pages}</span>
			{#if data.page < data.pages}
				<a class="btn-secondary btn-sm" href={link({ page: data.page + 1 })} rel="next">
					Next <ChevronRight class="size-4" aria-hidden="true" />
				</a>
			{:else}<span></span>{/if}
		</nav>
	{/if}
{:else if filtered}
	<div class="mt-6 card p-5 text-sm">
		<p class="text-fg-2">No account matches these filters.</p>
		<a class="mt-2 inline-block font-medium text-accent-600 underline" href="/admin/users">
			Clear filters
		</a>
	</div>
{:else}
	<p class="mt-6 card p-5 text-sm text-muted">No accounts yet.</p>
{/if}
