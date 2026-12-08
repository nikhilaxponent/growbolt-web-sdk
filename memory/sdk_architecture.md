---
name: sdk-architecture
description: Renderer pattern, SDKContext DI, Phase 1 refactor decisions for GrowBolt Web SDK
metadata:
  type: project
---

Phase 1 refactor (2026-08) introduced Renderer abstraction and React DI.
Phase 3 (2026-09-02): added `renderMode: "external-browser"` as a third Renderer strategy.

**external-browser mode — how it works:**
1. `ExternalBrowserRenderer.open()` (in `src/renderers/external-browser/`) calls `POST /api/v1/sdk/launch-token/` (SdkToken auth) → gets short-lived opaque token
2. Builds URL: `offerwall.html?lt=<token>` — no apiKey, no sub4 in URL; sub4 bound to token server-side
3. Opens via `openExternalUrl()` (existing utility, handles Android/iOS/RN/browser)
4. Emits `widget_opened` immediately; `visibilitychange` fires `widget_closed` when user returns
5. Offerwall bundle detects `?lt=` → creates `StandaloneSDKService` (no bridge) → calls backend with `Authorization: SdkLaunch <token>`

**Tracking / attribution contract for external-browser:**
Backend's SdkLaunch handler on redeemOffer MUST embed sub4 in returned URLs (resolved from token). `buildAttributedUrl` sees `sdk.sub4 = null` → skips client-side append → URL unchanged. Attribution identical to iframe/inline mode.

**Fire-and-forget limitations:**
- `widget_opened` fires when URL is handed to OS (not on page load)
- `widget_closed` fires on `visibilitychange` (not on `GB_CLOSE`)
- In-offerwall events (offer_click) do NOT propagate back to host SDK

**New files:** `src/renderers/external-browser/ExternalBrowserRenderer.ts`, `src/iframe-host/StandaloneSDKService.ts`
**Modified:** `src/types/sdk.ts` (renderMode union), `src/services/api/endpoints.ts` (SDK_LAUNCH_TOKEN), `src/renderers/RendererFactory.ts`, `src/iframe-host/index.tsx` (standalone routing on ?lt=)

Phase 1 refactor (2026-08) introduced Renderer abstraction and React dependency injection.

**Key new files:**
- `src/types/service.ts` — `SDKService` interface (subset of `GrowBoltSDK` that UI needs)
- `src/ui/context/SDKContext.tsx` — React context holding `SDKService | null`
- `src/ui/hooks/useSDK.ts` — `useSDK()` hook; throws if no provider
- `src/renderers/RendererInterface.ts` — `Renderer` contract for Phase 2
- `src/renderers/inline/InlineRenderer.ts` — wraps React tree in `SDKContext.Provider`; extracted from widget.ts

**Call chain:**
`SDK.openOfferwall(opts, this)` → `widget.openOfferwall(opts, service)` → `InlineRenderer.open(service, opts)` → renders `<SDKContext.Provider value={service}><SDKLauncher/></SDKContext.Provider>`

**Why:** All 6 React components (`SDKLauncher`, `SDKModalPage`, `SDKDetailsPage`, `ProgressPage`, `OfferCard`, `SDKFilterBar`) were calling `window.GrowBolt` directly, which would break inside an iframe (different window).

**`sdkState.apiClient` fix:** Changed from `any` to `ApiClient | undefined`. All 5 `(sdkState as any).apiClient` casts in `SDK.ts` are removed. Missing apiClient is now a compile-time error, not a silent runtime undefined.

**Phase 2 readiness:** `IframeRenderer` implements `Renderer`, passes a `postMessage` proxy as `SDKService`. Components are already context-aware; no UI changes needed.

**Dev server:** `App.tsx` wraps `SDKLauncher` in `SDKContext.Provider` with `window.GrowBolt` as the value so `npm run dev` still works.

**Why:** Build to `dist/sdk.js` — zero behavior change verified by same bundle size (2,454.77 kB) and zero tsc errors.
