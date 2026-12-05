// Traefik is the only proxy in front of the web app. It drops a client's own
// X-Forwarded-For and sends one entry: the address it saw (probed on the dev
// node, docs/runbooks/launch.md, step 8). Better Auth uses a single entry as is.
// Trusting loopback makes it read a longer header from the right, instead of
// putting the request into one shared rate-limit bucket. Loopback only: no
// proxy sits between Traefik and the app.
export const ipAddress = { trustedProxies: ['127.0.0.0/8', '::1/128'] };
