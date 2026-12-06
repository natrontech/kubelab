<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { CircleAlert, Search } from '@lucide/svelte';
	import { ask } from '#lib/confirm.svelte.ts';

	let { data, form } = $props();
	let busy = $state('');

	const counts = $derived([
		{ label: 'Accounts', value: data.counts.total },
		{ label: 'Email confirmed', value: data.counts.verified },
		{ label: 'Admins', value: data.counts.admins },
		{ label: 'Suspended', value: data.counts.banned }
	]);
	const when = (ms: number | null) =>
		ms
			? new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
			: 'Never';

	// SvelteKit goes to the action URL without its /name after a success: keep the search.
	const at = (name: string) => `?/${name}&q=${encodeURIComponent(data.q)}`;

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

<form method="GET" class="mt-8 flex max-w-xl items-end gap-2" role="search">
	<div class="flex-1">
		<label class="label" for="q">Search by email or user ID</label>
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
				value={data.q}
				minlength="3"
				autocomplete="off"
				aria-describedby="q-help"
			/>
		</div>
	</div>
	<button class="btn-secondary">Search</button>
</form>
<p id="q-help" class="mt-1.5 text-sm text-muted">
	At least 3 characters. Names and emails show only for matches.
</p>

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

{#if data.users}
	{#if data.users.length}
		<div class="mt-6 overflow-x-auto card">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">User</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Plan</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">XP</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Last active</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Status</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each data.users as u (u.id)}
						<tr class="border-t border-line">
							<th scope="row" class="px-4 py-3 text-left font-normal">
								<a
									href="/admin/users/{u.id}"
									class="block font-medium text-accent-600 hover:underline"
								>
									{u.name}
								</a>
								<span class="block text-muted">{u.email}</span>
							</th>
							<td class="px-4">{u.plan}</td>
							<td class="px-4 text-right tabular-nums">{u.xp}</td>
							<td class="px-4 whitespace-nowrap text-fg-2">{when(u.last)}</td>
							<td class="px-4">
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
										</span>{:else}<span
											class="rounded-xs bg-subtle px-2 py-0.5 text-xs font-medium text-fg-2"
										>
											Active
										</span>{/if}
								</span>
							</td>
							<td class="px-4">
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
		{#if data.more}
			<p class="mt-2 text-sm text-muted">First 25 matches. Narrow the search to see the rest.</p>
		{/if}
	{:else}
		<p class="mt-6 card p-5 text-sm text-muted">No account matches “{data.q}”.</p>
	{/if}
{/if}
