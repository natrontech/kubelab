// OAuth discovery for the admin MCP (ADR 0022): Better Auth serves it outside /api/auth too.
import { auth } from '#lib/server/auth.ts';

export const GET = ({ request }) => auth.handler(request);
