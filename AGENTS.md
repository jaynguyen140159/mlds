# AGENTS.md — AI Agent Handoff Guide (`mlds`)

Read this file together with [`README.md`](./README.md) before modifying anything in this repository.

## 1. Project Overview
- **Brand & Product:** Khoi Minh Gifts — **Một Lát Đông Sơn (`mlds`)** heritage bookmark collection (`MLDS-01`..`MLDS-12`), available in Brushed Brass (`dong`, 290,000 VND) and 24K Gold-Plated Brass (`ma-vang`, 450,000 VND) with optional plain (`tron`, +0 VND) or laser-engraved `10 × 3 cm` wood base (`khac`, +30,000 VND per unique engraving design).
- **Branches:**
  - `main`: Full source code (React/Vite SPA, Express webhook bridge in `server/`, presentation slide in `public/slide/`, Google Apps Script in `docs/`).
  - `gh-pages`: Built static site (`dist/`) deployed to `https://jaynguyen140159.github.io/mlds/`.

## 2. Entry Modes (`src/App.tsx`)
1. **`/` (Default):** Renders `StaffPortal` (Staff & B2B Portal login, PIN `mlds2026` or `2026`). Users can switch to the brochure via **Quay lại Brochure**.
2. **`/?mode=brochure` (`#brochure`):** Renders the full 5-page 3D GSAP brochure & retail configurator (`Hero` → `InsideSpread` → `ProductConfigurator` step 1 → `ProductConfigurator` step 2 → `Footer`).
3. **`/?mode=story` (`?story` / `#story`):** Read-only 3-page brochure (`Hero` → `InsideSpread` with `hideOrderCta` → `Footer`), hiding the staff portal entry.
4. **`/?mode=messenger&product=<id>&psid=<psid>` (`#messenger`):** Mobile customizer (`MessengerCustomizer.tsx`) designed for Messenger Webview on Android (`tall` 3/4 popup + `MessengerExtensions.requestCloseBrowser()`) and iPhone (iOS In-App Browser / Safari full-screen + `← Messenger` deep-link fallback).
5. **`/slide/`:** Standalone interactive GSAP presentation (`public/slide/index.html`) showing the 6-slide sales & order automation workflow.

## 3. Architecture & File Map
- `index.html`: App entry HTML (`viewport-fit=cover` for iPhone safe areas + 10 engraving Google Fonts).
- `src/App.tsx`: URL mode router + brochure state (`lang`, `currentPage`, `orderSets`, `customerInfo`).
- `src/data/catalog.ts`: Single source of truth for the 12 products, materials, wood bases, `IMAGE_FRAME_PRESETS`, pricing rules, VietQR Techcombank generator, `10 × 3 cm` 762 DPI PDF export (`jspdf`), and Google Apps Script submission.
- `src/components/StaffPortal.tsx`: Internal staff order review, pending Messenger orders, and multi-line B2B quote builder.
- `src/components/QuotationPreviewModal.tsx`: A4 quotation preview and PDF download.
- `src/components/MessengerCustomizer.tsx`: Mobile-first Messenger Webview customizer.
- `src/components/BrochureBook.tsx`: 3D GSAP book shell, Floating Dock, and VI/EN switcher.
- `src/components/ProductConfigurator.tsx`: Retail 5-page order step 1 & step 2 (including VietQR & `khac-de-go-bo-X.pdf` export).
- `server/index.js`: Node.js/Express bridge between Meta Messenger Platform Webhook, `?mode=messenger` (`/api/popup-confirm`), Staff Portal (`/api/staff/confirm-order`), Google Apps Script bank email webhook (`/api/payment-webhook`), Zalo Bot Manager VNG (`sendMessage` / `sendFile`), and KiotViet Public API (`/api/kiotviet-webhook`).
- `public/slide/index.html`: Self-contained 6-slide HTML/CSS/GSAP presentation with review mode (inline text edit, SVG highlight/circle annotations, per-slide comments, `#share=...` URL state, email invite, and Confirm-to-Present mode).
- `docs/google-apps-script-order-mailer.gs`: Google Apps Script backend for order emails + laser PDF attachments.

## 4. Non-Negotiable Rules & Guardrails
- **Default homepage:** Keep `StaffPortal` as the default view on `/`, unless `mode=messenger`, `mode=brochure`, or `mode=story` / `?story` is present.
- **iOS & Android Messenger Webview (`MessengerCustomizer.tsx` & `server/index.js`):**
  - Keep `font-size: 16px` (`text-[16px]`) on all `<input>` and `<select>` elements to prevent iOS Safari auto-zoom.
  - Keep `viewport-fit=cover` in `index.html` and safe-area padding (`env(safe-area-inset-*)`).
  - Keep `webview_height_ratio: 'tall'`, `messenger_extensions: true`, and `fallback_url` in `server/index.js` so Android opens a 3/4 popup while iPhone falls back cleanly with an in-page `← Messenger` button and copyable summary.
- **Pricing & Business Logic:**
  - Unique engraving rule (`getUniqueEngravingCount` in `src/data/catalog.ts`): Multiple sets sharing the exact same engraving text and font (or "send later") are charged `+30,000 VND` once, not per unit.
  - In `StaffPortal.tsx`: Support no-deposit quotes, do NOT show "chưa bao gồm 8% VAT" on unit prices, show real engraved wood base previews, and keep shipping fee shorthand (`30` → `30,000`, `125` → `125,000`).
- **Presentation Slide (`public/slide/index.html`):**
  - Use flat brand colors (`#162423`, `#dfb25b`, `#16687a`) for toolbar/comment/share UI — do NOT use CSS gradients there.
  - Guest `#share=` mode must allow text editing, highlight/circle drawing, and commenting while locking layout and interactive Messenger/Zalo/VietQR demos.
  - Slide 3 must showcase the iPhone full-screen In-App Webview experience.
- **Paths & Secrets:**
  - Keep `base: './'` in `vite.config.ts` and relative `./images/...` / `images/...` asset paths for GitHub Pages subpath hosting (`/mlds/`).
  - Never commit `.env` or real tokens (`PAGE_ACCESS_TOKEN`, `ZALO_BOT_TOKEN`, `KIOTVIET_CLIENT_SECRET`, `INTERNAL_API_SECRET`). Only commit `server/.env.example`.

## 5. Verification & Deployment
Run all checks before pushing to `main` or deploying `gh-pages`:
```bash
npm run build                        # TypeScript (tsc -b) + Vite build (copies public/slide/ -> dist/slide/)
node --check server/index.js         # Verify webhook server syntax
node -e 'const fs=require("fs");const h=fs.readFileSync("public/slide/index.html","utf8");new Function(h.match(/<script>([\s\S]*?)<\/script>/)[1]);console.log("JS OK");'
```
Deploy built `dist/` (which already includes `dist/slide/`) + `.nojekyll` to the `gh-pages` branch via a temporary git worktree rather than editing `gh-pages` by hand.
