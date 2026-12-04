import { json } from '@sveltejs/kit';
import { requireUser } from '#lib/server/api.ts';
import { consoleData, managedWorkshop } from '#lib/server/workshop.ts';

// ponytail: the console polls this every 5 s. Move to server-sent events when a
// workshop has more than 30 seats or several trainers watch at once.
export const GET = async (event) => {
	const w = await managedWorkshop(requireUser(event), event.params.id);
	return json(await consoleData(w), { headers: { 'cache-control': 'no-store' } });
};
