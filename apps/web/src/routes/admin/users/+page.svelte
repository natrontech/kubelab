<script lang="ts">
	import { navigating, page } from '$app/state';
	import { SearchX, Users } from '@lucide/svelte';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import FilterBar from '#lib/components/admin/FilterBar.svelte';
	import FormResult from '#lib/components/admin/FormResult.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Pagination from '#lib/components/admin/Pagination.svelte';
	import RowMenu from '#lib/components/admin/RowMenu.svelte';
	import SortHeader from '#lib/components/admin/SortHeader.svelte';
	import StatCard from '#lib/components/admin/StatCard.svelte';
	import Tag from '#lib/components/admin/Tag.svelte';
	import { plans, rank } from '#lib/plans.ts';

	let { data, form } = $props();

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

	// SvelteKit goes to the action URL without its /name after a success: keep the list as it was.
	const at = (name: string) => `?/${name}${page.url.search.replace(/^\?/, '&')}`;
</script>

<svelte:head><title>Users · Admin · KubeLab</title></svelte:head>

<PageHeader title="Users" />

<ul class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
	{#each counts as c (c.label)}
		<li><StatCard {...c} /></li>
	{/each}
</ul>

<div class="mt-8">
	<FilterBar
		label="Filter users"
		search={{ value: f.q, placeholder: 'Name, email or user ID' }}
		filters={[
			{
				name: 'plan',
				label: 'Plan',
				options: rank.map((id) => [id, plans[id].name]),
				value: f.plan
			},
			{
				name: 'role',
				label: 'Role',
				options: [
					['admin', 'Admin'],
					['trainer', 'Trainer'],
					['user', 'Learner']
				],
				value: f.role
			},
			{
				name: 'verified',
				label: 'Email',
				options: [
					['yes', 'Confirmed'],
					['no', 'Unconfirmed']
				],
				value: f.verified
			}
		]}
		keep={{ sort: f.sort === 'signup' ? null : f.sort, dir: f.dir === 'desc' ? null : f.dir }}
		clear={filtered ? '/admin/users' : undefined}
	/>
</div>

<FormResult {form} />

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
					<th scope="col" class="w-full px-3 py-2.5 text-left font-medium">Name and email</th>
					<th scope="col" class="hidden px-3 py-2.5 text-left font-medium sm:table-cell">Plan</th>
					<SortHeader
						label="Signed up"
						href={sortLink('signup')}
						sorted={f.sort === 'signup' ? f.dir : undefined}
						class="hidden md:table-cell"
					/>
					<SortHeader
						label="Last sign-in"
						href={sortLink('signin')}
						sorted={f.sort === 'signin' ? f.dir : undefined}
						class="hidden md:table-cell"
					/>
					<th scope="col" class="hidden px-3 py-2.5 text-right font-medium xl:table-cell">
						Exercises solved
					</th>
					<th scope="col" class="hidden px-3 py-2.5 text-right font-medium xl:table-cell">
						Lab hours this month
					</th>
					<th scope="col" class="w-12 px-3 py-2.5 text-right font-medium">
						<span class="sr-only">Actions</span>
					</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each data.users as u (u.id)}
					<tr class="hover:bg-surface/60">
						<th scope="row" class="w-full max-w-0 px-3 py-2.5 text-left font-normal">
							<span class="flex min-w-0 items-center gap-1.5">
								<a
									href="/admin/users/{u.id}"
									class="truncate font-medium text-accent-600 hover:underline"
									title={u.name || undefined}
								>
									{u.name || 'No name'}
								</a>
								{#if u.role === 'admin'}<Tag>Admin</Tag>{:else if u.role === 'trainer'}<Tag>
										Trainer
									</Tag>{/if}
								{#if u.banned}<Tag tone="danger">Suspended</Tag>{:else if !u.verified}<Tag
										tone="warning"
									>
										Unconfirmed
									</Tag>{/if}
							</span>
							<span class="block truncate text-muted" title={u.email}>{u.email}</span>
							<span class="block truncate text-muted sm:hidden">
								{u.plan} · joined {day(u.created)}
							</span>
						</th>
						<td class="hidden px-3 whitespace-nowrap sm:table-cell">{u.plan}</td>
						<td class="hidden px-3 whitespace-nowrap text-fg-2 tabular-nums md:table-cell">
							{day(u.created)}
						</td>
						<td class="hidden px-3 whitespace-nowrap text-fg-2 tabular-nums md:table-cell">
							{when(u.signIn)}
						</td>
						<td class="hidden px-3 text-right tabular-nums xl:table-cell">{u.solved}</td>
						<td class="hidden px-3 text-right tabular-nums xl:table-cell">{hours(u.minutes)}</td>
						<td class="px-3 text-right">
							{#if u.id === data.self}
								<span class="text-muted">You</span>
							{:else}
								<RowMenu
									target={u.email}
									items={[
										u.role === 'admin'
											? {
													label: 'Remove admin',
													action: at('role'),
													fields: { id: u.id, role: 'user' },
													confirm: `Remove admin rights from ${u.email}? They become a plain user. They stop teaching workshops they were assigned to and lose the admin workshops they created.`,
													ok: 'Remove admin'
												}
											: {
													label: 'Make admin',
													action: at('role'),
													fields: { id: u.id, role: 'admin' },
													confirm: `Make ${u.email} an admin? Admins see every user and can stop all labs.`
												},
										...(u.banned
											? [{ label: 'Unsuspend', action: at('unban'), fields: { id: u.id } }]
											: u.role !== 'admin'
												? [
														{
															label: 'Suspend',
															action: at('ban'),
															fields: { id: u.id },
															confirm: `Suspend ${u.email}? They are signed out, their lab stops, and they cannot sign in until you unsuspend them. A subscription they pay for themselves stops renewing.`,
															ok: 'Suspend',
															danger: true
														}
													]
												: [])
									]}
								/>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<Pagination page={data.page} pages={data.pages} href={(n) => link({ page: n })} />
{:else if filtered}
	<div class="mt-6 card">
		<EmptyState title="No account matches these filters." icon={SearchX}>
			<a class="font-medium text-accent-600 underline" href="/admin/users">Clear filters</a>
		</EmptyState>
	</div>
{:else}
	<div class="mt-6 card">
		<EmptyState title="No accounts yet." icon={Users} />
	</div>
{/if}
