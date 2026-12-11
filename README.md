# NOVA SHOP v1.4.3

Google Apps Script multi-vendor marketplace.

## Apps Script source files
- `index` — HTML frontend and CSS.
- `client` — HTML file containing the client-side JavaScript source (plain JS only, no `<script>` tags). The backend serves it as a separate JavaScript asset to avoid large-inline-script HtmlService loading errors.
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
2. Replace the HTML file named `index` and the script file `code.gs`.
3. Create (or replace) an **HTML file named exactly `client`** and paste the contents of the repository's `client` file into it. Do not add `<script>` or `</script>` tags around its contents.
4. Save all three files. The `doGet()` handler serves `client` through a separate `ContentService.MimeType.JAVASCRIPT` endpoint at `/exec?asset=client`.
5. In the Apps Script editor, run an owner-only setup/diagnostic function if Google requests new permissions, and approve the requested scopes.
6. Deploy → Manage deployments → Edit → New version → Deploy.
7. Open the existing Web App URL ending in `/exec` and hard refresh the browser.

Keep the existing Spreadsheet ID, Drive Folder ID and Script Properties. Do not run `setupSystem()` again for this storefront-only update.


## Connection settings and Webhook API

The admin page **ตั้งค่าร้านค้า** now manages Google connection values without hard-coding them in source files:

- `idsheetA`: primary NOVA SHOP database. This must contain the existing NOVA SHOP data and admin account.
- `idsheetB`–`idsheetD`: optional Google Sheets destinations for API slots B–D.
- `FOLDER_ID`: Google Drive folder for uploaded images and backups.
- `WEB_APP_URL`: deployed Apps Script URL ending in `/exec`.
- `idapiA`–`idapiD`: generated API keys for webhook intake. Keys are stored as hashes in Script Properties and shown in full only once.
- `ADMIN_PASSWORD`: change the owner password in the Security card. The password is saved as a salted hash in the Users sheet, not as plaintext.

ADMIN primary IDs and legacy API hashes are stored in Apps Script Script Properties; role-specific FOLDER ID and WEB APP URL values are stored in the ADMIN database's ConnectionProfiles tab. Tenant API IDs are stored as hashes in TenantConnections. Do not add secrets to this public repository. The existing single-key API continues to work through slot A for backward compatibility.

See [API_GUIDE.md](API_GUIDE.md) for setup steps, request examples, slot mapping, responses and security guidance.

## Fixed connection settings by role (v1.4.3)

The **ตั้งค่าระบบ** page displays three fixed role cards:
- **เจ้าของระบบ (ADMIN)** — editable primary SHEET ID, FOLDER ID and WEB APP URL.
- **ลูกค้า (CUSTOMER)** — editable CUSTOMER SHEET ID, FOLDER ID and WEB APP URL.
- **ฐานข้อมูลร้านค้าแยกรายร้าน** — each shop displays editable SHEET ID, FOLDER ID and WEB APP URL.

There is no longer an **เพิ่มการเชื่อมต่อ** action or multiple-profile editor. Replace the old values directly in the inputs and save that role card. For CUSTOMER/VENDOR, changing to a different SHEET ID copies the scoped records into the new sheet and rotates that tenant's API ID; the new API ID is shown once for copying. Leaving the SHEET ID unchanged updates the FOLDER ID and WEB APP URL without rotating the API ID.

The primary database keeps one active ConnectionProfiles row per role, used to store the role-specific folder and Web App URL. The schema migrates automatically when the updated code.gs opens the database. After replacing the three source files, run authorizeConnectionProfileServices() once in the Apps Script editor and approve the requested Drive and external-request permissions. New image uploads, payment proof files and chat attachments use the role's FOLDER ID; ADMIN backups use the ADMIN folder. If no role-specific folder is configured, the global FOLDER_ID remains the fallback.

## Loading large client-side code

The frontend JavaScript is deliberately kept in a separate Apps Script HTML file named `client`. The web app's `doGet(e)` returns this file as JavaScript through ContentService when requested with `?asset=client`. This keeps the main HtmlService document substantially smaller and avoids known Google Apps Script `userCodeAppPanel` syntax errors reported with large HTML payloads. Do not paste the client code back into the large inline script block in `index`.
