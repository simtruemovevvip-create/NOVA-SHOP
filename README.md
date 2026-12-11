# NOVA SHOP v1.7.0

## v1.7.0 — Modular HTML + Lazy Loading
- The active Apps Script entry point is now `Index.html`, with CSS in `Style.html` and the JavaScript runtime in `Script.html`.
- `Code.gs` provides `include(filename)` and serves `Script.html` as a separate JavaScript asset to keep the initial HTML response small.
- Each menu has a `Page_*.html` file with a page-shell template and a matching loading template. The ADMIN/VENDOR/customer account/public storefront render through those per-page shells, then the module renderer fills the page when data arrives.
- ADMIN modules use the existing per-module client cache, and `getAdminModuleData()` reads only the sheets needed by the active module. VENDOR modules use `getVendorModuleData(token, module)` with a separate per-module client cache.
- ADMIN/VENDOR startup uses `getWorkspaceBootstrap(token)` and a slim account response. Product, order, chat and payout lists are loaded only for the currently selected workspace module. CUSTOMER startup uses `getAccountSummary(token)` and loads full account history only when Account, Cart or Chat is opened.
- Customer storefront and account flows keep the existing data APIs. The full public catalog is fetched only when the public storefront is opened from an ADMIN/VENDOR workspace.
- Google Sheets remains the source of truth. No local database or demo records are added.


## v1.6.0
- User roles are read-only; manual customer/vendor role changes are disabled in the UI and backend.
- Existing customers can apply to open a shop from Account. Their role remains `customer` while pending or rejected.
- Approving a shop automatically changes its owner role to `vendor`; the seller workspace is available after approval. Vendor sign-ups also remain customers until approval.
- Rejected customer applications can be edited and resubmitted without creating a duplicate shop record.


## v1.5.9
- The User & Permissions directory now labels the first column **ชื่อ** and shows only the saved member name as a clickable text link.
- Passwords remain salted/hashed; the existing admin reset flow sets a temporary password and forces the member to change it at next login.


Google Apps Script multi-vendor marketplace.

## Apps Script source files
- `Index.html` — main document structure and includes for shared/page templates.
- `Style.html` — complete CSS, including responsive layouts and skeleton states.
- `Script.html` — complete client-side JavaScript runtime, served as a separate asset.
- `Page_*.html` — per-menu shell and loading templates (Dashboard, Products, Chat, Orders, Settings, vendor pages, Account and Store).
- `Code.gs` — Google Apps Script backend, `include(filename)`, workspace bootstrap and page-specific data endpoints.
- Legacy `index` and `client` files are retained for reference; the active Web App entry point uses `Index.html` and `Script.html`.

## Storefront update
- Shopee-inspired light storefront with navy shop identity panel and six store statistics.
- Horizontal category tabs with an overflow menu.
- Full public shop storefront with six shop metrics, follow/chat actions, and six-column product cards.
- Member detail cards have no internal separator rules, aligned key-value rows and quick actions; user, customer, seller and product names open their relevant detail views.
- Admin password reset sets `aa123456`, revokes existing sessions and forces the member to choose a new password at next login. Passwords remain salted hashes and are never stored or displayed as plaintext.
- Shop follows are stored in the `ShopFollows` Google Sheets tab; schema updates are created automatically by the backend version migration.
- Product cards support optional HTTPS video URLs; the product editor stores them in the `Products.video_url` column.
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

## Fixed connection settings by role (v1.5.4)

The **ตั้งค่าระบบ** page displays three fixed role cards:
- **เจ้าของระบบ (ADMIN)** — primary SHEET ID, FOLDER ID and WEB APP URL.
- **ลูกค้า (CUSTOMER)** — one shared SHEET ID for all customer accounts, plus its own FOLDER ID and WEB APP URL.
- **ฐานข้อมูลร้านค้าแยกรายร้าน** — each shop has its own SHEET ID, FOLDER ID and WEB APP URL.

Replace the old values directly in the inputs and save that role card. For CUSTOMER/VENDOR, changing to a different SHEET ID migrates the scoped operational data into the new sheet and rotates that tenant's API ID; the new API ID is shown once. Leaving the SHEET ID unchanged only updates the folder and URL.

## Data ownership and transaction source of truth

The three spreadsheets have different responsibilities:

- **ADMIN (canonical marketplace database):** user authentication and security, shop/product catalogue, stock, all `Orders`, `OrderItems`, `Payments`, `ReturnRequests`, `Reviews`, refunds and platform reporting. The current schema stores one order row per shop under a shared checkout group; ADMIN remains the only authoritative transaction ledger.
- **CUSTOMER (shared customer database):** `Customers`, `CustomerAddresses`, `Carts`, `CartItems`, `Wishlists`, `WishlistItems`, `CustomerNotifications`, `CustomerPreferences`, and `CustomerActivity`. All customer accounts share this spreadsheet, with every row scoped by `user_id`. Password hashes, session tokens, reset codes and 2FA secrets stay in ADMIN.
- **VENDOR (one spreadsheet per shop):** the shop profile, product catalogue, inventory logs, payout requests, shop preferences and shop chat/CRM data. Vendor order and payment views are filtered from the canonical ADMIN `Orders` and `Payments` tables by `shop_id`; the system no longer creates fresh order/payment/return/review copies in vendor spreadsheets.

