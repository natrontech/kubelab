// Validates content structure. Usage: node scripts/content-lint.ts [content dir]
import { loadContent, lint } from '../src/lib/server/content.ts';

const courses = loadContent(process.argv[2] ?? '../../content');
const errs = lint(courses);
for (const e of errs) console.error('  ' + e);
console.log(
	`${courses.length} courses, ${courses.reduce((n, c) => n + c.exercises.length, 0)} exercises, ${errs.length} problems`
);
process.exit(errs.length ? 1 : 0);
