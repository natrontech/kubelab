<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
</script>

<!-- Off screen until focused. The layout's <main> has id="main". -->
<a
	href="#main"
	class="fixed top-2 left-2 z-50 -translate-y-16 rounded-md bg-surface px-4 py-2 text-sm font-semibold text-fg shadow-lg ring-1 ring-line focus:translate-y-0 motion-safe:transition-transform"
>
	{m.skip_to_content()}
</a>
