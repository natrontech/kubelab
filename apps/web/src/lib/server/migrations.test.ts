import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Drizzle's migrator applies a migration only if its `when` is later than the newest one
// the database has. A migration renumbered by hand after a clash keeps its old `when`, and
// production would skip it without an error. Regenerate with `pnpm --filter web db:generate`.
test('migration timestamps only go up', () => {
	const { entries } = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as {
		entries: { idx: number; tag: string; when: number }[];
	};
	const late = entries.filter((e, i) => i > 0 && e.when <= entries[i - 1].when).map((e) => e.tag);
	expect(late).toEqual([]);
	expect(entries.map((e) => e.idx)).toEqual(entries.map((_, i) => i));
});
