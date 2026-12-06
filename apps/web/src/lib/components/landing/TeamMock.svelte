<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	// Team settings in miniature: seats, members and a pending invite.
	const team: [string, string, string][] = [
		['MK', 'Mara Keller', 'Owner'],
		['JW', 'Jonas Weber', 'Pro'],
		['LB', 'Lea Brunner', 'Pro'],
		['NF', 'Nico Frei', 'Pro']
	];
</script>

<div class="relative" aria-hidden="true" lang="en">
	<div class="card p-5 pb-16 sm:p-6 sm:pb-16">
		<p class="font-semibold">Team</p>
		<div class="mt-4 rounded-xl bg-surface p-4">
			<p class="flex justify-between text-sm">
				<span class="font-medium">Seats</span><span class="text-muted tabular-nums">
					5 of 10 used
				</span>
			</p>
			<div class="mt-2.5 meter"><div class="w-1/2 bg-accent-500"></div></div>
		</div>
		<ul class="mt-4 divide-y divide-line rounded-xl bg-surface">
			{#each team as [ini, name, role], i (ini)}
				<li class="flex items-center gap-3 px-4 py-2.5 text-sm">
					<span
						class="grid size-8 place-items-center rounded-full text-xs font-semibold {[
							'bg-accent-100 text-accent-700',
							'bg-success-50 text-success-600',
							'bg-warning-50 text-warning-700',
							'bg-danger-50 text-danger-700'
						][i]}"
					>
						{ini}
					</span>
					<span class="flex-1 font-medium">{name}</span>
					<span class="badge">{role}</span>
				</li>
			{/each}
			<li class="join flex items-center gap-3 px-4 py-2.5 text-sm">
				<span
					class="grid size-8 place-items-center rounded-full bg-subtle text-xs font-semibold text-muted"
				>
					SG
				</span>
				<span class="flex-1 font-medium">Sina Graf</span>
				<span class="text-muted">Invite pending</span>
			</li>
		</ul>
	</div>
	<!-- The app screen above is English, as the app is. This note is the page's own copy. -->
	<div
		class="float absolute -right-2 -bottom-6 rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-line sm:-right-5"
		lang={getLocale()}
	>
		<p class="text-sm font-semibold">{m.landing_team_mock_seats()}</p>
		<p class="text-sm text-muted">{m.landing_team_mock_invoice()}</p>
	</div>
</div>

<style>
	.float {
		animation: rise 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.5s both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.96);
		}
	}
	.join {
		animation: rise 0.5s ease-out 1.2s both;
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
