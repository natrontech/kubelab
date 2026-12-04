// Demo feedback notes: one Markdown file per note in FEEDBACK_DIR.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';

export const TYPES = ['bug', 'design', 'copy', 'idea'] as const;
export type Note = {
	file: string;
	status: string;
	type: string;
	created: string;
	page: string;
	element: string;
	element_text: string;
	viewport: string;
	user: string;
	pr: string;
	body: string;
};

export function parseNote(file: string, text: string): Note {
	const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
	const meta = (m ? parse(m[1]) : {}) ?? {};
	const s = (k: string) => (meta[k] == null ? '' : String(meta[k]));
	return {
		file,
		status: s('status') || 'new',
		type: s('type') || 'note',
		created: s('created'),
		page: s('page'),
		element: s('element'),
		element_text: s('element_text'),
		viewport: s('viewport'),
		user: s('user'),
		pr: s('pr'),
		body: (m ? m[2] : text).trim()
	};
}

export async function listNotes(dir: string): Promise<Note[]> {
	const files = (await readdir(dir).catch(() => [] as string[])).filter(
		(f) => f.endsWith('.md') && f !== 'README.md'
	);
	const notes = await Promise.all(
		files.map(async (f) => parseNote(f, await readFile(join(dir, f), 'utf8')))
	);
	return notes.sort((a, b) => b.created.localeCompare(a.created));
}
