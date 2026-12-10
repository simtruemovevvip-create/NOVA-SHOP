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


## Connection settings and Webhook API

The admin page **ตั้งค่าร้านค้า** now manages Google connection values without hard-coding them in source files:

- `idsheetA`: primary NOVA SHOP database. This must contain the existing NOVA SHOP data and admin account.
- `idsheetB`–`idsheetD`: optional Google Sheets destinations for API slots B–D.
- `FOLDER_ID`: Google Drive folder for uploaded images and backups.
- `WEB_APP_URL`: deployed Apps Script URL ending in `/exec`.
- `idapiA`–`idapiD`: generated API keys for webhook intake. Keys are stored as hashes in Script Properties and shown in full only once.
- `ADMIN_PASSWORD`: change the owner password in the Security card. The password is saved as a salted hash in the Users sheet, not as plaintext.

Connection IDs and API hashes are stored in Apps Script Script Properties. Do not add secrets to this public repository. The existing single-key API continues to work through slot A for backward compatibility.

See [API_GUIDE.md](API_GUIDE.md) for setup steps, request examples, slot mapping, responses and security guidance.
