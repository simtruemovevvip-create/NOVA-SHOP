# NOVA SHOP v1.3.47

Google Apps Script multi-vendor marketplace.

## Apps Script source files
- `index` — HTML frontend (CSS and client-side JavaScript included).
- `code.gs` — Google Apps Script backend.

## Storefront update
- Shopee-inspired light storefront with navy shop identity panel and six store statistics.
- Horizontal category tabs with an overflow menu.
- Six-column desktop product cards, responsive tablet/mobile layout.
- Discount labels, promo ribbon, product status, pricing, ratings and sold count.
- Optional product video playback from HTTPS video URLs or Google Drive preview URLs.
- Shop follow/chat actions remain connected to the existing marketplace services.

## Deploy
1. Open the existing Apps Script project.
2. Replace the HTML file used by `doGet()` (normally named `index`) and `code.gs`.
3. Save, then Deploy → Manage deployments → Edit → New version → Deploy.
4. Open the existing Web App URL ending in `/exec`.

Keep the existing Spreadsheet ID, Drive Folder ID and Script Properties. Do not run `setupSystem()` again for this storefront-only update.
