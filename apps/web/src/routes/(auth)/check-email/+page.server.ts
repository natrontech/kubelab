// The address arrives in a short-lived cookie from sign-up, never in the URL.
export const load = ({ cookies }) => ({ email: cookies.get('kl_check') ?? '' });
