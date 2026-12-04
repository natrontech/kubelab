---
paths:
  - "apps/web/src/**"
---
- Svelte 5 runes, TypeScript strict, Tailwind 4 tokens from `app.css`. No new UI library without an ADR.
- Every page has empty, loading and error states. WCAG 2.2 AA: labels, focus rings, contrast, keyboard paths.
- Copy is plain English in the component. German comes later with Paraglide.
- Content Markdown is trusted repo content, rendered on the server. Text from users is never rendered as HTML.
