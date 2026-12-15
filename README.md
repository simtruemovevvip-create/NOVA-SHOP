# NOVA SHOP v1.9.5 — Chat Loading Scope Fix

## What's New in v1.9.5

- Fixed the scope of `chatWorkspaceLoadingSkeletonMarkup()` and `dataTableLoadingSkeletonMarkup()`; they are now available to both vendor and owner workspaces.
- Fixed the admin module renderer structure so loading states do not cause a `ReferenceError` before the chat API is called.
- No database schema migration is required for this fix.


## What's New in v1.9.4

- Fixed vendor inbox filtering for customers who later open their own shop and are promoted to the vendor role.
- Existing `customer_shop` conversations continue to identify the original customer by the sender role and ID recorded when the conversation started.
- Preserved ownership checks: vendors can still access only conversations belonging to their own shop, and customer-initiated conversations remain required.


## What's New in v1.9.3

- Added a lightweight public banner snapshot endpoint for active platform and shop banners.
- Storefront and shop pages refresh published banners automatically; banner changes propagate without a full page reload.
- Owner banner-request queue and vendor request history refresh automatically while their banner pages are open.
- Owner preview of a shop refreshes the shop profile, products, and banners automatically.
- Added a **ดูหน้าร้าน** action to the owner-side product detail panel.


## v1.9.2 — Owner-managed shop banners with request queue
- Added a Google Sheets `BannerRequests` table, created automatically through the schema-version migration.
- Shops can submit a banner request with an image, headline, target link, placement, preferred display period, and a note; each shop can see only its own request history.
- Added an owner-only review queue. Approving a request creates an active `ShopBanners` record; rejecting requires a reason that is visible in the shop's request history.
- Kept all shop-banner publishing, status changes, deletion, and appearance settings restricted to the platform owner at the server API layer.
- Recorded submission and review actions in the activity log.

## Previous release — NOVA SHOP v1.9.1 — Configured Brand Identity and Header Cleanup

## v1.9.1 — Storefront brand identity and cleanup
- Removed the Featured/Promo action from the sticky header and removed the horizontal divider between the utility and main header bars.
- Removed the homepage newsletter signup panel and its unused submit/loading handler.
- Header, footer, login modal, pre-auth screens, page titles, official-store view, and related customer-facing labels now read the platform name and official-store logo from saved Settings / Google Sheets data. Empty values remain hidden instead of showing hardcoded NOVA SHOP or Online Store placeholders.
- Added a lightweight public identity endpoint for the pre-auth login screen and normalized Google Drive logo URLs before rendering.
- Removed the seeded NOVA Official Store name/description from new official-store records and suppresses the old generated name when no configured platform name exists.

## v1.9.0 — Minimal White/Blue Sticky Header

## v1.9.0 — Storefront Sticky Header
- Rebuilt the customer-facing sticky header as a 34px utility bar and an 80px main search bar in a centered 1200px container.
- Added seller links, download and social shortcuts, notification and language indicators, and guest/member account actions.
- Added an optional platform logo image with a storefront-icon fallback, a 48px brand tile, and the Online Store / ร้านค้าออนไลน์ label.
- Updated the search control to a 44px light-gray field with a 42 × 36px blue search button; added vertical Featured and Cart actions with a red live cart-count badge.
- Hid the top utility bar on small screens and rearranged the main header into a responsive two-row layout.

## v1.8.9 — Responsive Shopee-style Hero Banner

## v1.8.9 — Hero Banner sizing and responsive layout
- Set the desktop hero wrapper to a 1200 × 235 proportion with a 795 × 235 main carousel and a 400 × 235 side-banner column, using 5px gaps.
- Set each side banner to a 400 × 115 proportion and 2px corner radius; banner images use `object-fit: cover`.
- Kept the existing autoplay, hover arrows, and pagination controls; arrows use a translucent black background and active dots use `#EE4D2D`.
- Added a mobile layout that preserves each banner's aspect ratio and places the two side banners side by side.

## v1.8.8 — Integrated Marketplace Homepage
- Replaced the storefront header with a full-width sticky utility bar and main search/cart header. The top bar includes Seller Centre, app information, social, notifications, help and the guest/member account state.
- Added popular search terms, a promotional hero carousel with two side banners, and an eight-item quick-links row.
- Added dynamic 2-row category paging, an active Flash Sale product strip (up to six products), a six-column Daily Discover grid, and a multi-column customer-service footer.
- Flash Sale expiry and quota/sold values are exposed from active Google Sheets FlashDeals rows for countdown and progress display; the storefront does not insert fake products.
- Homepage styling is responsive for desktop, tablet and mobile. The owner and shop workspaces keep their existing dashboard styling.


