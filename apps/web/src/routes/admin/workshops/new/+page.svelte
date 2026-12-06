<script lang="ts">
	import WorkshopForm from '#lib/components/WorkshopForm.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>New workshop · Admin · KubeLab</title></svelte:head>

<a href="/admin/workshops" class="text-sm text-accent-600 hover:underline">Workshops</a>
<h1 class="mt-2 text-2xl font-semibold">New workshop</h1>
<p class="mt-1 text-sm text-muted">
	For a customer workshop. Billing happens outside KubeLab. The trainers you pick run it from Teach.
</p>

<div class="mt-6 max-w-md card p-5">
	<WorkshopForm courses={data.courses} maxSeats={data.maxSeats} {form}>
		<fieldset aria-describedby="trainer-help">
			<legend class="label">Trainers</legend>
			{#if data.trainers.length}
				<ul class="mt-1 space-y-1.5">
					{#each data.trainers as t (t.id)}
						<li>
							<label class="flex items-center gap-2 text-sm">
								<input type="checkbox" name="trainer" value={t.id} />
								{t.name} <span class="min-w-0 wrap-anywhere text-muted">{t.email}</span>
							</label>
						</li>
					{/each}
				</ul>
			{/if}
			<p id="trainer-help" class="mt-1.5 text-sm text-muted">
				{data.trainers.length
					? 'They see this workshop under Teach and nothing else.'
					: 'No trainers yet. Open a user under Users and choose Make trainer.'}
			</p>
		</fieldset>
	</WorkshopForm>
</div>
