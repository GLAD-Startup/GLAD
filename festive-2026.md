---
trigger: always_on
---

# Festive 2026 sprint — GLAD Studio

## Context
- Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4 with CSS-first @theme tokens in src/app/globals.css (no tailwind.config.js), GSAP + ScrollTrigger, Lenis driven by the GSAP ticker.
- The Christmas layer lives in src/components/christmas/ (ChristmasSnow.tsx, SnowCap.tsx, ChristmasElements.tsx) and is mounted globally in src/app/layout.tsx.
- Content lives in src/data/*.ts (site, work, products, testimonials, process, values, engagement, insights, faq). Take copy and numbers from there.
- Brand: minimal editorial, warm off-white. Tokens: --bg #FBFBF9, --fg #0A0A0B, --accent #4E6B00, --accent-bright #C6F000. Fonts: General Sans, Noto Sans Devanagari.

## Constraints
- Gate every festive change behind the single festive switch (src/lib/festive.ts once it exists) so the theme can be removed in one place.
- Respect prefers-reduced-motion: no new motion without a static fallback.
- No new npm dependencies or downloaded files without asking me first.
- Never invent statistics, client names, quotes, prices, dates or offers. If content is missing, leave a clearly marked TODO and tell me.
- Do not change layout, copy or behaviour outside the current task's scope.
- Mark decorative SVGs and canvases aria-hidden. Keep keyboard focus visible.
- Anything that depends on the date, localStorage or window must resolve after mount, with no hydration mismatch and no flash.

## Done means
- npx tsc --noEmit, npx eslint src and npx next build all pass.
- Verified in the browser at 375px, 810px and 1440px with screenshots, plus a short recording of any interaction.
- The walkthrough lists every changed file.