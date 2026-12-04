import { createHmac } from 'node:crypto';

/** Terminal token, same format as services/lab/internal/token. */
export function signTerminalToken(secret: string, env: string, user: string, exp: number) {
	const p = `v1:${env}:${user}:${exp}`;
	return `${Buffer.from(p).toString('base64url')}.${createHmac('sha256', secret).update(p).digest('base64url')}`;
}
