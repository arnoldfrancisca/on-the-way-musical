# On My Way Home (onmywayhome.nl)

Cloudflare Pages project on-the-way-musical. Static site in publish/, Pages Functions in functions/ (D1 binding in wrangler.toml, LIST_TOKEN is a Pages secret, never in git).

Deploy from repo root: npx wrangler pages deploy publish --project-name=on-the-way-musical --branch=main
