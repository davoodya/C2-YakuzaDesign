# DavoodSec GitHub Pages Documentation Theme

This repository's documentation layout is designed as a reusable GitHub Pages theme template.

## Included

- Things Obsidian Theme-inspired dark and light palettes and Markdown styling (`assets/css/style.css`).
- Dark mode by default, with a persistent Light/Dark switch (`localStorage` key: `docs-theme`).
- Responsive documentation sidebar, generated table of contents, breadcrumbs, and developer footer.
- Mermaid rendering with pan, zoom, fit, and reset controls.
- SEO-friendly page titles, descriptions, canonical URLs, Open Graph metadata, and descriptive links.

## Reuse in another repository

1. Copy `_layouts/default.html`, `assets/css/style.css`, and the relevant `_config.yml` settings.
2. Update `url`, `baseurl`, `title`, `description`, `repository`, sidebar page links, and footer repository URL for the target repository.
3. Add `layout: default` and a descriptive `title` to each Markdown page's YAML front matter.
4. Keep Mermaid source blocks fenced as ` ```mermaid `.
5. GitHub Pages should use the `github-pages` compatible plugin set. The current project uses `jekyll-relative-links`.

## Theme attribution

The visual palette and Markdown conventions are adapted from Things Obsidian Theme v2.2.4 by [@colineckert](https://github.com/colineckert/obsidian-things), based on the `theme.css` supplied for this project. This is a web-focused adaptation; Obsidian editor-only selectors are not included.
