# User experience
Status: DRAFT

## Brand identity
D-033–D-036, D-043: LogSalud is a discreet platform footer wordmark, not the practice identity. Render lowercase `logsalud` in Cabin (Google Fonts), `log` #BF6248, `salud` #396C91, without an icon. D-044 approved upright Medium 500, normal width. Use a consistent vector wordmark or a locally available font, not a fallback masquerading as the approved design. Cabin is available under SIL OFL 1.1; retain applicable license notices if distributing the font. Reference: https://fonts.google.com/specimen/Cabin ; https://fontsource.org/fonts/cabin/about . Actual font/asset integration and rendering acceptance pending. Inter remains the UI typeface. Practice logo and colors come from its own onboarding; D-034 5:2 logo guidance is unchanged.

## Applicable UI / devices / accessibility
See approved .harness/design.json triage (D-044). Staff desktop/tablet, patient mobile-first, responsive throughout; accessible labels, keyboard, focus, contrast and non-drag alternatives. Light theme only. Practice branding is configurable without duplicating component styles.

## Complete workflows and interaction states
Use PRODUCT.md approved V1 acceptance map and business defaults. Cover loading, empty, error, forbidden, validation and relevant success states in each workflow. No actual feature screens in the master kit. Finance, ARCO+P and extra compliance excluded from V1.

## Master kit reference and component index
Approved triage: .harness/design.json; actual exported code, runnable gallery, source digests and component mappings pending. Figma export is reference only until reviewed and adapted to Vue. No additional framework or unreviewed package introduced.

## Owner visual acceptance strategy
Review runnable master gallery and its required controls first. Then front-first complete mock workflow groups, exact SHA and scenario acceptance, independent QA and CI; repeat acceptance for integrated UI. No product backend until all frontend groups are verified.
