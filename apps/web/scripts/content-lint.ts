// Validates content structure. Usage: node scripts/content-lint.ts [pack dir ...]
import { lint, loadPacks } from '../src/lib/server/content.ts';

const args = process.argv.slice(2);
const dirs = args.length
	? args
	: ['../../content', ...(process.env.CONTENT_PACKS ?? '').split(',').filter(Boolean)];
const loadErrs: string[] = [];
const courses = loadPacks(dirs, loadErrs);
const errs = [...loadErrs, ...lint(courses)];
for (const e of errs) console.error('  ' + e);
console.log(
	`${courses.length} courses, ${courses.reduce((n, c) => n + c.exercises.length, 0)} exercises, ${errs.length} problems`
);
process.exit(errs.length ? 1 : 0);