If a CUSTOMER database is not connected yet, the backend temporarily reads/writes the legacy customer cart and preferences in ADMIN for backward compatibility. Once CUSTOMER is connected, cart, wishlist, customer preferences, addresses, notifications and customer activity use CUSTOMER directly. Account authentication and order creation still validate against ADMIN. Checkout reads the customer's cart from CUSTOMER, then writes the order, order items, payment and stock changes in ADMIN; the selected cart rows are removed from CUSTOMER.

When an existing CUSTOMER spreadsheet is upgraded, the schema migration moves former per-product wishlist rows into `Wishlists` + `WishlistItems`, attaches old cart rows to `Carts`, and carries forward customer preferences/profile details. When replacing the CUSTOMER SHEET ID, the migration copies customer-owned records from the previous CUSTOMER sheet and legacy customer-owned records from ADMIN, but does not copy orders/payments/returns/reviews out of ADMIN.

The primary database keeps one active ConnectionProfiles row per role, used to store the role-specific folder and Web App URL. The tenant schema migrates automatically per connected spreadsheet version; no need to run setupSystem() again. After updating `code.gs`, run `authorizeConnectionProfileServices()` once in the Apps Script editor if Google requests Drive/external-request scopes. New image uploads and files use the role's FOLDER ID; ADMIN backups use the ADMIN folder. If no role-specific folder is configured, the global FOLDER_ID remains the fallback.

## Loading large client-side code

The frontend JavaScript is deliberately kept in a separate Apps Script HTML file named `client`. The web app's `doGet(e)` returns this file as JavaScript through ContentService when requested with `?asset=client`. This keeps the main HtmlService document substantially smaller and avoids known Google Apps Script `userCodeAppPanel` syntax errors reported with large HTML payloads. Do not paste the client code back into the large inline script block in `index`.


**Legacy data note:** If older CUSTOMER/VENDOR spreadsheets already contain `Orders`, `OrderItems`, `Payments`, `ReturnRequests` or `Reviews` tabs from the previous mirror design, version 1.5.0 leaves those tabs untouched to avoid deleting historical data. They are no longer authoritative or updated by the new flow. After taking a backup and confirming ADMIN contains the full transaction history, an administrator may archive those old tabs manually.
## General and system settings (v1.5.4)

- The admin sidebar now groups **ตั้งค่าทั่วไป**, **ตั้งค่าประกาศ**, and **ตั้งค่าระบบ** under **การตั้งค่า**.
- General settings contains platform identity, language/timezone, commerce rules, support contact, and registration settings.
- System settings contains the ADMIN, shared CUSTOMER, and per-shop VENDOR database connection cards.
- System settings keep three role-based database cards: ADMIN, shared CUSTOMER, and per-shop VENDOR.

## Announcement manager and role targeting (v1.5.4)

- **ตั้งค่าประกาศ** is a list-first page with a blue **＋ สร้างประกาศใหม่** action, an immediate status switch, and edit/delete controls.
- The editor opens in a slide-over drawer. CUSTOMER can use only `Top Announcement Bar` and `Popup Modal`; VENDOR can use only `Inline Alert` and `Scrolling Marquee / News Ticker Bar`.
- Announcement images upload to Google Drive using the existing image upload service. Each notice can include a destination URL, display schedule, and a live preview.
- Audience is selected as `customer` or `vendor`. CUSTOMER notices render in selected customer pages; VENDOR notices render below the workspace navbar in selected shop-admin tabs and on the shop-admin account page. The VENDOR ticker uses a colored background and larger text.
- New `Announcements` columns are `display_mode`, `image_url`, `target_url`, `audience`, and `page_target`. Page targeting supports all relevant pages or a specific home, account, order history, dashboard, products, orders, chats, payouts, or shop settings page. Existing notice rows are preserved; legacy `all` audience rows are filtered by each role's permitted display modes.

## Role-specific announcement placements (v1.5.4)

- CUSTOMER display formats: `top_bar`, `popup`; page targets: `all`, `home`, `account`, `orders`.
- VENDOR display formats: `inline`, `marquee`; page targets: `all`, `overview`, `products`, `orders`, `chats`, `payouts`, `shop`, `account`.
- VENDOR inline/ticker notices render immediately below the workspace navbar. Ticker color and text size vary by notice type.

## Modular Apps Script file map
```text
Code.gs
Index.html
Style.html
Script.html
Page_Dashboard.html
Page_Products.html
Page_Categories.html
Page_Inventory.html
Page_Orders.html
Page_Payments.html
Page_Shipping.html
Page_Customers.html
Page_Sellers.html
Page_Chat.html
Page_OfficialStore.html
Page_OfficialProducts.html
Page_OfficialOrders.html
Page_OfficialChat.html
Page_FlashDeals.html
Page_Returns.html
Page_Payouts.html
Page_Promotions.html
Page_Coupons.html
Page_Reviews.html
Page_Banners.html
Page_Reports.html
Page_GeneralSettings.html
Page_Announcements.html
Page_StoreSettings.html
Page_Roles.html
Page_Activity.html
Page_Subscribers.html
Page_DemoData.html
Page_Backups.html
Page_VendorOverview.html
Page_VendorProducts.html
Page_VendorOrders.html
Page_VendorChat.html
Page_VendorPayouts.html
Page_VendorShop.html
Page_PublicStore.html
Page_Account.html
```

`index` and `client` are retained as legacy source files; the active Web App now serves `Index.html` and `Script.html`.
