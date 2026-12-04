import { captcha } from '#lib/server/altcha.ts';

export const GET = () => captcha.challengeHandler();
