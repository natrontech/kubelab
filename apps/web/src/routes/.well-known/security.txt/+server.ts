import { ORIGIN } from '$app/env/private';

// RFC 9116. Reports go to GitHub's private advisories, as SECURITY.md says.
// Expires is computed per request, so the file never goes stale between deploys.
export const GET = () => {
	const origin = new URL(ORIGIN).origin;
	const expires = new Date(Date.now() + 180 * 864e5).toISOString();
	return new Response(
		[
			'Contact: https://github.com/natrontech/kubelab/security/advisories/new',
			`Expires: ${expires}`,
			'Policy: https://github.com/natrontech/kubelab/security/policy',
			'Preferred-Languages: en, de',
			`Canonical: ${origin}/.well-known/security.txt`,
			''
		].join('\n'),
		{
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'cache-control': 'public, max-age=86400'
			}
		}
	);
};
