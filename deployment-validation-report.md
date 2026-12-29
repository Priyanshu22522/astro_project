# Deployment Validation Report

**Generated:** 2026-12-29T15:10:52Z
**Workspace:** `D:\Astro`
**Workspace commit:** `9558d04`
**Overall:** PARTIAL — public deployments and API are reachable; the requested authenticated AI/Kundli/payment journey is not yet verified, and paid upgrades are explicitly unavailable.

## Live checks

| Target | Check | Result | Notes |
|---|---|---|---|
| Render API | `GET /health` | PASS — 200 | Service reports `nakshatra-aura-api`, status `ok`. |
| Render API | `GET /ready` | PASS — 200 | Database reports `connected`. |
| Render API | Public categories, products, and plans endpoints | PASS — 200 each | Public catalog data is returned. |
| Render API | Unauthenticated usage, Kundli, and chat-quota endpoints | PASS — 401 each | Expected authentication gate; does not validate signed-in behavior. |
| Render API | CORS preflight from both Netlify origins | PASS — 204 each | Exact allowed origins returned for `https://astro-y6r4.netlify.app` and `https://nakshatra-aura.netlify.app`. |
| `nakshatra-aura.netlify.app` | HTML, main JavaScript, browser homepage, and `/plans` | PASS — 200 | Main bundle points to `https://nakshatra-aura-api.onrender.com/api/v1`; pages render. |
| `astro-y6r4.netlify.app` | HTML and main JavaScript | PASS — 200 | The main bundle did not expose a Render API or known API-base marker. Integrated browser opening returned `ERR_FAILED`, despite successful HTTP fetches. Its API connection and rendered UI remain unverified. |

Opening `/plans` in the browser also logged one HTTP 401 while the page itself rendered. The endpoint was not captured; it may be an anonymous-session refresh, so this is informational rather than a confirmed user-facing defect.

## Findings for the requested Kundli + free AI + paid upgrade flow

| Severity | Finding | Evidence / impact |
|---|---|---|
| BLOCKER | Paid plan checkout is not live. | The deployed `/plans` page states “Plan purchasing opens in Phase 5” and says Razorpay subscription checkout is not live. The workspace checkout page also states that no real payments are charged. Users can reach an upgrade prompt, but cannot complete a paid upgrade. |
| HIGH | Live AI replies are not confirmed. | The backend returns `[Test reply]` with `provider: 'test-fallback'` when neither Gemini nor OpenAI credentials are available. The previously observed live `[Test reply]` is consistent with that fallback, but current Render credentials cannot be verified through read-only checks. |
| HIGH | Real planetary Kundli calculations are not confirmed. | Without `ASTRO_API_URL` and `ASTRO_API_KEY`, the workspace adapter deliberately saves a sample chart (`isSample: true`); the AI prompt warns against inventing planetary placements. |
| HIGH | Free-question policy is inconsistent across the live UI and workspace code. | The deployed homepage advertises one free question per day. The workspace chat API and its tests use five free questions before a 402 paywall; a separate daily-quota backend route defaults to one per day when no setting exists. Confirm and unify the intended policy. |
| HIGH | The two Netlify sites may not be deploying the same application/API configuration. | `nakshatra-aura.netlify.app`’s bundle targets the Render API. The `astro-y6r4.netlify.app` entry bundle did not reveal that API target. Earlier repository inspection found the latter Netlify site connected to `krshanu9901-bit/astro`, not this workspace’s `Priyanshu22522/astro_project`; its current source connection was not changed during this validation. |

## Not tested

- Signed-in registration/login, Kundli creation, chat responses, quota exhaustion, and the 402 paywall. These require creating or using a production account and would write production data and consume AI calls.
- Whether Gemini/OpenAI, an astrology provider, email/SMS delivery, or Razorpay credentials are currently configured in Render.
- Any real payment. No charge was attempted.
- Vercel; no Vercel deployment URL was provided for this validation.

## Recommended next actions

1. Decide which Netlify domain is the production frontend and ensure that site is connected to the intended repository and Render API.
2. Choose the free allowance (one question per day or five questions total) and align the deployed UI, active API route, and quota settings.
3. Configure a Gemini or OpenAI key for real AI replies, and an astrology/ephemeris provider if real chart placements are required. Never share secret values in chat.
4. Implement and verify the subscription checkout/entitlement flow using Razorpay test mode before enabling live charges.
5. After approval, run the signed-in production journey with a temporary account, limited AI prompts, and no real payment; clean up any test data where supported.
