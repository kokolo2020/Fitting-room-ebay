# Fitting Room Seller Studio · Version 1 · December 19, 2026
Phone-first starter; run `python3 -m http.server 8080 --bind 127.0.0.1 --directory public` then visit http://127.0.0.1:8080.
- Capture original photos, choose a cover, record tag size and listing size separately, and use garment-specific flat measurements. Browser drafts and photos are private to this device and origin, not cloud-synced. Browser data clearing removes them.
- Manually link existing eBay items by item number without reposting them. This preview never writes to a live eBay account.
- Insights starts a recent-sold search and calculates a buy ceiling from a verified comparison, fees, postage and target profit. It does not scrape, claim to know actual hidden Best Offer prices, or fetch your personal seller stats.
- Production needs owner authentication, private persistent storage with backup, eBay seller OAuth with server-only token storage, eBay photo ingestion, category/condition validation, truthful ship-from and return/payment/shipping policies, and per-item publish confirmation with duplicate protection. Track eBay IDs and reconcile uncertain writes before retrying. Seller analytics, inbound Best Offers, and paid orders require separate account-authorized data integrations; production sold-history data access is restricted. Test in Sandbox before making any production listing.

## Tests
Run `npm run check` for the browser JavaScript syntax check. The browser smoke test uses Playwright: install dev dependencies with `npm install` and run `npx playwright install chromium`, then start the preview server on port 8095 and run `npm run test:preview`. Set `PREVIEW_URL` or `CHROMIUM_PATH` to target a different local test setup.