## v1.8.7 — Full-page Dashboard Skeleton with Shimmer
- Added a full-viewport workspace loading skeleton with a profile/sidebar, search header, eight summary cards arranged as four columns by two rows, and a four-column table with six placeholder rows.
- Light mode uses a `#F8FAFC` canvas, white cards and `#E2E8F0` shimmer bars. Dark mode uses `#0d1117`, `#161b22`, and a `#1f242c` to `#30363d` shimmer.
- The skeleton appears immediately on Owner/Shop entry and when an Auto route resumes a saved Admin/Vendor workspace; it is replaced by the selected page once session validation and page data loading finish.
- Dashboard module loading now uses the specified 8-card and 4-column by 6-row table skeleton. Reduced-motion preferences are respected.

## v1.8.6 — Load only the current page after refresh
- The Auto entry validates the saved authenticated route before requesting public storefront data. Admin/Vendor refreshes load only the saved workspace module.
- Vendor workspace startup uses `getVendorModuleData(token, module)` to read only the tables needed by the selected tab; chat data stays in its chat workspace endpoint.
- Customer account refresh loads account data directly without first downloading the public product catalogue.
- Auto Admin/Vendor refresh uses the lightweight Pre-Auth bootstrap and does not start the storefront data path first.

## v1.8.5 — Resume current page after refresh
- Persist the authenticated user's current view, selected Admin/Vendor tab, and active chat context before page refresh or unload.
- Restore the same view and workspace panel after session validation and data loading, including the previous scroll position where available.
- Resume data is scoped to the matching user ID and role; logout and expired sessions continue to clear the saved route.

## v1.8.4 — Unified Loading States
- Skeleton shimmer covers the customer product catalogue, admin tables/dashboard panels, and initial shop/admin/customer chat loads.
- Skeleton colors follow the active page theme: Light `#E2E8F0` with `#F8FAFC` shimmer; Dark `#161B22` with `#21262D` shimmer.
- A fixed, non-blocking 3px top progress indicator (`#2563EB`) appears during page/tab navigation and local filter/table updates.
- Async action buttons retain the inline spinner and duplicate-click guard. Optimistic actions update immediately without a spinner/pending toast and roll back if the save fails.
- Loading feedback is presentation only; it does not change Apps Script / Google Sheets processing time. Existing database sheets and schema remain unchanged.

## v1.8.3 — แยกทางเข้า เร่งการโหลด และแสดงผลการกดปุ่มทันที
- Code.gs route ผ่าน doGet(e) ตาม URL Parameter: ?role=customer, ?role=shop และ ?role=admin
- App_Customer.html, App_Shop.html และ App_Owner.html เป็นหน้าเริ่มต้นแยกตามบทบาท โดยใช้ include('Style') และ include('Script') ร่วมกัน
- Style.html เก็บ CSS กลาง โดยหน้า Customer include CSS ตั้งแต่เริ่ม ส่วน Shop/Owner โหลด CSS ผ่าน asset stylejs หลังตรวจ Session หรือ Login ผ่านแล้ว; Script.html เลือกตัวโหลด Pre-Auth หรือ runtime ตามบทบาท; Script_PreAuth.html เป็น Login/Session bundle ขนาดเล็ก และ Script_Runtime.html เป็น SPA หลัก
- Shop/Owner initial HTML no longer embeds the 350 KB shared stylesheet or downloads the 450 KB SPA runtime before login. The initial path loads the small Pre-Auth bundle; the shared stylesheet and SPA runtime load only after a valid session or successful login.
- CUSTOMER keeps the public storefront-first experience and still loads the shared storefront CSS/runtime and public catalogue during initial startup. Further customer storefront code-splitting remains a separate optimization.
- ค่า role เลือกหน้า UI เท่านั้น ไม่ได้ให้สิทธิ์เข้าถึงข้อมูล: APIs ฝั่ง Code.gs ยังคงตรวจสอบ Session และ role ด้วยระบบเดิม
- หากเปิด /exec โดยไม่ระบุ role จะใช้โหมด auto เพื่อรักษาการเข้าใช้งานเดิม และเลือก workspace จาก role จริงหลังเข้าสู่ระบบ โดยไม่บังคับเปลี่ยน URL
- การเปลี่ยนหน้าและการบันทึกแบบ Optimistic UI เดิมยังทำงานใน SPA; ข้อมูลบัญชีและโมดูลจะโหลดตาม role/หน้าที่เปิด
- ไฟล์ code, index และ client ที่ไม่มีนามสกุลใน root เป็น Legacy snapshots สำหรับอ้างอิง ไม่ใช่ไฟล์หลักที่ต้องนำเข้า Apps Script เมื่อใช้โครงสร้าง v1.8.2
- v1.8.1 performance: Shop/Owner entry pages show login without loading the public catalogue; existing Shop/Owner sessions are checked through the lightweight `getSessionIdentity()` endpoint.
- Login reuses the trusted user returned by `loginUser()`; it no longer reloads the full public catalogue after authentication. Owner Dashboard loads without the full Account page payload.
- `getAdminModuleData()` reads module-specific sheets lazily, and repeated table reads within one request are memoized. User/session lookups use targeted column searches; row updates preserve all unmodified cells.
- Browser console logs `[NOVA PERF]` RPC durations (function name and elapsed milliseconds only), including Pre-Auth login/session requests, to help identify remaining slow endpoints.
- v1.8.3 interaction feedback: delegated action buttons show an inline spinner while their asynchronous action is pending, are disabled to prevent duplicate clicks, and restore their original label/state on completion or error.
- Owner navigation shows an explicit loading panel while a previously uncached module is fetched; returning to a module whose request is already in flight keeps the loading state visible.
- Existing form-submit loading and optimistic updates remain in place. This feedback makes waiting visible; it does not change the processing time of slow Google Sheets operations.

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
- `Code.gs` — Google Apps Script backend, doGet(e), include(filename), authentication and existing Sheets APIs.
- `App_Customer.html` — customer Marketplace entry page.
- `App_Shop.html` — vendor/shop workspace entry page.
- `App_Owner.html` — admin/owner workspace entry page.
- `Style.html` — shared CSS for all three role entry pages.
- `Script.html` — shared JavaScript loader.
- `Script_Runtime.html` — existing Marketplace SPA runtime served separately as a JavaScript asset.
- The extensionless `index`, `code` and `client` files are legacy snapshots and are not the active v1.8.0 Apps Script source files.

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

