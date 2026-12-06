# FixDesk — UI/UX design system and visual identity specification

> Provided by the project owner on 2026-12-05. This is the target design
> standard for the whole product. Implementation status is tracked at the end
> of this file.

Act as a senior product designer and UI/UX engineer working alongside the full-stack engineering team.

The application must have a consistent, professional visual identity. Do not generate generic AI-looking interfaces, random colour combinations, inconsistent typography or decorative elements without a design purpose.

## 1. Brand direction

Product: FixDesk

Product category: B2B SaaS repair management and parts sourcing platform.

Brand personality:

- Professional.
- Trustworthy.
- Modern.
- Efficient.
- Clear.
- Technology-oriented.

The visual identity should communicate reliability and operational efficiency.

## 2. Typography

Primary font: Inter.

Use next/font to load and optimise the font.

Typography scale:

- Marketing hero: 48–60px, weight 700.
- Marketing section heading: 32–40px, weight 650–700.
- Dashboard heading: 26–30px, weight 600.
- Section heading: 20–22px, weight 600.
- Card heading: 16–18px, weight 600.
- Body: 14–16px, weight 400.
- Table text: 13–14px, weight 400.
- Labels: 12–13px, weight 500.
- Helper text: 12px, weight 400.

Use consistent line heights and letter spacing. Avoid excessive font weights and unnecessary uppercase text.

## 3. Primary colour palette

- Navy: #111827
- Primary blue: #2563EB
- Main background: #F8FAFC
- Surface: #FFFFFF
- Secondary text: #64748B
- Border: #E2E8F0

Semantic colours:

- Success: #16A34A
- Warning: #D97706
- Error: #DC2626
- Information: #0D9488

Prepare dark-mode tokens:

- Background: #0B1120
- Surface: #111827
- Elevated surface: #1E293B
- Primary text: #F8FAFC
- Secondary text: #94A3B8
- Border: #334155
- Primary accent: #60A5FA

Create reusable CSS variables and semantic design tokens. Do not hardcode colour values independently throughout components.

## 4. Layout and spacing

Use a 4px-based spacing scale:

4, 8, 12, 16, 20, 24, 32, 40, 48 and 64px.

Desktop sidebar: approximately 250–260px.

Top navigation: approximately 64–72px.

Main content: fluid layout with a maximum width around 1440px.

Cards: 20–24px padding and 10–14px corner radius.

Buttons and form controls: 40–44px height.

Use responsive layouts and avoid horizontal overflow.

## 5. Iconography

Use Lucide React as the standard icon library.

Use consistent icon sizing:

- Navigation: 18–20px.
- Inline actions: 16px.
- Empty-state illustrations: larger as needed.

Use a consistent stroke weight.

Do not combine unrelated icon families.

Do not use emojis as substitutes for interface icons.

Do not use random icons simply to decorate cards.

## 6. Asset management

Use SVG illustrations where appropriate.

Use local assets in a structured public/assets directory.

Suggested structure:

```
public/
  assets/
    brand/
    illustrations/
    icons/
    images/
    backgrounds/
    product-mockups/
```

Use stock images only where they add meaningful value.

Avoid using large stock photographs inside operational dashboard pages.

For decorative backgrounds, prefer subtle CSS gradients, SVG patterns or carefully controlled background graphics.

Use 3D assets selectively on the public marketing website. Do not sacrifice dashboard readability or performance for 3D effects.

Check the licence and commercial-use permissions of external assets before including them.

## 7. Interface component standards

Build reusable components for:

- Buttons.
- Inputs.
- Selects.
- Textareas.
- Cards.
- Dialogs.
- Dropdowns.
- Tables.
- Pagination.
- Status badges.
- Tabs.
- Tooltips.
- Breadcrumbs.
- Toast notifications.
- Loading skeletons.
- Empty states.
- Confirmation dialogs.

All components must have consistent spacing, sizing, typography, borders, colours and interaction states.

Provide hover, focus, active, disabled, loading and error states where relevant.

## 8. Interaction design

Use subtle and purposeful interactions.

Examples:

- Sidebar navigation active state.
- Button hover and pressed states.
- Smooth dialog transitions.
- Dropdown animations.
- Table row hover states.
- Loading indicators.
- Toast notifications.

Avoid unnecessary animations and excessive motion.

Respect reduced-motion preferences.

Do not use animation to hide slow or broken functionality.

## 9. Accessibility

Maintain readable contrast.

Use semantic HTML.

Use keyboard-accessible controls.

Provide visible focus indicators.

Use descriptive form labels.

Do not rely on colour alone to communicate repair status.

Provide accessible feedback for validation errors.

## 10. Product experiences

Create two design experiences:

A. Public marketing website:

- Premium landing page.
- Clear hero section.
- Product screenshots or mockups.
- Feature explanations.
- Workflow explanation.
- Supplier section.
- Pricing section.
- Sign-in and registration navigation.

B. Authenticated SaaS application:

- Responsive sidebar.
- Top navigation.
- Dashboard.
- Customer management.
- Repair management.
- Parts requests.
- Supplier quotations.
- Payment records.
- Reports.
- Settings.

The public website can use more visual storytelling. The authenticated application must prioritise usability, consistency and information density.

## 11. Design implementation process

Before implementing all screens:

1. Establish colour tokens.
2. Establish typography tokens.
3. Establish spacing and sizing tokens.
4. Build the application shell.
5. Build reusable components.
6. Build the dashboard.
7. Build the repair workflow screens.
8. Build supplier screens.
9. Build public marketing pages.
10. Test mobile and desktop responsiveness.

Do not implement all pages with independent styling decisions.

## 12. Design quality gate

Before declaring a screen complete, inspect:

- Typography hierarchy.
- Colour consistency.
- Spacing consistency.
- Alignment.
- Responsive behaviour.
- Accessibility.
- Form usability.
- Empty states.
- Loading states.
- Error states.
- Hover and focus states.
- Visual consistency with the rest of the product.

The result must feel like a coherent commercial SaaS application, not a collection of unrelated generated pages.

---

## Implementation status (maintained by engineering)

Current app (Phase 3) vs this specification:

| Item                 | Spec                            | Current                                                                                                                                                                              |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Font                 | Inter                           | Inter via next/font (compliant)                                                                                                                                                      |
| Colour palette       | Section 3 hex values            | Exact values, light + dark tokens (compliant)                                                                                                                                        |
| Colour tokens        | CSS variables, no hardcoded hex | CSS variables (compliant)                                                                                                                                                            |
| Sidebar width        | 250–260px                       | 256px (compliant)                                                                                                                                                                    |
| Top navigation       | 64–72px                         | 64px (compliant)                                                                                                                                                                     |
| Buttons / inputs     | 40–44px                         | 40px default, 44px large (compliant)                                                                                                                                                 |
| Card radius          | 10–14px                         | 14px (compliant)                                                                                                                                                                     |
| Content max width    | ~1440px                         | 1440px (compliant)                                                                                                                                                                   |
| Icons                | Lucide only, 18–20px navigation | Lucide only, 18px navigation (compliant)                                                                                                                                             |
| Reduced motion       | Respect preference              | Global prefers-reduced-motion rule                                                                                                                                                   |
| Components           | Section 7 list                  | Built: buttons, inputs, selects, textareas, cards, tables, pagination, status badges, tooltips, toasts, skeletons, empty states, confirmation dialogs. Not yet: tabs, dropdown menus |
| Marketing website    | Required                        | Not started (`/` redirects to dashboard)                                                                                                                                             |
| public/assets layout | Structured folders              | Not created                                                                                                                                                                          |
