<!-- Previous and next links under a list. Hidden when everything fits on one page. -->
<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';

	let { page, pages, href }: { page: number; pages: number; href: (page: number) => string } =
		$props();
</script>

{#if pages > 1}
	<nav class="mt-4 flex items-center justify-between gap-2" aria-label="Pages">
		{#if page > 1}
			<a class="btn-secondary btn-sm" href={href(page - 1)} rel="prev">
				<ChevronLeft class="size-4" aria-hidden="true" /> Previous
			</a>
		{:else}<span></span>{/if}
		<span class="text-sm text-muted">Page {page} of {pages}</span>
		{#if page < pages}
			<a class="btn-secondary btn-sm" href={href(page + 1)} rel="next">
				Next <ChevronRight class="size-4" aria-hidden="true" />
			</a>
		{:else}<span></span>{/if}
	</nav>
{/if}