## Deploy — Google Apps Script

1. เปิด Apps Script project เดิมที่ผูกกับ Google Sheets หลักของ NOVA SHOP
2. เปิด Script file Code.gs เดิมแล้วแทนที่เนื้อหาด้วยไฟล์ Code.gs จาก repository (ถ้ายังไม่มีจึงค่อยสร้างใหม่ ห้ามเก็บ Code.gs เก่าสองชุดที่มีฟังก์ชันซ้ำกัน)
3. เพิ่ม HTML files ให้ตรงชื่อ: App_Customer, App_Shop, App_Owner, Style, Script และ Script_Runtime (Apps Script จะแสดงนามสกุล .html ให้อัตโนมัติ)
4. คง Script Properties, Spreadsheet ID, Drive Folder ID และข้อมูลชีตเดิมไว้ ไม่ต้องสร้างฐานข้อมูลใหม่
5. Deploy → Manage deployments → Edit → New version → Deploy
6. ใช้ URL สำหรับแต่ละบทบาท:
   - ลูกค้า: /exec?role=customer
   - ร้านค้า: /exec?role=shop
   - เจ้าของระบบ: /exec?role=admin
   - /exec โดยไม่ระบุ role จะใช้การตรวจ role หลังเข้าสู่ระบบแบบอัตโนมัติ

role เป็นเพียงตัวเลือกหน้าเริ่มต้น ระบบยังต้องเข้าสู่ระบบด้วยบัญชีจริง และ backend จะตรวจสิทธิ์ก่อนอ่าน/แก้ไขข้อมูลทุกครั้ง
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

The primary database keeps one active ConnectionProfiles row per role, used to store the role-specific folder and Web App URL. The tenant schema migrates automatically per connected spreadsheet version; no need to run setupSystem() again. After updating `Code.gs`, run `authorizeConnectionProfileServices()` once in the Apps Script editor if Google requests Drive/external-request scopes. New image uploads and files use the role's FOLDER ID; ADMIN backups use the ADMIN folder. If no role-specific folder is configured, the global FOLDER_ID remains the fallback.

## Loading large client-side code

The frontend JavaScript is deliberately kept in the separate Apps Script HTML file `Script_Runtime.html`. The web app's `doGet(e)` returns this file as JavaScript through ContentService when requested with `?asset=runtime` (the former `?asset=client` endpoint is retained as an alias). This keeps the main HtmlService document smaller. Do not paste the runtime back into a large inline script block in the role templates.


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

## Canonical Apps Script file map (v1.8.2)

```text
Code.gs
App_Customer.html
App_Shop.html
App_Owner.html
Style.html
Script.html
Script_PreAuth.html
Script_Runtime.html
```

### URL routing
- /exec?role=customer — Marketplace และบัญชีลูกค้า
- /exec?role=shop — ศูนย์จัดการร้านค้า (internal role: vendor)
- /exec?role=admin — เจ้าของระบบ / Admin Console
- /exec — โหมดอัตโนมัติ รองรับ URL เดิมและเลือก workspace จาก role หลังเข้าสู่ระบบ

### Shared files
- Style.html — CSS ที่ใช้ร่วมกันทั้งสามพื้นที่
- Script.html — shared runtime loader
- Script_Runtime.html — existing Marketplace SPA runtime (served separately as JavaScript)

ไฟล์ extensionless code, index และ client ยังคงอยู่ใน repository เพื่ออ้างอิงย้อนหลัง แต่ให้ใช้ไฟล์ canonical ด้านบนเมื่อตั้งค่า Apps Script v1.8.0
