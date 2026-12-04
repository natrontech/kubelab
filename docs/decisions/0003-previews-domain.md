# 0003: HTTP previews on a separate domain

- Status: proposed (domain not registered yet)
- Date: 2026-12-04

Learners can serve arbitrary HTML from their environment. Under a kubelab.ch subdomain that content could phish learners or read cookies scoped to the parent domain.

Previews use their own registrable domain (proposed: `kubelab.run`), one subdomain per environment and port, and require the owner's session by default. The domain goes on the Public Suffix List once previews are public.
