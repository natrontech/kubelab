// One icon per plan, the same on pricing, billing and team pages.
import { CalendarDays, Clock, Presentation, Sprout, Ticket, Users, Zap } from '@lucide/svelte';

export const planIcon = {
	free: Sprout,
	pro: Zap,
	pass: Ticket,
	week: CalendarDays,
	team: Users,
	workshop: Presentation,
	hours: Clock
};
