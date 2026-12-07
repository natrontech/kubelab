<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { CircleAlert, Loader } from '@lucide/svelte';
	import Select from '#lib/components/Select.svelte';
	import DateTimeField from '#lib/components/DateTimeField.svelte';

	// The create form of /app/teach and /admin/workshops/new. `children` adds fields.
	let {
		courses,
		maxSeats,
		form,
		children
	}: {
		courses: { id: string; title: string }[];
		maxSeats: number;
		form: Record<string, unknown> | null | undefined;
		children?: Snippet;
	} = $props();
	const f = $derived((form ?? {}) as Record<string, string | undefined>);

	let busy = $state(false);
	let starts = $state('');
	let ends = $state('');
	const iso = (local: string) => {
		const d = new Date(local);
		return local && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
	};
	const local = (d: Date) => {
		const p = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
	};

	// The browser's zone, named under the times: set after load, the server knows only UTC.
	let zone = $state('');

	// Defaults: tomorrow 09:00 to 13:00 in the trainer's time zone.
	onMount(() => {
		zone = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
		const d = new Date();
		d.setDate(d.getDate() + 1);
		d.setHours(9, 0, 0, 0);
		starts = f.starts || local(d);
		d.setHours(13);
		ends = f.ends || local(d);
	});

	const invalid = (x: string) => (f.field === x ? true : undefined);

	// The title's example names the picked course and start day, not a fixed one.
	let picked = $state<string>();
	const course = $derived(picked ?? f.course ?? courses[0]?.id);
	const example = $derived.by(() => {
		const title = courses.find((c) => c.id === course)?.title ?? '';
		const d = new Date(starts);
		return Number.isNaN(d.getTime())
			? title
			: `${title}, ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
	});
</script>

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
	{#if f.error}
		<p
			class="flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
			role="alert"
			id="create-error"
		>
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			{f.error}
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
			placeholder={example}
			value={f.title ?? ''}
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
			value={course}
			onValueChange={(v) => (picked = v)}
			items={courses.map((c) => ({ value: c.id, label: c.title }))}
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
			value={f.seats ?? String(Math.min(12, maxSeats))}
			aria-invalid={invalid('seats')}
			aria-describedby="seats-help {invalid('seats') ? 'create-error' : ''}"
		/>
		<p id="seats-help" class="mt-1.5 text-sm text-muted">
			Up to {maxSeats}{maxSeats < 30 ? ', the seats of your team' : ''}. Each seat gets a small lab,
			warmed up 10 minutes before the start.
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
			<p id="ends-help" class="mt-1.5 text-sm text-muted">
				<!-- The if block drops its leading whitespace, so the space stays out here. -->
				Up to 12 hours after the start.
				{#if zone}Times are in your time zone, {zone}.{/if}
			</p>
		</div>
	</div>
	{@render children?.()}
	<input type="hidden" name="startsIso" value={iso(starts)} />
	<input type="hidden" name="endsIso" value={iso(ends)} />
	<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>
		{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
		Create workshop
	</button>
</form>
