import { facts, pricing } from '#lib/server/marketing.ts';

export const load = () => ({ facts: facts(), pricing: pricing() });
