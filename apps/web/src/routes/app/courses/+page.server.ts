import { redirect } from '@sveltejs/kit';
// ponytail: the dashboard lists every course; a separate page adds nothing yet.
export const load = () => redirect(307, '/app#courses');
