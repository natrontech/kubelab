<script lang="ts">
	import { page } from '$app/state';
	import { CircleAlert } from '@lucide/svelte';
</script>

<svelte:head>
	<title>{page.status === 404 ? 'Exam not found' : 'Error'} · KubeLab</title>
</svelte:head>

<div class="card p-6" role="alert">
	<div class="flex items-start gap-3">
		<CircleAlert class="mt-0.5 size-5 shrink-0 text-danger-600" aria-hidden="true" />
		<div>
			<h1 class="font-semibold">
				{page.status === 404 ? 'This exam does not exist' : 'This page did not load'}
			</h1>
			<p class="mt-1 text-sm text-fg-2">
				{page.status < 500 && page.error?.message
					? page.error.message
					: 'Try again in a moment. A running exam keeps its time on our server.'}
			</p>
			<div class="mt-4 flex gap-2">
				{#if page.status >= 500}<button
						class="btn-secondary btn-sm"
						onclick={() => location.reload()}
					>
						Try again
					</button>{/if}
				<a class="btn-ghost btn-sm" href="/app/exams">All exams</a>
			</div>
		</div>
	</div>
</div>
