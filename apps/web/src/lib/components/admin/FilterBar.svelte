<!--
	A GET form above a list: a search field (q) and selects that apply on change.
	keep carries other query params (sort, dir) through a new search. clear shows a Clear link.
-->
<script lang="ts">
	import { Search } from '@lucide/svelte';

	let {
		label,
		search,
		filters = [],
		keep = {},
		clear
	}: {
		label: string;
		search?: { value: string | null; placeholder: string };
		filters?: { name: string; label: string; options: [string, string][]; value: string | null }[];
		keep?: Record<string, string | null | undefined>;
		clear?: string;
	} = $props();
</script>

<form method="GET" class="flex flex-wrap items-end gap-3" role="search" aria-label={label}>
	{#if search}
		<div class="w-full lg:w-auto lg:flex-1">
			<label class="label" for="filter-q">Search</label>
			<div class="relative">
				<Search
					class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
					aria-hidden="true"
				/>
				<input
					id="filter-q"
					name="q"
					type="search"
					class="field pl-9"
					value={search.value}
					placeholder={search.placeholder}
					autocomplete="off"
				/>
			</div>
		</div>
	{/if}
	{#each filters as s (s.name)}
		<div class="min-w-0 flex-1 lg:flex-none">
			<label class="label" for="filter-{s.name}">{s.label}</label>
			<select
				id="filter-{s.name}"
				name={s.name}
				class="field pr-8"
				onchange={(e) => e.currentTarget.form?.requestSubmit()}
			>
				<option value="" selected={!s.value}>Any</option>
				{#each s.options as [v, text] (v)}
					<option value={v} selected={s.value === v}>{text}</option>
				{/each}
			</select>
		</div>
	{/each}
	{#each Object.entries(keep) as [name, value] (name)}
		{#if value}<input type="hidden" {name} {value} />{/if}
	{/each}
	<div class="flex w-full gap-2 lg:w-auto">
		<button class="btn-secondary">Apply</button>
		{#if clear}<a class="btn-ghost" href={clear}>Clear</a>{/if}
	</div>
</form>
