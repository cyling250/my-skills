---
name: ui-design
description: "Unified UI/UX design suite (7 sub-skills merged). Covers the full design workflow for web, mobile, and desktop: UI/UX design intelligence — style selection, color palettes, typography and font pairing, layout, interaction patterns, accessibility, charts, animation, stack-specific guidance (searchable local databases); interface implementation with shadcn/ui (Radix + Tailwind), Tailwind utility styling, responsive layouts, dark mode, accessible components (dialogs, forms, tables, navigation); design tokens (primitive→semantic→component), CSS variables, spacing/typography scales, component specs, design-to-code handoff; brand identity, brand voice, brand guidelines and assets; logo design and AI logo generation, corporate identity program (CIP), icon design, banner design for social/ads/web/print, social media photos; HTML presentations and pitch decks. Use when designing, building, reviewing, or fixing any interface or visual asset — pages, components, design systems, posters, logos, banners, icons, slides, brand materials — even when the user doesn't say 'design'."
argument-hint: "[design-type] [context]"
license: MIT
metadata:
  author: "claudekit suite + community ui-ux-pro-max; merged locally 2026-11-28"
  version: "1.0.0"
---

# UI Design (Merged Suite)

Seven design skills merged under one entry: the claudekit suite (design, design-system, ui-styling, brand, banner-design, slides) plus the community skill ui-ux-pro-max. Each sub-skill keeps its own references, scripts, and data, read on demand.

## Routing

Read the matched sub-skill's SKILL.md, then follow it for the task. Several can apply to one job — read each that does.

| Task | Sub-skill | Entry file |
|------|-----------|------------|
| UI/UX design decisions: style/color/typography selection, UX review, accessibility, charts, animation, stack-specific guidance | ui-ux-pro-max | `ui-ux-pro-max/SKILL.md` |
| Build interfaces: shadcn/ui components, Tailwind CSS, responsive layout, dark mode, canvas visuals | ui-styling | `ui-styling/SKILL.md` |
| Design tokens, CSS variables, component specs, Tailwind theme config | design-system | `design-system/SKILL.md` |
| Brand voice, identity, asset management, brand guidelines | brand | `brand/SKILL.md` |
| Logo design & AI generation, CIP, banners, icons, social photos; also routes to the sub-skills above | design | `design/SKILL.md` |
| Banner/cover/hero images for social media, ads, web, print | banner-design | `banner-design/SKILL.md` |
| HTML presentations and pitch decks (Chart.js) | slides | `slides/SKILL.md` |

Typical splits: a landing page = ui-ux-pro-max (decisions) + ui-styling (implementation) + design-system (tokens); a brand launch = brand (identity) + design (logo/CIP) + banner-design (assets).

## Path Conventions

All paths inside a sub-skill's SKILL.md — `references/`, `scripts/`, `data/`, and `../<sibling>/...` — are relative to **that sub-skill's own directory**, not to this entry directory and not to the user's project. Example: the logo search script lives at `<this-skill-base>/design/scripts/logo/search.py`; from `design/SKILL.md` it reads `scripts/logo/search.py`, and design-system scripts reach their sibling via `../ui-styling/...`.

The six claudekit sub-skills were shipped as one bundled suite and cross-reference each other through `../<skill>/` paths; inside ui-design/ those references remain valid unchanged. When running sub-skill scripts, keep the working directory at the user's project root — scripts read and write project files (`docs/`, `assets/`, `src/`) relative to it.
