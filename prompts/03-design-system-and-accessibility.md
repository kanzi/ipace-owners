# Design System and Accessibility Prompt

Refine the visual system and accessibility baseline for the I-PACE Owners' Advocacy Group website.

## Responsive images

Use responsive picture sources with sizes matching the homepage columns, page container and update article width. Prioritise hero images, preserve alt text and defer inline story photos with native lazy loading.

## Goal

Create a calm, credible, technical-feeling public site that is mobile-first, accessible, and easy to maintain without a CSS framework.

## Page spacing

On standard pages and forms, leave 20px on phones and up to 32px on wider screens
between the page header or hero and the start of the content at default text size.
Avoid adding a first heading margin to the section padding. Keep later heading
spacing and the separate update article layout. Check About Us and Join at 390,
1085 and 1440px with VISUAL_FOCUS=spacing make test-visual.

## CSS rules

- Put all CSS in `src/assets/css/site.css`.
- Serve public HTML and non-interactive `/assets/` with `Cache-Control: no-cache`. This retains a
  local copy but requires browser revalidation with Firebase Hosting before reuse, allowing standard
  HTTP validators such as ETags to deliver an unchanged asset efficiently.
- Serve `/admin/**`, `/member/**`, `/assets/css/**`, and `/assets/js/**` with
  `Cache-Control: no-store, max-age=0`. These authenticated UI routes and their active UI assets
  must never be restored from an old browser cache after a deployment. Do not add legacy `Pragma`:
  it is not needed for modern HTTPS clients and does not fix a still-open document.
- Do not add Tailwind, Bootstrap, utility-first frameworks, Sass, PostCSS, or a CSS build step.
- Structure the stylesheet in this order:
  1. Modern reset
  2. Design tokens
  3. Base typography
  4. Layout utilities
  5. Components
  6. Print styles
- Prefer reusable component classes over inline styles.
- Use CSS custom properties for color, spacing, typography, shadows, radii, layout widths, and transitions.
- Homepage hero media should be integrated as part of the first-viewport experience, not added as a disconnected decorative card.
- For brand/product/vehicle imagery, use licensed, original, or generated bitmap assets only; do not use manufacturer logos, badges, watermarks, or copyrighted press imagery.
- Favicon artwork should be simple, legible at small sizes, aligned with the navy/teal palette, and free of Jaguar/JLR logos or badges. It should read as an I-PACE-style low electric crossover silhouette rather than a generic upright car.
- Cookie/privacy notices should be compact, dismissible, keyboard accessible, and should not obscure primary form actions on common laptop viewports.
- On small iOS/mobile viewports, the contextual Member/Admin breadcrumb must remain one compact,
  unnumbered row; it must never fall back to ordered-list markers or push page content below the
  fold. The open mobile drawer must be scrollable rather than consume the full page, and every
  drawer link, section label, and identity button needs explicit WCAG-AA contrast against navy.
- Inline SVG decorative marks must carry their essential fill and stroke attributes in the SVG
  itself, rather than relying only on stylesheet inheritance through `<use>` instances. Give
  intrinsically square marks an explicit width and height as a fallback for older Safari layout.
  If their layout is essential to comprehension, include minimal inline layout fallbacks for the
  SVG, its count, and its label so a Safari CSS failure cannot separate the count from the mark.
- Cookie/privacy notices must not depend on JavaScript for disclosure: include a no-JavaScript
  fallback with a privacy-policy link, while using JavaScript only to persist dismissal. The
  no-JavaScript fallback should sit in the page flow rather than permanently overlaying the
  viewport.

## Design tokens

Use this palette unless there is a deliberate product reason to change it:

- Background: `#f7f8fb`
- Surface: `#ffffff`
- Surface muted: `#eef2f7`
- Text: `#111827`
- Text muted: `#4b5563`
- Border: `#d9e1ea`
- Primary/navy: `#12324a`
- Primary dark: `#0b2233`
- Accent/teal: `#0f766e`
- Accent soft: `#ccfbf1`
- Warning/amber: `#b45309`
- Danger/red: `#b91c1c`
- Success/green: `#15803d`
- Focus outline: `#2563eb`

## Accessibility requirements

For layout, navigation, visibility, responsive, or interaction changes, source-level tests are
not sufficient. Render the affected pages in Chrome at representative desktop and mobile
viewports, reveal deterministic authenticated/admin fixtures without production credentials,
inspect the screenshots, and assert critical geometry, visibility, disabled states, and absence
of horizontal overflow. Treat screenshots as review artifacts, not as a substitute for semantic
and behavioural assertions.

- Use semantic landmarks and heading order.
- Include a skip link.
- Ensure visible focus states on links, buttons, form controls, and nav items.
- Ensure color contrast meets WCAG AA.
- Respect `prefers-reduced-motion`.
- Do not rely on color alone to communicate meaning.
- Use labels, legends, fieldsets, hints, and alert regions for forms.
- Hidden form steps must not leave focusable controls in the tab order.
- Mobile navigation must expose correct `aria-expanded`, `aria-controls`, and labels.

## Components to support

- Header and responsive navigation.
- Mobile nav drawer.
- Footer.
- Hero.
- Hero media/image layout.
- Page header.
- Buttons and button variants.
- Cards.
- Callouts.
- Badges.
- Form controls.
- Progress indicators.
- Dashboard/stat/chart panels.
- Auth-gate panels.
- Cookie/privacy notice.

## Validation

- Run `make build`.
- Manually review narrow and desktop layouts.
- Check keyboard access for header navigation, mobile nav, forms, and auth-gated actions.

## Cookie notice

Keep the heading and explanation above the wrapping row of privacy and consent controls at every viewport width. Preserve the desktop bottom-right position and allow scrolling on small screens.
