// Traefik is the only proxy in front of the web app and appends the address
// it saw to X-Forwarded-For (deploy/platform/app/ingress.yaml). Without
// trusted proxies Better Auth accepts only a header with exactly one entry
// and puts every other request into one shared rate-limit bucket. With them
// it reads from the right and returns the first untrusted address, which is
// Traefik's entry. Loopback only: no proxy sits between Traefik and the app.
export const ipAddress = { trustedProxies: ['127.0.0.0/8', '::1/128'] };
