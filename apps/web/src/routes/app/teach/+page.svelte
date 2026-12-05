<script lang="ts">
	import Select from '#lib/components/Select.svelte';
	import DateTimeField from '#lib/components/DateTimeField.svelte';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { CircleAlert, Loader, Presentation, Users } from '@lucide/svelte';
	import { span } from '#lib/workshop.ts';

	let { data, form } = $props();

	let busy = $state(false);
	let starts = $state('');
	let ends = $state('');
	const now = Date.now();
	const iso = (local: string) => {
		const d = new Date(local);
		return local && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
	};
	const local = (d: Date) => {
		const p = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
	};

	// Defaults: tomorrow 09:00 to 13:00 in the trainer's time zone.
	onMount(() => {
		const d = new Date();
		d.setDate(d.getDate() + 1);
		d.setHours(9, 0, 0, 0);
		starts = form?.starts || local(d);
		d.setHours(13);
		ends = form?.ends || local(d);
	});

	const status = (w: (typeof data.workshops)[number]) =>
		w.endedAt || w.endsAt <= now
			? { label: 'Ended', cls: 'bg-subtle text-fg-2' }
			: w.startsAt <= now
				? { label: 'Live', cls: 'bg-success-50 text-success-600' }
				: { label: 'Upcoming', cls: 'bg-accent-50 text-accent-700' };
	const invalid = (f: string) => (form?.field === f ? true : undefined);
</script>

<svelte:head><title>Teach · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Teach</h1>
<p class="mt-1 text-sm text-muted">
	Participants join with a code and get their own lab. You see their progress live.
</p>

<div class="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
	<section aria-labelledby="mine">
		<h2 id="mine" class="text-base font-semibold">Your workshops</h2>
		{#if data.workshops.length}
			<ul class="mt-3 card-list">
				{#each data.workshops as w (w.id)}
					{@const s = status(w)}
					<li>
						<a
							href="/app/teach/{w.id}"
							class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-accent-50"
						>
							<div class="min-w-0 flex-1">
								<p class="truncate font-medium">{w.title}</p>
								<p class="mt-0.5 text-sm text-muted">{w.course} · {span(w.startsAt, w.endsAt)}</p>
							</div>
							<span class="font-mono text-sm text-fg-2">{w.code}</span>
							<span class="inline-flex items-center gap-1 text-sm text-fg-2 tabular-nums">
								<Users class="size-4 text-faint" aria-hidden="true" />
								{w.joined} of {w.seats}
							</span>
							<span class="rounded-xs px-2 py-0.5 text-xs font-medium {s.cls}">{s.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="mt-3 flex flex-col items-center card px-5 py-12 text-center">
				<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
					<Presentation class="size-5 text-faint" aria-hidden="true" />
				</span>
				<p class="mt-3 text-sm font-semibold">No workshops yet</p>
				<p class="mt-1 text-sm text-muted">Create one with the form. You get a join code.</p>
			</div>
		{/if}
		<h2 id="slides" class="mt-10 text-base font-semibold">Slides</h2>
		<p class="mt-1 text-sm text-muted">
			One slide per module and exercise. Present them full screen or save them as a PDF.
		</p>
		<ul class="mt-3 flex flex-wrap gap-2">
			{#each data.courses as c (c.id)}<li>
					<a class="btn-secondary btn-sm" href="/app/teach/slides/{c.id}">
						<Presentation class="size-4" aria-hidden="true" />{c.title}
					</a>
				</li>{/each}
		</ul>
	</section>

	<section aria-labelledby="new" class="self-start card p-5">
		<h2 id="new" class="text-base font-semibold">New workshop</h2>
		<form
			method="POST"
			action="?/create"
			class="mt-4 space-y-4"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			{#if form?.error}
				<p
					class="flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
					role="alert"
					id="create-error"
				>
					<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{form.error}
				</p>
			{/if}
			<div>
				<label class="label" for="title">Title</label>
				<input
					class="field"
					id="title"
					name="title"
					required
					maxlength="100"
					placeholder="Kubernetes basics, 4 December"
					value={form?.title ?? ''}
					aria-invalid={invalid('title')}
					aria-describedby={invalid('title') && 'create-error'}
				/>
			</div>
			<div>
				<label class="label" for="course">Course</label>
				<Select
					id="course"
					name="course"
					required
					value={form?.course ?? data.courses[0]?.id}
					items={data.courses.map((c) => ({ value: c.id, label: c.title }))}
					aria-invalid={invalid('course')}
					aria-describedby={invalid('course') ? 'create-error' : undefined}
				/>
			</div>
			<div>
				<label class="label" for="seats">Seats</label>
				<input
					class="field tabular-nums"
					id="seats"
					name="seats"
					inputmode="numeric"
					pattern="[0-9]*"
					required
					value={form?.seats ?? String(Math.min(12, data.maxSeats))}
					aria-invalid={invalid('seats')}
					aria-describedby="seats-help {invalid('seats') ? 'create-error' : ''}"
				/>
				<p id="seats-help" class="mt-1.5 text-sm text-muted">
					Up to {data.maxSeats}{data.maxSeats < 30 ? ', the seats of your team' : ''}. Each seat
					gets a small lab, warmed up 10 minutes before the start.
				</p>
			</div>
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
				<div>
					<label class="label" for="starts">Starts</label>
					<DateTimeField
						id="starts"
						name="starts"
						required
						bind:value={starts}
						aria-invalid={invalid('starts')}
						aria-describedby={invalid('starts') ? 'create-error' : undefined}
					/>
				</div>
				<div>
					<label class="label" for="ends">Ends</label>
					<DateTimeField
						id="ends"
						name="ends"
						required
						bind:value={ends}
						aria-invalid={invalid('ends')}
						aria-describedby="ends-help {invalid('ends') ? 'create-error' : ''}"
					/>
					<p id="ends-help" class="mt-1.5 text-sm text-muted">Up to 12 hours after the start.</p>
				</div>
			</div>
			<input type="hidden" name="startsIso" value={iso(starts)} />
			<input type="hidden" name="endsIso" value={iso(ends)} />
			<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>
				{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
				Create workshop
			</button>
		</form>
	</section>
</div>
