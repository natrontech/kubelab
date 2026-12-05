<script lang="ts">
	/**
	 * Date and time in one field: typed segments plus a calendar popover. Replaces
	 * <input type="datetime-local">, and binds the same "YYYY-MM-DDTHH:mm" string, so
	 * callers keep their parsing. `name` submits that string through a hidden input.
	 */
	import { DatePicker } from 'bits-ui';
	import { parseDateTime, type DateValue } from '@internationalized/date';
	import { CalendarDays, ChevronLeft, ChevronRight } from '@lucide/svelte';

	let {
		value = $bindable(''),
		name,
		id,
		required = false,
		...rest
	}: {
		value?: string;
		name?: string;
		id?: string;
		required?: boolean;
		'aria-invalid'?: boolean | 'true' | 'false';
		'aria-describedby'?: string;
	} = $props();

	const parse = (s: string) => {
		try {
			return s ? parseDateTime(s) : undefined;
		} catch {
			return undefined;
		}
	};
	// the string stays the source of truth; the picker reads and writes it through a function binding
	const picked = $derived(parse(value));
	const set = (v: DateValue | undefined) => (value = v ? v.toString().slice(0, 16) : '');
</script>

<DatePicker.Root
	bind:value={() => picked, set}
	granularity="minute"
	hourCycle={24}
	locale="en-GB"
	weekStartsOn={1}
	{required}
>
	<DatePicker.Input
		{id}
		{...rest}
		class="field flex items-center gap-0.5 tabular-nums focus-within:border-accent-600 focus-within:ring-3 focus-within:ring-accent-100 aria-invalid:border-danger-600"
	>
		{#snippet children({ segments })}
			{#each segments as { part, value: v }, i (i)}
				{#if part === 'literal'}<DatePicker.Segment {part} class="text-muted">
						{v}
					</DatePicker.Segment>{:else}<DatePicker.Segment
						{part}
						class="rounded-xs px-0.5 outline-none focus:bg-accent-50 focus:text-accent-700 data-placeholder:text-muted"
					>
						{v}
					</DatePicker.Segment>{/if}
			{/each}
			<DatePicker.Trigger
				class="ml-auto grid size-7 place-items-center rounded-md text-muted hover:bg-subtle hover:text-fg"
				aria-label="Open calendar"
			>
				<CalendarDays class="size-4" />
			</DatePicker.Trigger>
		{/snippet}
	</DatePicker.Input>
	{#if name}<input type="hidden" {name} {value} />{/if}
	<DatePicker.Portal>
		<DatePicker.Content
			sideOffset={4}
			class="z-50 animate-fade-up rounded-xl border border-line bg-surface p-3 shadow-md"
		>
			<DatePicker.Calendar>
				{#snippet children({ months, weekdays })}
					<DatePicker.Header class="mb-2 flex items-center justify-between">
						<DatePicker.PrevButton class="btn-ghost btn-sm px-2" aria-label="Previous month">
							<ChevronLeft class="size-4" />
						</DatePicker.PrevButton>
						<DatePicker.Heading class="text-sm font-semibold" />
						<DatePicker.NextButton class="btn-ghost btn-sm px-2" aria-label="Next month">
							<ChevronRight class="size-4" />
						</DatePicker.NextButton>
					</DatePicker.Header>
					{#each months as month (month.value.toString())}
						<DatePicker.Grid class="border-collapse select-none">
							<DatePicker.GridHead>
								<DatePicker.GridRow class="flex">
									{#each weekdays as day, d (d)}
										<DatePicker.HeadCell class="w-9 text-center text-xs font-medium text-muted">
											{day.slice(0, 2)}
										</DatePicker.HeadCell>
									{/each}
								</DatePicker.GridRow>
							</DatePicker.GridHead>
							<DatePicker.GridBody>
								{#each month.weeks as week, w (w)}
									<DatePicker.GridRow class="flex">
										{#each week as date (date.toString())}
											<DatePicker.Cell {date} month={month.value} class="p-0">
												<DatePicker.Day
													class="grid size-9 place-items-center rounded-full text-sm tabular-nums hover:bg-subtle data-disabled:opacity-40 data-outside-month:text-faint data-selected:bg-accent-600 data-selected:text-white data-today:font-semibold"
												/>
											</DatePicker.Cell>
										{/each}
									</DatePicker.GridRow>
								{/each}
							</DatePicker.GridBody>
						</DatePicker.Grid>
					{/each}
				{/snippet}
			</DatePicker.Calendar>
		</DatePicker.Content>
	</DatePicker.Portal>
</DatePicker.Root>
