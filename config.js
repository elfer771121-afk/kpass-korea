/* K-FreePass runtime config — optional, zero-cost hooks.
 *
 * Everything below is OFF by default: no ads, no affiliate banners, and no
 * feedback submission until you fill in a URL. Edit this file, save, and
 * redeploy (or just commit it) to turn options on.
 * Full instructions: README.md → "Monetization hooks" and
 * "Feedback & update requests".
 */
window.KPASS_CONFIG = {
  /* Optional “Support K-FreePass ($1)” link — OFF by default.
   *
   * Paste a support/tip page URL (Gumroad, Ko-fi, Buy Me a Coffee …) and a small,
   * low-pressure “☕ Support K-FreePass ($1)” pill appears at the end of the footer
   * (translated in 한국어 · 日本語 · 中文 like the rest of the UI).
   *   supportUrl: "https://elferspark.gumroad.com/coffee"
   * Leave it empty ("") and the footer shows no support link at all — the app
   * keeps its “free · no account” promise and asks nothing of the visitor.
   */
  supportUrl: "https://elferspark.gumroad.com/coffee",

  /* Feedback & Update Requests — privacy-safe, no backend needed.
   *
   * Leave empty ("") and the app's Feedback dialog works as a copyable
   * summary only (no personal email or phone is ever shown or collected).
   *
   * GitHub Issues (recommended):
   *   feedbackUrl: "https://github.com/<owner>/<repo>/issues/new?labels=feedback"
   *   → the dialog builds a new issue with the category, a short title and
   *     the feedback summary prefilled. Nothing is posted until the user
   *     presses GitHub's own Submit button.
   *   → the repo must be public (or the visitor needs access); issues are
   *     public, so the dialog warns people not to include personal details.
   *
   * Anonymous Google Form (or any https form page):
   *   feedbackUrl: "https://docs.google.com/forms/d/e/<form-id>/viewform"
   *   → the dialog copies the summary to the clipboard and opens the form
   *     in a new tab so the visitor can paste it (no prefilled entry IDs
   *     needed; set the form to not collect emails).
   *
   * See README.md → "Feedback & update requests" for the periodic triage
   * workflow (check issues → verify → update the app → reply).
   */
  feedbackUrl: "https://github.com/elfer771121-afk/kpass-korea/issues/new?labels=feedback",

  /* Google AdSense — fill in your publisher ID and ad-unit slot IDs.
   * Example:
   *   adsense: {
   *     client: "ca-pub-1234567890123456",
   *     slots: {
   *       "apps-bottom": "1111111111",
   *       "survival-bottom": "2222222222"
   *     }
   *   }
   * Leave client empty ("") to keep ads off.
   */
  adsense: {
    client: "",
    slots: {
      "apps-bottom": "",
      "survival-bottom": ""
    }
  },

  /* Travel affiliate / partner banners (e.g. eSIM, tours, transfer). Shown only after you add entries.
   * Each entry: { slot, label, text, url, cta }
   * Example:
   *   { slot: "apps-bottom", label: "Partner", text: "Korea eSIM — data ready before you land.",
   *     url: "https://example.com/affiliate-link", cta: "View eSIM plans" }
   * Links are rendered with rel="sponsored noopener noreferrer" and an ad label.
   */
  affiliate: []
};
