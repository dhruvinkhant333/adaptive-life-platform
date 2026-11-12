# ALP Design System

**Product:** Adaptive Life Platform  
**Guiding visual identity:** Refined Minimalism  
**Foundation:** Existing semantic theme tokens and shared CSS

## 1. Design philosophy

ALP should feel calm, capable, purposeful and human-designed.

Refined minimalism means removing unnecessary visual noise while retaining
the information, controls and feedback people need to use the product.

The interface should be polished without looking decorative, generic,
overly futuristic or artificially complex.

The design system should support different functional modules without
forcing every module into an identical layout.

## 2. Product identity

- ALP has its own product identity and visual language.
- The established dark foundation uses navy and charcoal surfaces.
- Blue and teal are part of the restrained accent direction.
- A complementary light theme remains supported.
- User-configurable appearance preferences must be respected.
- Do not copy another product's branding, logo or proprietary assets.

Current default theme values are defined in `src/themes/tokens.css`.
They are implementation defaults, not permission to hardcode those
colors throughout new components.

## 3. Theme tokens

The theme stylesheet is imported from `src/main.tsx`.

Prefer the existing semantic variables:

| Purpose | Existing token |
|---|---|
| Main background | `--bg` |
| Standard surface | `--surface` |
| Raised surface | `--raised` |
| Raised hover surface | `--raised-hover` |
| Borders and separators | `--line` |
| Primary text | `--fg` |
| Secondary text | `--muted` |
| Subtle text | `--subtle` |
| User accent | `--accent` |
| Text on accent | `--on-accent` |
| Accent hover | `--accent-hover` |
| Accent background | `--accent-soft` |
| Accent border | `--accent-border` |
| Success | `--success` |
| Warning | `--warn` |
| Supporting highlight | `--gold`, `--purple` |
| Category colors | `--c-academic`, `--c-fitness`, `--c-mind` |
| Shared radius | `--radius` |
| Shared shadow | `--shadow` |

Use semantic tokens instead of scattering arbitrary color values.
Introduce a new token only when it represents a reusable design concept.

The light theme has its own semantic values. New UI must be checked in
both themes rather than assuming dark-theme values will work everywhere.

Some existing component styles use contextual or one-off values. Do not
perform a global color replacement without reviewing their purpose.

## 4. Typography

- The current bundled typeface is Plus Jakarta Sans.
- Preserve the existing local font delivery.
- Maintain a clear hierarchy between page titles, section headings,
  component titles, body copy, metadata and helper text.
- Use readable line heights and deliberate text wrapping.
- Use tabular numerals for timers and values where alignment matters.
- Respect the user's font-scale preference.
- Avoid shrinking important labels merely to fit a crowded layout.

## 5. Layout and spacing

- Use intentional whitespace to establish hierarchy and separate tasks.
- Align related content consistently.
- Keep controls and content from colliding at narrow widths.
- Preserve readable maximum widths for long-form content.
- Let functional modules choose layouts that fit their purpose.
- Do not add cards, panels, borders or separators without a clear reason.
- Avoid repeated summary information that does not support a decision.

The existing stylesheet contains established spacing and sizing conventions.
There is not yet a documented universal spacing-token scale. Do not invent
a new scale or refactor existing values as part of unrelated features.

## 6. Components and surfaces

Before creating a component or visual pattern:

1. Search for an existing shared component or CSS convention.
2. Reuse it when its behavior and appearance are appropriate.
3. Extend semantic tokens when the concept is genuinely reusable.
4. Keep module-specific styles close to the module where practical.
5. Avoid creating near-identical controls with slightly different behavior.

Cards, panels, dialogs, buttons, tabs, inputs, empty states and navigation
should share coherent interaction and visual behavior.

Use gradients, shadows and emphasis sparingly. A visual effect should
support hierarchy or feedback rather than exist for decoration alone.

## 7. Interaction and motion

- Actions should have understandable labels and predictable outcomes.
- Hover, active, selected, disabled, loading and focus states should be
  distinguishable.
- Use subtle motion for meaningful feedback.
- Do not animate every state change.
- Preserve the existing reduced-motion behavior.
- Pointer interactions must have appropriate keyboard alternatives.
- Avoid relying on color alone to communicate status.

## 8. Responsive design

ALP must adapt to desktop, tablet and mobile.

- Mobile is an intentional layout, not a compressed desktop layout.
- Preserve access to primary actions and navigation.
- Prevent horizontal overflow and clipped controls.
- Let content reflow, stack or change presentation when appropriate.
- Keep touch interactions comfortable.
- Consider widget resizing, grid density and long labels at narrow widths.

Existing CSS uses component-specific breakpoints. Review the surrounding
layout before adding or changing a media query. Do not force every
component to use one global breakpoint when its content needs differ.

## 9. Accessibility

- Use semantic HTML and meaningful accessible names.
- Support keyboard navigation and visible focus.
- Use labels and descriptions for form controls.
- Preserve dialog focus behavior and Escape handling.
- Maintain sufficient text and control contrast in both themes.
- Provide non-color cues for status and selection.
- Respect reduced-motion preferences.
- Check zoom, text scaling and narrow-screen usability.

## 10. Required interface states

Design and verify the relevant states for each feature:

- Initial or loading state.
- Normal populated state.
- Empty state with a useful next action where appropriate.
- Validation and error state.
- Disabled or unavailable state.
- Selected, active and completed states.
- Success or confirmation feedback for important actions.

Do not show fabricated metrics or placeholder data as real user information.

## 11. Design review

Before accepting a visual change, ask:

1. Does it still look like ALP?
2. Is the most important information immediately understandable?
3. Does each visual element serve a purpose?
4. Is the hierarchy clear without excessive decoration?
5. Does it work in both themes?
6. Does it adapt across relevant screen sizes?
7. Can it be used with a keyboard and assistive technology?
8. Does the content remain readable at the user's font scale?

## 12. Change policy

Improve the design system incrementally.

Do not split or rewrite `tokens.css`, replace the styling approach,
change the default dashboard or redesign unrelated modules as part
of a bounded feature.

A larger design-system refactor requires a separate audit, scope,
visual regression plan and product-owner approval.
