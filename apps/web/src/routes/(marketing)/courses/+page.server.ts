import { facts } from '#lib/server/marketing.ts';

export const load = () => ({ facts: facts() });
