# Yakuza C2 Documentation — Jekyll Theme Template

A reusable, responsive documentation website for GitHub Pages. The visual system is inspired by the **Things** Obsidian theme by [@colineckert](https://github.com/colineckert/obsidian-things), adapted for the web and Markdown rendering.

## Included features

- Dark theme by default and a working Dark/Light switch.
- Theme preference saved in `localStorage` (`docs-theme`).
- Things-inspired Markdown typography, colors, code blocks, tables, callouts, and heading hierarchy.
- Responsive navigation sidebar driven by `_data/navigation.yml`.
- Automatic breadcrumbs and a generated, scroll-aware table of contents.
- Full-width, multi-column footer below both the sidebar and article, including social icons and contact links.
- Mermaid diagrams with zoom, fit, and reset controls.
- SEO metadata, canonical URLs, Open Graph tags, and responsive layout.
- Jekyll defaults so newly added Markdown pages use the shared layout automatically.

## Use this as a template for another Markdown project

1. Copy the complete contents of this archive into the root of a GitHub repository.
2. Edit `_config.yml`: update `title`, `description`, `url`, `baseurl`, `author`, and `repository`.
3. Edit `_data/navigation.yml` to define the sidebar groups and links. The `url` should match the generated page URL; `match` is a short unique fragment of the page URL used to highlight the active item.
4. Edit the footer profile, social URLs, email addresses, and project links in `_layouts/default.html`.
5. Add or replace Markdown files. The shared `default` layout is applied through `_config.yml` defaults, so new `.md` files do not need front matter. Add front matter only when you need a custom title, description, language, or permalink:

   ```yaml
   ---
   title: My Documentation Page
   description: A short search-engine description.
   ---
   ```

6. Add a Mermaid diagram using a fenced code block:

   ````markdown
   ```mermaid
   flowchart TD
     A[Start] --> B[Finish]
   ```
   ````

7. Enable GitHub Pages from the repository's deployment branch/folder and wait for the Pages build to complete.

## Project structure

```text
.
├── _config.yml
├── _data/
│   └── navigation.yml
├── _layouts/
│   └── default.html
├── assets/
│   ├── css/style.css
│   └── js/
│       ├── docs.js
│       └── theme.js
├── *.md
└── README.md
```

## Theme behavior

- Default: `dark`.
- Stored preference: `localStorage['docs-theme']` (`dark` or `light`).
- The theme button updates `data-theme` on the root HTML element and the CSS variables respond immediately.
- If browser storage is blocked, the switch still works for the current page view; the preference simply cannot persist.

## Attribution

The Things theme is created by [Colin Eckert](https://github.com/colineckert) and distributed at [colineckert/obsidian-things](https://github.com/colineckert/obsidian-things). This project uses an independently adapted web stylesheet and does not bundle Obsidian's application-specific CSS.
