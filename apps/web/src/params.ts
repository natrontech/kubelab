import { defineParams } from '@sveltejs/kit/params';
import { EXAM_PAGES } from '#lib/curriculum.ts';

export const params = defineParams({
	// /ckad, /cka and /cks. Anything else is not found.
	exam: (p) => ((EXAM_PAGES as readonly string[]).includes(p) ? p : undefined)
});
