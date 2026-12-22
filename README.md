# Fitting Room eBay — Capture V2
**December 22, 2026**

Fitting Room is a phone-first workspace for photographing clothing, recording its fit and condition, and preparing an eBay listing without re-entering the same details.

| Tab | Available in this preview | Not yet connected |
| --- | --- | --- |
| Capture | Camera or gallery, 24 original photos, cover, garment-specific measurements, condition and item specifics, quantity, offers, actual ship-from, packaging, returns, and a generated listing preview | Cloud backup and eBay photo transfer |
| My Listings | Link an existing eBay item without reposting | Live publishing, views, buyer offers, and paid orders |
| Insights | eBay sold-search shortcut, saved manual comparison, and a maximum buy-price calculator | Automatic sales history and category-wide sourcing rankings |

The browser does not publish to eBay. Drafts remain in this browser’s IndexedDB; this public repository contains source code only, not your data or credentials. See [PREVIEW.md](PREVIEW.md) to run it locally.

## Voice Capture
After photos, dictate length, chest, shoulder, sleeve and neck in that order or name a field to correct. Condition, USD item price and buyer shipping can follow as labeled fields. Review exactly what was heard, then apply and save. The browser’s voice service may process speech remotely; this app does not save audio or the transcript. Use your keyboard’s microphone or type if the browser’s voice button is unavailable.

## eBay integration prerequisites
Test against eBay Sandbox before adding any production publishing. Use server-side seller OAuth, the right seller permissions and marketplace, and saved shipping, payment, and return policies for the real ship-from location. Keep listing IDs and reconciliation state before retrying any interrupted publish. Use [eBay Product Research](https://www.ebay.com/help/selling/selling-tools/product-research?id=4853) for actual sold prices; automatic sold-data access is separate and restricted.
