# Fitting Room: eBay adapter, Sandbox only

`ebay.mjs` is a server-side, dependency-free Node 22+ module. Never send a seller token to the phone, import this module in the browser, check credentials into GitHub, or call it from an unauthenticated route. The demo does not need to expose a publishing endpoint.

Example server-side integration, after an authenticated seller reviews and approves a draft:

```js
import { createSandboxEbay } from "./ebay.mjs";

const ebay = createSandboxEbay({
  // Reads EBAY_SANDBOX_ACCESS_TOKEN if omitted.
  accessToken: sellerSandboxAccessToken,
  marketplaceId: "EBAY_US",
  onProgress: persistCheckpoint, // Resolve only after the checkpoint is durable.
});
const receipt = await ebay.publishFixedPrice({
  sku: item.stableSku,
  title: item.title,
  description: item.description,
  condition: "USED_GOOD",
  aspects: { Brand: [item.brand], Size: [item.size], Type: ["T-Shirt"] },
  imageUrls: item.sandboxImageUrls, // HTTPS URLs eBay can read; no private drafts exposed.
  categoryId: item.ebayCategoryId,
  price: { value: "9.99", currency: "USD" },
  merchantLocationKey: sellerSettings.inventoryLocationKey,
  policies: {
    fulfillmentPolicyId: sellerSettings.fulfillmentPolicyId,
    paymentPolicyId: sellerSettings.paymentPolicyId,
    returnPolicyId: sellerSettings.returnPolicyId,
  },
  publishState: item.ebay?.phase,
  offerId: item.ebay?.offerId,
  listingId: item.ebay?.listingId,
});
```

Use a distinct stable SKU per physical item and a durable per-seller/SKU lock across server instances, not just the adapter's same-process lock. A seller Sandbox user token with the Sell Inventory scope, a registered Sandbox inventory location with the actual ship-from address, valid Sandbox policy IDs, and the category's required item specifics are prerequisites. Use approved, eBay-readable image delivery. The adapter checks for an existing fixed-price offer first, recovers a confirmed live listing without re-posting, reuses an unpublished offer when safe, and records the offer ID before a publish request. An unconfirmed write is not blindly retried: reconcile the SKU/offer against eBay first. Keep the stored eBay Marketplace and seller identity with this checkpoint. The first run must be in a single seller test account with no production inventory. The Inventory API's listings may need revisions through the API rather than Seller Hub.

Run `node --test ebay.test.mjs`. Tests mock eBay and make no live network requests. This module does not perform OAuth consent/refresh, photo hosting, seller policy creation, private storage, listing stats, or sold comps; those require separate adapters and permissions. The limited-release sold history API is not assumed. Photo URLs above are placeholders.

Official references: [Inventory workflow](https://developer.ebay.com/api-docs/sell/static/inventory/inventory-item-to-offer.html), [required publish fields](https://developer.ebay.com/api-docs/sell/static/inventory/publishing-offers.html), [managing offers](https://developer.ebay.com/api-docs/sell/static/inventory/managing-offers.html).
