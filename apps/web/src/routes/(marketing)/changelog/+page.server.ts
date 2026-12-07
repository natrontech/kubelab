import { changelog } from '#lib/server/docs.ts';
import { highlights } from '#lib/server/highlights.ts';

// The title and intro, then the highlights, then the notes from the first release heading on.
const at = changelog.indexOf('<h2');
export const load = () => ({
	intro: changelog.slice(0, at),
	notes: changelog.slice(at),
	highlights: highlights.slice(0, 8)
});
