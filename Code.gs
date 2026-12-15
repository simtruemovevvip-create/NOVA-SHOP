/**
 * NOVA SHOP Marketplace - Google Apps Script backend
 * Database: Google Sheets | Product images: Google Drive
 * Install: run setupSystem() once from the Apps Script editor.
 */
// -----------------------------------------------------------------------------
// CONNECTION CONFIGURATION
// ใส่ค่า ID ของ Google Sheets / Web App URL / Google Drive Folder ได้ที่นี่
// หากเว้นว่าง ระบบจะใช้ค่าเดิมจาก Script Properties อัตโนมัติ
// SHEET_ID: ใช้ Spreadsheet ID (ไม่ใช่ชื่อไฟล์)
// WEB_APP_URL: ใช้ URL ที่ Deploy แล้วและลงท้ายด้วย /exec
// FOLDER_ID: ใช้ Google Drive Folder ID สำหรับเก็บรูปสินค้า/ไฟล์สำรอง
// ADMIN_PASSWORD is changed in the admin Settings page and is never stored in source code.
// setupSystem() generates a one-time random initial password and writes it to the Execution log.
// -----------------------------------------------------------------------------
// Runtime configuration is stored in Script Properties and managed from the admin UI.
const SHEET_ID = '';
const WEB_APP_URL = '';
const FOLDER_ID = '';

// In-memory row cache reused inside one Apps Script request to avoid repeated full-sheet reads.
var NOVA_REQUEST_RECORD_CACHE = Object.create(null);
function resetRequestRecordCache_() {
  NOVA_REQUEST_RECORD_CACHE = Object.create(null);
}
function invalidateRequestRecordCache_(ss, table) {
  delete NOVA_REQUEST_RECORD_CACHE[String(ss.getId()) + '::' + String(table)];
}

const APP_CONFIG = {
  NAME: 'NOVA SHOP',
  APP_VERSION: '1.9.4',
  VERSION: '1.9.4',
  SESSION_HOURS: 24,
  MAX_IMAGE_BYTES: 3 * 1024 * 1024,
  DEFAULT_COMMISSION: 5,
  INITIAL_ADMIN_EMAIL: '' // Optional: enter your email before running setupSystem().
};

const TABLES = {
  Settings: ['key','value','updated_at'],
  Users: ['user_id','email','password_hash','salt','name','phone','wallet_balance','role','status','created_at','updated_at','username','two_factor_enabled','two_factor_secret','must_change_password','gender','birth_date'],
  AccountEmailChanges: ['change_id','user_id','target_email','code_hash','expires_at','attempts','used','created_at'],
  Sessions: ['session_id','user_id','token_hash','expires_at','created_at','last_seen_at','status','user_agent','device_label'],
  PasswordResets: ['reset_id','user_id','code_hash','expires_at','attempts','used','created_at'],
  Shops: ['shop_id','owner_user_id','shop_name','slug','description','logo_url','cover_url','commission_rate','balance','status','is_official','is_demo','created_at','updated_at'],
  ShopFollows: ['follow_id','user_id','shop_id','status','created_at','updated_at'],
  Categories: ['category_id','name','slug','parent_id','status','sort_order','created_at'],
  Products: ['product_id','shop_id','category_id','category_name','name','slug','description','price','compare_at_price','stock','sku','image_url','video_url','gallery_json','status','featured','is_demo','created_at','updated_at'],
  CartItems: ['cart_item_id','user_id','product_id','quantity','updated_at'],
  Orders: ['order_id','checkout_group_id','customer_id','shop_id','subtotal','shipping_fee','discount_amount','total_amount','commission_amount','vendor_net_amount','shipping_name','shipping_phone','shipping_address','payment_method','payment_status','status','shipping_carrier','tracking_number','is_pinned','note','balance_credited','created_at','updated_at'],
  OrderStatusHistory: ['history_id','order_id','status','note','created_by','created_role','created_at'],
  OrderItems: ['order_item_id','order_id','product_id','product_name','product_image','unit_price','quantity','line_total','created_at'],
  Payments: ['payment_id','order_id','method','amount','status','reference','proof_url','created_at','updated_at'],
  Reviews: ['review_id','product_id','order_id','customer_id','rating','comment','status','created_at'],
  Wishlists: ['wishlist_id','user_id','product_id','created_at'],
  InventoryLogs: ['log_id','product_id','shop_id','change_qty','stock_after','reason','reference_id','created_by','created_at'],
  Coupons: ['coupon_id','code','discount_type','discount_value','min_order','start_at','end_at','usage_limit','used_count','status','created_at','updated_at'],
  Payouts: ['payout_id','shop_id','amount','bank_name','account_name','account_number','status','admin_note','requested_at','processed_at'],
  ActivityLogs: ['log_id','user_id','role','action','details_json','created_at'],
  ChatMessages: ['message_id','thread_id','shop_id','customer_id','order_id','product_id','sender_id','sender_role','message','attachment_url','read_by_admin','read_by_vendor','read_by_customer','created_at','conversation_type'],
  ChatNotes: ['note_id','thread_id','shop_id','customer_id','note','updated_by','updated_at'],
  ChatCRM: ['crm_id','thread_id','shop_id','customer_id','owner_user_id','owner_role','display_name','tags_json','assignee_id','status','rank','promotion_status','blocked','pinned','hidden','muted','updated_at'],
  ChatQuickReplies: ['quick_reply_id','owner_user_id','owner_role','shop_id','title','message','sort_order','created_at','updated_at','keyword','category'],
  ReturnRequests: ['return_id','order_id','customer_id','shop_id','reason','details','evidence_url','refund_amount','status','admin_note','restock_done','created_at','updated_at'],
  Promotions: ['promotion_id','name','description','discount_type','discount_value','start_at','end_at','status','created_at','updated_at'],
  FlashDeals: ['deal_id','product_id','discount_type','discount_value','start_at','end_at','quota','sold','status','created_at','updated_at'],
  Banners: ['banner_id','title','subtitle','image_url','target_url','position','sort_order','start_at','end_at','status','created_at','updated_at'],
  ShopBanners: ['banner_id','shop_id','title','subtitle','image_url','target_type','target_value','target_url','position','sort_order','start_at','end_at','is_always','status','created_at','updated_at'],
  ShopAppearanceSettings: ['shop_id','free_shipping_badge','best_seller_badge','new_arrival_badge','frame_image_url','updated_at'],
  BannerRequests: ['request_id','shop_id','submitted_by','title','subtitle','image_url','target_type','target_value','target_url','position','start_at','end_at','is_always','request_note','status','admin_note','banner_id','reviewed_by','reviewed_at','created_at','updated_at'],
  Announcements: ['announcement_id','title','message','type','display_mode','image_url','target_url','audience','page_target','sort_order','start_at','end_at','status','created_at','updated_at'],
  Subscribers: ['subscriber_id','email','status','source','created_at','updated_at'],
  Backups: ['backup_id','file_id','file_name','size_bytes','created_at','created_by','status'],
  AccountPreferences: ['preference_id','user_id','role','display_name','phone','avatar_url','position_label','chat_available','sound_notifications','primary_address','address_label','address_recipient_name','address_phone','address_house_number','address_building','address_moo','address_soi','address_road','address_subdistrict','address_district','address_province','address_postal_code','address_landmark','address_additional_details','bank_name','bank_account_name','bank_account_number','updated_at'],
  CustomerAddresses: ['address_id','user_id','label','recipient_name','phone','address_line','house_number','building','moo','soi','road','subdistrict','district','province','postal_code','landmark','additional_details','is_default','created_at','updated_at'],
  WebhookEvents: ['event_id','event_name','payload_json','received_at','source'],
  TenantConnections: ['connection_id','tenant_type','tenant_id','shop_id','spreadsheet_id','api_key_hash','api_key_last4','status','created_at','updated_at'],
  ConnectionProfiles: ['profile_id','scope_type','scope_id','connection_name','spreadsheet_id','folder_id','web_app_url','use_for_uploads','status','created_at','updated_at']
};

const DEFAULT_CATEGORIES = [
  'อิเล็กทรอนิกส์','แฟชั่น','บ้านและเครื่องใช้ไฟฟ้า','สุขภาพและความงาม',
  'อาหารและเครื่องดื่ม','แม่และเด็ก','กีฬาและกิจกรรม','ยานยนต์และอุปกรณ์',
  'สัตว์เลี้ยง','เครื่องเขียนและสำนักงาน','สินค้าเกษตร','อื่น ๆ'
];

const DEFAULT_SETTINGS = {
  platform_name: '',
  currency: 'THB',
  locale: 'th-TH',
  timezone: 'Asia/Bangkok',
  commission_rate: String(APP_CONFIG.DEFAULT_COMMISSION),
  shipping_flat: '0',
  allow_vendor_registration: 'true',
  allow_customer_registration: 'true',
  store_announcement: '',
  support_email: '',
  bank_transfer_instructions: '',
  maintenance_mode: 'false'
};

/**
 * Serve the large client runtime as a separate JavaScript asset.
 * This keeps HtmlService's HTML payload below the size that can trigger
 * userCodeAppPanel document.write/SyntaxError regressions.
 */
/**
 * Shared partial loader for Style.html and Script.html.
 * Use <?!= include('Style'); ?> / <?!= include('Script'); ?> in role templates.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(String(filename || '').trim()).getContent();
}

/**
 * Role-aware Apps Script entry point.
 * role=customer -> App_Customer.html
 * role=shop     -> App_Shop.html (authenticated vendor only)
 * role=admin    -> App_Owner.html (authenticated admin only)
 * No role parameter keeps the legacy auto-routing experience.
 *
 * The URL parameter selects a UI entry point only. Private APIs continue
 * to authenticate the session and enforce permissions server-side.
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const asset = String(params.asset || '').trim().toLowerCase();

  // Load the shared workspace stylesheet only after login/session validation.
  if (asset === 'stylejs') {
    const css = HtmlService.createHtmlOutputFromFile('Style').getContent();
    const source = '(function(){var s=document.createElement("style");s.textContent=' + JSON.stringify(css) + ';document.head.appendChild(s);var f=document.createElement("link");f.rel="stylesheet";f.href="https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700;800&family=Sarabun:wght@300;400;500;600;700;800&display=swap";document.head.appendChild(f);})();';
    return ContentService.createTextOutput(source).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  // Role workspaces use a small login/session bootstrap before loading the SPA runtime.
  if (asset === 'preauth') {
    const source = HtmlService.createTemplateFromFile('Script_PreAuth').getRawContent();
    return ContentService.createTextOutput(source).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  // Keep the large SPA runtime outside the initial HtmlService document.
  if (asset === 'runtime' || asset === 'client') {
    const source = HtmlService.createTemplateFromFile('Script_Runtime').getRawContent();
    return ContentService.createTextOutput(source).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  const rawRole = String(params.role || '').trim().toLowerCase();
  const appRole = ['customer', 'shop', 'admin'].includes(rawRole) ? rawRole : 'auto';
  const viewFile = appRole === 'shop'
    ? 'App_Shop'
    : appRole === 'admin'
      ? 'App_Owner'
      : 'App_Customer';

  const serviceUrl = String(ScriptApp.getService().getUrl() || configuredWebAppUrl_() || '').trim();
  if (!serviceUrl) throw new Error('ยังไม่พบ Web App URL กรุณา Deploy เป็น Web App ก่อนเปิดใช้งาน');
  const template = HtmlService.createTemplateFromFile(viewFile);
  template.appRole = appRole;
  template.webAppUrl = serviceUrl;

  return template.evaluate()
    .setTitle(appRole === 'admin' ? 'Owner Console' : appRole === 'shop' ? 'Shop Center' : 'Marketplace')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/** Authenticated webhook router. Each tenant API key can write only to its assigned spreadsheet. */
function doPost(e) {
  try {
    const body = JSON.parse(String(e && e.postData && e.postData.contents || '{}'));
    const supplied = String(body.apiKey || '');
    if (!supplied) return jsonApiResponse_({ok:false,message:'Unauthorized'});
    const suppliedHash = tokenHash_(supplied);
    const master = db_();
    const props = PropertiesService.getScriptProperties();
    const adminHash = props.getProperty('NOVA_API_KEY_HASH') || props.getProperty('NOVA_API_KEY_A_HASH') || '';
    let target = null, source = '', tenantType = '', tenantId = '';

    if (adminHash && constantTimeEqual_(suppliedHash, adminHash)) {
      target = master; source = 'admin'; tenantType = 'admin'; tenantId = 'ADMIN';
    } else {
      const connection = records_(master,'TenantConnections').find(row =>
        row.status === 'active' && row.api_key_hash &&
        constantTimeEqual_(suppliedHash, String(row.api_key_hash))
      );
      if (connection) {
        tenantType = String(connection.tenant_type || '');
        tenantId = String(connection.tenant_id || '');
        target = SpreadsheetApp.openById(normalizeGoogleId_(connection.spreadsheet_id,'tenant spreadsheet'));
        source = tenantType + ':' + tenantId;
        ensureTenantSchema_(target, tenantType);
      } else {
        // Backward-compatible routing for legacy API Slots B-D.
        const legacy = ['B','C','D'].find(letter => {
          const hash = props.getProperty('NOVA_API_KEY_' + letter + '_HASH') || '';
          return hash && constantTimeEqual_(suppliedHash, hash);
        });
        if (legacy) {
          const id = apiSpreadsheetId_(legacy);
          if (id) { target = SpreadsheetApp.openById(id); source = 'legacy-slot-' + legacy; }
        }
      }
    }
    if (!target) return jsonApiResponse_({ok:false,message:'Unauthorized'});

    const eventName = clean_(body.event || 'webhook.received', 100);
    const payload = JSON.stringify(body.data === undefined ? {} : body.data).slice(0, 20000);
    const eventId = appendApiWebhookEvent_(target, source || 'api', eventName, payload);
    return jsonApiResponse_({ok:true,accepted:true,event:eventName,eventId,tenantType:tenantType||'legacy',tenantId:tenantId||''});
  } catch (err) {
    return jsonApiResponse_({ok:false,message:String(err && err.message || err)});
  }
}
function jsonApiResponse_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/** Non-mutating diagnostics. Run from the Apps Script editor if the Web App cannot connect. */
function diagnoseNovaShop() {
  const props = PropertiesService.getScriptProperties();
  const spreadsheetId = configuredSpreadsheetId_();
  const driveFolderId = configuredFolderId_();
  const result = {
    appVersion: APP_CONFIG.APP_VERSION,
    schemaVersion: props.getProperty('NOVA_SCHEMA_VERSION') || '(not set)',
    spreadsheetConfigured: Boolean(spreadsheetId),
    driveFolderConfigured: Boolean(driveFolderId),
    webAppUrlConfigured: Boolean(configuredWebAppUrl_()),
    webAppUrl: configuredWebAppUrl_(),
    missingSheets: [],
    spreadsheetName: '',
    ok: false
  };
  if (!spreadsheetId) {
    Logger.log(JSON.stringify(result, null, 2));
    throw new Error('ไม่พบ SHEET_ID หรือ NOVA_SPREADSHEET_ID กรุณากำหนด SHEET_ID ด้านบนของ code.gs หรือรัน setupSystem()');
  }
  const ss = SpreadsheetApp.openById(spreadsheetId);
  result.spreadsheetName = ss.getName();
  result.missingSheets = Object.keys(TABLES).filter(name => !ss.getSheetByName(name));
  result.ok = result.missingSheets.length === 0 && Boolean(driveFolderId);
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

/** Run once from Apps Script editor. Creates the database, Drive folder and initial owner account. */
function setupSystem() {
  ownerOnly_();
  const webAppUrl = configuredWebAppUrl_(); // Validate configured deployment URL before writing anything.
  const props = PropertiesService.getScriptProperties();
  let ssId = configuredSpreadsheetId_();
  let folderId = configuredFolderId_();
  let ss = null;
  if (ssId) {
    try { ss = SpreadsheetApp.openById(ssId); }
    catch (err) { throw new Error('เปิด Google Sheets ไม่สำเร็จ กรุณาตรวจสอบ SHEET_ID และสิทธิ์เข้าถึง: ' + err.message); }
  } else {
    ssId = props.getProperty('NOVA_SPREADSHEET_ID') || '';
    if (ssId) {
      try { ss = SpreadsheetApp.openById(ssId); }
      catch (err) { throw new Error('เปิดฐานข้อมูลเดิมไม่สำเร็จ ระบบจะไม่สร้างชีตใหม่ทับโดยอัตโนมัติ กรุณาตรวจสอบ NOVA_SPREADSHEET_ID: ' + err.message); }
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('NOVA SHOP - Marketplace Database');
    ssId = ss.getId();
  }
  props.setProperty('NOVA_SPREADSHEET_ID', ss.getId());
  props.setProperty('NOVA_SPREADSHEET_ID_A', ss.getId());

  let folder = null;
  if (folderId) {
    try { folder = DriveApp.getFolderById(folderId); }
    catch (err) { throw new Error('เปิด Google Drive Folder ไม่สำเร็จ กรุณาตรวจสอบ FOLDER_ID และสิทธิ์เข้าถึง: ' + err.message); }
  } else {
    folderId = props.getProperty('NOVA_DRIVE_FOLDER_ID') || '';
    if (folderId) {
      try { folder = DriveApp.getFolderById(folderId); }
      catch (err) { throw new Error('เปิดโฟลเดอร์ Drive เดิมไม่สำเร็จ กรุณาตรวจสอบ NOVA_DRIVE_FOLDER_ID: ' + err.message); }
    }
  }
  if (!folder) {
    folder = DriveApp.createFolder('NOVA SHOP - Product Images');
  }
  props.setProperty('NOVA_DRIVE_FOLDER_ID', folder.getId());
  if (webAppUrl) props.setProperty('NOVA_WEB_APP_URL', webAppUrl);
  if (!props.getProperty('NOVA_PASSWORD_PEPPER')) {
    props.setProperty('NOVA_PASSWORD_PEPPER', Utilities.getUuid() + Utilities.getUuid());
  }
  ensureSchema_(ss);
  migrateUsernames_(ss);
  seedDefaults_(ss);
  props.setProperty('NOVA_SCHEMA_VERSION', APP_CONFIG.VERSION);
  const defaultSheet=ss.getSheetByName('Sheet1');
  if(defaultSheet&&defaultSheet.getLastRow()===0&&ss.getSheets().length>1)ss.deleteSheet(defaultSheet);
  let admin = findBy_(ss, 'Users', 'role', 'admin');
  let initialPassword = '';
  if (!admin) {
    const email = String(APP_CONFIG.INITIAL_ADMIN_EMAIL || Session.getEffectiveUser().getEmail() || 'admin@novashop.local').trim().toLowerCase();
    initialPassword = randomToken_().slice(0, 16) + 'A9!';
    const salt = randomToken_();
    const now = now_();
    append_(ss, 'Users', {
      user_id: id_('USR'), email: email, username: 'admin', password_hash: passwordHash_(initialPassword, salt), salt: salt,
      name: 'เจ้าของระบบ', phone: '', role: 'admin', status: 'active', created_at: now, updated_at: now
    });
  }
  ensureOfficialStore_(ss);
  Logger.log('========================================');
  Logger.log('NOVA SHOP setup completed.');
  Logger.log('Spreadsheet: ' + ss.getUrl());
  Logger.log('Drive folder: ' + folder.getUrl());
  Logger.log('Web App URL: ' + (webAppUrl || '(ยังไม่ Deploy หรือยังไม่ได้ใส่ WEB_APP_URL)'));
  if (initialPassword) {
    Logger.log('INITIAL ADMIN EMAIL: ' + (APP_CONFIG.INITIAL_ADMIN_EMAIL || Session.getEffectiveUser().getEmail() || 'admin@novashop.local'));
    Logger.log('INITIAL ADMIN PASSWORD: ' + initialPassword);
    Logger.log('Save this password securely. It is shown only during initial account creation.');
  } else {
    Logger.log('An administrator already exists; no new password was generated.');
  }
  Logger.log('========================================');
  return {spreadsheetUrl: ss.getUrl(), driveFolderUrl: folder.getUrl(), adminPasswordGenerated: Boolean(initialPassword)};
}

/**
 * Deprecated compatibility stub. Change the admin password in the Settings UI.
 * Passwords are salted and hashed in the Users sheet; plaintext source settings are disabled.
 */
function setAdminPasswordFromConfig() {
  throw new Error('การตั้งรหัสผ่านผ่านค่าคงที่ถูกปิดใช้งานแล้ว กรุณาเปลี่ยนรหัสผ่านจากเมนู ตั้งค่าระบบ > ความปลอดภัย');
}

/** Connect this project to existing Google storage. Run manually from the editor as the owner. */
function connectExistingStorage(spreadsheetId, driveFolderId) {
  ownerOnly_();
  if (!spreadsheetId || !driveFolderId) throw new Error('กรุณาระบุ Spreadsheet ID และ Drive Folder ID');
  const ss = SpreadsheetApp.openById(normalizeGoogleId_(spreadsheetId, 'Spreadsheet ID'));
  const folder = DriveApp.getFolderById(normalizeGoogleId_(driveFolderId, 'Drive Folder ID'));
  if (SHEET_ID && configuredSpreadsheetId_() !== ss.getId()) throw new Error('กำหนด SHEET_ID ใน code.gs อยู่แล้ว กรุณาแก้ค่าให้ตรงกับฐานข้อมูลที่ต้องการเชื่อมต่อ');
  if (FOLDER_ID && configuredFolderId_() !== folder.getId()) throw new Error('กำหนด FOLDER_ID ใน code.gs อยู่แล้ว กรุณาแก้ค่าให้ตรงกับโฟลเดอร์ที่ต้องการเชื่อมต่อ');
  const props = PropertiesService.getScriptProperties();
  props.setProperty('NOVA_SPREADSHEET_ID', ss.getId());
  props.setProperty('NOVA_DRIVE_FOLDER_ID', folder.getId());
  if (!props.getProperty('NOVA_PASSWORD_PEPPER')) props.setProperty('NOVA_PASSWORD_PEPPER', Utilities.getUuid() + Utilities.getUuid());
  ensureSchema_(ss);
  migrateUsernames_(ss);
  seedDefaults_(ss);
  ensureOfficialStore_(ss);
  props.setProperty('NOVA_SCHEMA_VERSION', APP_CONFIG.VERSION);
  Logger.log('Connected to: ' + ss.getUrl());
  Logger.log('Image folder: ' + folder.getUrl());
  return 'เชื่อมต่อฐานข้อมูลและโฟลเดอร์รูปภาพเรียบร้อย';
}

/**
 * Lightweight session verification for Shop/Owner shells.
 * Does not load the public catalogue, orders, products or account history.
 */
/** Public, lightweight platform identity for pre-auth brand display. */
function getPlatformIdentity() {
  try {
    const ss=db_();
    const settings=settingsObject_(ss);
    const official=records_(ss,'Shops').find(shop=>String(shop.is_official)==='true'&&String(shop.status)==='approved')||null;
    return {ok:true,name:platformBrandName_(ss),logoUrl:normalizeDriveImageUrl_(official&&official.logo_url||settings.platform_logo_url||settings.platformLogoUrl||settings.logo_url||settings.logoUrl||settings.logo||'')};
  }catch(err){return {ok:false,name:'',logoUrl:''};}
}
function getSessionIdentity(token) {
  resetRequestRecordCache_();
  try {
    const ss = db_();
    const user = auth_(token,true);
    return ok_({user:publicUser_(user),mustChangePassword:String(user.must_change_password||'false')==='true'});
  } catch (err) {
    return fail_(err);
  }
}

function getAppData(token) {
  resetRequestRecordCache_();
  try {
    const ss = db_();
    const settings = settingsObject_(ss);
    const categories = records_(ss, 'Categories').filter(x => x.status === 'active').sort((a,b) => Number(a.sort_order)-Number(b.sort_order));
    const shops = records_(ss, 'Shops').filter(x => x.status === 'approved');
    const approvedShopIds = new Set(shops.map(x => x.shop_id));
    const vendorChatAvailability = {};
    records_(ss,'AccountPreferences').forEach(pref=>{if(pref.user_id)vendorChatAvailability[String(pref.user_id)]=String(pref.chat_available)!=='false';});
    const now=Date.now();
    const allDeals=records_(ss,'FlashDeals');
    const shopById=Object.create(null),dealByProduct=Object.create(null);
    shops.forEach(shop=>{shopById[String(shop.shop_id)]=shop;});
    // Keep the same first-active-deal rule as activeFlashDeal_(), but build the
    // product lookup once instead of scanning every deal for every product.
    allDeals.forEach(deal=>{
      const productId=String(deal.product_id||'');
      if(!productId||dealByProduct[productId])return;
      const startOk=!deal.start_at||new Date(deal.start_at).getTime()<=now;
      const endOk=!deal.end_at||new Date(deal.end_at).getTime()>=now;
      const quotaOk=!Number(deal.quota)||Number(deal.sold||0)<Number(deal.quota);
      if(String(deal.status)==='active'&&startOk&&endOk&&quotaOk)dealByProduct[productId]=deal;
    });
    let products = records_(ss, 'Products').filter(p => p.status === 'active' && approvedShopIds.has(p.shop_id))
      .map(p => publicProduct_(p, shopById, ss, dealByProduct, vendorChatAvailability));
    let user = null;
    if (token) {
      try { user = publicUser_(auth_(token)); } catch (e) { user = null; }
    }
    const followRows=records_(ss,'ShopFollows').filter(x=>String(x.status||'active')==='active');
    const reviewRows=records_(ss,'Reviews').filter(x=>!x.status||String(x.status)==='approved');
    const allOrders=records_(ss,'Orders');
    const validOrders=allOrders.filter(o=>String(o.status||'')!=='cancelled');
    const validOrderIds=new Set(validOrders.map(o=>String(o.order_id)));
    const soldByProduct=Object.create(null);
    records_(ss,'OrderItems').forEach(item=>{
      if(validOrderIds.has(String(item.order_id))){
        const key=String(item.product_id||'');
        soldByProduct[key]=(soldByProduct[key]||0)+(Number(item.quantity)||0);
      }
    });

    // Aggregate product/shop metrics in single passes instead of re-filtering the
    // full products, reviews, follows, orders and sessions arrays for every shop.
    const productReviews=Object.create(null),productToShop=Object.create(null);
    const shopStats=Object.create(null),preferenceByUser=Object.create(null);
    const followShopCounts=Object.create(null),followingByUser=Object.create(null);
    const latestSessionByUser=Object.create(null),followingShopKeys=new Set();

    products.forEach(product=>{
      const productId=String(product.productId||''),shopId=String(product.shopId||'');
      productToShop[productId]=shopId;
      if(!shopStats[shopId])shopStats[shopId]={productCount:0,reviewCount:0,ratingTotal:0,salesCount:0};
      shopStats[shopId].productCount++;
    });
    reviewRows.forEach(review=>{
      const productId=String(review.product_id||''),rating=Number(review.rating)||0;
      if(!productReviews[productId])productReviews[productId]=[];
      productReviews[productId].push(rating);
      const shopId=productToShop[productId];
      if(shopId){
        if(!shopStats[shopId])shopStats[shopId]={productCount:0,reviewCount:0,ratingTotal:0,salesCount:0};
        shopStats[shopId].reviewCount++;
        shopStats[shopId].ratingTotal+=rating;
      }
    });
    followRows.forEach(row=>{
      const shopId=String(row.shop_id||''),userId=String(row.user_id||'');
      followShopCounts[shopId]=(followShopCounts[shopId]||0)+1;
      followingByUser[userId]=(followingByUser[userId]||0)+1;
      if(user)followingShopKeys.add(userId+'::'+shopId);
    });
    validOrders.forEach(order=>{
      const shopId=String(order.shop_id||'');
      if(!shopStats[shopId])shopStats[shopId]={productCount:0,reviewCount:0,ratingTotal:0,salesCount:0};
      shopStats[shopId].salesCount++;
    });
    records_(ss,'AccountPreferences').forEach(pref=>{
      preferenceByUser[String(pref.user_id||'')]=pref;
    });
    records_(ss,'Sessions').forEach(session=>{
      const userId=String(session.user_id||''),stamp=String(session.last_seen_at||session.created_at||'');
      if(!userId)return;
      if(!latestSessionByUser[userId]||stamp>latestSessionByUser[userId])latestSessionByUser[userId]=stamp;
    });

    products=products.map(product=>{
      const ratings=productReviews[String(product.productId)]||[];
      return Object.assign({},product,{
        soldCount:Number(soldByProduct[String(product.productId)]||0),
        reviewCount:ratings.length,
        ratingAverage:ratings.length?Number((ratings.reduce((sum,n)=>sum+n,0)/ratings.length).toFixed(1)):0
      });
    });
    const publicShops=shops.map(shop=>{
      const shopId=String(shop.shop_id||''),ownerId=String(shop.owner_user_id||'');
      const stats=shopStats[shopId]||{productCount:0,reviewCount:0,ratingTotal:0,salesCount:0};
      const ownerPreference=preferenceByUser[ownerId]||{};
      const ratingAverage=stats.reviewCount?Number((stats.ratingTotal/stats.reviewCount).toFixed(1)):0;
      return Object.assign(publicShop_(shop),{
        productCount:stats.productCount,
        followerCount:followShopCounts[shopId]||0,
        followingCount:followingByUser[ownerId]||0,
        reviewCount:stats.reviewCount,
        averageRating:ratingAverage,
        chatAvailable:String(ownerPreference.chat_available)!=='false',
        lastLoginAt:latestSessionByUser[ownerId]||'',
        joinedAt:shop.created_at||'',
        salesCount:stats.salesCount,
        isOfficial:String(shop.is_official)==='true',
        isFollowing:!!user&&followingShopKeys.has(String(user.userId)+'::'+shopId)
      });
    });
    const shopBannerRows=records_(ss,'ShopBanners').filter(row=>{
      if(String(row.status)!=='active')return false;
      if(String(row.is_always)==='true')return true;
      return (!row.start_at||new Date(row.start_at).getTime()<=now)&&(!row.end_at||new Date(row.end_at).getTime()>=now);
    }).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));
    const shopBannersByShop=Object.create(null);
    shopBannerRows.forEach(row=>{
      const key=String(row.shop_id||'');if(!key)return;
      if(!shopBannersByShop[key])shopBannersByShop[key]=[];
      shopBannersByShop[key].push(shopBannerPublic_(row));
    });
    const shopAppearanceByShop=Object.create(null);
    records_(ss,'ShopAppearanceSettings').forEach(row=>{
      shopAppearanceByShop[String(row.shop_id||'')]= {
        freeShippingBadge:String(row.free_shipping_badge)!=='false',
        bestSellerBadge:String(row.best_seller_badge)!=='false',
        newArrivalBadge:String(row.new_arrival_badge)!=='false',
        frameImageUrl:String(row.frame_image_url||'')
      };
    });
    publicShops.forEach(shop=>{
      shop.banners=shopBannersByShop[String(shop.shopId||'')]||[];
      shop.appearance=shopAppearanceByShop[String(shop.shopId||'')]||{freeShippingBadge:true,bestSellerBadge:false,newArrivalBadge:false,frameImageUrl:''};
    });
    const banners=records_(ss,'Banners').filter(b=>b.status==='active'&&(!b.start_at||new Date(b.start_at).getTime()<=now)&&(!b.end_at||new Date(b.end_at).getTime()>=now)).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).map(b=>({title:b.title,subtitle:b.subtitle,imageUrl:b.image_url,targetUrl:b.target_url}));
    const viewerAudience=user&&user.role==='vendor'?'vendor':'customer';
    const allowedAnnouncementModes=viewerAudience==='vendor'?['inline','marquee']:['top_bar','popup'];
    const announcements=records_(ss,'Announcements').filter(a=>a.status==='active'&&(!a.start_at||new Date(a.start_at).getTime()<=now)&&(!a.end_at||new Date(a.end_at).getTime()>=now)&&(String(a.audience||'all')==='all'||String(a.audience||'all')===viewerAudience)&&allowedAnnouncementModes.includes(String(a.display_mode||'inline'))).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).map(a=>({id:a.announcement_id,title:a.title,message:a.message,type:a.type||'info',displayMode:a.display_mode||'inline',imageUrl:a.image_url||'',targetUrl:a.target_url||'',audience:a.audience||'all',pageTarget:a.page_target||'all',startAt:a.start_at||'',endAt:a.end_at||''}));
    const promotions=records_(ss,'Promotions').filter(x=>x.status==='active'&&(!x.start_at||new Date(x.start_at).getTime()<=now)&&(!x.end_at||new Date(x.end_at).getTime()>=now)).map(x=>({name:x.name,description:x.description,discountType:x.discount_type,discountValue:Number(x.discount_value)||0}));
    return ok_({settings, categories: categories.map(c => ({id:c.category_id,name:c.name})), products, shops:publicShops, banners, announcements, promotions, user, maintenanceMode:String(settings.maintenance_mode||'false')==='true', webAppUrl: configuredWebAppUrl_()});
  } catch (err) { return fail_(err); }
}

/**
 * Lightweight public snapshot for live banner refresh.
 * Unlike getAppData(), this reads only banner and shop-appearance tables so
 * storefront tabs can stay current without repeatedly reloading the catalogue.
 */
function getLiveBannerData() {
  resetRequestRecordCache_();
  try {
    const ss = db_();
    const now = Date.now();
    const activeInWindow = row => {
      if (String(row.status || '') !== 'active') return false;
      if (String(row.is_always || '') === 'true') return true;
      const start = row.start_at ? new Date(row.start_at).getTime() : null;
      const end = row.end_at ? new Date(row.end_at).getTime() : null;
      return (!row.start_at || (Number.isFinite(start) && start <= now)) &&
        (!row.end_at || (Number.isFinite(end) && end >= now));
    };

    const banners = records_(ss, 'Banners')
      .filter(activeInWindow)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
      .map(row => ({
        title: String(row.title || ''),
        subtitle: String(row.subtitle || ''),
        imageUrl: String(row.image_url || ''),
        targetUrl: String(row.target_url || '')
      }));

    const approvedShopIds = new Set(records_(ss, 'Shops')
      .filter(row => String(row.status) === 'approved')
      .map(row => String(row.shop_id)));
    const shopBannersByShop = Object.create(null);
    records_(ss, 'ShopBanners')
      .filter(row => approvedShopIds.has(String(row.shop_id || '')) && activeInWindow(row))
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
      .forEach(row => {
        const shopId = String(row.shop_id || '');
        if (!shopId) return;
        if (!shopBannersByShop[shopId]) shopBannersByShop[shopId] = [];
        shopBannersByShop[shopId].push(shopBannerPublic_(row));
      });

    const shopAppearanceByShop = Object.create(null);
    records_(ss, 'ShopAppearanceSettings').forEach(row => {
      const shopId = String(row.shop_id || '');
      if (!shopId || !approvedShopIds.has(shopId)) return;
      shopAppearanceByShop[shopId] = {
        freeShippingBadge: row.free_shipping_badge === undefined || String(row.free_shipping_badge) !== 'false',
        bestSellerBadge: String(row.best_seller_badge) === 'true',
        newArrivalBadge: String(row.new_arrival_badge) === 'true',
        frameImageUrl: String(row.frame_image_url || '')
      };
    });

    return ok_({ banners, shopBannersByShop, shopAppearanceByShop, serverTime: now_() });
  } catch (err) {
    return fail_(err);
  }
}



/** Toggle a member's follow state for an approved shop. Follows are stored in Google Sheets. */
function toggleShopFollow(token,shopId){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['customer','vendor']);
    const id=String(shopId||'').trim(),shop=findBy_(ss,'Shops','shop_id',id);
    if(!shop||String(shop.status)!=='approved')throw new Error('ไม่พบร้านค้าที่เปิดให้ติดตาม');
    if(user.role==='vendor'){
      const ownShop=findBy_(ss,'Shops','owner_user_id',String(user.user_id));
      if(ownShop&&String(ownShop.shop_id)===id)throw new Error('ไม่สามารถติดตามร้านค้าของตนเองได้');
    }
    const rows=records_(ss,'ShopFollows');
    const existing=rows.find(row=>String(row.user_id)===String(user.user_id)&&String(row.shop_id)===id);
    const now=now_(),following=!(existing&&String(existing.status||'active')==='active');
    if(existing)updateById_(ss,'ShopFollows','follow_id',existing.follow_id,{status:following?'active':'inactive',updated_at:now});
    else if(following)append_(ss,'ShopFollows',{follow_id:id_('FOL'),user_id:user.user_id,shop_id:id,status:'active',created_at:now,updated_at:now});
    logActivity_(ss,user.user_id,user.role,following?'FOLLOW_SHOP':'UNFOLLOW_SHOP',{shopId:id});
    const active=records_(ss,'ShopFollows').filter(row=>String(row.status||'active')==='active');
    return ok_({isFollowing:following,followerCount:active.filter(row=>String(row.shop_id)===id).length,followingCount:active.filter(row=>String(row.user_id)===String(shop.owner_user_id)).length});
  }catch(err){return fail_(err);}
  finally{if(locked)lock.releaseLock();}
}

function normalizePhone_(value) {
  const raw=String(value===undefined||value===null?'':value).trim();
  if(!raw)return '';
  if(raw.charAt(0)==='+')return '+'+raw.slice(1).replace(/\D/g,'');
  const digits=raw.replace(/\D/g,'');
  if(!digits)return '';
  return digits.length===9?'0'+digits:digits;
}
function isPhoneColumn_(header) {
  return /^(phone|shipping_phone|contact_phone|mobile|mobile_phone|telephone|phone_number)$/i.test(String(header||'').trim());
}
function generateUsername_(email, users) {
  let base=String(email||'').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g,'').replace(/^[^a-z0-9]+/,'');
  if(!base)base='novauser';
  if(base.length<4)base=(base+'nova').slice(0,4);
  base=base.slice(0,24);
  const used=new Set((users||[]).map(u=>String(u.username||'').toLowerCase()).filter(Boolean));
  let candidate=base,sequence=1;
  while(used.has(candidate)){
    const suffix=String(sequence++);
    candidate=base.slice(0,24-suffix.length)+suffix;
  }
  return candidate;
}

function registerUser(form) {
  const lock=LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = db_();
    const name = clean_(form && form.name, 100);
    const email = clean_(form && form.email, 160).toLowerCase();
    const password = String((form && form.password) || '');
    const requestedRole = String((form && form.role) || 'customer');
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('กรุณากรอกชื่อและอีเมลให้ถูกต้อง');
    if (password.length < 8) throw new Error('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
    if (!['customer','vendor'].includes(requestedRole)) throw new Error('ประเภทบัญชีไม่ถูกต้อง');
    const settings = settingsObject_(ss);
    if (String(settings.maintenance_mode||'false')==='true') throw new Error('ระบบอยู่ระหว่างปรับปรุงชั่วคราว กรุณาลองใหม่ภายหลัง');
    if (requestedRole === 'vendor' && settings.allow_vendor_registration !== 'true') throw new Error('ขณะนี้ปิดรับสมัครร้านค้า');
    const shopName = requestedRole === 'vendor' ? clean_(form && form.shopName, 120) : '';
    if (requestedRole === 'vendor' && !shopName) throw new Error('กรุณาระบุชื่อร้านค้า');
    if (requestedRole === 'customer' && settings.allow_customer_registration !== 'true') throw new Error('ขณะนี้ปิดรับสมัครสมาชิก');
    const users = records_(ss, 'Users');
    if (users.some(u => String(u.email).toLowerCase() === email)) throw new Error('อีเมลนี้มีบัญชีอยู่แล้ว');
    const username = generateUsername_(email, users);
    const now = now_(), userId = id_('USR'), salt = randomToken_();
    // Every public signup starts as a customer. Seller access is granted only after admin approval.
    const user = {user_id:userId,email,username,password_hash:passwordHash_(password,salt),salt,name,phone:normalizePhone_(form.phone),role:'customer',status:'active',created_at:now,updated_at:now};
    append_(ss, 'Users', user);
    if (requestedRole === 'vendor') {
      const shopId=id_('SHP');
      append_(ss, 'Shops', {shop_id:shopId,owner_user_id:userId,shop_name:shopName,slug:slug_(shopName)+'-'+userId.slice(-5),description:clean_(form.description,1000),logo_url:'',cover_url:'',commission_rate:'',balance:0,status:'pending',is_official:false,created_at:now,updated_at:now});
      logActivity_(ss,userId,'customer','APPLY_FOR_SHOP',{shopId,shopName,source:'public_signup'});
    }
    logActivity_(ss, userId, 'customer', 'REGISTER', {email, username, requestedRole});
    const token = createSession_(ss, userId, form && form.userAgent);
    return ok_({token,user:publicUser_(user),message:requestedRole==='vendor'?'ส่งคำขอสมัครร้านค้าแล้ว บัญชีจะเปลี่ยนเป็นผู้ขายเมื่อได้รับอนุมัติ':'สมัครสมาชิกสำเร็จ'});
  } catch (err) { return fail_(err); } finally { try { lock.releaseLock(); } catch(e) {} }
}

function loginUser(form) {
  resetRequestRecordCache_();
  try {
    const ss = db_();
    const identifier = clean_(form && (form.identifier || form.username || form.email),160).toLowerCase();
    const password = String((form && form.password) || '');
    if (!identifier || !password) throw new Error('กรุณากรอกหมายเลขโทรศัพท์ ชื่อผู้ใช้ หรืออีเมล และรหัสผ่าน');

    // Search username/email and normalized phone fields in the Users table.
    const user = findUserForLogin_(ss, identifier);
    if (!user || user.status !== 'active' || passwordHash_(password,user.salt) !== user.password_hash) {
      throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกระงับ');
    }
    const settings = settingsObject_(ss);
    if (String(settings.maintenance_mode||'false')==='true' && user.role!=='admin') throw new Error('ระบบอยู่ระหว่างปรับปรุงชั่วคราว กรุณาลองใหม่ภายหลัง');
    if (String(user.two_factor_enabled||'false')==='true') {
      const suppliedCode=String(form && form.twoFactorCode || '').trim();
      if(!suppliedCode)return ok_({requiresTwoFactor:true,message:'บัญชีนี้เปิดใช้ 2FA กรุณากรอกรหัส 6 หลักจาก Authenticator'});
      if(!verifyTotp_(getTwoFactorSecret_(user,ss),suppliedCode))throw new Error('รหัสยืนยัน 2FA ไม่ถูกต้อง');
    }
    const token = createSession_(ss,user.user_id,form && form.userAgent);
    logActivity_(ss,user.user_id,user.role,'LOGIN',{identifier,role:user.role});
    return ok_({token,user:publicUser_(user),mustChangePassword:String(user.must_change_password||'false')==='true'});
  } catch(err) { return fail_(err); }
}


/** Public product reviews: only approved reviews for an active item in an approved shop. */
function getProductReviews(productId,page,pageSize){
  resetRequestRecordCache_();
  try{
    const ss=db_(),id=String(productId||'').trim();
    if(!id)throw new Error('ไม่พบรหัสสินค้า');
    const product=findBy_(ss,'Products','product_id',id);
    if(!product||String(product.status)!=='active')throw new Error('ไม่พบสินค้าหรือสินค้านี้ปิดขายแล้ว');
    const shop=findBy_(ss,'Shops','shop_id',product.shop_id);
    if(!shop||String(shop.status)!=='approved')throw new Error('ร้านค้านี้ยังไม่เปิดให้บริการ');
    const currentPage=Math.max(1,Math.floor(Number(page)||1));
    const limit=Math.max(1,Math.min(30,Math.floor(Number(pageSize)||10)));
    const rows=records_(ss,'Reviews')
      .filter(review=>String(review.product_id)===id&&(!review.status||String(review.status)==='approved'))
      .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
    const total=rows.length;
    const reviews=rows.slice((currentPage-1)*limit,currentPage*limit).map(review=>({
      reviewer:'ผู้ซื้อ',
      rating:Math.max(0,Math.min(5,Number(review.rating)||0)),
      comment:String(review.comment||''),
      createdAt:String(review.created_at||''),
      verifiedPurchase:!!String(review.order_id||'')
    }));
    return ok_({reviews,total,page:currentPage,pageSize:limit});
  }catch(err){return fail_(err);}
}

function logoutUser(token) {
  resetRequestRecordCache_();
  try {
    const ss = db_();
    const hash = tokenHash_(token);
    const row = findBy_(ss,'Sessions','token_hash',hash);
    if (row && row.status === 'active') updateById_(ss,'Sessions','session_id',row.session_id,{status:'revoked',last_seen_at:now_()});
    return ok_({});
  } catch(err) { return fail_(err); }
}

/** Send a short-lived one-time password reset code to the account email. */
function requestPasswordReset(identifier) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = db_();
    const key = clean_(identifier,160).toLowerCase();
    if (!key) throw new Error('กรุณากรอกชื่อผู้ใช้หรืออีเมล');
    const user = records_(ss,'Users').find(u => String(u.username || '').toLowerCase() === key || String(u.email || '').toLowerCase() === key);
    const genericMessage = 'หากข้อมูลนี้ตรงกับบัญชีในระบบ เราจะส่งรหัสยืนยันไปยังอีเมลที่ลงทะเบียนไว้';
    if (!user || !user.email || user.status !== 'active') return ok_({message:genericMessage});

    const resets = records_(ss,'PasswordResets').filter(r => r.user_id === user.user_id && String(r.used) !== 'true').sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)));
    if (resets.length && Date.now() - new Date(resets[0].created_at).getTime() < 60000) return ok_({message:genericMessage});

    resets.forEach(r => updateById_(ss,'PasswordResets','reset_id',r.reset_id,{used:true}));
    const code = String((parseInt(Utilities.getUuid().replace(/-/g,'').slice(0,12),16) % 900000) + 100000);
    const created = now_();
    append_(ss,'PasswordResets',{reset_id:id_('RST'),user_id:user.user_id,code_hash:passwordHash_(code,user.user_id),expires_at:new Date(Date.now()+10*60000).toISOString(),attempts:0,used:false,created_at:created});
    const brandName=platformBrandName_(ss);
    const subject = 'รหัสยืนยันการตั้งรหัสผ่านใหม่'+(brandName?' - '+brandName:'');
    const body = 'เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชี'+(brandName?' '+brandName:'')+' ของคุณ\n\nรหัสยืนยัน: '+code+'\nรหัสนี้ใช้งานได้ 10 นาที และใช้ได้ครั้งเดียว\n\nหากคุณไม่ได้ร้องขอ สามารถละเว้นอีเมลฉบับนี้ได้';
    const htmlBody = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#333">'+(brandName?'<h2>'+clean_(brandName,160)+'</h2>':'')+'<p>เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ</p><div style="font-size:30px;font-weight:bold;letter-spacing:8px;background:#eff6ff;padding:18px;text-align:center;border-radius:10px">'+code+'</div><p>รหัสนี้ใช้งานได้ <b>10 นาที</b> และใช้ได้เพียงครั้งเดียว</p><p style="color:#888;font-size:12px">หากคุณไม่ได้ร้องขอ สามารถละเว้นอีเมลฉบับนี้ได้</p></div>';
    try { const mailOptions={to:user.email,subject,body,htmlBody};if(brandName)mailOptions.name=brandName;MailApp.sendEmail(mailOptions); }
    catch(mailError) {
      const latest = records_(ss,'PasswordResets').filter(r => r.user_id===user.user_id && String(r.used)!=='true').sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0];
      if (latest) updateById_(ss,'PasswordResets','reset_id',latest.reset_id,{used:true});
      throw new Error('ยังส่งอีเมลไม่ได้ กรุณาอนุญาตสิทธิ์ MailApp โดยรัน authorizePasswordResetMail() จาก Apps Script Editor ก่อน');
    }
    logActivity_(ss,user.user_id,user.role,'PASSWORD_RESET_REQUEST',{email:user.email});
    return ok_({message:genericMessage});
  } catch(err) { return fail_(err); }
  finally { try { lock.releaseLock(); } catch(e) {} }
}

/** Verify the emailed code, replace password and revoke all existing sessions. */
function resetPasswordWithCode(identifier, code, newPassword) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = db_();
    const key = clean_(identifier,160).toLowerCase();
    const otp = String(code || '').trim();
    const next = String(newPassword || '');
    if (next.length < 8) throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
    if (!/^\d{6}$/.test(otp)) throw new Error('กรุณากรอกรหัสยืนยัน 6 หลัก');
    const user = records_(ss,'Users').find(u => String(u.username || '').toLowerCase() === key || String(u.email || '').toLowerCase() === key);
    if (!user) throw new Error('รหัสยืนยันไม่ถูกต้องหรือหมดอายุ');
    const reset = records_(ss,'PasswordResets').filter(r => r.user_id===user.user_id && String(r.used)!=='true').sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0];
    if (!reset || new Date(reset.expires_at).getTime() < Date.now() || Number(reset.attempts||0) >= 5) throw new Error('รหัสยืนยันไม่ถูกต้องหรือหมดอายุ');
    if (passwordHash_(otp,user.user_id) !== reset.code_hash) {
      updateById_(ss,'PasswordResets','reset_id',reset.reset_id,{attempts:Number(reset.attempts||0)+1});
      throw new Error('รหัสยืนยันไม่ถูกต้องหรือหมดอายุ');
    }
    const salt = randomToken_();
    updateById_(ss,'Users','user_id',user.user_id,{salt,password_hash:passwordHash_(next,salt),updated_at:now_()});
    updateById_(ss,'PasswordResets','reset_id',reset.reset_id,{used:true});
    records_(ss,'Sessions').filter(s=>s.user_id===user.user_id && s.status==='active').forEach(s=>updateById_(ss,'Sessions','session_id',s.session_id,{status:'revoked'}));
    logActivity_(ss,user.user_id,user.role,'PASSWORD_RESET_COMPLETED',{});
    return ok_({message:'ตั้งรหัสผ่านใหม่เรียบร้อย กรุณาเข้าสู่ระบบอีกครั้ง'});
  } catch(err) { return fail_(err); }
  finally { try { lock.releaseLock(); } catch(e) {} }
}

/** Run once in the Apps Script editor to grant the email-sending permission required by password recovery. */
function authorizePasswordResetMail() {
  ownerOnly_();
  const remaining = MailApp.getRemainingDailyQuota();
  Logger.log('MailApp authorization completed. Remaining daily recipients: '+remaining);
  return 'อนุญาตสิทธิ์ส่งอีเมลสำหรับการกู้คืนรหัสผ่านแล้ว';
}

function getAccountData(token) {
  resetRequestRecordCache_();
  try {
    const ss = db_(), user = auth_(token);
    // Safety migration: legacy seller accounts with pending/rejected shops revert to customer;
    // a customer with an already approved shop is promoted automatically.
    const ownedShop=records_(ss,'Shops').find(shop=>String(shop.owner_user_id)===String(user.user_id)&&!chatBool_(shop.is_official))||null;
    if(user.role==='vendor'&&(!ownedShop||['pending','rejected'].includes(String(ownedShop.status)))){
      updateById_(ss,'Users','user_id',user.user_id,{role:'customer',updated_at:now_()});
      user.role='customer';
      logActivity_(ss,user.user_id,'customer','SHOP_ROLE_AUTO_REVERTED',{shopId:ownedShop?ownedShop.shop_id:''});
    }
    if(user.role==='customer'&&ownedShop&&String(ownedShop.status)==='approved'){
      updateById_(ss,'Users','user_id',user.user_id,{role:'vendor',updated_at:now_()});
      user.role='vendor';
      ensureVendorSupportThread_(ss,user,ownedShop);
      logActivity_(ss,user.user_id,'vendor','SHOP_ROLE_AUTO_PROMOTED',{shopId:ownedShop.shop_id});
    }
    const prefs = getAccountPreferences_(ss,user);
    const data = {user:publicUser_(user),orders:[],cart:[],wishlist:[],preferences:publicAccountPreferences_(prefs,user),sessions:accountSessions_(ss,user,token,user.role==='admin'),twoFactorEnabled:String(user.two_factor_enabled||'false')==='true'};
    if (user.role==='admin') { const props=PropertiesService.getScriptProperties(); const hash=props.getProperty('NOVA_API_KEY_HASH')||''; const last4=props.getProperty('NOVA_API_KEY_LAST4')||''; data.systemAccess={apiKeyConfigured:!!hash,apiKeyLast4:last4,webhookUrl:configuredWebAppUrl_(),maintenanceMode:String(settingsObject_(ss).maintenance_mode||'false')==='true'}; }
    const allOrders=records_(ss,'Orders'), allItems=records_(ss,'OrderItems'), allShops=records_(ss,'Shops'), allPayments=records_(ss,'Payments');
    const allOrderHistory=records_(ss,'OrderStatusHistory');
    const mapOrders=rows=>publicOrders_(rows,ss,allItems,allShops,allPayments,allOrderHistory);
    if (user.role === 'customer') {
      const application=allShops.find(shop=>String(shop.owner_user_id)===String(user.user_id)&&!chatBool_(shop.is_official))||null;
      data.shopApplication=application?{shopId:String(application.shop_id),name:String(application.shop_name||''),description:String(application.description||''),status:String(application.status||''),createdAt:String(application.created_at||''),updatedAt:String(application.updated_at||'')}:null;
      data.canApplyShop=String(settingsObject_(ss).allow_vendor_registration)==='true';
      data.orders = mapOrders(allOrders.filter(o=>o.customer_id===user.user_id).sort(descDate_));
      data.returns = records_(ss,'ReturnRequests').filter(r=>r.customer_id===user.user_id).sort(descDate_);
      // Customer messages are marked read only when the matching conversation is opened in the chat widget.
      data.chats = chatMessagesVisibleToAccount_(ss,user,null);
      data.cart = cartForUser_(ss,user.user_id);
      data.wishlist = customerWishlistProductIds_(ss,user);
      const customerDb=customerStorageForUser_(ss,user);
      data.addresses=records_(customerDb,'CustomerAddresses').filter(a=>String(a.user_id)===String(user.user_id)).sort((a,b)=>Number(String(b.is_default)==='true')-Number(String(a.is_default)==='true'));
      data.notifications=customerDb.getId()===ss.getId()?[]:records_(customerDb,'CustomerNotifications').filter(n=>String(n.user_id)===String(user.user_id)).sort(descDate_).slice(0,50);
    } else if (user.role === 'vendor') {
      const shop = findBy_(ss,'Shops','owner_user_id',user.user_id);
      data.shop = shop ? adminShop_(shop) : null;
      if (shop) {
        data.products = records_(ss,'Products').filter(p=>p.shop_id===shop.shop_id).sort(descDate_).map(publicProductBasic_);
        data.orders = mapOrders(allOrders.filter(o=>o.shop_id===shop.shop_id).sort(descDate_));
        const messages=chatMessagesVisibleToAccount_(ss,user,shop);
        const people=records_(ss,'Users');data.chats=messages.map(m=>Object.assign({},m,{customerName:(people.find(x=>String(x.user_id)===String(m.customer_id))||{}).name||(m.conversation_type==='vendor_admin'?'ฝ่ายดูแล '+(platformBrandName_(ss)||''):'ลูกค้า')}));
        data.payouts=records_(ss,'Payouts').filter(p=>p.shop_id===shop.shop_id).sort(descDate_);
      }
    } else if (user.role === 'admin') {
      data.stats = adminStats_(ss);
      data.shops = records_(ss,'Shops').sort(descDate_).map(adminShop_);
      data.orders = mapOrders(allOrders.slice().sort(descDate_).slice(0,100));
      data.users = records_(ss,'Users').map(publicUser_);
      data.products = records_(ss,'Products').sort(descDate_).map(publicProductBasic_);
      data.settings = settingsObject_(ss);
      data.adminModules = true;
    }
    return ok_(data);
  } catch(err) { return fail_(err); }
}


/**
 * Load only the selected Vendor workspace module after a refresh.
 * This avoids reading products, orders, chats and payouts together on every tab.
 */
function getVendorModuleData(token,module){
  resetRequestRecordCache_();
  try{
    const ss=db_(),user=auth_(token);
    requireRole_(user,['vendor']);
    const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
    // Preserve legacy role repair for accounts whose shop is missing or not approved.
    if(!shop||['pending','rejected'].includes(String(shop.status||'')))return getAccountData(token);
    const mod=String(module||'overview');
    const data={user:publicUser_(user),shop:adminShop_(shop),preferences:publicAccountPreferences_(getAccountPreferences_(ss,user),user)};
    const shopProducts=()=>records_(ss,'Products').filter(p=>String(p.shop_id)===String(shop.shop_id)).sort(descDate_).map(publicProductBasic_);
    const shopOrders=()=>{
      const rows=records_(ss,'Orders').filter(o=>String(o.shop_id)===String(shop.shop_id)).sort(descDate_);
      const ids=new Set(rows.map(o=>String(o.order_id)));
      const items=records_(ss,'OrderItems').filter(x=>ids.has(String(x.order_id)));
      const payments=records_(ss,'Payments').filter(x=>ids.has(String(x.order_id)));
      return publicOrders_(rows,ss,items,[shop],payments);
    };
    switch(mod){
      case 'overview':
        data.products=shopProducts();
        data.orders=shopOrders();
        break;
      case 'products':
        data.products=shopProducts();
        break;
      case 'orders':
        data.orders=shopOrders();
        break;
      case 'payouts':
        data.payouts=records_(ss,'Payouts').filter(p=>String(p.shop_id)===String(shop.shop_id)).sort(descDate_);
        break;
      case 'banners': {
        // Vendors can submit requests and view only their own request history.
        data.supportEmail=String(settingsObject_(ss).support_email||'').trim();
        data.bannerRequests=records_(ss,'BannerRequests')
          .filter(row=>String(row.shop_id)===String(shop.shop_id))
          .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))
          .map(bannerRequestPublic_);
        break;
      }
      case 'shop':
      case 'chats':
        break;
      default:
        throw new Error('ไม่พบหน้าร้านค้าที่ต้องการโหลด');
    }
    return ok_({data});
  }catch(err){return fail_(err);}
}

function accountPreferenceStore_(ss,user){
  const customerDb=user.role==='customer'?customerStorageForUser_(ss,user):ss;
  return {ss:customerDb,table:customerDb.getId()!==ss.getId()&&user.role==='customer'?'CustomerPreferences':'AccountPreferences'};
}
function getAccountPreferences_(ss,user){
  const store=accountPreferenceStore_(ss,user);
  let row=records_(store.ss,store.table).find(x=>String(x.user_id)===String(user.user_id));
  if(!row){
    row={preference_id:id_('APR'),user_id:user.user_id,role:user.role,display_name:user.name||'',phone:user.phone||'',avatar_url:'',position_label:user.role==='vendor'?'เจ้าของร้าน':'',chat_available:true,sound_notifications:true,primary_address:'',bank_name:'',bank_account_name:'',bank_account_number:'',updated_at:now_()};
    append_(store.ss,store.table,row);
  }
  return row;
}
function publicAccountPreferences_(p,user){
  const bankNumber=String(p.bank_account_number||'');
  return {
    displayName:String(p.display_name||user.name||''),
    phone:normalizePhone_(p.phone||user.phone||''),
    avatarUrl:String(p.avatar_url||''),
    positionLabel:String(p.position_label||(user.role==='vendor'?'เจ้าของร้าน':'')),
    chatAvailable:String(p.chat_available)==='false'?false:true,
    soundNotifications:String(p.sound_notifications)==='false'?false:true,
    primaryAddress:String(p.primary_address||''),
    addressLabel:String(p.address_label||'ที่อยู่หลัก'),
    addressRecipientName:String(p.address_recipient_name||user.name||''),
    addressPhone:normalizePhone_(p.address_phone||user.phone||''),
    addressHouseNumber:String(p.address_house_number||''),
    addressBuilding:String(p.address_building||''),
    addressMoo:String(p.address_moo||''),
    addressSoi:String(p.address_soi||''),
    addressRoad:String(p.address_road||''),
    addressSubdistrict:String(p.address_subdistrict||''),
    addressDistrict:String(p.address_district||''),
    addressProvince:String(p.address_province||''),
    addressPostalCode:String(p.address_postal_code||''),
    addressLandmark:String(p.address_landmark||''),
    addressAdditionalDetails:String(p.address_additional_details||''),
    bankName:String(p.bank_name||''),
    bankAccountName:String(p.bank_account_name||''),
    hasBankAccount:!!bankNumber,
    bankAccountLast4:bankNumber.slice(-4)
  };
}
function accountSessions_(ss,user,currentToken,includeHistory){
  const currentHash=tokenHash_(currentToken),now=Date.now();
  const rows=records_(ss,'Sessions').filter(x=>String(x.user_id)===String(user.user_id)&&(includeHistory||((x.status==='active')&&new Date(x.expires_at).getTime()>now))).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,includeHistory?20:30);
  return rows.map(x=>{const expired=new Date(x.expires_at).getTime()<=now;return {sessionId:String(x.session_id),deviceLabel:String(x.device_label||'อุปกรณ์ที่ไม่ระบุ'),userAgent:String(x.user_agent||''),createdAt:String(x.created_at||''),lastSeenAt:String(x.last_seen_at||x.created_at||''),expiresAt:String(x.expires_at||''),current:String(x.token_hash)===currentHash,status:String(x.status||'active')==='revoked'?'revoked':expired?'expired':'active',ipAddress:''};});
}
function updateMyAccountProfile(token,form){
  try{
    const ss=db_(),user=auth_(token),name=clean_(form&&form.name,100),phone=normalizePhone_(form&&form.phone),avatar=clean_(form&&form.avatarUrl,500);
    if(!name)throw new Error('กรุณาระบุชื่อที่ต้องการแสดง');
    const userPatch={name,phone,updated_at:now_()};
    if(form&&form.gender!==undefined){
      const gender=String(form.gender||'').trim().toLowerCase();
      if(!['male','female','unspecified'].includes(gender)&&gender!=='')throw new Error('กรุณาเลือกเพศจากตัวเลือกที่กำหนด');
      userPatch.gender=gender;
    }
    if(form&&form.birthDate!==undefined){
      const birthDate=String(form.birthDate||'').trim();
      if(birthDate){
        const match=birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if(!match)throw new Error('วันเกิดไม่ถูกต้อง กรุณาเลือกวัน เดือน และปีให้ครบ');
        const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
        const parsed=new Date(Date.UTC(year,month-1,day));
        if(parsed.getUTCFullYear()!==year||parsed.getUTCMonth()!==month-1||parsed.getUTCDate()!==day||parsed.getTime()>Date.now())throw new Error('วันเกิดไม่ถูกต้องหรือเป็นวันที่ในอนาคต');
      }
      userPatch.birth_date=birthDate;
    }
    updateById_(ss,'Users','user_id',user.user_id,userPatch);
    const pref=getAccountPreferences_(ss,user),prefStore=accountPreferenceStore_(ss,user);
    const prefPatch={display_name:name,phone,avatar_url:avatar,updated_at:now_()};
    if(user.role==='customer'&&form&&form.primaryAddress!==undefined)prefPatch.primary_address=clean_(form.primaryAddress,1000);
    updateById_(prefStore.ss,prefStore.table,'preference_id',pref.preference_id,prefPatch);
    if(user.role==='customer'&&form&&form.primaryAddress!==undefined)upsertCustomerDefaultAddress_(ss,user,{address_line:clean_(form.primaryAddress,1000),recipient_name:name,phone});
    logActivity_(ss,user.user_id,user.role,'UPDATE_OWN_PROFILE',{userId:user.user_id});
    const updated=publicUser_(findBy_(ss,'Users','user_id',user.user_id));
    return ok_({user:updated,preferences:publicAccountPreferences_(getAccountPreferences_(ss,findBy_(ss,'Users','user_id',user.user_id)),updated)});
  }catch(err){return fail_(err);}
}
function requestAccountEmailChange(token,newEmail){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(10000);
    resetRequestRecordCache_();
    const ss=db_(),user=auth_(token);
    const email=clean_(newEmail,160).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('กรุณากรอกอีเมลใหม่ให้ถูกต้อง');
    if(email===String(user.email||'').toLowerCase())throw new Error('อีเมลใหม่นี้ตรงกับอีเมลปัจจุบันอยู่แล้ว');
    if(records_(ss,'Users').some(row=>String(row.email||'').toLowerCase()===email&&String(row.user_id)!==String(user.user_id)))throw new Error('อีเมลนี้ถูกใช้กับบัญชีอื่นแล้ว');
    const now=now_();
    records_(ss,'AccountEmailChanges').filter(row=>String(row.user_id)===String(user.user_id)&&String(row.used)!=='true').forEach(row=>updateById_(ss,'AccountEmailChanges','change_id',row.change_id,{used:true}));
    const code=String((parseInt(Utilities.getUuid().replace(/-/g,'').slice(0,12),16)%900000)+100000);
    const changeId=id_('EMC');
    append_(ss,'AccountEmailChanges',{change_id:changeId,user_id:user.user_id,target_email:email,code_hash:passwordHash_(code,user.user_id),expires_at:new Date(Date.now()+10*60000).toISOString(),attempts:0,used:false,created_at:now});
    const brandName=platformBrandName_(ss);
    const subject='รหัสยืนยันการเปลี่ยนอีเมล'+(brandName?' - '+brandName:'');
    const body='คุณได้ร้องขอเปลี่ยนอีเมลบัญชี'+(brandName?' '+brandName:'')+'\n\nอีเมลใหม่: '+email+'\nรหัสยืนยัน: '+code+'\nรหัสนี้มีอายุ 10 นาทีและใช้ได้ครั้งเดียว\n\nหากคุณไม่ได้เป็นผู้ร้องขอ โปรดละเว้นอีเมลฉบับนี้';
    const htmlBody='<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1f2937">'+(brandName?'<h2>'+clean_(brandName,160)+'</h2>':'')+'<p>รหัสยืนยันสำหรับเปลี่ยนอีเมลบัญชีเป็น <b>'+email+'</b></p><div style="font-size:30px;font-weight:bold;letter-spacing:8px;background:#eff6ff;padding:18px;text-align:center;border-radius:10px">'+code+'</div><p>รหัสนี้มีอายุ <b>10 นาที</b> และใช้ได้ครั้งเดียว</p><p style="color:#64748b;font-size:12px">หากคุณไม่ได้เป็นผู้ร้องขอ โปรดละเว้นอีเมลฉบับนี้</p></div>';
    try{const mailOptions={to:email,subject,body,htmlBody};if(brandName)mailOptions.name=brandName;MailApp.sendEmail(mailOptions);}
    catch(mailError){updateById_(ss,'AccountEmailChanges','change_id',changeId,{used:true});throw new Error('ส่งรหัสยืนยันไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ MailApp และลองอีกครั้ง');}
    logActivity_(ss,user.user_id,user.role,'REQUEST_EMAIL_CHANGE',{targetEmail:email});
    return ok_({email,message:'ส่งรหัสยืนยันไปยังอีเมลใหม่แล้ว'});
  }catch(err){return fail_(err);}
  finally{try{lock.releaseLock();}catch(e){}}
}

function confirmAccountEmailChange(token,targetEmail,code){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(10000);
    resetRequestRecordCache_();
    const ss=db_(),user=auth_(token),email=clean_(targetEmail,160).toLowerCase(),otp=String(code||'').trim();
    if(!/^\d{6}$/.test(otp))throw new Error('กรุณากรอกรหัสยืนยัน 6 หลัก');
    const row=records_(ss,'AccountEmailChanges').filter(item=>String(item.user_id)===String(user.user_id)&&String(item.target_email).toLowerCase()===email&&String(item.used)!=='true').sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];
    if(!row||new Date(row.expires_at).getTime()<Date.now()||Number(row.attempts||0)>=5)throw new Error('รหัสยืนยันไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่');
    if(passwordHash_(otp,user.user_id)!==row.code_hash){
      updateById_(ss,'AccountEmailChanges','change_id',row.change_id,{attempts:Number(row.attempts||0)+1});
      throw new Error('รหัสยืนยันไม่ถูกต้อง');
    }
    if(records_(ss,'Users').some(item=>String(item.email||'').toLowerCase()===email&&String(item.user_id)!==String(user.user_id)))throw new Error('อีเมลนี้ถูกใช้กับบัญชีอื่นแล้ว กรุณาขอรหัสใหม่');
    updateById_(ss,'Users','user_id',user.user_id,{email,updated_at:now_()});
    updateById_(ss,'AccountEmailChanges','change_id',row.change_id,{used:true});
    logActivity_(ss,user.user_id,user.role,'CHANGE_ACCOUNT_EMAIL',{email});
    const updated=publicUser_(findBy_(ss,'Users','user_id',user.user_id));
    return ok_({user:updated,message:'เปลี่ยนอีเมลเรียบร้อยแล้ว'});
  }catch(err){return fail_(err);}
  finally{try{lock.releaseLock();}catch(e){}}
}

function updateAccountPreferences(token,form){
  try{
    const ss=db_(),user=auth_(token),pref=getAccountPreferences_(ss,user),patch={updated_at:now_()};
    const allowed=user.role==='vendor'?['chat_available','sound_notifications','position_label']:user.role==='customer'?['primary_address','bank_name','bank_account_name','bank_account_number']:['avatar_url'];
    allowed.forEach(k=>{if(form&&form[k]!==undefined){let v=form[k];if(k==='chat_available'||k==='sound_notifications')v=v?'true':'false';else v=clean_(v,k==='primary_address'?1000:200);patch[k]=v;}});
    const prefStore=accountPreferenceStore_(ss,user);
    updateById_(prefStore.ss,prefStore.table,'preference_id',pref.preference_id,patch);
    if(user.role==='customer'&&patch.primary_address!==undefined)upsertCustomerDefaultAddress_(ss,user,{address_line:patch.primary_address,recipient_name:user.name||'',phone:user.phone||''});
    logActivity_(ss,user.user_id,user.role,'UPDATE_ACCOUNT_PREFERENCES',{keys:Object.keys(patch)});
    return ok_({preferences:publicAccountPreferences_(getAccountPreferences_(ss,user),user)});
  }catch(err){return fail_(err);}
}
function saveCustomerAddress(token,form){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(12000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    const value=form||{};
    const recipientName=clean_(value.recipientName,120);
    const phone=normalizePhone_(value.phone);
    const houseNumber=clean_(value.houseNumber,120);
    const subdistrict=clean_(value.subdistrict,120);
    const district=clean_(value.district,120);
    const province=clean_(value.province,120);
    const postalCode=clean_(value.postalCode,5);
    if(!recipientName)throw new Error('กรุณาระบุชื่อผู้รับสินค้า');
    if(!phone||phone.replace(/\D/g,'').length<6)throw new Error('กรุณาระบุเบอร์โทรศัพท์ผู้รับให้ถูกต้อง');
    if(!houseNumber)throw new Error('กรุณาระบุบ้านเลขที่');
    if(!subdistrict)throw new Error('กรุณาระบุแขวง / ตำบล');
    if(!district)throw new Error('กรุณาระบุเขต / อำเภอ');
    if(!province)throw new Error('กรุณาระบุจังหวัด');
    if(!/^\d{5}$/.test(postalCode))throw new Error('กรุณากรอกรหัสไปรษณีย์ 5 หลัก');
    const address={
      label:clean_(value.label||'ที่อยู่หลัก',40),recipient_name:recipientName,phone,
      house_number:houseNumber,building:clean_(value.building,250),moo:clean_(value.moo,50),
      soi:clean_(value.soi,120),road:clean_(value.road,120),
      subdistrict,district,province,postal_code:postalCode,
      landmark:clean_(value.landmark,250),additional_details:clean_(value.additionalDetails,1000)
    };
    const addressLine=[
      address.house_number,address.building,address.moo?'หมู่ '+address.moo:'',
      address.soi?'ซอย '+address.soi:'',address.road?'ถนน '+address.road:'',
      'แขวง/ตำบล '+address.subdistrict,'เขต/อำเภอ '+address.district,
      address.province,address.postal_code,address.landmark?'จุดสังเกต '+address.landmark:'',
      address.additional_details
    ].filter(Boolean).join(' ');
    address.address_line=clean_(addressLine,1500);
    const store=accountPreferenceStore_(ss,user),pref=getAccountPreferences_(ss,user);
    const prefPatch={
      primary_address:address.address_line,address_label:address.label,
      address_recipient_name:address.recipient_name,address_phone:address.phone,
      address_house_number:address.house_number,address_building:address.building,
      address_moo:address.moo,address_soi:address.soi,address_road:address.road,
      address_subdistrict:address.subdistrict,address_district:address.district,
      address_province:address.province,address_postal_code:address.postal_code,
      address_landmark:address.landmark,address_additional_details:address.additional_details,
      updated_at:now_()
    };
    updateById_(store.ss,store.table,'preference_id',pref.preference_id,prefPatch);
    upsertCustomerDefaultAddress_(ss,user,address);
    logActivity_(ss,user.user_id,user.role,'SAVE_CUSTOMER_ADDRESS',{label:address.label,province:address.province,postalCode:address.postal_code});
    const updated=getAccountPreferences_(ss,user);
    return ok_({message:'บันทึกที่อยู่จัดส่งเรียบร้อยแล้ว',preferences:publicAccountPreferences_(updated,user),address});
  }catch(err){return fail_(err);}
  finally{if(locked)lock.releaseLock();}
}

function revokeAccountSession(token,sessionId){
  try{
    const ss=db_(),user=auth_(token),row=records_(ss,'Sessions').find(x=>String(x.session_id)===String(sessionId)&&String(x.user_id)===String(user.user_id)&&x.status==='active');
    if(!row)throw new Error('ไม่พบเซสชันหรือเซสชันถูกออกจากระบบแล้ว');
    if(row.token_hash===tokenHash_(token))throw new Error('อุปกรณ์ปัจจุบันต้องใช้ปุ่มออกจากระบบด้านบน');
    updateById_(ss,'Sessions','session_id',row.session_id,{status:'revoked',last_seen_at:now_()});
    logActivity_(ss,user.user_id,user.role,'REVOKE_ACCOUNT_SESSION',{sessionId:row.session_id});
    return ok_({sessions:accountSessions_(ss,user,token)});
  }catch(err){return fail_(err);}
}
function setSystemMaintenanceMode(token,enabled){
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    setSetting_(ss,'maintenance_mode',enabled?'true':'false');
    logActivity_(ss,user.user_id,user.role,'SYSTEM_MAINTENANCE_MODE',{enabled:!!enabled});
    return ok_({enabled:!!enabled});
  }catch(err){return fail_(err);}
}
function rotateSystemApiKey(token) {
  return rotateSystemApiKeySlot(token, 'A');
}

function rotateSystemApiKeySlot(token, slot) {
  try {
    const ss = db_(), user = auth_(token);
    requireRole_(user, ['admin']);
    const letter = String(slot || 'A').toUpperCase();
    if (!['A','B','C','D'].includes(letter)) throw new Error('API Slot ไม่ถูกต้อง');
    const spreadsheetId = apiSpreadsheetId_(letter);
    if (!spreadsheetId) throw new Error('กรุณากำหนด idsheet' + letter + ' ก่อนสร้าง API Key');
    const target = SpreadsheetApp.openById(spreadsheetId);
    const raw = 'nova_live_' + randomToken_() + randomToken_();
    const props = PropertiesService.getScriptProperties();
    props.setProperty('NOVA_API_KEY_' + letter + '_HASH', tokenHash_(raw));
    props.setProperty('NOVA_API_KEY_' + letter + '_LAST4', raw.slice(-4));
    if (letter === 'A') {
      props.setProperty('NOVA_API_KEY_HASH', tokenHash_(raw));
      props.setProperty('NOVA_API_KEY_LAST4', raw.slice(-4));
    }
    logActivity_(ss, user.user_id, user.role, 'ROTATE_SYSTEM_API_KEY', {slot:letter,last4:raw.slice(-4)});
    return ok_({apiKey:raw,last4:raw.slice(-4),slot:letter,spreadsheetName:target.getName(),webhookUrl:configuredWebAppUrl_()});
  } catch (err) { return fail_(err); }
}

function testSystemApiSlot(token, slot) {
  try {
    const ss = db_(), user = auth_(token);
    requireRole_(user, ['admin']);
    const letter = String(slot || 'A').toUpperCase();
    if (!['A','B','C','D'].includes(letter)) throw new Error('API Slot ไม่ถูกต้อง');
    const props = PropertiesService.getScriptProperties();
    const configured = props.getProperty('NOVA_API_KEY_' + letter + '_HASH') || (letter === 'A' ? props.getProperty('NOVA_API_KEY_HASH') : '');
    if (!configured) throw new Error('ยังไม่ได้สร้าง idapi' + letter + ' กรุณาสร้าง API Key ก่อน');
    const spreadsheetId = apiSpreadsheetId_(letter);
    if (!spreadsheetId) throw new Error('ยังไม่ได้กำหนด idsheet' + letter);
    const target = SpreadsheetApp.openById(spreadsheetId);
    const eventId = appendApiWebhookEvent_(target, letter, 'nova.api.test', JSON.stringify({test:true,requestedBy:user.user_id}));
    logActivity_(ss, user.user_id, user.role, 'TEST_SYSTEM_API', {slot:letter,eventId});
    return ok_({slot:letter,spreadsheetName:target.getName(),eventId,testedAt:now_(),message:'เชื่อมต่อและเขียนข้อมูลทดสอบสำเร็จ'});
  } catch (err) { return fail_(err); }
}
function twoFactorSecretKey_(userId){return 'NOVA_2FA_SECRET_'+String(userId||'');}
function twoFactorPendingKey_(userId){return 'NOVA_2FA_PENDING_'+String(userId||'');}
function getTwoFactorSecret_(user,ss){
  const props=PropertiesService.getScriptProperties(),key=twoFactorSecretKey_(user.user_id),stored=props.getProperty(key);
  if(stored)return stored;
  // One-time migration for secrets written by the previous build into Users.
  const legacy=String(user.two_factor_secret||'');
  if(legacy){props.setProperty(key,legacy);updateById_(ss||db_(),'Users','user_id',user.user_id,{two_factor_secret:'',updated_at:now_()});return legacy;}
  return '';
}
function beginTwoFactorSetup(token){
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const secret=base32Encode_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,Utilities.getUuid()+randomToken_()).slice(0,20));
    PropertiesService.getScriptProperties().setProperty(twoFactorPendingKey_(user.user_id),secret);
    const issuer=platformBrandName_(ss)||'Authenticator',label=encodeURIComponent(issuer+':'+user.email);
    return ok_({secret,otpauthUri:'otpauth://totp/'+label+'?secret='+secret+'&issuer='+encodeURIComponent(issuer)+'&algorithm=SHA1&digits=6&period=30'});
  }catch(err){return fail_(err);}
}
function confirmTwoFactorSetup(token,code){
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const props=PropertiesService.getScriptProperties(),pendingKey=twoFactorPendingKey_(user.user_id),secret=String(props.getProperty(pendingKey)||'');
    if(!secret||!verifyTotp_(secret,String(code||'')))throw new Error('รหัสจากแอป Authenticator ไม่ถูกต้อง');
    props.setProperty(twoFactorSecretKey_(user.user_id),secret);props.deleteProperty(pendingKey);
    updateById_(ss,'Users','user_id',user.user_id,{two_factor_enabled:'true',two_factor_secret:'',updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'ENABLE_TWO_FACTOR',{});
    return ok_({enabled:true});
  }catch(err){return fail_(err);}
}
function disableTwoFactor(token,password,code){
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    if(passwordHash_(String(password||''),user.salt)!==user.password_hash)throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    if(!verifyTotp_(getTwoFactorSecret_(user,ss),String(code||'')))throw new Error('รหัส Authenticator ไม่ถูกต้อง');
    const props=PropertiesService.getScriptProperties();props.deleteProperty(twoFactorSecretKey_(user.user_id));props.deleteProperty(twoFactorPendingKey_(user.user_id));
    updateById_(ss,'Users','user_id',user.user_id,{two_factor_enabled:'false',two_factor_secret:'',updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'DISABLE_TWO_FACTOR',{});
    return ok_({enabled:false});
  }catch(err){return fail_(err);}
}
function base32Encode_(bytes){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';(bytes||[]).forEach(b=>{bits+=((Number(b)+256)%256).toString(2).padStart(8,'0');});let out='';for(let i=0;i+5<=bits.length;i+=5)out+=alphabet[parseInt(bits.slice(i,i+5),2)];if(bits.length%5)out+=alphabet[parseInt(bits.slice(bits.length-(bits.length%5)).padEnd(5,'0'),2)];return out;
}
function base32Decode_(text){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';String(text||'').toUpperCase().replace(/[^A-Z2-7]/g,'').split('').forEach(ch=>{const n=alphabet.indexOf(ch);if(n>=0)bits+=n.toString(2).padStart(5,'0');});const out=[];for(let i=0;i+8<=bits.length;i+=8)out.push(parseInt(bits.slice(i,i+8),2));return out;
}
function totpCode_(secret,timeMs){
  const counter=Math.floor(Number(timeMs||Date.now())/30000),bytes=[];let n=counter;for(let i=7;i>=0;i--){bytes[i]=n&255;n=Math.floor(n/256);}const mac=Utilities.computeHmacSha1Signature(bytes,base32Decode_(secret));const offset=mac[mac.length-1]&15;const bin=((mac[offset]&127)<<24)|((mac[offset+1]&255)<<16)|((mac[offset+2]&255)<<8)|(mac[offset+3]&255);return String((bin>>>0)%1000000).padStart(6,'0');
}
function verifyTotp_(secret,code){
  const clean=String(code||'').replace(/\s/g,'');if(!/^[0-9]{6}$/.test(clean)||!secret)return false;for(let drift=-1;drift<=1;drift++)if(totpCode_(secret,Date.now()+drift*30000)===clean)return true;return false;
}
function constantTimeEqual_(a,b){a=String(a||'');b=String(b||'');if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}

function addCartItem(token, productId, quantity) {
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['customer']);
    const p=findBy_(ss,'Products','product_id',String(productId));
    if(!p || p.status!=='active') throw new Error('ไม่พบสินค้าหรือสินค้าปิดขายแล้ว');
    const shop=findBy_(ss,'Shops','shop_id',p.shop_id);
    if(!shop || shop.status!=='approved') throw new Error('ร้านค้านี้ยังไม่เปิดขาย');
    const cartDb=customerStorageForUser_(ss,user),cart=cartDb.getId()===ss.getId()?null:ensureCustomerCart_(cartDb,user.user_id);
    const qty=Math.max(1,Math.min(99,Number(quantity)||1));
    const existing=records_(cartDb,'CartItems').find(x=>String(x.user_id)===String(user.user_id)&&String(x.product_id)===String(p.product_id));
    const newQty=(existing?Number(existing.quantity):0)+qty;
    if(newQty>Number(p.stock)) throw new Error('จำนวนสินค้าในสต็อกไม่เพียงพอ');
    if(existing) updateById_(cartDb,'CartItems','cart_item_id',existing.cart_item_id,{quantity:newQty,updated_at:now_()});
    else append_(cartDb,'CartItems',{cart_item_id:id_('CRT'),cart_id:cart?cart.cart_id:'',user_id:user.user_id,product_id:p.product_id,quantity:qty,updated_at:now_()});
    return ok_({cart:cartForUser_(ss,user.user_id)});
  } catch(err){return fail_(err);}
}

function updateCartItem(token, productId, quantity) {
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['customer']);
    const cartDb=customerStorageForUser_(ss,user);
    const row=records_(cartDb,'CartItems').find(x=>String(x.user_id)===String(user.user_id)&&String(x.product_id)===String(productId));
    if(!row) throw new Error('ไม่พบสินค้าในตะกร้า');
    const qty=Number(quantity);
    if(qty<=0){deleteById_(cartDb,'CartItems','cart_item_id',row.cart_item_id);return ok_({cart:cartForUser_(ss,user.user_id)});}
    const p=findBy_(ss,'Products','product_id',row.product_id);
    if(!p||qty>Number(p.stock)) throw new Error('จำนวนสินค้าเกินสต็อก');
    updateById_(cartDb,'CartItems','cart_item_id',row.cart_item_id,{quantity:Math.min(99,qty),updated_at:now_()});
    return ok_({cart:cartForUser_(ss,user.user_id)});
  } catch(err){return fail_(err);}
}

function removeCartItem(token, productId) { return updateCartItem(token,productId,0); }

function parseCartProductIds_(value){
  if(value===undefined||value===null||value==='')return null; // Backwards compatible: older clients check out the whole cart.
  if(Array.isArray(value))return Array.from(new Set(value.map(x=>String(x||'').trim()).filter(Boolean)));
  if(typeof value==='string'){
    try{const parsed=JSON.parse(value);if(Array.isArray(parsed))return Array.from(new Set(parsed.map(x=>String(x||'').trim()).filter(Boolean)));}catch(e){}
    return value.split(',').map(x=>String(x||'').trim()).filter(Boolean);
  }
  return null;
}
function selectedCartRows_(ss,userId,productIds){
  const all=records_(ss,'CartItems').filter(c=>String(c.user_id)===String(userId));
  if(productIds===null)return all;
  if(!productIds.length)throw new Error('กรุณาเลือกสินค้าอย่างน้อย 1 รายการ');
  const wanted=new Set(productIds.map(String));
  const selected=all.filter(c=>wanted.has(String(c.product_id)));
  if(selected.length!==wanted.size)throw new Error('รายการสินค้าในตะกร้าเปลี่ยนแปลง กรุณารีเฟรชตะกร้าแล้วเลือกใหม่');
  return selected;
}
function cartGroupsForCheckout_(ss,cart){
  if(!cart.length)throw new Error('ไม่มีสินค้าที่เลือกสำหรับสั่งซื้อ');
  const products=records_(ss,'Products'),shops=records_(ss,'Shops'),groups={};
  cart.forEach(c=>{
    const p=products.find(x=>String(x.product_id)===String(c.product_id));
    if(!p||p.status!=='active')throw new Error('มีสินค้าบางรายการไม่พร้อมจำหน่าย กรุณาตรวจสอบตะกร้า');
    const shop=shops.find(x=>String(x.shop_id)===String(p.shop_id));
    if(!shop||shop.status!=='approved')throw new Error('มีร้านค้าบางร้านยังไม่เปิดขาย');
    const qty=Number(c.quantity)||0;
    if(!Number.isInteger(qty)||qty<1)throw new Error('จำนวนสินค้าในตะกร้าไม่ถูกต้อง');
    if((Number(p.stock)||0)<qty)throw new Error('สต็อกสินค้า '+p.name+' ไม่เพียงพอ (เหลือ '+(Number(p.stock)||0)+' ชิ้น)');
    if(!groups[p.shop_id])groups[p.shop_id]={shop,items:[]};
    groups[p.shop_id].items.push({cart:c,product:p,quantity:qty});
  });
  return groups;
}
function previewCartCoupon(token,selectedProductIds,couponCode){
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    const cartDb=customerStorageForUser_(ss,user);
    const ids=parseCartProductIds_(selectedProductIds),cart=selectedCartRows_(cartDb,user.user_id,ids),groups=cartGroupsForCheckout_(ss,cart);
    const deals=records_(ss,'FlashDeals'),subtotal=totalItemsValue_(ss,groups,deals);
    const coupon=String(couponCode||'').trim()?validateCoupon_(ss,couponCode,groups,deals):null;
    const discount=coupon?Math.min(subtotal,Number(coupon.discount)||0):0;
    const shipping=Math.max(0,Number(settingsObject_(ss).shipping_flat)||0)*Object.keys(groups).length;
    const quantity=cart.reduce((sum,c)=>sum+(Number(c.quantity)||0),0);
    return ok_({summary:{subtotal,discount,shippingFee:shipping,total:Math.max(0,subtotal-discount+shipping),selectedCount:cart.length,quantity,shopCount:Object.keys(groups).length,couponCode:coupon?coupon.coupon.code:''}});
  }catch(err){return fail_(err);}
}
function removeSelectedCartItems(token,productIds){
  const lock=LockService.getScriptLock();
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);lock.waitLock(15000);
    const cartDb=customerStorageForUser_(ss,user);
    const ids=parseCartProductIds_(productIds);if(!ids||!ids.length)throw new Error('กรุณาเลือกสินค้าที่ต้องการลบ');
    const wanted=new Set(ids.map(String)),rows=records_(cartDb,'CartItems').filter(c=>String(c.user_id)===String(user.user_id)&&wanted.has(String(c.product_id)));
    rows.forEach(c=>deleteById_(cartDb,'CartItems','cart_item_id',c.cart_item_id));
    return ok_({removed:rows.length,cart:cartForUser_(ss,user.user_id)});
  }catch(err){return fail_(err);}finally{try{lock.releaseLock();}catch(e){}}
}
function createOrder(token, form) {
  const lock=LockService.getScriptLock();
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    lock.waitLock(20000);
    const cartDb=customerStorageForUser_(ss,user);
    const name=clean_(form&&form.name,120),phone=normalizePhone_(form&&form.phone),address=clean_(form&&form.address,1000);
    const method=String((form&&form.paymentMethod)||'cod');
    if(!name||!phone||!address)throw new Error('กรุณากรอกชื่อผู้รับ เบอร์โทรศัพท์ และที่อยู่จัดส่งให้ครบ');
    if(!['cod','bank_transfer'].includes(method))throw new Error('วิธีชำระเงินไม่ถูกต้อง');
    const ids=parseCartProductIds_(form&&form.selectedProductIds);
    const cart=selectedCartRows_(cartDb,user.user_id,ids);
    const shopsMap=cartGroupsForCheckout_(ss,cart);
    const settings=settingsObject_(ss),defaultShipping=Math.max(0,Number(settings.shipping_flat)||0),allDeals=records_(ss,'FlashDeals');
    const coupon=form&&form.couponCode?validateCoupon_(ss,form.couponCode,shopsMap,allDeals):null;
    const totalBeforeDiscount=totalItemsValue_(ss,shopsMap,allDeals);
    if(!(totalBeforeDiscount>0))throw new Error('ยอดสินค้าที่เลือกไม่ถูกต้อง');
    const groupId=id_('CHK'),created=[],shopIds=Object.keys(shopsMap);let discountAllocated=0;
    shopIds.forEach((shopId,index)=>{
      const group=shopsMap[shopId];
      const subtotal=group.items.reduce((sum,x)=>sum+effectiveProductPrice_(ss,x.product,allDeals)*x.quantity,0);
      const groupDiscount=coupon?(index===shopIds.length-1?Math.max(0,Math.round((coupon.discount-discountAllocated)*100)/100):Math.round((coupon.discount*(subtotal/totalBeforeDiscount))*100)/100):0;
      discountAllocated+=groupDiscount;
      const shipping=defaultShipping;
      const rate=(group.shop.commission_rate!==''&&group.shop.commission_rate!=null)?Number(group.shop.commission_rate):Number(settings.commission_rate||APP_CONFIG.DEFAULT_COMMISSION);
      const total=Math.max(0,subtotal+shipping-groupDiscount);
      const commission=Math.max(0,Math.round((subtotal-groupDiscount)*rate)/100),net=Math.max(0,subtotal-groupDiscount-commission);
      const orderId=id_('ORD'),now=now_();
      append_(ss,'Orders',{order_id:orderId,checkout_group_id:groupId,customer_id:user.user_id,shop_id:shopId,subtotal,shipping_fee:shipping,discount_amount:groupDiscount,total_amount:total,commission_amount:commission,vendor_net_amount:net,shipping_name:name,shipping_phone:phone,shipping_address:address,payment_method:method,payment_status:'pending',status:'new',shipping_carrier:'',tracking_number:'',note:clean_(form&&form.note,500),balance_credited:false,created_at:now,updated_at:now});
      recordOrderStatusEvent_(ss,orderId,'new','รับคำสั่งซื้อแล้ว',user.user_id,user.role,now);
      group.items.forEach(x=>{
        const unitPrice=effectiveProductPrice_(ss,x.product,allDeals);
        append_(ss,'OrderItems',{order_item_id:id_('ITM'),order_id:orderId,product_id:x.product.product_id,product_name:x.product.name,product_image:x.product.image_url,unit_price:unitPrice,quantity:x.quantity,line_total:unitPrice*x.quantity,created_at:now});
        const activeDeal=activeFlashDeal_(ss,x.product.product_id,allDeals);if(activeDeal){const nextSold=Number(activeDeal.sold||0)+x.quantity;updateById_(ss,'FlashDeals','deal_id',activeDeal.deal_id,{sold:nextSold});activeDeal.sold=nextSold;}
        const newStock=Math.max(0,Number(x.product.stock)-x.quantity);
        updateById_(ss,'Products','product_id',x.product.product_id,{stock:newStock,updated_at:now});
        append_(ss,'InventoryLogs',{log_id:id_('INV'),product_id:x.product.product_id,shop_id:shopId,change_qty:-x.quantity,stock_after:newStock,reason:'ORDER',reference_id:orderId,created_by:user.user_id,created_at:now});
      });
      append_(ss,'Payments',{payment_id:id_('PAY'),order_id:orderId,method,amount:total,status:'pending',reference:'',proof_url:'',created_at:now,updated_at:now});
      created.push(orderId);
    });
    if(coupon){const c=coupon.coupon;updateById_(ss,'Coupons','coupon_id',c.coupon_id,{used_count:Number(c.used_count||0)+1});}
    // Remove only checked-out products. If CUSTOMER is temporarily unavailable,
    // the next cart read retries cleanup by matching canonical ADMIN order items.
    let cartCleanupPending=false;
    try{cart.forEach(c=>deleteById_(cartDb,'CartItems','cart_item_id',c.cart_item_id));}
    catch(cleanupError){
      cartCleanupPending=true;
      try{PropertiesService.getScriptProperties().setProperty('NOVA_CUSTOMER_CART_CLEANUP_ERROR',String(cleanupError&&cleanupError.message||cleanupError).slice(0,300));}catch(ignore){}
    }
    created.forEach(orderId=>createCustomerNotification_(ss,user.user_id,'order_created','ได้รับคำสั่งซื้อแล้ว','สร้างคำสั่งซื้อ '+orderId+' เรียบร้อย','order',orderId));
    upsertCustomerDefaultAddress_(ss,user,{address_line:address,recipient_name:name,phone});
    logActivity_(ss,user.user_id,user.role,'CREATE_ORDER',{orderIds:created,checkoutGroupId:groupId,selectedProductIds:cart.map(c=>c.product_id)});
    return ok_({orderIds:created,checkoutGroupId:groupId,message:'สร้างคำสั่งซื้อเรียบร้อย',cartCleanupPending,remainingCartCount:records_(cartDb,'CartItems').filter(c=>String(c.user_id)===String(user.user_id)).length});
  }catch(err){return fail_(err);}finally{try{lock.releaseLock();}catch(e){}}
}

function totalItemsValue_(ss,shopsMap,allDeals){return Object.keys(shopsMap).reduce((sum,id)=>sum+shopsMap[id].items.reduce((v,x)=>v+effectiveProductPrice_(ss,x.product,allDeals)*x.quantity,0),0);}
function couponByCode_(ss,code){return records_(ss,'Coupons').find(c=>String(c.code).toUpperCase()===String(code||'').trim().toUpperCase()&&c.status==='active')||null;}
function validateCoupon_(ss,code,shopsMap,allDeals){const c=couponByCode_(ss,code);if(!c)throw new Error('ไม่พบคูปองหรือคูปองไม่พร้อมใช้งาน');const now=Date.now();if(c.start_at&&new Date(c.start_at).getTime()>now)throw new Error('คูปองยังไม่ถึงเวลาเริ่มใช้งาน');if(c.end_at&&new Date(c.end_at).getTime()<now)throw new Error('คูปองหมดอายุแล้ว');if(Number(c.usage_limit)>0&&Number(c.used_count||0)>=Number(c.usage_limit))throw new Error('คูปองถูกใช้ครบจำนวนแล้ว');const subtotal=totalItemsValue_(ss,shopsMap,allDeals);if(subtotal<=0)throw new Error('ยอดสินค้าไม่ถูกต้องสำหรับการใช้คูปอง');if(subtotal<Number(c.min_order||0))throw new Error('ยอดซื้อไม่ถึงขั้นต่ำของคูปอง');const raw=c.discount_type==='percent'?subtotal*Number(c.discount_value)/100:Number(c.discount_value);return {coupon:c,discount:Math.min(subtotal,Math.max(0,raw))};}

function generateProductSku_(ss) {
  const existing = new Set(records_(ss,'Products').map(p=>String(p.sku||'').trim().toUpperCase()).filter(Boolean));
  const timeZone = Session.getScriptTimeZone() || 'Asia/Bangkok';
  const day = Utilities.formatDate(new Date(), timeZone, 'yyMMdd');
  for (let attempt=0; attempt<12; attempt++) {
    const candidate = 'NOVA-' + day + '-' + Utilities.getUuid().replace(/-/g,'').slice(0,6).toUpperCase();
    if (!existing.has(candidate)) return candidate;
  }
  throw new Error('ไม่สามารถสร้างรหัส SKU อัตโนมัติได้ กรุณาลองใหม่อีกครั้ง');
}

function saveProduct(token, form) {
  const lock=LockService.getScriptLock();
  try {
    lock.waitLock(12000);
    const ss=db_(), user=auth_(token); requireRole_(user,['vendor','admin']);
    const id=String((form&&form.productId)||'');
    let shop;
    if(user.role==='vendor'){
      shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
      if(!shop||shop.status!=='approved') throw new Error('ร้านค้าต้องได้รับอนุมัติก่อนจึงจะเพิ่มหรือแก้ไขสินค้าได้');
    }
    let old=id?findBy_(ss,'Products','product_id',id):null;
    if(id&&!old) throw new Error('ไม่พบสินค้า');
    if(user.role==='vendor'&&old&&old.shop_id!==shop.shop_id) throw new Error('ไม่มีสิทธิ์แก้ไขสินค้านี้');
    if(user.role==='admin'&&!shop){shop=(old&&findBy_(ss,'Shops','shop_id',old.shop_id))||findBy_(ss,'Shops','shop_id',String(form.shopId||''));if(!shop)throw new Error('กรุณาเลือกร้านค้า');}
    const name=clean_(form.name,160), categoryName=clean_(form.categoryName,100), price=Number(form.price), stock=Number(form.stock);
    if(!name||!categoryName||!isFinite(price)||price<0||!Number.isInteger(stock)||stock<0) throw new Error('กรุณากรอกชื่อ หมวดหมู่ ราคา และสต็อกจำนวนเต็มที่ไม่ติดลบให้ถูกต้อง');
    const cat=findBy_(ss,'Categories','name',categoryName);
    if(!cat||cat.status!=='active') throw new Error('ไม่พบหมวดหมู่หรือหมวดหมู่นี้ปิดใช้งานแล้ว');
    const status=user.role==='admin'?String(form.status||'active'):(shop.status==='approved'?'active':'draft');
    if(!['active','draft','suspended','deleted'].includes(status))throw new Error('สถานะสินค้าไม่ถูกต้อง');
    let sku=clean_(form.sku,80).toUpperCase() || (old&&String(old.sku||'').trim().toUpperCase()) || generateProductSku_(ss);
    const duplicateSku=records_(ss,'Products').find(item=>String(item.sku||'').trim().toUpperCase()===sku&&item.product_id!==(old?old.product_id:''));
    if(duplicateSku)throw new Error('รหัส SKU นี้ถูกใช้งานแล้ว กรุณาใช้รหัสอื่น');
    const videoUrl=clean_(form.videoUrl,1200);if(videoUrl&&!/^https:\/\/\S+$/i.test(videoUrl))throw new Error('ลิงก์วิดีโอต้องเป็น HTTPS URL ที่ถูกต้อง');
    const now=now_(), values={shop_id:old?old.shop_id:shop.shop_id,category_id:cat.category_id,category_name:cat.name,name,slug:slug_(name)+'-'+(id||id_('PRD')).slice(-5),description:clean_(form.description,3000),price,compare_at_price:Math.max(0,Number(form.compareAtPrice)||0),stock,sku,image_url:clean_(form.imageUrl,1000),video_url:videoUrl,gallery_json:'[]',status,featured:old?old.featured:false,is_demo:old?old.is_demo:false,updated_at:now};
    if(old){
      updateById_(ss,'Products','product_id',id,values);
      const delta=stock-Number(old.stock||0);
      if(delta!==0)append_(ss,'InventoryLogs',{log_id:id_('INV'),product_id:old.product_id,shop_id:old.shop_id,change_qty:delta,stock_after:stock,reason:'PRODUCT_EDIT_STOCK',reference_id:old.product_id,created_by:user.user_id,created_at:now});
    } else {
      values.product_id=id_('PRD');values.created_at=now;append_(ss,'Products',values);
      if(stock>0)append_(ss,'InventoryLogs',{log_id:id_('INV'),product_id:values.product_id,shop_id:values.shop_id,change_qty:stock,stock_after:stock,reason:'PRODUCT_INITIAL_STOCK',reference_id:values.product_id,created_by:user.user_id,created_at:now});
    }
    logActivity_(ss,user.user_id,user.role,old?'UPDATE_PRODUCT':'CREATE_PRODUCT',{productId:id||values.product_id,name});
    return ok_({product:publicProductBasic_(findBy_(ss,'Products','product_id',id||values.product_id))});
  }catch(err){return fail_(err);}
  finally{try{lock.releaseLock();}catch(e){}}
}

function deleteProduct(token, productId) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor','admin']);
    const p=findBy_(ss,'Products','product_id',String(productId));if(!p)throw new Error('ไม่พบสินค้า');
    if(user.role==='vendor'){const sh=findBy_(ss,'Shops','owner_user_id',user.user_id);if(!sh||sh.shop_id!==p.shop_id)throw new Error('ไม่มีสิทธิ์ลบสินค้านี้');}
    updateById_(ss,'Products','product_id',p.product_id,{status:'deleted',updated_at:now_()});
    return ok_({message:'ปิดรายการสินค้าแล้ว'});
  }catch(err){return fail_(err);}
}

function uploadProductImage(token, dataUrl, fileName) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor','admin']);
    const match=String(dataUrl||'').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
    if(!match)throw new Error('รองรับไฟล์ JPG, PNG, WEBP หรือ GIF เท่านั้น');
    const bytes=Utilities.base64Decode(match[2]);if(bytes.length>APP_CONFIG.MAX_IMAGE_BYTES)throw new Error('รูปภาพมีขนาดเกิน 3 MB');
    const ext=match[1].split('/')[1].replace('jpeg','jpg');
    const blob=Utilities.newBlob(bytes,match[1],clean_(fileName||('product.'+ext),100));
    const folder=driveFolderForUser_(user);
    const file=folder.createFile(blob).setName('NOVA-'+id_('IMG')+'.'+ext);
    try{file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);}catch(shareErr){file.setTrashed(true);throw new Error('ไม่สามารถเปิดสิทธิ์ดูรูปภาพผ่านลิงก์ได้ โปรดตรวจสอบนโยบาย Google Drive ของบัญชี');}
    return ok_({url:'https://drive.google.com/uc?export=view&id='+file.getId(),fileId:file.getId()});
  }catch(err){return fail_(err);}
}

function uploadPublicImage(token, dataUrl, fileName) {
  try {
    const user=auth_(token);requireRole_(user,['admin','vendor','customer']);
    const match=String(dataUrl||'').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if(!match)throw new Error('รองรับไฟล์ JPG, PNG หรือ WEBP เท่านั้น');
    const bytes=Utilities.base64Decode(match[2]);
    if(!bytes.length||bytes.length>APP_CONFIG.MAX_IMAGE_BYTES)throw new Error('รูปภาพต้องมีขนาดไม่เกิน 3 MB');
    const ext=match[1].split('/')[1].replace('jpeg','jpg');
    const safeName=clean_(fileName||('image.'+ext),100).replace(/[^a-zA-Z0-9._-]/g,'_');
    const blob=Utilities.newBlob(bytes,match[1],safeName||('image.'+ext));
    const folder=driveFolderForUser_(user);
    const file=folder.createFile(blob).setName('NOVA-'+id_('IMG')+'.'+ext);
    try{file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);}
    catch(shareErr){file.setTrashed(true);throw new Error('ไม่สามารถเปิดสิทธิ์ดูรูปภาพผ่านลิงก์ได้ โปรดตรวจสอบนโยบาย Google Drive ของบัญชี');}
    return ok_({url:'https://lh3.googleusercontent.com/d/'+file.getId(),fileId:file.getId(),fileName:file.getName()});
  }catch(err){return fail_(err);}
}

function uploadPaymentProof(token, orderId, dataUrl, fileName) {
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['customer']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));
    if(!order||order.customer_id!==user.user_id)throw new Error('ไม่พบคำสั่งซื้อ');
    if(order.payment_method!=='bank_transfer'||order.payment_status==='paid'||order.status==='cancelled')throw new Error('คำสั่งซื้อนี้ไม่สามารถส่งหลักฐานการโอนได้');
    const match=String(dataUrl||'').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if(!match)throw new Error('รองรับไฟล์ JPG, PNG หรือ WEBP เท่านั้น');
    const bytes=Utilities.base64Decode(match[2]);if(bytes.length>APP_CONFIG.MAX_IMAGE_BYTES)throw new Error('ไฟล์ต้องมีขนาดไม่เกิน 3 MB');
    const ext=match[1].split('/')[1].replace('jpeg','jpg');
    const blob=Utilities.newBlob(bytes,match[1],clean_(fileName||('slip.'+ext),100));
    const folder=driveFolderForUser_(user);
    const file=folder.createFile(blob).setName('NOVA-PAYMENT-'+id_('SLIP')+'.'+ext);
    // Payment slips contain banking data; keep the Drive file private to the script owner.
    const payment=findBy_(ss,'Payments','order_id',order.order_id);if(!payment)throw new Error('ไม่พบรายการชำระเงิน');
    updateById_(ss,'Payments','payment_id',payment.payment_id,{proof_url:'https://drive.google.com/uc?export=view&id='+file.getId(),reference:file.getId(),updated_at:now_()});
    createCustomerNotification_(ss,user.user_id,'payment_proof_uploaded','ส่งหลักฐานการชำระเงินแล้ว','ระบบได้รับหลักฐานสำหรับคำสั่งซื้อ '+order.order_id,'order',order.order_id);
    logActivity_(ss,user.user_id,user.role,'UPLOAD_PAYMENT_PROOF',{orderId:order.order_id,fileId:file.getId()});
    return ok_({message:'อัปโหลดหลักฐานการโอนเงินแล้ว'});
  }catch(err){return fail_(err);}
}

function recordOrderStatusEvent_(ss,orderId,status,note,userId,role,createdAt){
  append_(ss,'OrderStatusHistory',{
    history_id:id_('OH'),order_id:String(orderId),status:String(status||''),
    note:clean_(note||'',300),created_by:String(userId||''),
    created_role:String(role||'system'),created_at:String(createdAt||now_())
  });
}

function updateOrderStatus(token, orderId, status, trackingNumber, shippingCarrier) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor','admin']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));if(!order)throw new Error('ไม่พบคำสั่งซื้อ');
    if(user.role==='vendor'){
      const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
      if(!shop||shop.shop_id!==order.shop_id)throw new Error('ไม่มีสิทธิ์แก้ไขคำสั่งซื้อนี้');
    }
    const allowed=['new','confirmed','packing','shipped','completed','cancelled'];
    if(!allowed.includes(status))throw new Error('สถานะไม่ถูกต้อง');
    const transitions={new:['confirmed','cancelled'],confirmed:['packing','cancelled'],packing:['shipped','cancelled'],shipped:['completed'],completed:[],cancelled:[]};
    if(status!==order.status&&!(transitions[order.status]||[]).includes(status)){
      throw new Error('ไม่สามารถเปลี่ยนสถานะจาก '+order.status+' ไปยังสถานะที่เลือกได้');
    }
    if(status==='cancelled'&&order.status!=='cancelled')restoreOrderStock_(ss,order,user.user_id);
    const now=now_();
    const nextCarrier=clean_(shippingCarrier,100),nextTracking=clean_(trackingNumber,100);
    const carrierChanged=String(order.shipping_carrier||'')!==nextCarrier;
    const trackingChanged=String(order.tracking_number||'')!==nextTracking;
    const patch={status,shipping_carrier:nextCarrier,tracking_number:nextTracking,updated_at:now};
    if(status==='completed'&&order.payment_method==='cod'&&order.payment_status!=='paid'){
      patch.payment_status='paid';
      const payment=findBy_(ss,'Payments','order_id',order.order_id);
      if(payment)updateById_(ss,'Payments','payment_id',payment.payment_id,{status:'paid',updated_at:now});
      recordOrderStatusEvent_(ss,order.order_id,'payment_paid','ชำระเงินปลายทางเรียบร้อยแล้ว',user.user_id,user.role,now);
    }
    updateById_(ss,'Orders','order_id',order.order_id,patch);
    if(status!==order.status){
      const labels={confirmed:'ร้านค้ายืนยันคำสั่งซื้อ',packing:'ร้านค้ากำลังเตรียมสินค้า',shipped:'ร้านค้าจัดส่งสินค้าแล้ว',completed:'จัดส่งสำเร็จ',cancelled:'คำสั่งซื้อถูกยกเลิก'};
      recordOrderStatusEvent_(ss,order.order_id,status,labels[status]||'อัปเดตสถานะคำสั่งซื้อ',user.user_id,user.role,now);
      createCustomerNotification_(ss,order.customer_id,'order_status','อัปเดตสถานะคำสั่งซื้อ','คำสั่งซื้อ '+order.order_id+' เปลี่ยนสถานะเป็น '+status,'order',order.order_id);
    }else if(carrierChanged||trackingChanged){
      recordOrderStatusEvent_(ss,order.order_id,'shipping_update','อัปเดตข้อมูลการจัดส่ง',user.user_id,user.role,now);
      createCustomerNotification_(ss,order.customer_id,'shipping_update','อัปเดตข้อมูลจัดส่ง','มีการอัปเดตข้อมูลจัดส่งของคำสั่งซื้อ '+order.order_id,'order',order.order_id);
    }
    if(status==='completed'&&(patch.payment_status==='paid'||order.payment_status==='paid'))creditVendorBalance_(ss,order.order_id);
    logActivity_(ss,user.user_id,user.role,'UPDATE_ORDER_STATUS',{orderId:order.order_id,status,trackingNumber:nextTracking,shippingCarrier:nextCarrier});
    return ok_({message:'อัปเดตคำสั่งซื้อแล้ว'});
  }catch(err){return fail_(err);}
}

function toggleOrderPin(token, orderId) {
  const lock=LockService.getScriptLock();let locked=false;
  try {
    lock.waitLock(15000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor','admin']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));
    if(!order)throw new Error('ไม่พบคำสั่งซื้อ');
    if(user.role==='vendor'){
      const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
      if(!shop||String(shop.shop_id)!==String(order.shop_id))throw new Error('ไม่มีสิทธิ์ปักหมุดคำสั่งซื้อนี้');
    }
    const isPinned=String(order.is_pinned||'').toLowerCase()==='true';
    const nextPinned=!isPinned,now=now_();
    updateById_(ss,'Orders','order_id',order.order_id,{is_pinned:nextPinned,updated_at:now});
    logActivity_(ss,user.user_id,user.role,'TOGGLE_ORDER_PIN',{orderId:order.order_id,isPinned:nextPinned});
    return ok_({isPinned:nextPinned,message:nextPinned?'ปักหมุดคำสั่งซื้อแล้ว':'ยกเลิกปักหมุดคำสั่งซื้อแล้ว'});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(ignore){}}
}

function confirmOrderReceived(token,orderId){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(15000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));
    if(!order||String(order.customer_id)!==String(user.user_id))throw new Error('ไม่พบคำสั่งซื้อ');
    if(String(order.status)==='completed')return ok_({message:'คำสั่งซื้อนี้ยืนยันรับสินค้าแล้ว'});
    if(String(order.status)!=='shipped')throw new Error('ยืนยันรับสินค้าได้เมื่อร้านค้าจัดส่งสินค้าแล้วเท่านั้น');
    const now=now_(),payment=findBy_(ss,'Payments','order_id',order.order_id);
    const patch={status:'completed',updated_at:now};
    if(String(order.payment_method)==='cod'){
      patch.payment_status='paid';
      if(payment&&String(payment.status)!=='paid'){
        updateById_(ss,'Payments','payment_id',payment.payment_id,{status:'paid',updated_at:now});
      }
      if(String(order.payment_status)!=='paid'){
        recordOrderStatusEvent_(ss,order.order_id,'payment_paid','ชำระเงินปลายทางเมื่อยืนยันรับสินค้า',user.user_id,user.role,now);
      }
    }else if(String(order.payment_status)!=='paid'){
      throw new Error('ยังไม่ได้รับการยืนยันการชำระเงินจากร้านค้าหรือผู้ดูแลระบบ');
    }
    updateById_(ss,'Orders','order_id',order.order_id,patch);
    recordOrderStatusEvent_(ss,order.order_id,'completed','ลูกค้ายืนยันรับสินค้าแล้ว',user.user_id,user.role,now);
    creditVendorBalance_(ss,order.order_id);
    createCustomerNotification_(ss,user.user_id,'order_completed','ยืนยันรับสินค้าแล้ว','คุณยืนยันรับสินค้าสำหรับคำสั่งซื้อ '+order.order_id+' เรียบร้อยแล้ว','order',order.order_id);
    logActivity_(ss,user.user_id,user.role,'CONFIRM_ORDER_RECEIVED',{orderId:order.order_id});
    return ok_({message:'ยืนยันรับสินค้าเรียบร้อยแล้ว'});
  }catch(err){return fail_(err);}
  finally{if(locked)lock.releaseLock();}
}

function getPaymentProofData(token, orderId) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));
    if(!order)throw new Error('ไม่พบคำสั่งซื้อ');
    const payment=findBy_(ss,'Payments','order_id',order.order_id);
    if(!payment||!payment.proof_url||!payment.reference)throw new Error('ยังไม่มีหลักฐานการชำระเงิน');
    const file=DriveApp.getFileById(String(payment.reference));
    const blob=file.getBlob(),mime=blob.getContentType()||'image/jpeg';
    if(!/^image\/(jpeg|png|webp)$/i.test(mime))throw new Error('ชนิดไฟล์หลักฐานไม่รองรับ');
    const bytes=blob.getBytes();
    if(bytes.length>APP_CONFIG.MAX_IMAGE_BYTES)throw new Error('ไฟล์หลักฐานมีขนาดเกินกำหนด');
    logActivity_(ss,user.user_id,user.role,'VIEW_PAYMENT_PROOF',{orderId:order.order_id});
    return ok_({dataUrl:'data:'+mime+';base64,'+Utilities.base64Encode(bytes)});
  } catch(err) { return fail_(err); }
}

function confirmOrderPayment(token, orderId) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));if(!order)throw new Error('ไม่พบคำสั่งซื้อ');
    if(order.status==='cancelled')throw new Error('คำสั่งซื้อถูกยกเลิกแล้ว');
    if(order.payment_method!=='bank_transfer')throw new Error('คำสั่งซื้อนี้ไม่ได้เลือกชำระด้วยการโอนเงิน');
    if(order.payment_status==='paid')return ok_({message:'ยืนยันรับชำระเงินแล้ว'});
    const payment=findBy_(ss,'Payments','order_id',order.order_id);
    if(!payment||!payment.proof_url)throw new Error('ลูกค้ายังไม่ได้ส่งหลักฐานการโอนเงิน');
    updateById_(ss,'Orders','order_id',order.order_id,{payment_status:'paid',updated_at:now_()});
    updateById_(ss,'Payments','payment_id',payment.payment_id,{status:'paid',updated_at:now_()});
    recordOrderStatusEvent_(ss,order.order_id,'payment_paid','ยืนยันการชำระเงินแล้ว',user.user_id,user.role,now_());
    createCustomerNotification_(ss,order.customer_id,'payment_confirmed','ยืนยันการชำระเงินแล้ว','ระบบยืนยันการชำระเงินของคำสั่งซื้อ '+order.order_id+' แล้ว','order',order.order_id);
    if(order.status==='completed')creditVendorBalance_(ss,order.order_id);
    logActivity_(ss,user.user_id,user.role,'CONFIRM_PAYMENT',{orderId:order.order_id});
    return ok_({message:'ยืนยันรับชำระเงินแล้ว'});
  }catch(err){return fail_(err);}
}

function processCancelledOrderRefund(token, orderId, note) {
  const lock=LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));
    if(!order||order.status!=='cancelled')throw new Error('คืนเงินผ่านเมนูนี้ได้เฉพาะคำสั่งซื้อที่ยกเลิกแล้ว');
    if(order.payment_status==='refunded')return ok_({message:'รายการนี้คืนเงินแล้ว'});
    const payment=findBy_(ss,'Payments','order_id',order.order_id);
    if(!payment||payment.status!=='paid')throw new Error('ต้องตรวจสอบว่ายอดชำระได้รับเงินจริงก่อน');
    if(String(order.balance_credited)==='true'){
      const shop=findBy_(ss,'Shops','shop_id',order.shop_id);
      if(shop){const balance=Number(shop.balance||0)-Number(order.vendor_net_amount||0);updateById_(ss,'Shops','shop_id',shop.shop_id,{balance,updated_at:now_()});}
    }
    updateById_(ss,'Payments','payment_id',payment.payment_id,{status:'refunded',updated_at:now_()});
    updateById_(ss,'Orders','order_id',order.order_id,{payment_status:'refunded',updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'REFUND_CANCELLED_ORDER',{orderId:order.order_id,note:clean_(note,1000)});
    return ok_({message:'บันทึกคืนเงินแล้ว'});
  } catch(err) { return fail_(err); }
  finally { try { lock.releaseLock(); } catch(e) {} }
}


/** Customer applies for a shop. Vendor role is assigned only when an admin approves the application. */
function applyForShop(token,form){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(12000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    const settings=settingsObject_(ss);
    if(settings.allow_vendor_registration!=='true')throw new Error('ขณะนี้ปิดรับสมัครร้านค้า');
    const shopName=clean_(form&&form.shopName,120);
    if(!shopName)throw new Error('กรุณาระบุชื่อร้านค้า');
    const description=clean_(form&&form.description,1000),now=now_();
    const existing=records_(ss,'Shops').find(shop=>String(shop.owner_user_id)===String(user.user_id)&&!chatBool_(shop.is_official));
    let shopId='';
    if(existing){
      if(String(existing.status)==='pending')throw new Error('คำขอเปิดร้านค้าของคุณอยู่ระหว่างรออนุมัติ');
      if(String(existing.status)==='approved')throw new Error('บัญชีนี้มีร้านค้าที่ได้รับอนุมัติแล้ว');
      if(String(existing.status)!=='rejected')throw new Error('ไม่สามารถส่งคำขอใหม่ได้ กรุณาติดต่อผู้ดูแลระบบ');
      shopId=String(existing.shop_id);
      updateById_(ss,'Shops','shop_id',shopId,{shop_name:shopName,slug:slug_(shopName)+'-'+String(user.user_id).slice(-5),description,status:'pending',updated_at:now});
    }else{
      shopId=id_('SHP');
      append_(ss,'Shops',{shop_id:shopId,owner_user_id:user.user_id,shop_name:shopName,slug:slug_(shopName)+'-'+String(user.user_id).slice(-5),description,logo_url:'',cover_url:'',commission_rate:'',balance:0,status:'pending',is_official:false,created_at:now,updated_at:now});
    }
    logActivity_(ss,user.user_id,'customer','APPLY_FOR_SHOP',{shopId,shopName,source:'account'});
    return ok_({shopApplication:{shopId,name:shopName,description,status:'pending'},message:'ส่งคำขอเปิดร้านค้าแล้ว รอผู้ดูแลอนุมัติ'});
  }catch(err){return fail_(err);}
  finally{if(locked)lock.releaseLock();}
}

function approveShop(token, shopId, status) {
  const lock=LockService.getScriptLock();let locked=false;
  try {
    lock.waitLock(12000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    if(!['approved','rejected','suspended','pending'].includes(status))throw new Error('สถานะไม่ถูกต้อง');
    const shop=findBy_(ss,'Shops','shop_id',String(shopId));if(!shop)throw new Error('ไม่พบร้านค้า');
    if(chatBool_(shop.is_official))throw new Error('ร้านค้าทางการไม่สามารถเปลี่ยนสถานะจากเมนูนี้');
    const previousStatus=String(shop.status||'');
    updateById_(ss,'Shops','shop_id',shop.shop_id,{status,updated_at:now_()});
    const owner=findBy_(ss,'Users','user_id',shop.owner_user_id);
    if(owner&&String(owner.role)!=='admin'){
      if(status==='approved'&&String(owner.role)!=='vendor'){
        updateById_(ss,'Users','user_id',owner.user_id,{role:'vendor',updated_at:now_()});
        owner.role='vendor';
      }else if(status==='rejected'&&previousStatus==='pending'&&String(owner.role)==='vendor'){
        updateById_(ss,'Users','user_id',owner.user_id,{role:'customer',updated_at:now_()});
        owner.role='customer';
      }
      if(status==='approved'){
        ensureVendorSupportThread_(ss,Object.assign({},owner,{role:'vendor'}),findBy_(ss,'Shops','shop_id',shop.shop_id));
        logActivity_(ss,owner.user_id,'vendor','SHOP_ROLE_AUTO_PROMOTED',{shopId:shop.shop_id});
      }
      if(status==='rejected')logActivity_(ss,owner.user_id,owner.role,'SHOP_APPLICATION_REJECTED',{shopId:shop.shop_id});
    }
    logActivity_(ss,user.user_id,user.role,'SHOP_STATUS',{shopId,status});
    return ok_({message:status==='approved'?'อนุมัติร้านค้าแล้ว บทบาทสมาชิกเปลี่ยนเป็นผู้ขายอัตโนมัติ':'บันทึกสถานะร้านค้าแล้ว'});
  }catch(err){return fail_(err);}
  finally{if(locked)lock.releaseLock();}
}

function updatePlatformSettings(token, values) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const allowed={platform_name:160,currency:8,locale:16,timezone:64,commission_rate:10,shipping_flat:20,store_announcement:500,support_email:160,bank_transfer_instructions:1000};
    Object.keys(allowed).forEach(k=>{if(values&&values[k]!==undefined){let v=clean_(values[k],allowed[k]);if(['commission_rate','shipping_flat'].includes(k)&&(!isFinite(Number(v))||Number(v)<0||Number(v)>100&&k==='commission_rate'))throw new Error('ค่าตั้งค่า '+k+' ไม่ถูกต้อง');if(k==='locale'&&!['th-TH','en-US'].includes(v))throw new Error('รูปแบบภาษา/วันที่ไม่ถูกต้อง');if(k==='timezone'&&!['Asia/Bangkok','Asia/Yangon','Asia/Singapore','UTC'].includes(v))throw new Error('เขตเวลาร้านค้าไม่ถูกต้อง');setSetting_(ss,k,v);}});
    ['allow_vendor_registration','allow_customer_registration'].forEach(k=>{if(values&&values[k]!==undefined)setSetting_(ss,k,values[k]?'true':'false');});
    logActivity_(ss,user.user_id,user.role,'UPDATE_SETTINGS',values||{});
    return ok_({settings:settingsObject_(ss),message:'บันทึกการตั้งค่าแล้ว'});
  }catch(err){return fail_(err);}
}

function changeUserStatus(token,userId,status) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    if(!['active','suspended'].includes(status))throw new Error('สถานะไม่ถูกต้อง');
    const target=findBy_(ss,'Users','user_id',String(userId));if(!target)throw new Error('ไม่พบผู้ใช้งาน');
    if(target.role==='admin')throw new Error('ไม่สามารถระงับบัญชีเจ้าของระบบจากเมนูนี้');
    updateById_(ss,'Users','user_id',target.user_id,{status,updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'USER_STATUS',{targetUserId:userId,status});
    return ok_({message:'อัปเดตสถานะสมาชิกแล้ว'});
  }catch(err){return fail_(err);}
}

function updateShopProfile(token, form) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor']);
    const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);if(!shop)throw new Error('ไม่พบข้อมูลร้านค้า');
    const name=clean_(form&&form.shopName,120),description=clean_(form&&form.description,1000);
    if(!name)throw new Error('กรุณาระบุชื่อร้านค้า');
    updateById_(ss,'Shops','shop_id',shop.shop_id,{shop_name:name,slug:slug_(name)+'-'+shop.shop_id.slice(-5),description,logo_url:clean_(form&&form.logoUrl,1000),cover_url:clean_(form&&form.coverUrl,1000),updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'UPDATE_SHOP_PROFILE',{shopId:shop.shop_id});
    return ok_({message:'บันทึกข้อมูลร้านค้าแล้ว'});
  }catch(err){return fail_(err);}
}

function changePassword(token, currentPassword, newPassword) {
  try {
    const ss=db_(),user=auth_(token);
    const next=String(newPassword||'');
    if(passwordHash_(String(currentPassword||''),user.salt)!==user.password_hash)throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    if(next.length<8)throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
    const salt=randomToken_();
    updateById_(ss,'Users','user_id',user.user_id,{salt,password_hash:passwordHash_(next,salt),updated_at:now_()});
    // Revoke other sessions; keep the session used for this change active.
    const currentHash=tokenHash_(token);
    records_(ss,'Sessions').filter(x=>x.user_id===user.user_id&&x.status==='active'&&x.token_hash!==currentHash).forEach(x=>updateById_(ss,'Sessions','session_id',x.session_id,{status:'revoked'}));
    return ok_({message:'เปลี่ยนรหัสผ่านเรียบร้อย'});
  }catch(err){return fail_(err);}
}

function toggleWishlist(token, productId) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    const customerDb=customerStorageForUser_(ss,user);
    if(customerDb.getId()===ss.getId()){
      const exists=records_(ss,'Wishlists').find(w=>String(w.user_id)===String(user.user_id)&&String(w.product_id)===String(productId));
      if(exists)deleteById_(ss,'Wishlists','wishlist_id',exists.wishlist_id);
      else append_(ss,'Wishlists',{wishlist_id:id_('WIS'),user_id:user.user_id,product_id:String(productId),created_at:now_()});
      return ok_({active:!exists});
    }
    let list=records_(customerDb,'Wishlists').find(w=>String(w.user_id)===String(user.user_id));
    if(!list){list={wishlist_id:'WIS-'+String(user.user_id),user_id:user.user_id,name:'รายการโปรด',created_at:now_(),updated_at:now_()};append_(customerDb,'Wishlists',list);}
    const exists=records_(customerDb,'WishlistItems').find(w=>String(w.user_id)===String(user.user_id)&&String(w.product_id)===String(productId));
    if(exists)deleteById_(customerDb,'WishlistItems','wishlist_item_id',exists.wishlist_item_id);
    else append_(customerDb,'WishlistItems',{wishlist_item_id:id_('WLI'),wishlist_id:list.wishlist_id,user_id:user.user_id,product_id:String(productId),created_at:now_()});
    return ok_({active:!exists});
  }catch(err){return fail_(err);}
}

function addReview(token, form) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['customer']);
    const order=findBy_(ss,'Orders','order_id',String(form.orderId));
    if(!order||order.customer_id!==user.user_id||order.status!=='completed')throw new Error('รีวิวได้หลังคำสั่งซื้อสำเร็จเท่านั้น');
    const productId=String(form.productId), item=records_(ss,'OrderItems').find(i=>i.order_id===order.order_id&&i.product_id===productId);
    if(!item)throw new Error('ไม่พบสินค้าในคำสั่งซื้อนี้');
    if(records_(ss,'Reviews').some(r=>r.order_id===order.order_id&&r.product_id===productId&&r.customer_id===user.user_id))throw new Error('คุณรีวิวสินค้านี้แล้ว');
    const rating=Math.max(1,Math.min(5,Number(form.rating)||5));
    append_(ss,'Reviews',{review_id:id_('REV'),product_id:productId,order_id:order.order_id,customer_id:user.user_id,rating,comment:clean_(form.comment,1000),status:'pending',created_at:now_()});
    return ok_({message:'ส่งรีวิวเรียบร้อย'});
  }catch(err){return fail_(err);}
}

// ------------------------------- Internal helpers -------------------------------

/* ========================= NOVA SHOP ADMIN MODULES v1.2 ========================= */
function ensureOfficialStore_(ss) {
  let admin = records_(ss,'Users').find(u=>u.role==='admin');
  if (!admin) return null;
  let shop = records_(ss,'Shops').find(s=>String(s.is_official)==='true');
  if (!shop) {
    const now=now_();
    shop={shop_id:id_('SHP'),owner_user_id:admin.user_id,shop_name:String(settingsObject_(ss).platform_name||''),slug:'official-store',description:'',logo_url:'',cover_url:'',commission_rate:0,balance:0,status:'approved',is_official:true,created_at:now,updated_at:now};
    append_(ss,'Shops',shop);
  } else if (shop.status!=='approved' || String(shop.is_official)!=='true') {
    updateById_(ss,'Shops','shop_id',shop.shop_id,{status:'approved',is_official:true,updated_at:now_()});
  }
  setSetting_(ss,'official_shop_id',shop.shop_id);
  return findBy_(ss,'Shops','shop_id',shop.shop_id);
}

function getAdminModuleData(token, module) {
  resetRequestRecordCache_();
  try {
    const ss=db_(), user=auth_(token);
    requireRole_(user,['admin']);
    const mod=String(module||'dashboard');

    // Load only the tables used by the currently selected module.
    const cache={};
    const table=name=>{
      if(!Object.prototype.hasOwnProperty.call(cache,name))cache[name]=records_(ss,name);
      return cache[name];
    };
    const users=()=>table('Users');
    const shops=()=>table('Shops');
    const products=()=>table('Products');
    const orders=()=>table('Orders');
    const items=()=>table('OrderItems');
    const payments=()=>table('Payments');
    const officialShop=()=>shops().find(s=>String(s.is_official)==='true')||null;
    const mapOrders=arr=>publicOrders_(arr,ss,items(),shops(),payments());
    const mapProducts=arr=>arr.slice().sort(descDate_).map(p=>Object.assign(
      publicProductBasic_(p),
      {shopName:(shops().find(s=>s.shop_id===p.shop_id)||{}).shop_name||''}
    ));
    const data={module:mod};

    switch(mod){
      case 'dashboard': {
        const orderRows=orders(), productRows=products(), shopRows=shops();
        const stats=adminStats_(ss);
        const paid=orderRows.filter(o=>o.payment_status==='paid'&&o.status!=='cancelled')
          .reduce((sum,o)=>sum+(Number(o.total_amount)||0),0);
        data.stats=Object.assign({},stats,{
          paidSales:paid,
          returns:table('ReturnRequests').filter(r=>['requested','approved','received'].includes(r.status)).length,
          pendingPayouts:table('Payouts').filter(p=>p.status==='pending').length,
          lowStock:productRows.filter(p=>Number(p.stock)<=5&&p.status==='active').length
        });
        data.recentOrders=mapOrders(orderRows.slice().sort(descDate_).slice(0,12));
        data.pendingShops=shopRows.filter(s=>s.status==='pending').map(adminShop_);
        data.lowStock=mapProducts(productRows.filter(p=>Number(p.stock)<=5&&p.status==='active').slice(0,15));
        data.recentActivity=table('ActivityLogs').slice().sort(descDate_).slice(0,12);
        break;
      }
      case 'products':
        data.products=mapProducts(products());
        data.shops=shops().map(adminShop_);
        data.categories=table('Categories');
        break;
      case 'categories':
        data.categories=table('Categories').slice().sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));
        data.productCounts=products().reduce((out,p)=>(out[p.category_id]=(out[p.category_id]||0)+1,out),{});
        break;
      case 'inventory': {
        const productRows=products(), shopRows=shops(), byProduct={};
        data.products=mapProducts(productRows);
        productRows.forEach(p=>{byProduct[String(p.product_id)]=p;});
        data.logs=table('InventoryLogs').slice().sort(descDate_).slice(0,250).map(log=>{
          const p=byProduct[String(log.product_id)]||{}, product=publicProductBasic_(p);
          return Object.assign({},log,{
            productName:p.name||'สินค้า',sku:p.sku||'',
            shopName:(shopRows.find(sh=>sh.shop_id===log.shop_id)||{}).shop_name||'',
            imageUrl:product.imageUrl||'',imageGallery:product.imageGallery||[]
          });
        });
        break;
      }
      case 'orders':
        data.orders=mapOrders(orders().slice().sort(descDate_));
        break;
      case 'payments': {
        const orderRows=orders(), shopRows=shops();
        data.payments=payments().slice().sort(descDate_).map(p=>{
          const o=orderRows.find(x=>x.order_id===p.order_id)||{};
          return {
            payment_id:p.payment_id,order_id:p.order_id,orderId:p.order_id,
            method:p.method,amount:Number(p.amount)||0,status:p.status,
            hasProof:!!p.proof_url,created_at:p.created_at,updated_at:p.updated_at,
            customerName:o.shipping_name||'',customerPhone:o.shipping_phone||'',
            shopName:(shopRows.find(s=>s.shop_id===o.shop_id)||{}).shop_name||'',
            orderStatus:o.status||''
          };
        });
        break;
      }
      case 'shipping':
        data.orders=mapOrders(orders().filter(o=>!['completed','cancelled'].includes(o.status)));
        break;
      case 'customers':
        data.users=users().filter(u=>u.role==='customer').sort(descDate_).map(publicUser_);
        data.orderCounts=orders().reduce((out,x)=>(out[x.customer_id]=(out[x.customer_id]||0)+1,out),{});
        break;
      case 'sellers': {
        const shopRows=shops(), productRows=products();
        data.shops=shopRows.filter(s=>String(s.is_official)!=='true').sort(descDate_).map(adminShop_);
        data.users=users().filter(u=>u.role==='vendor').map(publicUser_);
        data.productCounts=productRows.reduce((out,p)=>(out[p.shop_id]=(out[p.shop_id]||0)+1,out),{});
        break;
      }
      case 'chats':
      case 'official-chats':
        data.scope=mod==='official-chats'?'official':'all';
        data.threads=[];data.selectedMessages=[];data.shops=shops().map(adminShop_);
        break;
      case 'official-store': {
        const official=officialShop(), productRows=products(), orderRows=orders();
        const officialProducts=official?productRows.filter(p=>p.shop_id===official.shop_id):[];
        const officialOrders=official?orderRows.filter(o=>o.shop_id===official.shop_id):[];
        const nonCancelled=officialOrders.filter(o=>o.status!=='cancelled');
        const paidOrders=nonCancelled.filter(o=>o.payment_status==='paid');
        data.shop=official?adminShop_(official):null;
        data.products=mapProducts(officialProducts);
        data.orders=mapOrders(officialOrders);
        data.stats={
          products:officialProducts.length,
          activeProducts:officialProducts.filter(p=>p.status==='active').length,
          orders:officialOrders.length,
          sales:nonCancelled.reduce((sum,o)=>sum+(Number(o.total_amount)||0),0),
          paidSales:paidOrders.reduce((sum,o)=>sum+(Number(o.total_amount)||0),0),
          customers:new Set(officialOrders.map(o=>o.customer_id).filter(Boolean)).size
        };
        break;
      }
      case 'official-products': {
        const official=officialShop();
        data.products=official?mapProducts(products().filter(p=>p.shop_id===official.shop_id)):[];
        data.shop=official?adminShop_(official):null;
        data.categories=table('Categories');
        break;
      }
      case 'official-orders': {
        const official=officialShop();
        data.orders=official?mapOrders(orders().filter(o=>o.shop_id===official.shop_id)):[];
        break;
      }
      case 'flash-deals':
        data.deals=table('FlashDeals').slice().sort(descDate_);
        data.products=mapProducts(products().filter(p=>p.status!=='deleted'));
        break;
      case 'returns': {
        const orderRows=orders(), shopRows=shops();
        data.returns=table('ReturnRequests').slice().sort(descDate_).map(r=>{
          const o=orderRows.find(x=>x.order_id===r.order_id)||{};
          return Object.assign({},r,{
            orderId:r.order_id,customerName:o.shipping_name||'',
            shopName:(shopRows.find(s=>s.shop_id===r.shop_id)||{}).shop_name||''
          });
        });
        break;
      }
      case 'payouts':
        data.payouts=table('Payouts').slice().sort(descDate_).map(p=>Object.assign(
          {},p,{shopName:(shops().find(s=>s.shop_id===p.shop_id)||{}).shop_name||''}
        ));
        break;
      case 'promotions':
        data.promotions=table('Promotions').slice().sort(descDate_);
        break;
      case 'coupons':
        data.coupons=table('Coupons').slice().sort(descDate_);
        break;
      case 'reviews':
        data.reviews=table('Reviews').slice().sort(descDate_).map(r=>{
          const p=products().find(x=>x.product_id===r.product_id)||{};
          const u=users().find(x=>x.user_id===r.customer_id)||{};
          return Object.assign({},r,{productName:p.name||'',customerName:u.name||''});
        });
        break;
      case 'banners': {
        const shopRows=shops();
        const shopNames=Object.create(null);
        shopRows.forEach(row=>{shopNames[String(row.shop_id)]=String(row.shop_name||'');});
        data.banners=table('Banners').slice().sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));
        data.shops=shopRows.slice().sort((a,b)=>String(a.shop_name||'').localeCompare(String(b.shop_name||''))).map(adminShop_);
        data.shopBanners=table('ShopBanners').map(row=>Object.assign(shopBannerPublic_(row),{
          shopName:shopNames[String(row.shop_id)]||'ไม่พบร้านค้า'
        })).sort((a,b)=>String(a.shopName).localeCompare(String(b.shopName))||String(a.position).localeCompare(String(b.position))||Number(a.sortOrder)-Number(b.sortOrder));
        data.shopAppearances=table('ShopAppearanceSettings').map(row=>({
          shopId:String(row.shop_id||''),
          freeShippingBadge:row.free_shipping_badge===undefined||String(row.free_shipping_badge)!=='false',
          bestSellerBadge:String(row.best_seller_badge)==='true',
          newArrivalBadge:String(row.new_arrival_badge)==='true',
          frameImageUrl:String(row.frame_image_url||'')
        }));
        const userNames=Object.create(null);
        users().forEach(row=>{userNames[String(row.user_id)]=String(row.name||row.username||row.email||'');});
        data.bannerRequests=table('BannerRequests').map(row=>Object.assign(bannerRequestPublic_(row),{
          shopName:shopNames[String(row.shop_id)]||'ไม่พบร้านค้า',
          submitterName:userNames[String(row.submitted_by)]||'ร้านค้า'
        })).sort((a,b)=>(a.status==='pending'?-1:1)-(b.status==='pending'?-1:1)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
        break;
      }
      case 'announcements':
        data.announcements=table('Announcements').slice().sort(
          (a,b)=>Number(a.sort_order)-Number(b.sort_order)||descDate_(a,b)
        );
        break;
      case 'general-settings':
        data.settings=settingsObject_(ss);
        break;
      case 'reports':
        data.reports=buildReports_(ss);
        break;
      case 'store-settings': {
        const official=officialShop();
        data.settings=settingsObject_(ss);
        data.shop=official?adminShop_(official):null;
        data.shops=shops().filter(s=>String(s.is_official)!=='true').map(adminShop_);
        data.connectionSettings=connectionSettingsObject_(ss);
        break;
      }
      case 'roles':
        data.users=users().slice().sort(descDate_).map(x=>Object.assign(
          publicUser_(x),{createdAt:x.created_at||'',updatedAt:x.updated_at||''}
        ));
        break;
      case 'activity':
        data.logs=table('ActivityLogs').slice().sort(descDate_).slice(0,500).map(x=>Object.assign(
          {},x,{userName:(users().find(u=>u.user_id===x.user_id)||{}).name||'บัญชีที่ไม่พบ'}
        ));
        break;
      case 'subscribers':
        data.subscribers=table('Subscribers').slice().sort(descDate_);
        break;
      case 'demo-data': {
        const productRows=products(), shopRows=shops();
        data.products=productRows.filter(p=>String(p.is_demo)==='true').map(p=>Object.assign(
          publicProductBasic_(p),{shopName:(shopRows.find(s=>s.shop_id===p.shop_id)||{}).shop_name||''}
        ));
        data.counts={products:data.products.length,shops:shopRows.filter(s=>String(s.is_demo)==='true').length};
        break;
      }
      case 'backups':
        data.backups=table('Backups').slice().sort(descDate_);
        break;
      default:
        throw new Error('ไม่พบโมดูลผู้ดูแลระบบ');
    }
    return ok_({data});
  } catch(err) {
    return fail_(err);
  }
}

function buildReports_(ss) {
  const orders=records_(ss,'Orders'), items=records_(ss,'OrderItems'), products=records_(ss,'Products'), shops=records_(ss,'Shops');
  const monthly={}; orders.filter(o=>o.status!=='cancelled').forEach(o=>{const k=String(o.created_at||'').slice(0,7)||'ไม่ระบุ';monthly[k]=(monthly[k]||0)+(Number(o.total_amount)||0);});
  const byShop={}; orders.filter(o=>o.status!=='cancelled').forEach(o=>{byShop[o.shop_id]=(byShop[o.shop_id]||0)+(Number(o.total_amount)||0);});
  const byCategory={}; items.forEach(i=>{const p=products.find(x=>x.product_id===i.product_id);const k=p?p.category_name:'ไม่ระบุ';byCategory[k]=(byCategory[k]||0)+(Number(i.line_total)||0);});
  return {monthly:Object.keys(monthly).sort().map(k=>({month:k,sales:monthly[k]})),shops:Object.keys(byShop).map(k=>({shop:(shops.find(s=>s.shop_id===k)||{}).shop_name||'ไม่ทราบร้าน',sales:byShop[k]})).sort((a,b)=>b.sales-a.sales),categories:Object.keys(byCategory).map(k=>({category:k,sales:byCategory[k]})).sort((a,b)=>b.sales-a.sales),totals:{orders:orders.length,sales:orders.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+Number(o.total_amount||0),0),paid:orders.filter(o=>o.payment_status==='paid').reduce((s,o)=>s+Number(o.total_amount||0),0),commission:orders.reduce((s,o)=>s+Number(o.commission_amount||0),0),items:items.reduce((s,i)=>s+Number(i.quantity||0),0)}};
}

function saveCategory(token, form) {
  try {const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const id=String(form.categoryId||'');const name=clean_(form.name,100);if(!name)throw new Error('กรุณาระบุชื่อหมวดหมู่');const duplicate=records_(ss,'Categories').find(c=>c.name.toLowerCase()===name.toLowerCase()&&c.category_id!==id);if(duplicate)throw new Error('มีหมวดหมู่นี้แล้ว');const now=now_();if(id){updateById_(ss,'Categories','category_id',id,{name,slug:slug_(name),parent_id:clean_(form.parentId,100),sort_order:Number(form.sortOrder)||0,status:form.status==='inactive'?'inactive':'active'});}else append_(ss,'Categories',{category_id:id_('CAT'),name,slug:slug_(name),parent_id:clean_(form.parentId,100),sort_order:Number(form.sortOrder)||records_(ss,'Categories').length+1,status:'active',created_at:now});logActivity_(ss,u.user_id,u.role,id?'UPDATE_CATEGORY':'CREATE_CATEGORY',{name});return ok_({message:'บันทึกหมวดหมู่แล้ว'});}catch(e){return fail_(e);}
}
function setCategoryStatus(token, categoryId, status) {
  try {const ss=db_(),u=auth_(token);requireRole_(u,['admin']);if(!['active','inactive'].includes(status))throw new Error('สถานะไม่ถูกต้อง');updateById_(ss,'Categories','category_id',String(categoryId),{status});logActivity_(ss,u.user_id,u.role,'CATEGORY_STATUS',{categoryId,status});return ok_({});}catch(e){return fail_(e);}
}
function adjustInventory(token, productId, changeQty, reason) {
  const lock=LockService.getScriptLock();try{lock.waitLock(15000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const p=findBy_(ss,'Products','product_id',String(productId));if(!p)throw new Error('ไม่พบสินค้า');const delta=Number(changeQty);if(!Number.isInteger(delta)||delta===0)throw new Error('จำนวนปรับสต็อกต้องเป็นจำนวนเต็มและไม่ใช่ศูนย์');const next=Number(p.stock)+delta;if(next<0)throw new Error('สต็อกไม่สามารถติดลบได้');updateById_(ss,'Products','product_id',p.product_id,{stock:next,updated_at:now_()});append_(ss,'InventoryLogs',{log_id:id_('INV'),product_id:p.product_id,shop_id:p.shop_id,change_qty:delta,stock_after:next,reason:clean_(reason,200)||'ADMIN_ADJUSTMENT',reference_id:'',created_by:u.user_id,created_at:now_()});logActivity_(ss,u.user_id,u.role,'ADJUST_INVENTORY',{productId,changeQty:delta,stockAfter:next});return ok_({stock:next});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}
}
function setProductAdminStatus(token, productId, status, featured) {
  try {const ss=db_(),u=auth_(token);requireRole_(u,['admin']);if(!['active','draft','suspended','deleted'].includes(status))throw new Error('สถานะสินค้าไม่ถูกต้อง');const p=findBy_(ss,'Products','product_id',String(productId));if(!p)throw new Error('ไม่พบสินค้า');const patch={status,updated_at:now_()};if(featured!==undefined)patch.featured=featured===true||String(featured)==='true';updateById_(ss,'Products','product_id',p.product_id,patch);logActivity_(ss,u.user_id,u.role,'PRODUCT_ADMIN_UPDATE',{productId,status,featured});return ok_({});}catch(e){return fail_(e);}
}
function updateOfficialStore(token, form) {
  try {const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const shop=ensureOfficialStore_(ss);const name=clean_(form.shopName,120);if(!name)throw new Error('กรุณาระบุชื่อร้านค้าทางการ');updateById_(ss,'Shops','shop_id',shop.shop_id,{shop_name:name,description:clean_(form.description,1200),logo_url:clean_(form.logoUrl,1000),cover_url:clean_(form.coverUrl,1000),status:'approved',is_official:true,updated_at:now_()});logActivity_(ss,u.user_id,u.role,'UPDATE_OFFICIAL_STORE',{shopId:shop.shop_id});return ok_({});}catch(e){return fail_(e);}
}
function adminUpdateShopStatus(token, shopId, status) {return approveShop(token,shopId,status);}

function saveFlashDeal(token, form) {
  try {const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const product=findBy_(ss,'Products','product_id',String(form.productId));if(!product)throw new Error('ไม่พบสินค้า');const type=String(form.discountType||'percent'),value=Number(form.discountValue),start=String(form.startAt||''),end=String(form.endAt||'');if(product.status!=='active')throw new Error('แฟลชดีลใช้ได้กับสินค้าที่เปิดขายเท่านั้น');if(!['percent','fixed'].includes(type)||!isFinite(value)||value<=0)throw new Error('ข้อมูลส่วนลดไม่ถูกต้อง');if(type==='percent'&&value>=100)throw new Error('ส่วนลดเปอร์เซ็นต์ต้องต่ำกว่า 100');if(start&&end&&new Date(start)>=new Date(end))throw new Error('วันสิ้นสุดต้องอยู่หลังวันเริ่มต้น');const now=now_(),id=String(form.dealId||'');const active=activeFlashDeal_(ss,product.product_id);if(active&&active.deal_id!==id)throw new Error('สินค้านี้มีแฟลชดีลที่เปิดใช้งานอยู่แล้ว');const obj={product_id:product.product_id,discount_type:type,discount_value:value,start_at:start?new Date(start).toISOString():now,end_at:end?new Date(end).toISOString():'',quota:Math.max(0,Number(form.quota)||0),status:form.status==='inactive'?'inactive':'active',updated_at:now};if(id)updateById_(ss,'FlashDeals','deal_id',id,obj);else append_(ss,'FlashDeals',Object.assign({deal_id:id_('DEAL'),sold:0,created_at:now},obj));logActivity_(ss,u.user_id,u.role,'SAVE_FLASH_DEAL',{productId:product.product_id});return ok_({});}catch(e){return fail_(e);}
}
function deleteFlashDeal(token, dealId) {try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);deleteById_(ss,'FlashDeals','deal_id',String(dealId));logActivity_(ss,u.user_id,u.role,'DELETE_FLASH_DEAL',{dealId});return ok_({});}catch(e){return fail_(e);}}
function activeFlashDeal_(ss, productId, allDeals) {const now=Date.now(),deals=allDeals||records_(ss,'FlashDeals');return deals.find(d=>d.product_id===productId&&d.status==='active'&&(!d.start_at||new Date(d.start_at).getTime()<=now)&&(!d.end_at||new Date(d.end_at).getTime()>=now)&&(!Number(d.quota)||Number(d.sold||0)<Number(d.quota)))||null;}
function effectiveProductPrice_(ss,p,allDeals) {const deal=activeFlashDeal_(ss,p.product_id,allDeals);if(!deal)return Number(p.price)||0;const value=Number(deal.discount_value)||0;return Math.max(0,Math.round((deal.discount_type==='percent'?Number(p.price)*(1-value/100):Number(p.price)-value)*100)/100);}

function savePromotion(token, form) {try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const name=clean_(form.name,120);if(!name)throw new Error('กรุณาระบุชื่อโปรโมชั่น');const obj={name,description:clean_(form.description,1000),discount_type:String(form.discountType||'none'),discount_value:Number(form.discountValue)||0,start_at:form.startAt?new Date(form.startAt).toISOString():'',end_at:form.endAt?new Date(form.endAt).toISOString():'',status:form.status==='inactive'?'inactive':'active',updated_at:now_()};const id=String(form.promotionId||'');if(id)updateById_(ss,'Promotions','promotion_id',id,obj);else append_(ss,'Promotions',Object.assign({promotion_id:id_('PROMO'),created_at:now_()},obj));logActivity_(ss,u.user_id,u.role,'SAVE_PROMOTION',{name});return ok_({});}catch(e){return fail_(e);}}
function deletePromotion(token,id){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);deleteById_(ss,'Promotions','promotion_id',String(id));return ok_({});}catch(e){return fail_(e);}}
function saveCoupon(token, form){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const code=clean_(form.code,40).toUpperCase().replace(/\s/g,'');const type=String(form.discountType||'percent'),value=Number(form.discountValue),minimum=Number(form.minOrder)||0,limit=Number(form.usageLimit)||0;const start=form.startAt?new Date(form.startAt):null,end=form.endAt?new Date(form.endAt):null;if(!/^[A-Z0-9_-]{3,40}$/.test(code))throw new Error('รหัสคูปองต้องมี 3–40 ตัว ใช้ A-Z, 0-9, _ หรือ -');if(!['percent','fixed'].includes(type)||!isFinite(value)||value<=0||(type==='percent'&&value>100)||!isFinite(minimum)||minimum<0||!Number.isInteger(limit)||limit<0)throw new Error('ส่วนลด ยอดขั้นต่ำ หรือจำนวนจำกัดไม่ถูกต้อง');if((start&&!isFinite(start.getTime()))||(end&&!isFinite(end.getTime()))||(start&&end&&start>=end))throw new Error('ช่วงเวลาคูปองไม่ถูกต้อง');const old=records_(ss,'Coupons').find(c=>c.code===code&&c.coupon_id!==String(form.couponId||''));if(old)throw new Error('รหัสคูปองนี้มีอยู่แล้ว');const obj={code,discount_type:type,discount_value:value,min_order:minimum,start_at:start?start.toISOString():'',end_at:end?end.toISOString():'',usage_limit:limit,status:form.status==='inactive'?'inactive':'active',updated_at:now_()};const id=String(form.couponId||'');if(id)updateById_(ss,'Coupons','coupon_id',id,obj);else append_(ss,'Coupons',Object.assign({coupon_id:id_('CPN'),used_count:0,created_at:now_()},obj));logActivity_(ss,u.user_id,u.role,'SAVE_COUPON',{code});return ok_({});}catch(e){return fail_(e);}}
function deleteCoupon(token,id){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);deleteById_(ss,'Coupons','coupon_id',String(id));return ok_({});}catch(e){return fail_(e);}}
function setReviewStatus(token, reviewId, status){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);if(!['approved','hidden','rejected'].includes(status))throw new Error('สถานะรีวิวไม่ถูกต้อง');updateById_(ss,'Reviews','review_id',String(reviewId),{status});logActivity_(ss,u.user_id,u.role,'REVIEW_STATUS',{reviewId,status});return ok_({});}catch(e){return fail_(e);}}
function cleanAnnouncementMessage_(value) {
  const raw=String(value==null?'':value).replace(/\r\n?/g,'\n').replace(/[<>\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g,' ').trim().slice(0,2000);
  return /^\s*[=+\-@]/.test(raw)?"'"+raw:raw;
}
function saveAnnouncement(token, form) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const title=clean_(form.title,120),message=cleanAnnouncementMessage_(form.message),type=String(form.type||'info'),status=String(form.status||'draft');
    const audience=String(form.audience||'customer');
    const displayMode=String(form.displayMode||(audience==='vendor'?'inline':'top_bar'));
    const pageTarget=String(form.pageTarget||'all');
    const imageUrl=clean_(form.imageUrl,1500),targetUrl=clean_(form.targetUrl,1500);
    const start=form.startAt?new Date(form.startAt):null,end=form.endAt?new Date(form.endAt):null;
    if(!title)throw new Error('กรุณาระบุหัวข้อประกาศ');
    if(!message)throw new Error('กรุณาระบุข้อความประกาศ');
    if(!['info','success','warning','urgent'].includes(type))throw new Error('ประเภทประกาศไม่ถูกต้อง');
    if(!['customer','vendor'].includes(audience))throw new Error('กลุ่มเป้าหมายไม่ถูกต้อง');
    const allowedModes=audience==='vendor'?['inline','marquee']:['top_bar','popup'];
    const allowedPages=audience==='vendor'?['all','overview','products','orders','chats','payouts','shop','account']:['all','home','account','orders'];
    if(!allowedModes.includes(displayMode))throw new Error('รูปแบบประกาศไม่สามารถใช้กับกลุ่มเป้าหมายนี้ได้');
    if(!allowedPages.includes(pageTarget))throw new Error('ตำแหน่งหน้าที่แสดงไม่ถูกต้องสำหรับกลุ่มเป้าหมายนี้');
    if(imageUrl&&!/^https:\/\//i.test(imageUrl))throw new Error('URL รูปภาพต้องเป็น HTTPS และมาจาก Google Drive');
    if(targetUrl&&!/^https?:\/\//i.test(targetUrl))throw new Error('ลิงก์ปลายทางต้องขึ้นต้นด้วย http:// หรือ https://');
    if(!['active','inactive','draft'].includes(status))throw new Error('สถานะประกาศไม่ถูกต้อง');
    if((start&&!isFinite(start.getTime()))||(end&&!isFinite(end.getTime()))||(start&&end&&start>=end))throw new Error('ช่วงเวลาแสดงประกาศไม่ถูกต้อง');
    const now=now_(),id=String(form.announcementId||'');
    const item={title,message,type,display_mode:displayMode,image_url:imageUrl,target_url:targetUrl,audience,page_target:pageTarget,sort_order:Math.max(0,Number(form.sortOrder)||0),start_at:start?start.toISOString():'',end_at:end?end.toISOString():'',status,updated_at:now};
    if(id){if(!findBy_(ss,'Announcements','announcement_id',id))throw new Error('ไม่พบประกาศที่ต้องการแก้ไข');updateById_(ss,'Announcements','announcement_id',id,item);}
    else append_(ss,'Announcements',Object.assign({announcement_id:id_('ANN'),created_at:now},item));
    logActivity_(ss,user.user_id,user.role,id?'UPDATE_ANNOUNCEMENT':'CREATE_ANNOUNCEMENT',{title,type,status});
    return ok_({message:'บันทึกประกาศแล้ว'});
  }catch(err){return fail_(err);}
}
function setAnnouncementStatus(token, announcementId, status) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    if(!['active','inactive','draft'].includes(String(status)))throw new Error('สถานะประกาศไม่ถูกต้อง');
    const id=String(announcementId||'');if(!findBy_(ss,'Announcements','announcement_id',id))throw new Error('ไม่พบประกาศ');
    updateById_(ss,'Announcements','announcement_id',id,{status:String(status),updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'ANNOUNCEMENT_STATUS',{announcementId:id,status});
    return ok_({});
  }catch(err){return fail_(err);}
}
function deleteAnnouncement(token, announcementId) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const id=String(announcementId||'');if(!findBy_(ss,'Announcements','announcement_id',id))throw new Error('ไม่พบประกาศ');
    deleteById_(ss,'Announcements','announcement_id',id);
    logActivity_(ss,user.user_id,user.role,'DELETE_ANNOUNCEMENT',{announcementId:id});
    return ok_({});
  }catch(err){return fail_(err);}
}
function saveBanner(token,form){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const title=clean_(form.title,120);if(!title)throw new Error('กรุณาระบุชื่อแบนเนอร์');const imageUrl=clean_(form.imageUrl,1500),targetUrl=clean_(form.targetUrl,1500);if(imageUrl&&!/^https:\/\//i.test(imageUrl))throw new Error('URL รูปภาพต้องเริ่มด้วย https://');if(targetUrl&&!/^https?:\/\//i.test(targetUrl))throw new Error('ลิงก์ปลายทางต้องเป็น http:// หรือ https://');const obj={title,subtitle:clean_(form.subtitle,300),image_url:imageUrl,target_url:targetUrl,position:clean_(form.position,30)||'home',sort_order:Number(form.sortOrder)||0,start_at:form.startAt?new Date(form.startAt).toISOString():'',end_at:form.endAt?new Date(form.endAt).toISOString():'',status:form.status==='inactive'?'inactive':'active',updated_at:now_()};const id=String(form.bannerId||'');if(id)updateById_(ss,'Banners','banner_id',id,obj);else append_(ss,'Banners',Object.assign({banner_id:id_('BAN'),created_at:now_()},obj));logActivity_(ss,u.user_id,u.role,'SAVE_BANNER',{title});return ok_({});}catch(e){return fail_(e);}}
function deleteBanner(token,id){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);deleteById_(ss,'Banners','banner_id',String(id));return ok_({});}catch(e){return fail_(e);}}

function shopBannerPublic_(row){
  return {
    bannerId:String(row.banner_id||''),shopId:String(row.shop_id||''),title:String(row.title||''),
    subtitle:String(row.subtitle||''),imageUrl:String(row.image_url||''),
    targetType:String(row.target_type||'url'),targetValue:String(row.target_value||''),
    targetUrl:String(row.target_url||''),position:String(row.position||'main-carousel'),
    sortOrder:Number(row.sort_order)||0,startAt:String(row.start_at||''),endAt:String(row.end_at||''),
    isAlways:String(row.is_always)==='true',status:String(row.status||'inactive'),
    createdAt:String(row.created_at||''),updatedAt:String(row.updated_at||'')
  };
}

function bannerRequestPublic_(row){
  return {
    requestId:String(row.request_id||''),shopId:String(row.shop_id||''),
    submittedBy:String(row.submitted_by||''),title:String(row.title||''),
    subtitle:String(row.subtitle||''),imageUrl:String(row.image_url||''),
    targetType:String(row.target_type||'url'),targetValue:String(row.target_value||''),
    targetUrl:String(row.target_url||''),position:String(row.position||'main-carousel'),
    startAt:String(row.start_at||''),endAt:String(row.end_at||''),
    isAlways:String(row.is_always)==='true',requestNote:String(row.request_note||''),
    status:String(row.status||'pending'),adminNote:String(row.admin_note||''),
    bannerId:String(row.banner_id||''),reviewedBy:String(row.reviewed_by||''),
    reviewedAt:String(row.reviewed_at||''),createdAt:String(row.created_at||''),
    updatedAt:String(row.updated_at||'')
  };
}

/** A vendor can submit a request for its own approved shop, but cannot publish it. */
function submitShopBannerRequest(token,form){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor']);
    const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
    if(!shop||String(shop.status)!=='approved')throw new Error('ร้านค้าต้องได้รับอนุมัติก่อนส่งคำขอขึ้นป้าย');
    form=form||{};
    const title=clean_(form.title,120),imageUrl=clean_(form.imageUrl,1500);
    if(!title)throw new Error('กรุณาระบุชื่อแคมเปญหรือหัวข้อป้าย');
    if(!/^https:\/\//i.test(imageUrl))throw new Error('กรุณาอัปโหลดรูปภาพป้ายก่อนส่งคำขอ');
    const positions=['main-carousel','side-top','side-bottom','middle-strip','quick-link'];
    const position=String(form.position||'main-carousel');
    if(!positions.includes(position))throw new Error('ตำแหน่งแสดงผลไม่ถูกต้อง');
    const targetType=String(form.targetType||'url');
    if(!['product','category','coupon','url'].includes(targetType))throw new Error('ประเภทลิงก์ปลายทางไม่ถูกต้อง');
    const targetValue=clean_(form.targetValue,1500);
    if(!targetValue)throw new Error('กรุณาระบุลิงก์หรือรหัสปลายทาง');
    if(targetType==='url'&&!/^https?:\/\//i.test(targetValue))throw new Error('ลิงก์ภายนอกต้องเริ่มด้วย http:// หรือ https://');
    const isAlways=form.isAlways===true||String(form.isAlways)==='true'||String(form.isAlways)==='on';
    const parseDate=(value,label)=>{
      if(!value)return '';
      const date=new Date(value);
      if(!Number.isFinite(date.getTime()))throw new Error(label+'ไม่ถูกต้อง');
      return date.toISOString();
    };
    const startAt=isAlways?'':parseDate(form.startAt,'วันที่เริ่มต้น');
    const endAt=isAlways?'':parseDate(form.endAt,'วันที่สิ้นสุด');
    if(startAt&&endAt&&new Date(endAt).getTime()<=new Date(startAt).getTime())throw new Error('วันที่สิ้นสุดต้องอยู่หลังวันที่เริ่มต้น');
    const requestId=id_('BREQ'),now=now_();
    append_(ss,'BannerRequests',{
      request_id:requestId,shop_id:shop.shop_id,submitted_by:user.user_id,
      title,subtitle:clean_(form.subtitle,300),image_url:imageUrl,
      target_type:targetType,target_value:targetValue,target_url:targetType==='url'?targetValue:'',
      position,start_at:startAt,end_at:endAt,is_always:isAlways?'true':'false',
      request_note:clean_(form.requestNote,1000),status:'pending',admin_note:'',
      banner_id:'',reviewed_by:'',reviewed_at:'',created_at:now,updated_at:now
    });
    logActivity_(ss,user.user_id,user.role,'SUBMIT_BANNER_REQUEST',{shopId:shop.shop_id,requestId,title});
    return ok_({requestId});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}

/** Owner review: approving a request creates the actual published ShopBanners row. */
function reviewShopBannerRequest(token,requestId,decision,adminNote){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const id=String(requestId||''),request=findBy_(ss,'BannerRequests','request_id',id);
    if(!request)throw new Error('ไม่พบคำขอขึ้นป้าย');
    if(String(request.status||'pending')!=='pending')throw new Error('คำขอนี้ได้รับการพิจารณาแล้ว');
    const next=String(decision||'').toLowerCase();
    if(!['approved','rejected'].includes(next))throw new Error('สถานะการพิจารณาไม่ถูกต้อง');
    const note=clean_(adminNote,1000);
    if(next==='rejected'&&!note)throw new Error('กรุณาระบุเหตุผลที่ปฏิเสธคำขอ');
    const now=now_();
    let bannerId='';
    if(next==='approved'){
      const shop=findBy_(ss,'Shops','shop_id',String(request.shop_id||''));
      if(!shop)throw new Error('ไม่พบร้านค้าของคำขอนี้');
      if(String(shop.status)!=='approved')throw new Error('ร้านค้านี้ไม่ได้อยู่ในสถานะอนุมัติ จึงยังเผยแพร่แบนเนอร์ไม่ได้');
      if(!/^https:\/\//i.test(String(request.image_url||'')))throw new Error('รูปภาพคำขอนี้ไม่ถูกต้อง กรุณาให้ร้านค้าส่งคำขอใหม่');
      const sortOrder=records_(ss,'ShopBanners')
        .filter(row=>String(row.shop_id)===String(request.shop_id)&&String(row.position)===String(request.position))
        .reduce((max,row)=>Math.max(max,Number(row.sort_order)||0),0)+1;
      bannerId=id_('SBAN');
      append_(ss,'ShopBanners',{
        banner_id:bannerId,shop_id:request.shop_id,title:request.title,
        subtitle:request.subtitle||'',image_url:request.image_url,
        target_type:request.target_type||'url',target_value:request.target_value||'',
        target_url:request.target_url||'',position:request.position||'main-carousel',
        sort_order:sortOrder,start_at:request.start_at||'',end_at:request.end_at||'',
        is_always:String(request.is_always)==='true'?'true':'false',
        status:'active',created_at:now,updated_at:now
      });
    }
    updateById_(ss,'BannerRequests','request_id',id,{
      status:next,admin_note:note,banner_id:bannerId,
      reviewed_by:user.user_id,reviewed_at:now,updated_at:now
    });
    logActivity_(ss,user.user_id,user.role,next==='approved'?'APPROVE_BANNER_REQUEST':'REJECT_BANNER_REQUEST',{
      requestId:id,shopId:request.shop_id,bannerId,adminNote:note
    });
    return ok_({status:next,bannerId});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}

/** Shop banners and appearance settings are owner-managed. Vendor tokens are rejected. */
function saveShopBanner(token,form){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    form=form||{};
    const shopId=String(form.shopId||'').trim(),shop=findBy_(ss,'Shops','shop_id',shopId);
    if(!shop)throw new Error('กรุณาเลือกร้านค้าที่ต้องการลงแบนเนอร์');
    const title=clean_(form.title,120),imageUrl=clean_(form.imageUrl,1500);
    if(!title)throw new Error('กรุณาระบุชื่อแคมเปญหรือหัวข้อแบนเนอร์');
    if(!/^https:\/\//i.test(imageUrl))throw new Error('กรุณาอัปโหลดรูปภาพหรือระบุ URL รูปภาพ HTTPS');
    const positions=['main-carousel','side-top','side-bottom','middle-strip','quick-link'];
    const position=String(form.position||'main-carousel');
    if(!positions.includes(position))throw new Error('ตำแหน่งแสดงผลไม่ถูกต้อง');
    const targetType=String(form.targetType||'url');
    if(!['product','category','coupon','url'].includes(targetType))throw new Error('ประเภทลิงก์ปลายทางไม่ถูกต้อง');
    const targetValue=clean_(form.targetValue,1500);
    if(!targetValue)throw new Error('กรุณาระบุลิงก์หรือรหัสปลายทาง');
    if(targetType==='url'&&!/^https?:\/\//i.test(targetValue))throw new Error('ลิงก์ภายนอกต้องเริ่มด้วย http:// หรือ https://');
    const isAlways=form.isAlways===true||String(form.isAlways)==='true'||String(form.isAlways)==='on';
    const parseDate=(value,label)=>{if(!value)return '';const date=new Date(value);if(!Number.isFinite(date.getTime()))throw new Error(label+'ไม่ถูกต้อง');return date.toISOString();};
    const startAt=isAlways?'':parseDate(form.startAt,'วันที่เริ่มต้น');
    const endAt=isAlways?'':parseDate(form.endAt,'วันที่สิ้นสุด');
    if(startAt&&endAt&&new Date(endAt).getTime()<=new Date(startAt).getTime())throw new Error('วันที่สิ้นสุดต้องอยู่หลังวันที่เริ่มต้น');
    const id=String(form.bannerId||'');
    let sortOrder=Number(form.sortOrder);
    if(!Number.isFinite(sortOrder)||String(form.sortOrder||'').trim()===''){
      sortOrder=records_(ss,'ShopBanners').filter(x=>String(x.shop_id)===shopId&&String(x.position)===position).reduce((max,x)=>Math.max(max,Number(x.sort_order)||0),0)+1;
    }
    const obj={shop_id:shopId,title,subtitle:clean_(form.subtitle,300),image_url:imageUrl,
      target_type:targetType,target_value:targetValue,target_url:targetType==='url'?targetValue:'',
      position,sort_order:sortOrder,start_at:startAt,end_at:endAt,is_always:isAlways?'true':'false',
      status:form.status==='inactive'?'inactive':'active',updated_at:now_()};
    const bannerId=id||id_('SBAN');
    if(id){
      if(!findBy_(ss,'ShopBanners','banner_id',id))throw new Error('ไม่พบแบนเนอร์ที่ต้องการแก้ไข');
      updateById_(ss,'ShopBanners','banner_id',id,obj);
    }else append_(ss,'ShopBanners',Object.assign({banner_id:bannerId,created_at:now_()},obj));
    logActivity_(ss,user.user_id,user.role,'SAVE_SHOP_BANNER',{shopId,bannerId,title});
    return ok_({bannerId});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}
function deleteShopBanner(token,bannerId){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const id=String(bannerId||''),row=findBy_(ss,'ShopBanners','banner_id',id);
    if(!row)throw new Error('ไม่พบแบนเนอร์ของร้านค้า');
    deleteById_(ss,'ShopBanners','banner_id',id);
    logActivity_(ss,user.user_id,user.role,'DELETE_SHOP_BANNER',{shopId:row.shop_id,bannerId:id});
    return ok_({});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}
function setShopBannerStatus(token,bannerId,status){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const id=String(bannerId||''),row=findBy_(ss,'ShopBanners','banner_id',id);
    if(!row)throw new Error('ไม่พบแบนเนอร์ของร้านค้า');
    const next=String(status)==='active'?'active':'inactive';
    updateById_(ss,'ShopBanners','banner_id',id,{status:next,updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'SET_SHOP_BANNER_STATUS',{shopId:row.shop_id,bannerId:id,status:next});
    return ok_({});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}
function moveShopBanner(token,bannerId,direction){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const id=String(bannerId||''),row=findBy_(ss,'ShopBanners','banner_id',id);
    if(!row)throw new Error('ไม่พบแบนเนอร์ของร้านค้า');
    const rows=records_(ss,'ShopBanners').filter(x=>String(x.shop_id)===String(row.shop_id)&&String(x.position)===String(row.position)).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));
    const index=rows.findIndex(x=>String(x.banner_id)===id),next=index+(String(direction)==='up'?-1:1);
    if(index<0||next<0||next>=rows.length)return ok_({});
    const current=rows[index],other=rows[next],temp=Number(current.sort_order)||0;
    updateById_(ss,'ShopBanners','banner_id',current.banner_id,{sort_order:Number(other.sort_order)||0,updated_at:now_()});
    updateById_(ss,'ShopBanners','banner_id',other.banner_id,{sort_order:temp,updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'MOVE_SHOP_BANNER',{shopId:row.shop_id,bannerId:id,direction});
    return ok_({});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}
function saveShopAppearanceSettings(token,form){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    form=form||{};
    const shopId=String(form.shopId||'').trim();
    if(!findBy_(ss,'Shops','shop_id',shopId))throw new Error('กรุณาเลือกร้านค้าที่ต้องการตั้งค่าป้าย');
    const frameUrl=clean_(form.frameImageUrl,1500);
    if(frameUrl&&!/^https:\/\//i.test(frameUrl))throw new Error('URL กรอบโปรโมชันต้องเริ่มด้วย https://');
    const current=findBy_(ss,'ShopAppearanceSettings','shop_id',shopId);
    const obj={
      free_shipping_badge:form.freeShippingBadge===true||String(form.freeShippingBadge)==='true'||String(form.freeShippingBadge)==='on'?'true':'false',
      best_seller_badge:form.bestSellerBadge===true||String(form.bestSellerBadge)==='true'||String(form.bestSellerBadge)==='on'?'true':'false',
      new_arrival_badge:form.newArrivalBadge===true||String(form.newArrivalBadge)==='true'||String(form.newArrivalBadge)==='on'?'true':'false',
      frame_image_url:frameUrl,updated_at:now_()
    };
    if(current)updateById_(ss,'ShopAppearanceSettings','shop_id',shopId,obj);
    else append_(ss,'ShopAppearanceSettings',Object.assign({shop_id:shopId},obj));
    logActivity_(ss,user.user_id,user.role,'SAVE_SHOP_APPEARANCE',{shopId});
    return ok_({});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}
function setShopAppearanceBadge(token,shopId,badgeKey,enabled){
  const lock=LockService.getScriptLock();let locked=false;
  const keys={freeShippingBadge:'free_shipping_badge',bestSellerBadge:'best_seller_badge',newArrivalBadge:'new_arrival_badge'};
  const col=keys[String(badgeKey||'')];
  if(!col)return fail_(new Error('ประเภทป้ายกำกับไม่ถูกต้อง'));
  try{
    lock.waitLock(8000);locked=true;
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const id=String(shopId||'');
    if(!findBy_(ss,'Shops','shop_id',id))throw new Error('ไม่พบร้านค้าที่ต้องการตั้งค่าป้าย');
    const current=findBy_(ss,'ShopAppearanceSettings','shop_id',id)||{};
    const obj={
      free_shipping_badge:current.free_shipping_badge===undefined?'true':(String(current.free_shipping_badge)==='true'?'true':'false'),
      best_seller_badge:String(current.best_seller_badge)==='true'?'true':'false',
      new_arrival_badge:String(current.new_arrival_badge)==='true'?'true':'false',
      frame_image_url:String(current.frame_image_url||''),updated_at:now_()
    };
    obj[col]=enabled?'true':'false';
    if(current.shop_id)updateById_(ss,'ShopAppearanceSettings','shop_id',id,obj);
    else append_(ss,'ShopAppearanceSettings',Object.assign({shop_id:id},obj));
    logActivity_(ss,user.user_id,user.role,'SET_SHOP_APPEARANCE_BADGE',{shopId:id,badgeKey,enabled:!!enabled});
    return ok_({});
  }catch(err){return fail_(err);}
  finally{if(locked)try{lock.releaseLock();}catch(e){}}
}

function updateUserRole(token,userId,role){
  try{
    const ss=db_(),u=auth_(token);requireRole_(u,['admin']);
    throw new Error('ไม่สามารถเปลี่ยนบทบาทด้วยตนเองได้ บทบาทผู้ขายจะเปลี่ยนอัตโนมัติเมื่ออนุมัติคำขอเปิดร้านค้าเท่านั้น');
  }catch(e){return fail_(e);}
}

/** Admin-only member profile, activity and commerce history. Credentials are never returned. */
function getMemberDetail(token,userId){
  try{
    const ss=db_(),admin=auth_(token);requireRole_(admin,['admin']);const id=String(userId||''),target=findBy_(ss,'Users','user_id',id);
    if(!target)throw new Error('ไม่พบข้อมูลผู้ใช้งาน');
    const users=records_(ss,'Users'),shops=records_(ss,'Shops'),products=records_(ss,'Products');
    const orders=records_(ss,'Orders'),items=records_(ss,'OrderItems'),payments=records_(ss,'Payments'),sessions=records_(ss,'Sessions'),logs=records_(ss,'ActivityLogs'),messages=records_(ss,'ChatMessages');
    const isVendor=String(target.role)==='vendor',isCustomer=String(target.role)==='customer',shop=shops.find(s=>String(s.owner_user_id)===id)||null;
    const memberOrders=orders.filter(o=>isVendor?!!shop&&String(o.shop_id)===String(shop.shop_id):String(o.customer_id)===id),orderIds=new Set(memberOrders.map(o=>String(o.order_id)));
    const memberItems=items.filter(x=>orderIds.has(String(x.order_id))),memberPayments=payments.filter(x=>orderIds.has(String(x.order_id)));
    const memberSessions=sessions.filter(x=>String(x.user_id)===id).sort((a,b)=>String(b.last_seen_at||b.created_at||'').localeCompare(String(a.last_seen_at||a.created_at||'')));
    const latest=memberSessions[0]||null,now=Date.now(),activity=logs.filter(x=>String(x.user_id)===id).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
    const reviews=records_(ss,'Reviews').filter(x=>String(x.customer_id)===id);
    const memberMessages=messages.filter(m=>isVendor?!!shop&&String(m.shop_id)===String(shop.shop_id):String(m.customer_id)===id);
    const official=shops.find(s=>chatBool_(s.is_official));let chatThread=null;
    if(isVendor&&shop){const m=memberMessages.filter(x=>chatConversationType_(x)==='vendor_admin'&&String(x.customer_id)===id).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];if(m)chatThread={threadId:String(m.thread_id),shopId:String(shop.shop_id),customerId:id};}
    if(isCustomer&&official){const m=memberMessages.filter(x=>String(x.shop_id)===String(official.shop_id)&&chatConversationType_(x)==='customer_shop').sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];if(m)chatThread={threadId:String(m.thread_id),shopId:String(official.shop_id),customerId:id};}
    const preference=records_(ss,'AccountPreferences').find(x=>String(x.user_id)===id)||{},history=[];
    memberSessions.forEach(x=>history.push({kind:'login',kindLabel:'การเข้าสู่ระบบ',date:x.last_seen_at||x.created_at||'',title:'เซสชันการใช้งาน',description:String(x.device_label||'อุปกรณ์ไม่ระบุ')+' · สร้างเมื่อ '+String(x.created_at||'-'),reference:String(x.session_id||''),amount:0,status:String(x.status)==='revoked'?'revoked':new Date(x.expires_at||0).getTime()<=now?'expired':'active',detail:'User-Agent: '+String(x.user_agent||'-')+'\nหมดอายุ: '+String(x.expires_at||'-')}));
    memberOrders.forEach(o=>{const names=memberItems.filter(x=>String(x.order_id)===String(o.order_id)).map(x=>String(x.product_name||'สินค้า')+' × '+(Number(x.quantity)||0));const counterpart=isVendor?(users.find(u=>String(u.user_id)===String(o.customer_id))||{}).name||o.shipping_name||'ลูกค้า':(shops.find(s=>String(s.shop_id)===String(o.shop_id))||{}).shop_name||'ร้านค้า';history.push({kind:'orders',kindLabel:'คำสั่งซื้อ',date:o.created_at||'',title:'คำสั่งซื้อ '+String(o.order_id||''),description:counterpart+' · '+(names.join(', ')||'ไม่มีรายละเอียดสินค้า'),reference:String(o.order_id||''),amount:Number(o.total_amount)||0,status:String(o.status||''),detail:'ยอดสินค้า: '+String(o.subtotal||0)+'\nค่าจัดส่ง: '+String(o.shipping_fee||0)+'\nยอดสุทธิ: '+String(o.total_amount||0)+'\nการชำระเงิน: '+String(o.payment_status||'-')});});
    memberPayments.forEach(p=>history.push({kind:'payments',kindLabel:'การชำระเงิน',date:p.updated_at||p.created_at||'',title:'รายการชำระเงิน '+String(p.payment_id||''),description:String(p.method||'-')+' · คำสั่งซื้อ '+String(p.order_id||''),reference:String(p.reference||p.order_id||''),amount:Number(p.amount)||0,status:String(p.status||''),detail:'Payment ID: '+String(p.payment_id||'-')+'\nคำสั่งซื้อ: '+String(p.order_id||'-')}));
    activity.slice(0,250).forEach(x=>history.push({kind:'activity',kindLabel:'กิจกรรมในระบบ',date:x.created_at||'',title:String(x.action||'กิจกรรม'),description:String(x.role||target.role||'')+' · '+String(x.details_json||''),reference:String(x.log_id||''),amount:0,status:'',detail:String(x.details_json||'{}')}));
    memberMessages.slice().sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,100).forEach(m=>history.push({kind:'chats',kindLabel:'ประวัติแชท',date:m.created_at||'',title:String(m.sender_role||'')==='admin'?'ข้อความจากเจ้าหน้าที่':String(m.sender_role||'')==='vendor'?'ข้อความจากร้านค้า':'ข้อความจากลูกค้า',description:String(m.message||'').slice(0,220)||(m.attachment_url?'ส่งไฟล์แนบ':''),reference:String(m.thread_id||''),amount:0,status:'',detail:'ผู้ส่ง: '+String(m.sender_id||'-')+'\nข้อความ: '+String(m.message||'')}));
    reviews.forEach(r=>{const p=products.find(x=>String(x.product_id)===String(r.product_id))||{};history.push({kind:'reviews',kindLabel:'รีวิว',date:r.created_at||'',title:'รีวิว '+String(p.name||r.product_id||'สินค้า'),description:'คะแนน '+String(r.rating||0)+'/5 · '+String(r.comment||''),reference:String(r.review_id||''),amount:0,status:String(r.status||''),detail:String(r.comment||'')});});
    history.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const valid=memberOrders.filter(o=>String(o.status)!=='cancelled'),stats={orders:memberOrders.length,items:memberItems.reduce((n,x)=>n+(Number(x.quantity)||0),0),spent:isCustomer?valid.reduce((n,x)=>n+(Number(x.total_amount)||0),0):0,sales:isVendor?valid.reduce((n,x)=>n+(Number(x.total_amount)||0),0):0,products:isVendor&&shop?products.filter(p=>String(p.shop_id)===String(shop.shop_id)).length:0,messages:memberMessages.length,reviews:reviews.length};
    const safeUser=Object.assign(publicUser_(target),{createdAt:target.created_at||'',updatedAt:target.updated_at||'',avatarUrl:String(preference.avatar_url||''),mustChangePassword:String(target.must_change_password||'false')==='true'});
    return ok_({data:{user:safeUser,shop:shop?{shopId:String(shop.shop_id),name:String(shop.shop_name||''),description:String(shop.description||''),logoUrl:String(shop.logo_url||''),coverUrl:String(shop.cover_url||''),status:String(shop.status||''),balance:Number(shop.balance)||0,joinedAt:shop.created_at||''}:null,stats,createdAt:target.created_at||'',updatedAt:target.updated_at||'',twoFactorEnabled:String(target.two_factor_enabled||'false')==='true',lastLoginAt:latest?(latest.last_seen_at||latest.created_at||''):'',lastLoginDevice:latest?String(latest.device_label||'อุปกรณ์ไม่ระบุ'):'',activeSessions:memberSessions.filter(x=>String(x.status)==='active'&&new Date(x.expires_at||0).getTime()>now).length,chatThread,history:history.slice(0,500)}});
  }catch(err){return fail_(err);}
}
function adminUpdateMember(token,userId,form){
  try{
    const ss=db_(),admin=auth_(token);requireRole_(admin,['admin']);const id=String(userId||''),target=findBy_(ss,'Users','user_id',id);
    if(!target||String(target.role)==='admin')throw new Error('ไม่สามารถแก้ไขบัญชีเจ้าของระบบ');
    const name=clean_(form&&form.name,100),email=clean_(form&&form.email,160).toLowerCase(),phone=normalizePhone_(form&&form.phone);
    if(!name)throw new Error('กรุณาระบุชื่อผู้ใช้งาน');if(!/^\S+@\S+\.\S+$/.test(email))throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
    if(records_(ss,'Users').some(x=>String(x.user_id)!==id&&String(x.email||'').toLowerCase()===email))throw new Error('อีเมลนี้ถูกใช้งานแล้ว');
    updateById_(ss,'Users','user_id',id,{name,email,phone,updated_at:now_()});
    const pref=records_(ss,'AccountPreferences').find(x=>String(x.user_id)===id);if(pref)updateById_(ss,'AccountPreferences','preference_id',pref.preference_id,{display_name:name,phone,updated_at:now_()});
    logActivity_(ss,admin.user_id,admin.role,'ADMIN_UPDATE_MEMBER',{targetUserId:id,fields:['name','email','phone']});return ok_({message:'บันทึกข้อมูลผู้ใช้งานแล้ว'});
  }catch(err){return fail_(err);}
}
function archiveMemberAccount(token,userId){
  try{
    const ss=db_(),admin=auth_(token);requireRole_(admin,['admin']);const id=String(userId||''),target=findBy_(ss,'Users','user_id',id);
    if(!target||String(target.role)==='admin')throw new Error('ไม่สามารถลบบัญชีเจ้าของระบบ');if(String(target.status)==='deleted')throw new Error('บัญชีนี้ถูกลบแล้ว');
    const salt=randomToken_();updateById_(ss,'Users','user_id',id,{status:'deleted',salt,password_hash:passwordHash_(randomToken_(),salt),updated_at:now_()});
    records_(ss,'Sessions').filter(x=>String(x.user_id)===id&&String(x.status)==='active').forEach(x=>updateById_(ss,'Sessions','session_id',x.session_id,{status:'revoked',last_seen_at:now_()}));
    logActivity_(ss,admin.user_id,admin.role,'ARCHIVE_MEMBER_ACCOUNT',{targetUserId:id,role:target.role});return ok_({message:'ลบบัญชีผู้ใช้งานแล้ว'});
  }catch(err){return fail_(err);}
}
function adminSendMemberPasswordReset(token,userId){
  const lock=LockService.getScriptLock();let locked=false;
  try{
    lock.waitLock(10000);locked=true;
    const ss=db_(),admin=auth_(token);requireRole_(admin,['admin']);
    const target=findBy_(ss,'Users','user_id',String(userId||''));
    if(!target||String(target.role)==='admin')throw new Error('ไม่สามารถรีเซ็ตรหัสผ่านบัญชีเจ้าของระบบจากเมนูนี้');
    if(String(target.status)!=='active')throw new Error('ต้องเปิดใช้งานบัญชีก่อนรีเซ็ตรหัสผ่าน');
    const initialPassword='aa123456',salt=randomToken_(),now=now_();
    updateById_(ss,'Users','user_id',target.user_id,{salt,password_hash:passwordHash_(initialPassword,salt),must_change_password:'true',updated_at:now});
    records_(ss,'Sessions').filter(session=>String(session.user_id)===String(target.user_id)&&String(session.status)==='active')
      .forEach(session=>updateById_(ss,'Sessions','session_id',session.session_id,{status:'revoked',last_seen_at:now}));
    records_(ss,'PasswordResets').filter(reset=>String(reset.user_id)===String(target.user_id)&&String(reset.used)!=='true')
      .forEach(reset=>updateById_(ss,'PasswordResets','reset_id',reset.reset_id,{used:true}));
    logActivity_(ss,admin.user_id,admin.role,'ADMIN_RESET_MEMBER_PASSWORD',{targetUserId:target.user_id,forceChange:true});
    return ok_({message:'รีเซ็ตรหัสผ่านเป็น aa123456 แล้ว ผู้ใช้ต้องเปลี่ยนรหัสผ่านก่อนใช้งานต่อ',initialPassword,mustChangePassword:true});
  }catch(err){return fail_(err);}
  finally{if(locked)lock.releaseLock();}
}

/** Allows a user to complete only the mandatory password change after an admin reset. */
function completeRequiredPasswordChange(token,newPassword){
  try{
    const ss=db_(),user=auth_(token,true),next=String(newPassword||'');
    if(String(user.must_change_password||'false')!=='true')throw new Error('บัญชีนี้ไม่มีคำขอเปลี่ยนรหัสผ่านที่รอดำเนินการ');
    if(next.length<8)throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
    if(next==='aa123456')throw new Error('กรุณาตั้งรหัสผ่านใหม่ที่ไม่ใช่รหัสเริ่มต้น');
    const salt=randomToken_(),now=now_();
    updateById_(ss,'Users','user_id',user.user_id,{salt,password_hash:passwordHash_(next,salt),must_change_password:'false',updated_at:now});
    const currentHash=tokenHash_(token);
    records_(ss,'Sessions').filter(session=>String(session.user_id)===String(user.user_id)&&String(session.status)==='active'&&session.token_hash!==currentHash)
      .forEach(session=>updateById_(ss,'Sessions','session_id',session.session_id,{status:'revoked',last_seen_at:now}));
    logActivity_(ss,user.user_id,user.role,'COMPLETE_REQUIRED_PASSWORD_CHANGE',{});
    return ok_({message:'ตั้งรหัสผ่านใหม่เรียบร้อย'});
  }catch(err){return fail_(err);}
}


function chatMessagesVisibleToAccount_(ss,user,shopScope){
  const allowedShopId=user.role==='vendor'&&shopScope?String(shopScope.shop_id):'';
  const messages=records_(ss,'ChatMessages').filter(m=>user.role==='customer'?String(m.customer_id)===String(user.user_id):String(m.shop_id)===allowedShopId).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
  const groups={};messages.forEach(m=>{const key=String(m.thread_id||'');if(key)(groups[key]||(groups[key]=[])).push(m);});
  const visible=[];
  Object.keys(groups).forEach(threadId=>{
    const rows=groups[threadId],first=rows[0],shop=findBy_(ss,'Shops','shop_id',String(first.shop_id));
    if(!shop)return;
    if(user.role==='customer'){
      if(String(first.customer_id)!==String(user.user_id)||!chatThreadIsCustomerInitiated_(rows)||!chatThreadSendersAreValid_(ss,rows,shop))return;
    }else if(user.role==='vendor'){
      if(String(first.shop_id)!==allowedShopId||!chatThreadSendersAreValid_(ss,rows,shop))return;
      const customerThread=chatThreadIsCustomerInitiated_(rows)&&String(first.customer_id)!==String(user.user_id);
      const ownSupport=chatThreadIsVendorSupport_(rows)&&String(first.customer_id)===String(user.user_id)&&String(shop.owner_user_id)===String(user.user_id);
      if(!customerThread&&!ownSupport)return;
    }else return;
    rows.forEach(m=>visible.push(m));
  });
  return visible.sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
}

function chatRowsForThread_(ss,threadId){
  return records_(ss,'ChatMessages').filter(m=>String(m.thread_id)===String(threadId))
    .sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
}
function chatConversationType_(message){
  return String(message && message.conversation_type || 'customer_shop');
}
function chatRowsConsistent_(rows){
  if(!rows||!rows.length)return false;
  const first=rows[0],threadId=String(first.thread_id||''),shopId=String(first.shop_id||''),peerId=String(first.customer_id||''),type=chatConversationType_(first);
  return !!threadId&&!!shopId&&!!peerId&&rows.every(m=>String(m.thread_id||'')===threadId&&String(m.shop_id||'')===shopId&&String(m.customer_id||'')===peerId&&chatConversationType_(m)===type);
}
function chatThreadIsCustomerInitiated_(rows){
  if(!chatRowsConsistent_(rows))return false;
  const first=rows[0],customerId=String(first.customer_id||'');
  if(chatConversationType_(first)!=='customer_shop'||String(first.sender_role)!=='customer'||String(first.sender_id)!==customerId)return false;
  return rows.every(m=>['customer','vendor','admin'].includes(String(m.sender_role))&&(String(m.sender_role)!=='customer'||String(m.sender_id)===customerId));
}
function chatThreadIsVendorSupport_(rows){
  if(!chatRowsConsistent_(rows))return false;
  const first=rows[0],vendorId=String(first.customer_id||'');
  if(chatConversationType_(first)!=='vendor_admin'||String(first.sender_role)!=='vendor'||String(first.sender_id)!==vendorId)return false;
  return rows.every(m=>['vendor','admin'].includes(String(m.sender_role))&&(String(m.sender_role)!=='vendor'||String(m.sender_id)===vendorId));
}
/**
 * A customer account may later be promoted to vendor after opening an approved shop.
 * Existing customer_shop conversations must retain the sender's historical role, so
 * the current role may be either customer or vendor for the original customer peer.
 */
function chatPeerWasCustomer_(user){
  return !!user&&['customer','vendor'].includes(String(user.role||''));
}

function chatThreadSendersMatchMap_(rows,shop,peer,userById){
  if(!chatRowsConsistent_(rows)||!shop||!peer)return false;
  const type=chatConversationType_(rows[0]);
  if(type==='customer_shop'){
    if(!chatPeerWasCustomer_(peer)||String(rows[0].sender_role)!=='customer'||String(rows[0].sender_id)!==String(peer.user_id))return false;
    return rows.every(m=>{
      const sender=userById[String(m.sender_id)];
      if(!sender)return false;
      if(m.sender_role==='customer')return String(m.sender_id)===String(peer.user_id)&&chatPeerWasCustomer_(sender);
      if(m.sender_role==='vendor')return String(sender.role)==='vendor'&&String(m.sender_id)===String(shop.owner_user_id);
      return m.sender_role==='admin'&&String(sender.role)==='admin';
    });
  }
  if(type==='vendor_admin'){
    if(String(peer.role)!=='vendor'||String(peer.user_id)!==String(shop.owner_user_id)||String(rows[0].sender_role)!=='vendor'||String(rows[0].sender_id)!==String(peer.user_id))return false;
    return rows.every(m=>{
      const sender=userById[String(m.sender_id)];
      if(!sender||String(sender.role)!==String(m.sender_role))return false;
      if(m.sender_role==='vendor')return String(m.sender_id)===String(peer.user_id);
      return m.sender_role==='admin';
    });
  }
  return false;
}

function chatThreadSendersAreValid_(ss,rows,shop){
  if(!chatRowsConsistent_(rows)||!shop)return false;
  const type=chatConversationType_(rows[0]),peerId=String(rows[0].customer_id||''),users=records_(ss,'Users');
  const peer=users.find(x=>String(x.user_id)===peerId);
  if(type==='customer_shop'){
    if(!chatThreadIsCustomerInitiated_(rows)||!chatPeerWasCustomer_(peer))return false;
    return rows.every(m=>{
      const sender=users.find(x=>String(x.user_id)===String(m.sender_id));
      if(!sender)return false;
      if(m.sender_role==='customer')return String(m.sender_id)===peerId&&chatPeerWasCustomer_(sender);
      if(m.sender_role==='vendor')return sender.role==='vendor'&&String(shop.owner_user_id)===String(sender.user_id);
      if(m.sender_role==='admin')return sender.role==='admin';
      return false;
    });
  }
  if(type==='vendor_admin'){
    if(!chatThreadIsVendorSupport_(rows)||!peer||peer.role!=='vendor'||String(shop.owner_user_id)!==String(peer.user_id))return false;
    return rows.every(m=>{
      const sender=users.find(x=>String(x.user_id)===String(m.sender_id));
      if(m.sender_role==='vendor')return String(m.sender_id)===peerId&&!!sender&&sender.role==='vendor';
      if(m.sender_role==='admin')return !!sender&&sender.role==='admin';
      return false;
    });
  }
  return false;
}
function sendChatMessage(token, form){
  try{
    const ss=db_(),u=auth_(token),shopId=String(form.shopId||'');
    let customerId=String(form.customerId||'');
    const message=clean_(form.message,2000),attachmentUrl=clean_(form.attachmentUrl,1000);
    const requestedType=String(form.conversationType||'customer_shop');
    const productId=clean_(form.productId,100);
    const orderId=clean_(form.orderId,100);
    if(!message&&!attachmentUrl)throw new Error('กรุณาพิมพ์ข้อความหรือแนบรูปภาพ');
    const shop=findBy_(ss,'Shops','shop_id',shopId);if(!shop)throw new Error('ไม่พบร้านค้า');
    if(productId){const linkedProduct=findBy_(ss,'Products','product_id',productId);if(!linkedProduct||String(linkedProduct.shop_id)!==shopId)throw new Error('ไม่พบสินค้าที่ต้องการแนบ หรือสินค้าไม่ได้อยู่ในร้านค้านี้');}
    let peer=customerId?findBy_(ss,'Users','user_id',customerId):null;
    let threadId=String(form.threadId||'');
    let conversationType='customer_shop';
    let existingRows=threadId?chatRowsForThread_(ss,threadId):[];

    if(u.role==='customer'){
      requireRole_(u,['customer']);
      if(requestedType!=='customer_shop')throw new Error('บัญชีลูกค้าส่งข้อความได้เฉพาะบทสนทนากับร้านค้า');
      if(shop.status!=='approved')throw new Error('ร้านค้านี้ไม่เปิดให้ติดต่อ');
      customerId=u.user_id;peer=u;conversationType='customer_shop';
      const canonicalThreadId='CHAT-'+u.user_id+'-'+shop.shop_id;
      if(!threadId)threadId=canonicalThreadId;
      existingRows=chatRowsForThread_(ss,threadId);
      if(existingRows.length){
        if(!chatThreadSendersAreValid_(ss,existingRows,shop)||!chatThreadIsCustomerInitiated_(existingRows)||String(existingRows[0].shop_id)!==shopId||String(existingRows[0].customer_id)!==u.user_id)throw new Error('ไม่สามารถส่งข้อความในบทสนทนานี้ได้');
      }else if(threadId!==canonicalThreadId){
        throw new Error('ไม่สามารถสร้างบทสนทนาด้วยรหัสที่ไม่ถูกต้อง');
      }
      ensureChatCRMFields_(ss);
      if(chatContactIsBlocked_(ss,threadId,shopId,customerId))throw new Error('ร้านค้านี้ปิดรับข้อความจากบัญชีของคุณแล้ว');
    }else if(u.role==='vendor'){
      const own=findBy_(ss,'Shops','owner_user_id',u.user_id);
      if(!own||String(own.shop_id)!==shopId)throw new Error('ไม่มีสิทธิ์ตอบแชตร้านค้านี้');
      if(requestedType==='vendor_admin'){
        conversationType='vendor_admin';customerId=u.user_id;peer=u;
        const canonicalSupportId='SUPPORT-'+own.shop_id+'-'+u.user_id;
        if(!threadId)threadId=canonicalSupportId;
        existingRows=chatRowsForThread_(ss,threadId);
        if(existingRows.length&&(!chatThreadSendersAreValid_(ss,existingRows,own)||!chatThreadIsVendorSupport_(existingRows)||String(existingRows[0].shop_id)!==shopId||String(existingRows[0].customer_id)!==u.user_id))throw new Error('ไม่สามารถเข้าถึงบทสนทนากับเจ้าของระบบนี้ได้');
        if(!existingRows.length&&threadId!==canonicalSupportId)throw new Error('ไม่สามารถสร้างบทสนทนาด้วยรหัสที่ไม่ถูกต้อง');
      }else{
        conversationType='customer_shop';
        if(!chatPeerWasCustomer_(peer))throw new Error('ไม่พบลูกค้าหรือประวัติบทสนทนาไม่ถูกต้อง');
        if(!threadId)throw new Error('ร้านค้าตอบกลับได้เฉพาะลูกค้าที่เริ่มทักเข้ามาก่อน');
        existingRows=chatRowsForThread_(ss,threadId);
        if(!chatThreadSendersAreValid_(ss,existingRows,own)||!chatThreadIsCustomerInitiated_(existingRows)||String(existingRows[0].shop_id)!==shopId||String(existingRows[0].customer_id)!==customerId)throw new Error('ร้านค้าสามารถตอบกลับได้เฉพาะลูกค้าที่เริ่มทักเข้ามาหาเท่านั้น');
        ensureChatCRMFields_(ss);
        if(chatContactIsBlocked_(ss,threadId,shopId,customerId))throw new Error('ลูกค้าบล็อกร้านค้านี้อยู่ ไม่สามารถส่งข้อความตอบกลับได้');
      }
    }else if(u.role==='admin'){
      if(!threadId)throw new Error('เจ้าของระบบตอบกลับได้เฉพาะบทสนทนาที่มีผู้ติดต่อเข้ามาก่อน');
      existingRows=chatRowsForThread_(ss,threadId);
      const targetShop=findBy_(ss,'Shops','shop_id',shopId);
      if(!existingRows.length||!targetShop||String(existingRows[0].shop_id)!==shopId||!chatThreadSendersAreValid_(ss,existingRows,targetShop))throw new Error('ไม่พบบทสนทนาที่ผู้ใช้เริ่มติดต่อ หรือไม่มีสิทธิ์เข้าถึง');
      conversationType=chatConversationType_(existingRows[0]);
      if(conversationType==='vendor_admin'){
        if(!chatThreadIsVendorSupport_(existingRows)||String(existingRows[0].customer_id)!==customerId)throw new Error('เจ้าของระบบตอบกลับได้เฉพาะร้านค้าที่เริ่มติดต่อเข้ามา');
        peer=customerId?findBy_(ss,'Users','user_id',customerId):null;
        if(!peer||peer.role!=='vendor'||String(targetShop.owner_user_id)!==String(peer.user_id))throw new Error('ไม่พบข้อมูลผู้ขาย');
      }else{
        const isOfficial=targetShop.is_official===true||chatBool_(targetShop.is_official);
        if(!isOfficial)throw new Error('เจ้าของระบบตอบลูกค้าได้เฉพาะบทสนทนาของร้านค้าทางการ ร้านค้าอื่นต้องเป็นฝ่ายติดต่อเจ้าของระบบก่อน');
        if(!chatThreadIsCustomerInitiated_(existingRows)||String(existingRows[0].customer_id)!==customerId)throw new Error('เจ้าของระบบตอบกลับได้เฉพาะลูกค้าที่เริ่มติดต่อร้านค้าทางการ');
        peer=customerId?findBy_(ss,'Users','user_id',customerId):null;
        if(!chatPeerWasCustomer_(peer))throw new Error('ไม่พบข้อมูลลูกค้าหรือประวัติบทสนทนาไม่ถูกต้อง');
      }
    }else throw new Error('ไม่มีสิทธิ์ส่งข้อความ');

    if(!peer)throw new Error('ไม่พบข้อมูลผู้ติดต่อ');
    if(orderId&&u.role==='customer'){const linkedOrder=findBy_(ss,'Orders','order_id',orderId);if(!linkedOrder||String(linkedOrder.customer_id)!==String(u.user_id)||String(linkedOrder.shop_id)!==shopId)throw new Error('ไม่พบคำสั่งซื้อของร้านค้านี้ หรือคุณไม่มีสิทธิ์แนบรายการดังกล่าว');}
    if(attachmentUrl&&attachmentUrl.indexOf('https://')!==0)throw new Error('ลิงก์รูปภาพไม่ถูกต้อง');
    const now=now_(),messageId=id_('MSG');
    append_(ss,'ChatMessages',{message_id:messageId,thread_id:threadId,shop_id:shop.shop_id,customer_id:customerId,order_id:orderId,product_id:productId,sender_id:u.user_id,sender_role:u.role,message,attachment_url:attachmentUrl,read_by_admin:u.role==='admin',read_by_vendor:u.role==='vendor',read_by_customer:u.role==='customer',created_at:now,conversation_type:conversationType});
    logActivity_(ss,u.user_id,u.role,'SEND_CHAT_MESSAGE',{threadId,shopId,messageId,conversationType});
    return ok_({threadId,messageId,createdAt:now,message,attachmentUrl,senderRole:u.role,conversationType});
  }catch(e){return fail_(e);}
}

/** Send one text message to multiple existing, authorized chat conversations. No new table is required. */
function sendChatBroadcast(token, form){
  try{
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const rawIds=Array.isArray(form&&form.threadIds)?form.threadIds:(form&&form.threadIds?[form.threadIds]:[]);
    const threadIds=Array.from(new Set(rawIds.map(x=>String(x||'').trim()).filter(Boolean)));
    const message=clean_(form&&form.message,4000);
    const attachmentUrl=clean_(form&&form.attachmentUrl,1000);
    if(attachmentUrl&&attachmentUrl.indexOf('https://')!==0)throw new Error('ลิงก์รูปภาพบรอดแคสต์ไม่ถูกต้อง');
    if(!threadIds.length)throw new Error('กรุณาเลือกรายชื่อผู้รับอย่างน้อย 1 คน');
    if(threadIds.length>200)throw new Error('บรอดแคสต์ได้ครั้งละไม่เกิน 200 บทสนทนา');
    if(!message&&!attachmentUrl)throw new Error('กรุณาพิมพ์ข้อความหรือเลือกรูปภาพบรอดแคสต์');
    ensureChatCRMFields_(ss);
    const users=records_(ss,'Users'),shops=records_(ss,'Shops');
    const requestedScope=(u.role==='admin'&&String(form&&form.scope)==='official')?'official':(u.role==='vendor'?'vendor':'all');
    const scopeContext=chatScopeForUser_(ss,u,requestedScope);
    const ownShop=u.role==='vendor'?shops.find(x=>String(x.owner_user_id)===String(u.user_id)):null;
    if(u.role==='vendor'&&!ownShop)throw new Error('ไม่พบร้านค้าของบัญชีนี้');
    // Validate every destination before writing, so an invalid selection cannot create a partial batch.
    const destinations=threadIds.map(threadId=>{
      const rows=chatRowsForThread_(ss,threadId);
      if(!rows.length||!chatRowsConsistent_(rows))throw new Error('ไม่พบบทสนทนาที่เลือก หรือข้อมูลบทสนทนาไม่ถูกต้อง');
      const first=rows[0],shop=shops.find(x=>String(x.shop_id)===String(first.shop_id));
      if(!shop||!chatThreadSendersAreValid_(ss,rows,shop))throw new Error('มีบทสนทนาที่ไม่มีสิทธิ์ส่งข้อความ');
      if(scopeContext.allowedShopIds&&!scopeContext.allowedShopIds.has(String(shop.shop_id)))throw new Error('บทสนทนานี้อยู่นอกขอบเขตที่คุณกำลังใช้งาน');
      const type=chatConversationType_(first);
      if(u.role==='vendor'){
        if(String(shop.shop_id)!==String(ownShop.shop_id)||type!=='customer_shop'||!chatThreadIsCustomerInitiated_(rows))throw new Error('ร้านค้าส่งบรอดแคสต์ได้เฉพาะลูกค้าที่เคยเริ่มบทสนทนากับร้านของตนเอง');
      }else if(requestedScope==='official'){
        const isOfficial=shop.is_official===true||chatBool_(shop.is_official);
        if(type!=='customer_shop'||!isOfficial||!chatThreadIsCustomerInitiated_(rows))throw new Error('บรอดแคสต์ร้านค้าทางการส่งได้เฉพาะลูกค้าที่เริ่มทักร้านค้าทางการ');
      }else{
        if(type!=='vendor_admin'||!chatThreadIsVendorSupport_(rows))throw new Error('บรอดแคสต์แชทกับร้านค้าส่งได้เฉพาะร้านค้าที่เริ่มติดต่อเจ้าของระบบ');
      }
      const peer=users.find(x=>String(x.user_id)===String(first.customer_id));
      if(!peer)throw new Error('ไม่พบผู้รับในบางบทสนทนา');
      if(chatContactIsBlocked_(ss,threadId,first.shop_id,first.customer_id))throw new Error('มีผู้รับที่ถูกบล็อกอยู่ กรุณานำออกจากรายการก่อนส่ง');
      return {threadId,first,shop,type,peer};
    });
    const now=now_(),results=[];
    destinations.forEach(dest=>{
      const messageId=id_('MSG');
      append_(ss,'ChatMessages',{message_id:messageId,thread_id:dest.threadId,shop_id:dest.shop.shop_id,customer_id:dest.first.customer_id,order_id:'',sender_id:u.user_id,sender_role:u.role,message,attachment_url:attachmentUrl,read_by_admin:u.role==='admin',read_by_vendor:u.role==='vendor',read_by_customer:false,created_at:now,conversation_type:dest.type});
      results.push({threadId:dest.threadId,messageId});
    });
    logActivity_(ss,u.user_id,u.role,'SEND_CHAT_BROADCAST',{recipientCount:results.length,threadIds:threadIds});
    return ok_({sentCount:results.length,createdAt:now});
  }catch(e){return fail_(e);}
}

function ensureChatNotesSheet_(ss){
  const headers=TABLES.ChatNotes;let sh=ss.getSheetByName('ChatNotes');
  if(!sh){sh=ss.insertSheet('ChatNotes');sh.getRange(1,1,1,headers.length).setValues([headers]);sh.setFrozenRows(1);sh.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#2563eb').setFontColor('#ffffff');}
  else{const current=sh.getRange(1,1,1,Math.max(sh.getLastColumn(),1)).getDisplayValues()[0].map(String);headers.forEach(h=>{if(!current.includes(h))sh.getRange(1,sh.getLastColumn()+1).setValue(h);});}
  return sh;
}
function ensureVendorSupportThread_(ss,vendor,shop){
  if(!vendor||!shop||String(vendor.role)!=='vendor'||String(shop.owner_user_id)!==String(vendor.user_id))return false;
  const rows=records_(ss,'ChatMessages');
  const existing=rows.some(m=>String(m.shop_id)===String(shop.shop_id)&&String(m.customer_id)===String(vendor.user_id)&&chatConversationType_(m)==='vendor_admin');
  if(existing)return false;
  const now=now_(),threadId='SUPPORT-'+String(shop.shop_id)+'-'+String(vendor.user_id);
  append_(ss,'ChatMessages',{
    message_id:id_('MSG'),thread_id:threadId,shop_id:shop.shop_id,customer_id:vendor.user_id,
    order_id:'',sender_id:vendor.user_id,sender_role:'vendor',
    message:'ระบบได้เปิดห้องติดต่อเจ้าของระบบให้ร้านค้าแล้ว สามารถใช้ห้องนี้สอบถามและติดต่อทีมงานได้',
    attachment_url:'',read_by_admin:false,read_by_vendor:true,read_by_customer:true,
    created_at:now,conversation_type:'vendor_admin'
  });
  return true;
}
function ensureVendorSupportThreads_(ss){
  const users=records_(ss,'Users').filter(u=>String(u.role)==='vendor');
  const shops=records_(ss,'Shops');
  const shopByOwner={};shops.forEach(s=>{shopByOwner[String(s.owner_user_id)]=s;});
  const existing= new Set(records_(ss,'ChatMessages')
    .filter(m=>chatConversationType_(m)==='vendor_admin')
    .map(m=>String(m.shop_id)+'|'+String(m.customer_id)));
  users.forEach(v=>{
    const shop=shopByOwner[String(v.user_id)];
    if(!shop)return;
    const key=String(shop.shop_id)+'|'+String(v.user_id);
    if(existing.has(key))return;
    const now=now_(),threadId='SUPPORT-'+String(shop.shop_id)+'-'+String(v.user_id);
    append_(ss,'ChatMessages',{
      message_id:id_('MSG'),thread_id:threadId,shop_id:shop.shop_id,customer_id:v.user_id,
      order_id:'',sender_id:v.user_id,sender_role:'vendor',
      message:'ระบบได้เปิดห้องติดต่อเจ้าของระบบให้ร้านค้าแล้ว สามารถใช้ห้องนี้สอบถามและติดต่อทีมงานได้',
      attachment_url:'',read_by_admin:false,read_by_vendor:true,read_by_customer:true,
      created_at:now,conversation_type:'vendor_admin'
    });
    existing.add(key);
  });
}

function chatScopeForUser_(ss,user,scope){
  if(user.role==='admin'){
    let allowedShopIds=null;
    if(scope==='official'){
      const official=records_(ss,'Shops').find(s=>String(s.is_official)==='true');
      allowedShopIds=new Set(official?[String(official.shop_id)]:[]);
    }
    return {allowedShopIds,shopId:'',role:'admin',mode:scope==='official'?'official':'all'};
  }
  if(user.role==='vendor'){
    const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
    if(!shop)throw new Error('ไม่พบร้านค้าของบัญชีนี้');
    return {allowedShopIds:new Set([String(shop.shop_id)]),shopId:String(shop.shop_id),role:'vendor',mode:'vendor',vendorUserId:String(user.user_id)};
  }
  throw new Error('ไม่มีสิทธิ์เข้าถึงกล่องข้อความ');
}
function ensureChatCRMFields_(ss){
  let sh=ss.getSheetByName('ChatCRM');
  if(!sh){sh=ss.insertSheet('ChatCRM');const baseHeaders=TABLES.ChatCRM.slice(0,11);sh.getRange(1,1,1,baseHeaders.length).setValues([baseHeaders]);sh.setFrozenRows(1);}
  const wanted=['rank','promotion_status','blocked','pinned','hidden','muted'];
  const headers=sh.getRange(1,1,1,Math.max(sh.getLastColumn(),1)).getDisplayValues()[0].map(String);
  wanted.forEach(name=>{if(!headers.includes(name))sh.getRange(1,sh.getLastColumn()+1).setValue(name);});
  return sh;
}
function chatContactIsBlocked_(ss,threadId,shopId,customerId){
  const rows=records_(ss,'ChatCRM');
  return rows.some(x=>String(x.thread_id)===String(threadId)&&String(x.shop_id)===String(shopId)&&String(x.customer_id)===String(customerId)&&chatBool_(x.blocked));
}

function chatThreadMessages_(ss,user,threadId,scope){
  const context=chatScopeForUser_(ss,user,scope);
  const allRows=chatRowsForThread_(ss,threadId);
  const rows=allRows.filter(m=>!context.allowedShopIds||context.allowedShopIds.has(String(m.shop_id)));
  if(!rows.length||rows.length!==allRows.length)throw new Error('ไม่พบบทสนทนาหรือไม่มีสิทธิ์เข้าถึง');
  const first=rows[0],shop=findBy_(ss,'Shops','shop_id',String(first.shop_id));
  if(!shop||!chatThreadSendersAreValid_(ss,rows,shop))throw new Error('บทสนทนานี้ไม่ผ่านการตรวจสอบผู้เริ่มติดต่อและผู้ร่วมสนทนา');
  const type=chatConversationType_(first);
  if(context.role==='vendor'){
    const customerThread=type==='customer_shop'&&String(first.sender_role)==='customer';
    const ownSupport=type==='vendor_admin'&&String(first.sender_role)==='vendor'&&String(first.customer_id)===context.vendorUserId&&String(first.shop_id)===context.shopId;
    if(!customerThread&&!ownSupport)throw new Error('ร้านค้าสามารถเข้าถึงได้เฉพาะลูกค้าที่เริ่มทักเข้ามา และบทสนทนาติดต่อเจ้าของระบบของร้านตนเอง');
  }else{
    const customerThread=type==='customer_shop'&&String(first.sender_role)==='customer'&&chatThreadIsCustomerInitiated_(rows);
    const vendorSupport=type==='vendor_admin'&&String(first.sender_role)==='vendor'&&chatThreadIsVendorSupport_(rows);
    if(context.mode==='all'&&!vendorSupport)throw new Error('หน้าแชทกับร้านค้าเข้าถึงได้เฉพาะร้านค้าที่ติดต่อเจ้าของระบบ');
    if(context.mode==='official'){
      const isOfficial=shop.is_official===true||chatBool_(shop.is_official);
      if(!customerThread||!isOfficial||!context.allowedShopIds||!context.allowedShopIds.has(String(first.shop_id)))throw new Error('หน้าแชทร้านค้าทางการเข้าถึงได้เฉพาะลูกค้าที่เริ่มทักร้านค้าทางการ');
    }
    if(context.mode!=='all'&&context.mode!=='official')throw new Error('ขอบเขตบทสนทนาไม่ถูกต้อง');
  }
  return rows;
}
function getChatWorkspaceData(token,scope,selectedThreadId,historyBefore,historyLimit){
  resetRequestRecordCache_();
  try{
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    ensureChatCRMFields_(ss);
    const mode=(u.role==='admin'&&scope==='official')?'official':(u.role==='vendor'?'vendor':'all');
    if(u.role==='admin'&&mode==='all')ensureVendorSupportThreads_(ss);
    if(u.role==='vendor'){
      const ownShop=findBy_(ss,'Shops','owner_user_id',u.user_id);
      if(ownShop)ensureVendorSupportThread_(ss,u,ownShop);
    }

    const context=chatScopeForUser_(ss,u,mode);
    const messageRows=records_(ss,'ChatMessages').filter(m=>!context.allowedShopIds||context.allowedShopIds.has(String(m.shop_id)));
    const users=records_(ss,'Users'),shops=records_(ss,'Shops');
    const userById=Object.create(null),shopById=Object.create(null);
    users.forEach(person=>{userById[String(person.user_id)]=person;});
    shops.forEach(shop=>{shopById[String(shop.shop_id)]=shop;});

    // Group messages once. Sorting only within each conversation avoids sorting the whole
    // ChatMessages sheet on every 5–8 second refresh.
    const groups=Object.create(null);
    messageRows.forEach(message=>{
      const key=String(message.thread_id||('CHAT-'+message.customer_id+'-'+message.shop_id));
      (groups[key]||(groups[key]=[])).push(message);
    });
    Object.keys(groups).forEach(key=>{
      groups[key].sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
    });

    const products=records_(ss,'Products'),productById=Object.create(null);
    products.forEach(product=>{productById[String(product.product_id)]=product;});
    const accountPreferences=records_(ss,'AccountPreferences');
    const preferenceByUserId=Object.create(null);
    accountPreferences.forEach(pref=>{preferenceByUserId[String(pref.user_id)]=pref;});

    // Index CRM and notes once instead of scanning their complete sheets for every thread.
    const crmRows=records_(ss,'ChatCRM').filter(row=>
      String(row.owner_user_id)===String(u.user_id)&&String(row.owner_role)===String(u.role));
    const crmByThreadShop=Object.create(null);
    crmRows.forEach(row=>{
      crmByThreadShop[String(row.thread_id)+'|'+String(row.shop_id)]=row;
    });
    const notesByThreadShop=Object.create(null);
    records_(ss,'ChatNotes').forEach(note=>{
      if(String(note.updated_by)!==String(u.user_id))return;
      const key=String(note.thread_id)+'|'+String(note.shop_id);
      (notesByThreadShop[key]||(notesByThreadShop[key]=[])).push(note);
    });
    Object.keys(notesByThreadShop).forEach(key=>{
      notesByThreadShop[key].sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')));
    });

    const quickReplies=records_(ss,'ChatQuickReplies')
      .filter(q=>String(q.owner_user_id)===String(u.user_id)&&String(q.owner_role)===String(u.role)&&String(q.shop_id||'')===(u.role==='vendor'?context.shopId:''))
      .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)||String(a.created_at).localeCompare(String(b.created_at)))
      .map(q=>({quickReplyId:q.quick_reply_id,title:q.title||q.keyword||'',keyword:chatQuickReplyKeyword_(q.keyword||q.title||''),category:String(q.category||'ทั่วไป'),message:q.message,sortOrder:Number(q.sort_order)||0,updatedAt:q.updated_at||''}));

    const validGroups=Object.create(null),threads=[];
    Object.keys(groups).forEach(threadId=>{
      const rows=groups[threadId],first=rows[0],last=rows[rows.length-1];
      const type=chatConversationType_(first),shopId=String(first.shop_id);
      const shop=shopById[shopId],peer=userById[String(first.customer_id)];
      if(!shop||!peer)return;
      const consistent=chatRowsConsistent_(rows);
      const validParticipants=consistent&&chatThreadSendersMatchMap_(rows,shop,peer,userById);
      const isCustomer=validParticipants&&chatThreadIsCustomerInitiated_(rows)&&chatPeerWasCustomer_(peer);
      const isVendorSupport=validParticipants&&chatThreadIsVendorSupport_(rows)&&peer.role==='vendor'&&String(peer.user_id)===String(shop.owner_user_id);
      if(context.role==='vendor'&&!isCustomer)return;
      if(context.role==='admin'&&mode==='official'){
        const isOfficial=shop.is_official===true||chatBool_(shop.is_official);
        if(!isCustomer||!isOfficial||!context.allowedShopIds||!context.allowedShopIds.has(shopId))return;
      }
      if(context.role==='admin'&&mode==='all'&&!isVendorSupport)return;

      validGroups[threadId]=rows;
      const participantRole=type==='vendor_admin'?'vendor':'customer';
      const peerPreferences=preferenceByUserId[String(peer.user_id)]||{};
      const avatarUrl=participantRole==='vendor'
        ?chatFirstProfileImage_(shop.logo_url,peerPreferences.avatar_url,peer.avatar_url,peer.avatarUrl,peer.profile_image,peer.profile_image_url,peer.photo_url,peer.photoUrl,peer.image_url,peer.imageUrl,peer.picture_url,peer.picture)
        :chatFirstProfileImage_(peerPreferences.avatar_url,peer.avatar_url,peer.avatarUrl,peer.profile_image,peer.profile_image_url,peer.photo_url,peer.photoUrl,peer.image_url,peer.imageUrl,peer.picture_url,peer.picture);

      let unread=0;
      const staffParticipantIds=new Set();
      rows.forEach(message=>{
        if(u.role==='admin'){
          if((type==='vendor_admin'?message.sender_role==='vendor':message.sender_role==='customer')&&!chatBool_(message.read_by_admin))unread++;
        }else if(type==='vendor_admin'){
          if(message.sender_role==='admin'&&!chatBool_(message.read_by_vendor))unread++;
        }else if(message.sender_role==='customer'&&!chatBool_(message.read_by_vendor))unread++;
        if(['admin','vendor'].includes(String(message.sender_role))&&message.sender_id)staffParticipantIds.add(String(message.sender_id));
      });

      const noteKey=threadId+'|'+shopId;
      const ownNotes=(notesByThreadShop[noteKey]||[]).map(note=>({noteId:note.note_id,note:String(note.note||''),updatedAt:note.updated_at||''}));
      const wallet=participantRole==='vendor'?Number(shop.balance||0):Number(peer.wallet_balance||0);
      const crm=crmByThreadShop[noteKey]||{};
      let tags=[];try{tags=JSON.parse(String(crm.tags_json||'[]'));}catch(ignore){tags=[];}
      if(!Array.isArray(tags))tags=[];
      const threadAssignees=Array.from(staffParticipantIds)
        .map(id=>userById[id])
        .filter(person=>person&&person.status==='active'&&['admin','vendor'].includes(String(person.role))&&(person.role!=='vendor'||String(person.user_id)===String(shop.owner_user_id)))
        .map(person=>({userId:String(person.user_id),name:person.name||person.username||person.email,role:String(person.role)}));
      const assignee=threadAssignees.find(item=>String(item.userId)===String(crm.assignee_id))||null;
      const item={
        threadId,customerId:first.customer_id,shopId:first.shop_id,
        shopName:shop.shop_name||'ร้านค้า',
        customerName:participantRole==='vendor'?(shop.shop_name||peer.name||'ผู้ขาย'):(peer.name||'ลูกค้า'),
        displayName:String(crm.display_name||''),
        crm:{
          displayName:String(crm.display_name||''),tags:tags.map(x=>String(x)),
          assigneeId:String(crm.assignee_id||''),assigneeName:assignee?.name||'',
          status:String(crm.status||''),rank:String(crm.rank||peer.rank||peer.customer_rank||''),
          promotionStatus:String(crm.promotion_status||''),blocked:chatBool_(crm.blocked),
          pinned:chatBool_(crm.pinned),hidden:chatBool_(crm.hidden),updatedAt:crm.updated_at||''
        },
        assignees:threadAssignees,username:String(peer.username||peer.email||''),
        rank:String(peer.rank||peer.customer_rank||crm.rank||''),customerPhone:peer.phone||'',
        customerEmail:peer.email||'',customerBalance:isFinite(wallet)?wallet:0,avatarUrl,
        participantRole,conversationType:type,
        latestText:String(last.message||'').trim()||(last.attachment_url?'ส่งรูปภาพ':'ข้อความ'),
        latestAttachment:last.attachment_url||'',latestAt:last.created_at||'',
        latestSenderRole:last.sender_role||'',unreadCount:unread,messageCount:rows.length,
        orderId:last.order_id||'',notes:ownNotes
      };
      if(!item.crm.hidden)threads.push(item);
    });
    threads.sort((a,b)=>
      (Number(!!b.crm.pinned)-Number(!!a.crm.pinned))||
      String(b.latestAt||'').localeCompare(String(a.latestAt||'')));

    // Vendor support stays separate from customer conversations.
    let supportThread=null;
    if(u.role==='vendor'){
      const supportEntry=Object.keys(groups).find(threadId=>{
        const rows=groups[threadId],shop=shopById[String(rows[0].shop_id)]||{},peer=userById[String(rows[0].customer_id)]||{};
        return chatThreadIsVendorSupport_(rows)&&chatThreadSendersMatchMap_(rows,shop,peer,userById)&&
          String(rows[0].shop_id)===context.shopId&&String(rows[0].customer_id)===context.vendorUserId;
      });
      if(supportEntry){
        const rows=groups[supportEntry],last=rows[rows.length-1];
        const admin=users.find(person=>person.role==='admin')||{};
        const adminPreferences=preferenceByUserId[String(admin.user_id)]||{};
        const adminAvatar=chatFirstProfileImage_(adminPreferences.avatar_url,admin.avatar_url,admin.avatarUrl,admin.profile_image,admin.profile_image_url,admin.photo_url,admin.photoUrl,admin.image_url,admin.imageUrl,admin.picture_url,admin.picture);
        let unread=0;rows.forEach(message=>{if(message.sender_role==='admin'&&!chatBool_(message.read_by_vendor))unread++;});
        supportThread={
          threadId:supportEntry,customerId:u.user_id,shopId:context.shopId,
          shopName:'ฝ่ายดูแล '+(platformBrandName_(ss)||'ระบบ'),customerName:admin.name||'ฝ่ายดูแล '+(platformBrandName_(ss)||'ระบบ'),
          customerPhone:'',customerEmail:'',customerBalance:0,avatarUrl:adminAvatar,
          participantRole:'admin',conversationType:'vendor_admin',
          latestText:String(last.message||'').trim()||(last.attachment_url?'ส่งรูปภาพ':'ข้อความ'),
          latestAttachment:last.attachment_url||'',latestAt:last.created_at||'',
          latestSenderRole:last.sender_role||'',unreadCount:unread,messageCount:rows.length,orderId:''
        };
      }
    }

    let selected=String(selectedThreadId||'');
    let selectedGroup=validGroups[selected]||null;
    if(!selectedGroup&&supportThread&&selected===supportThread.threadId)selectedGroup=groups[selected];
    const selectedFirst=selectedGroup&&selectedGroup[0];
    const selectedCRM=selectedFirst?crmByThreadShop[selected+'|'+String(selectedFirst.shop_id)]:null;
    if(chatBool_(selectedCRM&&selectedCRM.hidden)){selected='';selectedGroup=null;}
    if(!selectedGroup)selected='';

    const selectedThread=threads.find(item=>item.threadId===selected)||
      (supportThread&&supportThread.threadId===selected?supportThread:null);
    const pageSize=Math.max(10,Math.min(100,Number(historyLimit)||50));
    const before=String(historyBefore||'');
    let messageCandidates=selectedGroup||[];
    if(before)messageCandidates=messageCandidates.filter(message=>String(message.created_at||'')<before);
    const hasMoreMessages=messageCandidates.length>pageSize;
    const selectedPage=hasMoreMessages?messageCandidates.slice(-pageSize):messageCandidates.slice();
    const selectedMessages=selectedPage.map(message=>{
      const sender=userById[String(message.sender_id)]||{};
      const fallbackName=message.sender_role==='admin'?'เจ้าหน้าที่':message.sender_role==='vendor'?'ร้านค้า':'ลูกค้า';
      const linked=productById[String(message.product_id||'')];
      return {
        messageId:message.message_id,threadId:message.thread_id,shopId:message.shop_id,
        customerId:message.customer_id,orderId:message.order_id||'',
        productId:String(message.product_id||''),
        product:linked?Object.assign(publicProductBasic_(linked),{shopName:shopById[String(linked.shop_id)]?.shop_name||''}):null,
        senderId:message.sender_id,senderRole:message.sender_role,
        senderName:String(sender.name||sender.username||sender.email||fallbackName),
        message:String(message.message||''),attachmentUrl:message.attachment_url||'',
        conversationType:chatConversationType_(message),
        readByAdmin:chatBool_(message.read_by_admin),readByVendor:chatBool_(message.read_by_vendor),
        readByCustomer:chatBool_(message.read_by_customer),createdAt:message.created_at||''
      };
    });
    const selectedNotes=selectedThread&&selectedThread.participantRole==='customer'
      ?(selectedThread.notes||[]):[];
    const selectedAssignees=selectedThread?.assignees||[];
    return ok_({data:{
      scope:mode,currentUserId:u.user_id,currentUserRole:u.role,currentShopId:context.shopId||'',
      threads,supportThread,quickReplies,assignees:selectedAssignees,
      selectedThreadId:selected,selectedMessages,hasMoreMessages,notes:selectedNotes,
      customer:selectedThread?{
        userId:selectedThread.customerId,name:selectedThread.customerName,
        displayName:selectedThread.displayName||'',phone:selectedThread.customerPhone,
        email:selectedThread.customerEmail,balance:selectedThread.customerBalance,
        avatarUrl:selectedThread.avatarUrl,participantRole:selectedThread.participantRole,
        shopName:selectedThread.shopName,crm:selectedThread.crm
      }:null,
      unreadTotal:threads.reduce((sum,thread)=>sum+thread.unreadCount,0),serverTime:now_()
    }});
  }catch(e){return fail_(e);}
}
/** Customer-owned chat inbox for the storefront docked chat widget. Uses the existing ChatMessages sheet. */
function getCustomerChatWorkspaceData(token,selectedThreadId,targetShopId,contextProductId){
  try{
    const ss=db_(),u=auth_(token);requireRole_(u,['customer']);
    const messages=records_(ss,'ChatMessages').filter(m=>String(m.customer_id)===String(u.user_id)&&chatConversationType_(m)==='customer_shop').sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
    const groups={};messages.forEach(m=>{const key=String(m.thread_id||'');if(key)(groups[key]||(groups[key]=[])).push(m);});
    const users=records_(ss,'Users'),shops=records_(ss,'Shops'),products=records_(ss,'Products'),preferences=records_(ss,'AccountPreferences'),crmRows=records_(ss,'ChatCRM');
    const userById={},shopById={},productById={},preferenceByUserId={},customerChatPrefs={};
    users.forEach(x=>userById[String(x.user_id)]=x);shops.forEach(x=>shopById[String(x.shop_id)]=x);products.forEach(x=>productById[String(x.product_id)]=x);preferences.forEach(x=>preferenceByUserId[String(x.user_id)]=x);
    crmRows.filter(x=>String(x.owner_user_id)===String(u.user_id)&&String(x.owner_role)==='customer').forEach(x=>customerChatPrefs[String(x.thread_id)]={muted:chatBool_(x.muted),blocked:chatBool_(x.blocked)});
    const customerPreferenceFor=threadId=>customerChatPrefs[String(threadId)]||{muted:false,blocked:false};
    const validGroups={};
    Object.keys(groups).forEach(threadId=>{
      const rows=groups[threadId],first=rows[0],shop=shopById[String(first.shop_id)];
      if(!shop||String(first.customer_id)!==String(u.user_id)||!chatThreadIsCustomerInitiated_(rows)||!chatThreadSendersAreValid_(ss,rows,shop))return;
      validGroups[threadId]=rows;
    });
    const productForRows=rows=>{
      for(let i=rows.length-1;i>=0;i--){const id=String(rows[i].product_id||'');if(id&&productById[id]){const p=productById[id];return Object.assign(publicProductBasic_(p),{shopName:shopById[String(p.shop_id)]?.shop_name||''});}}
      return null;
    };
    const shopAvatar=shop=>{
      const owner=userById[String(shop.owner_user_id)]||{},pref=preferenceByUserId[String(owner.user_id)]||{};
      return chatFirstProfileImage_(shop.logo_url,pref.avatar_url,owner.avatar_url,owner.avatarUrl,owner.profile_image,owner.profile_image_url,owner.photo_url,owner.photoUrl,owner.image_url,owner.imageUrl,owner.picture_url,owner.picture);
    };
    const threads=Object.keys(validGroups).map(threadId=>{
      const rows=validGroups[threadId],first=rows[0],last=rows[rows.length-1],shop=shopById[String(first.shop_id)]||{};
      const unread=rows.filter(m=>String(m.sender_role)!=='customer'&&!chatBool_(m.read_by_customer)).length;
      const customerPref=customerPreferenceFor(threadId);return {threadId,shopId:String(shop.shop_id||first.shop_id),shopName:String(shop.shop_name||'ร้านค้า'),shopDescription:String(shop.description||''),avatarUrl:shopAvatar(shop),shopLogoUrl:String(shop.logo_url||''),shopCoverUrl:String(shop.cover_url||''),shopStatus:String(shop.status||''),latestText:String(last.message||'').trim()||(last.attachment_url?'ส่งไฟล์แนบ':'ข้อความ'),latestAttachment:last.attachment_url||'',latestAt:last.created_at||'',latestSenderRole:last.sender_role||'',unreadCount:customerPref.muted?0:unread,muted:customerPref.muted,blocked:customerPref.blocked,messageCount:rows.length,product:productForRows(rows)};
    }).sort((a,b)=>String(b.latestAt).localeCompare(String(a.latestAt)));
    let selected=String(selectedThreadId||''),selectedShop=null,selectedRows=validGroups[selected]||null,selectedThread=null;
    // When a customer opens the chat from a product page, reuse the existing shop thread
    // rather than displaying an empty placeholder for a conversation that already exists.
    if(!selectedRows&&targetShopId){const candidateShop=shopById[String(targetShopId)];if(candidateShop){const canonical='CHAT-'+u.user_id+'-'+String(candidateShop.shop_id);if(!selected||selected===canonical){selected=canonical;selectedRows=validGroups[canonical]||null;}}}
    if(selectedRows){
      const first=selectedRows[0];selectedShop=shopById[String(first.shop_id)]||null;
      if(!selectedShop||String(first.customer_id)!==String(u.user_id))throw new Error('ไม่มีสิทธิ์เข้าถึงบทสนทนานี้');
      // Mark only messages in the open thread as read for this customer.
      const sheet=ss.getSheetByName('ChatMessages'),values=sheet.getDataRange().getValues(),headers=values[0].map(String),idCol=headers.indexOf('message_id'),readCol=headers.indexOf('read_by_customer');
      if(idCol>=0&&readCol>=0){const unreadIds=new Set(selectedRows.filter(m=>String(m.sender_role)!=='customer'&&!chatBool_(m.read_by_customer)).map(m=>String(m.message_id)));unreadIds.forEach(messageId=>updateById_(ss,'ChatMessages','message_id',messageId,{read_by_customer:true}));}
      selectedRows=chatRowsForThread_(ss,selected);
      const product=productForRows(selectedRows),last=selectedRows[selectedRows.length-1],shop=selectedShop;
      const customerPref=customerPreferenceFor(selected);selectedThread={threadId:selected,shopId:String(shop.shop_id),shopName:String(shop.shop_name||'ร้านค้า'),shopDescription:String(shop.description||''),avatarUrl:shopAvatar(shop),shopLogoUrl:String(shop.logo_url||''),shopCoverUrl:String(shop.cover_url||''),shopStatus:String(shop.status||''),latestText:String(last?.message||'').trim()||(last?.attachment_url?'ส่งไฟล์แนบ':'ข้อความ'),latestAttachment:last?.attachment_url||'',latestAt:last?.created_at||'',latestSenderRole:last?.sender_role||'',unreadCount:0,muted:customerPref.muted,blocked:customerPref.blocked,messageCount:selectedRows.length,product};
      const openedThread=threads.find(t=>String(t.threadId)===selected);if(openedThread)openedThread.unreadCount=0;
    }else if(targetShopId){
      selectedShop=shopById[String(targetShopId)];
      if(!selectedShop||selectedShop.status!=='approved')throw new Error('ร้านค้านี้ยังไม่พร้อมรับการติดต่อ');
      const canonical='CHAT-'+u.user_id+'-'+String(selectedShop.shop_id);
      if(selected&&selected!==canonical)throw new Error('รหัสบทสนทนาไม่ถูกต้อง');
      selected=canonical;
      let product=null;
      if(contextProductId){const p=productById[String(contextProductId)];if(!p||String(p.shop_id)!==String(selectedShop.shop_id)||p.status!=='active')throw new Error('ไม่พบสินค้าที่ต้องการสอบถาม');product=Object.assign(publicProductBasic_(p),{shopName:selectedShop.shop_name||''});}
      const customerPref=customerPreferenceFor(selected);selectedThread={threadId:selected,shopId:String(selectedShop.shop_id),shopName:String(selectedShop.shop_name||'ร้านค้า'),shopDescription:String(selectedShop.description||''),avatarUrl:shopAvatar(selectedShop),shopLogoUrl:String(selectedShop.logo_url||''),shopCoverUrl:String(selectedShop.cover_url||''),shopStatus:String(selectedShop.status||''),latestText:'เริ่มต้นบทสนทนา',latestAttachment:'',latestAt:'',latestSenderRole:'',unreadCount:0,muted:customerPref.muted,blocked:customerPref.blocked,messageCount:0,product};
    }else{selected='';}
    const selectedMessages=(selectedRows||[]).map(m=>{
      const sender=userById[String(m.sender_id)]||{};
      const linked=productById[String(m.product_id||'')];return {messageId:String(m.message_id),threadId:String(m.thread_id),shopId:String(m.shop_id),customerId:String(m.customer_id),orderId:String(m.order_id||''),productId:String(m.product_id||''),product:linked?Object.assign(publicProductBasic_(linked),{shopName:shopById[String(linked.shop_id)]?.shop_name||''}):null,senderId:String(m.sender_id),senderRole:String(m.sender_role),senderName:String(sender.name||sender.username||(m.sender_role==='vendor'?'ร้านค้า':'เจ้าของระบบ')),message:String(m.message||''),attachmentUrl:String(m.attachment_url||''),createdAt:m.created_at||'',readByCustomer:chatBool_(m.read_by_customer)};
    });
    const unreadTotal=threads.reduce((sum,t)=>sum+Number(t.unreadCount||0),0);
    return ok_({data:{threads,selectedThreadId:selected,selectedThread,selectedMessages,unreadTotal,serverTime:now_()}});
  }catch(e){return fail_(e);}
}


/** Customer sends multiple catalog products into one existing/new shop conversation. Each product is stored as a ChatMessages row. */
function sendCustomerChatProductInquiries(token,form){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(10000);
    const ss=db_(),u=auth_(token);requireRole_(u,['customer']);
    const shopId=String(form&&form.shopId||'').trim(),shop=findBy_(ss,'Shops','shop_id',shopId);
    if(!shop||shop.status!=='approved')throw new Error('ไม่พบร้านค้าหรือร้านค้านี้ไม่พร้อมรับการติดต่อ');
    const threadId='CHAT-'+u.user_id+'-'+shopId;
    if(form&&form.threadId&&String(form.threadId)!==threadId)throw new Error('รหัสห้องสนทนาไม่ถูกต้อง');
    const ids=Array.isArray(form&&form.productIds)?Array.from(new Set(form.productIds.map(x=>String(x||'').trim()).filter(Boolean))):[];
    if(!ids.length)throw new Error('กรุณาเลือกสินค้าอย่างน้อย 1 รายการ');
    if(ids.length>20)throw new Error('แนบสินค้าได้ครั้งละไม่เกิน 20 รายการ');
    const existing=chatRowsForThread_(ss,threadId);
    if(existing.length&&(!chatThreadIsCustomerInitiated_(existing)||!chatThreadSendersAreValid_(ss,existing,shop)||String(existing[0].customer_id)!==String(u.user_id)||String(existing[0].shop_id)!==shopId))throw new Error('ไม่สามารถเข้าถึงบทสนทนานี้ได้');
    ensureChatCRMFields_(ss);
    if(chatContactIsBlocked_(ss,threadId,shopId,u.user_id))throw new Error('คุณหรือร้านค้านี้บล็อกการสนทนาอยู่ กรุณาปลดบล็อกก่อนส่งสินค้า');
    const allProducts=records_(ss,'Products'),chosen=ids.map(id=>allProducts.find(p=>String(p.product_id)===id));
    if(chosen.some(p=>!p||String(p.shop_id)!==shopId||String(p.status)!=='active'))throw new Error('มีสินค้าที่ไม่พร้อมขายหรือไม่ได้อยู่ในร้านค้านี้ กรุณาเลือกใหม่');
    const now=now_(),results=[];
    chosen.forEach(p=>{
      const messageId=id_('MSG');
      append_(ss,'ChatMessages',{message_id:messageId,thread_id:threadId,shop_id:shopId,customer_id:u.user_id,order_id:'',product_id:p.product_id,sender_id:u.user_id,sender_role:'customer',message:'สอบถามสินค้านี้',attachment_url:'',read_by_admin:false,read_by_vendor:false,read_by_customer:true,created_at:now,conversation_type:'customer_shop'});
      results.push({messageId,productId:p.product_id,name:p.name,price:Number(p.price)||0});
    });
    logActivity_(ss,u.user_id,u.role,'SEND_CHAT_PRODUCT_INQUIRIES',{threadId,shopId,count:results.length});
    return ok_({threadId,count:results.length,products:results});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(ignore){}}
}

/** Customer-owned per-shop notification and block preferences, stored in the existing ChatCRM sheet. */
function saveCustomerChatPreference(token,threadId,shopId,action,value){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(8000);
    const ss=db_(),u=auth_(token);requireRole_(u,['customer']);
    const tid=String(threadId||'').trim(),sid=String(shopId||'').trim(),mode=String(action||'').trim();
    if(!sid||tid!=='CHAT-'+u.user_id+'-'+sid)throw new Error('รหัสห้องสนทนาไม่ถูกต้อง');
    const shop=findBy_(ss,'Shops','shop_id',sid);if(!shop)throw new Error('ไม่พบร้านค้า');
    if(!['muted','blocked'].includes(mode))throw new Error('ประเภทการตั้งค่าไม่ถูกต้อง');
    ensureChatCRMFields_(ss);
    const sh=ss.getSheetByName('ChatCRM');
    const existing=records_(ss,'ChatCRM').find(x=>String(x.thread_id)===tid&&String(x.shop_id)===sid&&String(x.customer_id)===String(u.user_id)&&String(x.owner_user_id)===String(u.user_id)&&String(x.owner_role)==='customer');
    const payload={thread_id:tid,shop_id:sid,customer_id:u.user_id,owner_user_id:u.user_id,owner_role:'customer',display_name:String(existing&&existing.display_name||''),tags_json:String(existing&&existing.tags_json||'[]'),assignee_id:'',status:'',rank:'',promotion_status:'',blocked:chatBool_(existing&&existing.blocked),pinned:chatBool_(existing&&existing.pinned),hidden:chatBool_(existing&&existing.hidden),muted:chatBool_(existing&&existing.muted),updated_at:now_()};
    payload[mode]=value===true||String(value)==='true';
    if(existing)updateById_(ss,'ChatCRM','crm_id',String(existing.crm_id),payload);else append_(ss,'ChatCRM',Object.assign({crm_id:id_('CRM')},payload));
    logActivity_(ss,u.user_id,u.role,mode==='muted'?(payload.muted?'MUTE_CUSTOMER_CHAT_SHOP':'UNMUTE_CUSTOMER_CHAT_SHOP'):(payload.blocked?'BLOCK_CUSTOMER_CHAT_SHOP':'UNBLOCK_CUSTOMER_CHAT_SHOP'),{threadId:tid,shopId:sid});
    return ok_({threadId:tid,preference:{muted:payload.muted,blocked:payload.blocked,updatedAt:payload.updated_at}});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(ignore){}}
}

function chatFirstProfileImage_(...values){
  for(const value of values){
    if(value===null||value===undefined)continue;
    let candidate=value;
    if(typeof candidate==='object')candidate=candidate.url||candidate.src||candidate.imageUrl||candidate.image_url||candidate.photoUrl||candidate.photo_url||candidate.fileUrl||candidate.file_url||candidate.fileId||candidate.file_id||'';
    candidate=String(candidate||'').trim();
    if(/^https:\/\//i.test(candidate))return candidate;
  }
  return '';
}
function chatBool_(value){return value===true||String(value).toLowerCase()==='true'||String(value)==='1';}
function markCustomerChatMessagesRead_(ss,customerId){
  const sh=ss.getSheetByName('ChatMessages');
  if(!sh||sh.getLastRow()<2)return 0;
  const values=sh.getDataRange().getValues(),headers=values[0].map(String);
  const customerCol=headers.indexOf('customer_id'),senderCol=headers.indexOf('sender_role'),readCol=headers.indexOf('read_by_customer');
  if(customerCol<0||senderCol<0||readCol<0)return 0;
  let marked=0;
  for(let r=1;r<values.length;r++){
    if(String(values[r][customerCol])===String(customerId)&&String(values[r][senderCol])!=='customer'&&!chatBool_(values[r][readCol])){
      updateById_(ss,'ChatMessages','message_id',String(values[r][headers.indexOf('message_id')]),{read_by_customer:true});marked++;
    }
  }
  return marked;
}

function markChatThreadRead(token,threadId,scope){
  try{
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const rows=chatThreadMessages_(ss,u,String(threadId),scope),type=chatConversationType_(rows[0]);
    const sh=ss.getSheetByName('ChatMessages'),values=sh.getDataRange().getValues(),headers=values[0].map(String),idCol=headers.indexOf('message_id');
    const readField=u.role==='admin'?'read_by_admin':'read_by_vendor',readCol=headers.indexOf(readField);
    if(readCol<0||idCol<0)throw new Error('โครงสร้างตารางข้อความไม่ถูกต้อง กรุณาอัปเดตฐานข้อมูลเป็น schema ล่าสุด');
    const unreadIds=new Set(rows.filter(m=>{
      if(u.role==='admin')return (type==='vendor_admin'?m.sender_role==='vendor':m.sender_role==='customer')&&!chatBool_(m.read_by_admin);
      return (type==='vendor_admin'?m.sender_role==='admin':m.sender_role==='customer')&&!chatBool_(m.read_by_vendor);
    }).map(m=>String(m.message_id)));
    unreadIds.forEach(messageId=>updateById_(ss,'ChatMessages','message_id',messageId,{[readField]:true}));
    return ok_({marked:unreadIds.size});
  }catch(e){return fail_(e);}
}
/**
 * Sender-only message deletion. A message can be deleted only within two minutes.
 * Rows remain in the existing ChatMessages sheet; no new table is created.
 */
function deleteChatMessage(token,messageId,threadId,scope){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(10000);
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const id=String(messageId||''),tid=String(threadId||'');
    if(!id||!tid)throw new Error('ข้อมูลข้อความไม่ครบถ้วน');
    const permittedRows=chatThreadMessages_(ss,u,tid,scope);
    const target=permittedRows.find(m=>String(m.message_id)===id);
    if(!target)throw new Error('ไม่พบข้อความหรือไม่มีสิทธิ์เข้าถึง');
    if(String(target.sender_id)!==String(u.user_id)||String(target.sender_role)!==String(u.role)){
      throw new Error('ลบได้เฉพาะข้อความที่คุณส่งเอง');
    }
    const created=target.created_at instanceof Date?target.created_at:new Date(target.created_at);
    if(Number.isNaN(created.getTime()))throw new Error('ไม่สามารถตรวจสอบเวลาส่งข้อความได้');
    const age=Date.now()-created.getTime();
    if(age<0||age>120000)throw new Error('ข้อความนี้ส่งเกิน 2 นาทีแล้ว ไม่สามารถลบได้');
    const sh=ss.getSheetByName('ChatMessages');
    if(!sh)throw new Error('ไม่พบตารางข้อความ');
    if(!deleteById_(ss,'ChatMessages','message_id',id))throw new Error('ข้อความนี้ถูกลบไปแล้ว');
    logActivity_(ss,u.user_id,u.role,'DELETE_CHAT_MESSAGE',{threadId:tid,messageId:id});
    return ok_({deleted:true,messageId:id});
  }catch(e){return fail_(e);}
  finally{try{lock.releaseLock();}catch(ignore){}}
}

function saveChatNote(token,threadId,note,scope,noteId){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(8000);const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const rows=chatThreadMessages_(ss,u,String(threadId),scope);const first=rows[0];if(chatConversationType_(first)!=='customer_shop')throw new Error('บันทึกโน้ตได้เฉพาะบทสนทนากับลูกค้า');
    const value=clean_(note,3000);if(!value)throw new Error('กรุณากรอกข้อความโน้ต');
    const sh=ensureChatNotesSheet_(ss),id=String(noteId||'');
    if(id){
      const existing=records_(ss,'ChatNotes').find(n=>String(n.note_id)===id&&String(n.thread_id)===String(threadId)&&String(n.shop_id)===String(first.shop_id)&&String(n.updated_by)===String(u.user_id));
      if(!existing)throw new Error('ไม่พบโน้ตหรือไม่มีสิทธิ์แก้ไข');
      updateById_(ss,'ChatNotes','note_id',id,{note:value,updated_at:now_()});
    }else append_(ss,'ChatNotes',{note_id:id_('NOTE'),thread_id:String(threadId),shop_id:first.shop_id,customer_id:first.customer_id,note:value,updated_by:u.user_id,updated_at:now_()});
    logActivity_(ss,u.user_id,u.role,id?'EDIT_CHAT_NOTE':'ADD_CHAT_NOTE',{threadId:String(threadId),noteId:id});
    return ok_({note:value,noteId:id||'',updatedAt:now_()});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}
}
/**
 * Saves per-inbox conversation preferences. Pin and hide are private to the
 * authenticated inbox owner; hide never deletes shared ChatMessages rows.
 * Block applies only to customer-initiated shop conversations.
 */
function saveChatThreadPreference(token,threadId,action,value,scope){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(8000);
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const tid=String(threadId||'').trim(),mode=String(action||'').trim();
    if(!tid)throw new Error('ไม่พบรหัสห้องสนทนา');
    if(!['pinned','hidden','blocked'].includes(mode))throw new Error('ประเภทการเปลี่ยนแปลงไม่ถูกต้อง');
    const rows=chatThreadMessages_(ss,u,tid,scope),first=rows[0];
    const type=chatConversationType_(first);
    if(mode==='blocked'&&type!=='customer_shop')throw new Error('บล็อกได้เฉพาะบทสนทนากับลูกค้า');
    const shopId=String(first.shop_id),customerId=String(first.customer_id);
    const sh=ensureChatCRMFields_(ss);
    const existing=records_(ss,'ChatCRM').find(x=>String(x.thread_id)===tid&&String(x.shop_id)===shopId&&String(x.customer_id)===customerId&&String(x.owner_user_id)===String(u.user_id)&&String(x.owner_role)===String(u.role));
    const payload={
      thread_id:tid,shop_id:shopId,customer_id:customerId,
      owner_user_id:u.user_id,owner_role:u.role,
      display_name:String(existing&&existing.display_name||''),
      tags_json:String(existing&&existing.tags_json||'[]'),
      assignee_id:String(existing&&existing.assignee_id||''),
      status:String(existing&&existing.status||''),
      rank:String(existing&&existing.rank||''),
      promotion_status:String(existing&&existing.promotion_status||''),
      blocked:chatBool_(existing&&existing.blocked),
      pinned:chatBool_(existing&&existing.pinned),
      hidden:chatBool_(existing&&existing.hidden),
      updated_at:now_()
    };
    payload[mode]=value===true||String(value)==='true';
    if(existing)updateById_(ss,'ChatCRM','crm_id',String(existing.crm_id),payload);
    else append_(ss,'ChatCRM',Object.assign({crm_id:id_('CRM')},payload));
    const actionName=mode==='pinned'?(payload.pinned?'PIN_CHAT_THREAD':'UNPIN_CHAT_THREAD'):
      mode==='hidden'?(payload.hidden?'HIDE_CHAT_THREAD':'RESTORE_CHAT_THREAD'):
      (payload.blocked?'BLOCK_CHAT_CONTACT':'UNBLOCK_CHAT_CONTACT');
    logActivity_(ss,u.user_id,u.role,actionName,{threadId:tid,shopId,customerId});
    return ok_({threadId:tid,preference:{pinned:payload.pinned,hidden:payload.hidden,blocked:payload.blocked,updatedAt:payload.updated_at}});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(ignore){}}
}

function saveChatCRM(token,threadId,form,scope){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(8000);
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const rows=chatThreadMessages_(ss,u,String(threadId),scope);
    if(chatConversationType_(rows[0])!=='customer_shop')throw new Error('แก้ไขข้อมูล CRM ได้เฉพาะบทสนทนากับลูกค้า');
    const first=rows[0],shopId=String(first.shop_id),customerId=String(first.customer_id);
    const displayName=clean_(form&&form.displayName,120);
    let tags=Array.isArray(form&&form.tags)?form.tags:String(form&&form.tags||'').split(',');
    tags=tags.map(x=>clean_(x,40)).filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i).slice(0,12);
    const sh=ensureChatCRMFields_(ss);
    const existing=records_(ss,'ChatCRM').find(x=>String(x.thread_id)===String(threadId)&&String(x.shop_id)===shopId&&String(x.customer_id)===customerId&&String(x.owner_user_id)===String(u.user_id)&&String(x.owner_role)===String(u.role));
    const hasStatus=!!(form&&Object.prototype.hasOwnProperty.call(form,'status'));
    const status=hasStatus?String(form.status==null?'':form.status).trim():String(existing&&existing.status||'');
    if(!['','pending','done'].includes(status))throw new Error('สถานะสนทนาไม่ถูกต้อง');
    const requestedAssignee=String(form&&form.assigneeId||'');
    let assigneeId='';
    if(requestedAssignee){
      const assignee=findBy_(ss,'Users','user_id',requestedAssignee);
      const participantStaffIds=new Set(rows.filter(m=>['admin','vendor'].includes(String(m.sender_role))).map(m=>String(m.sender_id||'')).filter(Boolean));
      if(!assignee||assignee.status!=='active'||!['admin','vendor'].includes(String(assignee.role))||!participantStaffIds.has(String(assignee.user_id)))throw new Error('ผู้รับผิดชอบต้องเป็นเจ้าหน้าที่หรือผู้ขายที่มีส่วนร่วมในบทสนทนานี้และยังเปิดใช้งาน');
      if(assignee.role==='vendor'){
        const ownShop=findBy_(ss,'Shops','owner_user_id',assignee.user_id);
        if(!ownShop||String(ownShop.shop_id)!==shopId)throw new Error('ผู้ขายที่รับผิดชอบต้องเป็นเจ้าของร้านของบทสนทนานี้');
      }
      if(u.role==='vendor'&&requestedAssignee!==String(u.user_id))throw new Error('ร้านค้าสามารถมอบหมายให้บัญชีของร้านตนเองเท่านั้น');
      assigneeId=String(assignee.user_id);
    }
    const rank=form&&form.rank!==undefined?clean_(form.rank,40):String(existing&&existing.rank||'');
    const promotionStatus=form&&form.promotionStatus!==undefined?clean_(form.promotionStatus,30):String(existing&&existing.promotion_status||'');
    const blocked=form&&form.blocked!==undefined?(form.blocked===true||String(form.blocked)==='true'):chatBool_(existing&&existing.blocked);
    const payload={thread_id:String(threadId),shop_id:shopId,customer_id:customerId,owner_user_id:u.user_id,owner_role:u.role,display_name:displayName,tags_json:JSON.stringify(tags),assignee_id:assigneeId,status,rank,promotion_status:promotionStatus,blocked,updated_at:now_()};
    if(existing)updateById_(ss,'ChatCRM','crm_id',String(existing.crm_id),payload);
    else append_(ss,'ChatCRM',Object.assign({crm_id:id_('CRM')},payload));
    logActivity_(ss,u.user_id,u.role,'SAVE_CHAT_CRM',{threadId:String(threadId),status,tagsCount:tags.length,blocked});
    const assignee=assigneeId?findBy_(ss,'Users','user_id',assigneeId):null;
    return ok_({crm:{displayName,tags,assigneeId,assigneeName:assignee?(assignee.name||assignee.username||assignee.email):'',status,rank,promotionStatus,blocked,updatedAt:payload.updated_at}});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}
}

function setChatContactBlocked(token,threadId,blocked,scope){
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(8000);
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    ensureChatCRMFields_(ss);
    const rows=chatThreadMessages_(ss,u,String(threadId),scope);
    if(chatConversationType_(rows[0])!=='customer_shop')throw new Error('บล็อกได้เฉพาะผู้ติดต่อที่เป็นลูกค้า');
    const first=rows[0],shopId=String(first.shop_id),customerId=String(first.customer_id);
    const existing=records_(ss,'ChatCRM').find(x=>String(x.thread_id)===String(threadId)&&String(x.shop_id)===shopId&&String(x.customer_id)===customerId&&String(x.owner_user_id)===String(u.user_id)&&String(x.owner_role)===String(u.role));
    const payload={thread_id:String(threadId),shop_id:shopId,customer_id:customerId,owner_user_id:u.user_id,owner_role:u.role,blocked:blocked===true||String(blocked)==='true',updated_at:now_()};
    if(existing)updateById_(ss,'ChatCRM','crm_id',String(existing.crm_id),payload);
    else append_(ss,'ChatCRM',Object.assign({crm_id:id_('CRM'),display_name:'',tags_json:'[]',assignee_id:'',status:'',rank:'',promotion_status:''},payload));
    logActivity_(ss,u.user_id,u.role,payload.blocked?'BLOCK_CHAT_CONTACT':'UNBLOCK_CHAT_CONTACT',{threadId:String(threadId),customerId});
    return ok_({blocked:payload.blocked});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}
}

function deleteChatNote(token,threadId,noteId,scope){
  const lock=LockService.getScriptLock();try{lock.waitLock(8000);const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);const rows=chatThreadMessages_(ss,u,String(threadId),scope);if(chatConversationType_(rows[0])!=='customer_shop')throw new Error('ลบโน้ตได้เฉพาะบทสนทนากับลูกค้า');const n=records_(ss,'ChatNotes').find(x=>String(x.note_id)===String(noteId)&&String(x.thread_id)===String(threadId)&&String(x.shop_id)===String(rows[0].shop_id)&&String(x.updated_by)===String(u.user_id));if(!n)throw new Error('ไม่พบโน้ตหรือไม่มีสิทธิ์ลบ');deleteById_(ss,'ChatNotes','note_id',String(noteId));logActivity_(ss,u.user_id,u.role,'DELETE_CHAT_NOTE',{threadId:String(threadId),noteId:String(noteId)});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}
}
function chatQuickReplyKeyword_(value){
  // Strip legacy slash/semicolon prefixes so existing saved shortcuts remain usable as plain keywords.
  return clean_(value,60).trim().replace(/^[\/;]+/,'').trim();
}
function saveChatQuickReply(token,form,scope){
  const lock=LockService.getScriptLock();try{
    lock.waitLock(8000);const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);
    const keyword=chatQuickReplyKeyword_(form&&form.keyword||form&&form.title),title=keyword,message=clean_(form&&form.message,2000),category=clean_(form&&form.category,60)||'ทั่วไป';
    if(!keyword||!/^\S{1,60}$/.test(keyword))throw new Error('กรุณาระบุ Keyword เป็นคำเดียว ไม่ต้องใส่ / หรือ ; และห้ามมีช่องว่าง');
    if(!message)throw new Error('กรุณากรอกข้อความตอบกลับแบบเต็ม');
    const shop=u.role==='vendor'?findBy_(ss,'Shops','owner_user_id',u.user_id):null;if(u.role==='vendor'&&!shop)throw new Error('ไม่พบร้านค้าของบัญชีนี้');
    const ownerShopId=shop?String(shop.shop_id):'',id=String(form&&form.quickReplyId||''),rows=records_(ss,'ChatQuickReplies');
    const duplicate=rows.find(q=>String(q.owner_user_id)===String(u.user_id)&&String(q.owner_role)===String(u.role)&&String(q.shop_id||'')===ownerShopId&&chatQuickReplyKeyword_(q.keyword||q.title).toLowerCase()===keyword.toLowerCase()&&String(q.quick_reply_id)!==id);
    if(duplicate)throw new Error('คำย่อนี้มีอยู่แล้ว กรุณาใช้คำอื่น');
    const obj={owner_user_id:u.user_id,owner_role:u.role,shop_id:ownerShopId,title,keyword,message,category,sort_order:Number(form&&form.sortOrder)||0,updated_at:now_()};
    let savedId=id;
    if(id){const existing=rows.find(q=>String(q.quick_reply_id)===id&&String(q.owner_user_id)===String(u.user_id)&&String(q.owner_role)===String(u.role)&&String(q.shop_id||'')===ownerShopId);if(!existing)throw new Error('ไม่พบคีย์เวิร์ดหรือไม่มีสิทธิ์แก้ไข');updateById_(ss,'ChatQuickReplies','quick_reply_id',id,obj);}
    else{savedId=id_('QRP');append_(ss,'ChatQuickReplies',Object.assign({quick_reply_id:savedId,created_at:now_()},obj));}
    logActivity_(ss,u.user_id,u.role,id?'EDIT_CHAT_QUICK_REPLY':'ADD_CHAT_QUICK_REPLY',{quickReplyId:savedId,keyword,category});
    return ok_({quickReply:{quickReplyId:savedId,keyword,category,message,sortOrder:obj.sort_order,updatedAt:obj.updated_at}});
  }catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}
}
function deleteChatQuickReply(token,quickReplyId){
  try{const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor']);const shop=u.role==='vendor'?findBy_(ss,'Shops','owner_user_id',u.user_id):null;if(u.role==='vendor'&&!shop)throw new Error('ไม่พบร้านค้าของบัญชีนี้');const ownerShopId=shop?String(shop.shop_id):'';const q=records_(ss,'ChatQuickReplies').find(x=>String(x.quick_reply_id)===String(quickReplyId)&&String(x.owner_user_id)===String(u.user_id)&&String(x.owner_role)===String(u.role)&&String(x.shop_id||'')===ownerShopId);if(!q)throw new Error('ไม่พบข้อความตอบกลับด่วนหรือไม่มีสิทธิ์ลบ');deleteById_(ss,'ChatQuickReplies','quick_reply_id',String(quickReplyId));logActivity_(ss,u.user_id,u.role,'DELETE_CHAT_QUICK_REPLY',{quickReplyId:String(quickReplyId)});return ok_({});}catch(e){return fail_(e);}
}

function uploadChatAttachment(token,dataUrl,fileName){
  try{
    const ss=db_(),u=auth_(token);requireRole_(u,['admin','vendor','customer']);
    const match=String(dataUrl||'').match(/^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/i);
    if(!match)throw new Error('รองรับรูปภาพ JPG, PNG, WEBP และวิดีโอ MP4, WEBM, MOV เท่านั้น');
    const mime=String(dataUrl).match(/^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|webm|quicktime));/i)[1].toLowerCase();
    const isVideo=mime.indexOf('video/')===0;
    const bytes=Utilities.base64Decode(match[2]);
    if(isVideo&&bytes.length>10*1024*1024)throw new Error('วิดีโอต้องมีขนาดไม่เกิน 10 MB');
    if(!isVideo&&bytes.length>APP_CONFIG.MAX_IMAGE_BYTES)throw new Error('รูปภาพต้องมีขนาดไม่เกิน 3 MB');
    const ext=mime==='image/jpeg'?'jpg':mime==='video/quicktime'?'mov':mime.split('/')[1];
    const file=driveFolderForUser_(u).createFile(Utilities.newBlob(bytes,mime,clean_(fileName||('chat.'+ext),100))).setName('NOVA-CHAT-'+id_(isVideo?'VID':'IMG')+'.'+ext);
    try{file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);}catch(err){file.setTrashed(true);throw new Error('ไม่สามารถเปิดสิทธิ์ดูไฟล์แนบผ่านลิงก์ได้ โปรดตรวจสอบนโยบาย Google Drive');}
    const url=isVideo?'https://drive.google.com/file/d/'+file.getId()+'/preview?kind=video':'https://drive.google.com/uc?export=view&id='+file.getId();
    return ok_({url,fileId:file.getId(),kind:isVideo?'video':'image'});
  }catch(e){return fail_(e);}
}

function createReturnRequest(token,form){try{const ss=db_(),u=auth_(token);requireRole_(u,['customer']);const order=findBy_(ss,'Orders','order_id',String(form.orderId));if(!order||order.customer_id!==u.user_id)throw new Error('ไม่พบคำสั่งซื้อ');if(order.status!=='completed')throw new Error('สามารถขอคืนสินค้าได้หลังจากคำสั่งซื้อสำเร็จ/ได้รับสินค้าแล้วเท่านั้น');if(records_(ss,'ReturnRequests').some(r=>r.order_id===order.order_id&&!['rejected'].includes(r.status)))throw new Error('คำสั่งซื้อนี้มีคำขอคืนสินค้าอยู่แล้ว');append_(ss,'ReturnRequests',{return_id:id_('RET'),order_id:order.order_id,customer_id:u.user_id,shop_id:order.shop_id,reason:clean_(form.reason,150),details:clean_(form.details,1500),evidence_url:clean_(form.evidenceUrl,1000),refund_amount:Number(order.total_amount)||0,status:'requested',admin_note:'',restock_done:false,created_at:now_(),updated_at:now_()});logActivity_(ss,u.user_id,u.role,'REQUEST_RETURN',{orderId:order.order_id});return ok_({});}catch(e){return fail_(e);}}
function processReturnRequest(token,returnId,status,note){const lock=LockService.getScriptLock();try{lock.waitLock(15000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const r=findBy_(ss,'ReturnRequests','return_id',String(returnId));if(!r)throw new Error('ไม่พบคำขอคืนสินค้า');const allowed=['approved','rejected','received','refunded'];if(!allowed.includes(status))throw new Error('สถานะไม่ถูกต้อง');if(status===r.status)return ok_({message:'รายการนี้อยู่ในสถานะดังกล่าวแล้ว'});const transitions={requested:['approved','rejected'],approved:['received','rejected'],received:['refunded'],rejected:[],refunded:[]};if(!(transitions[r.status]||[]).includes(status))throw new Error('ไม่สามารถเปลี่ยนสถานะคำขอนี้ได้');const order=findBy_(ss,'Orders','order_id',r.order_id);if(status==='received'&&String(r.restock_done)!=='true'){if(order)restoreOrderStock_(ss,order,u.user_id);updateById_(ss,'ReturnRequests','return_id',r.return_id,{restock_done:true});}if(status==='refunded'){if(!order)throw new Error('ไม่พบคำสั่งซื้อสำหรับคืนเงิน');const pay=findBy_(ss,'Payments','order_id',r.order_id);if(!pay||pay.status!=='paid')throw new Error('ต้องตรวจสอบว่ายอดชำระถูกบันทึกว่าได้รับเงินจริงก่อนคืนเงิน');if(String(order.balance_credited)==='true'){const shop=findBy_(ss,'Shops','shop_id',order.shop_id);if(shop){const adjusted=Number(shop.balance||0)-Number(order.vendor_net_amount||0);updateById_(ss,'Shops','shop_id',shop.shop_id,{balance:adjusted,updated_at:now_()});logActivity_(ss,u.user_id,u.role,'REFUND_VENDOR_BALANCE_DEBIT',{returnId:r.return_id,orderId:order.order_id,amount:order.vendor_net_amount,resultingBalance:adjusted});}}updateById_(ss,'Payments','payment_id',pay.payment_id,{status:'refunded',updated_at:now_()});updateById_(ss,'Orders','order_id',order.order_id,{payment_status:'refunded',updated_at:now_()});}updateById_(ss,'ReturnRequests','return_id',r.return_id,{status,admin_note:clean_(note,1000),updated_at:now_()});logActivity_(ss,u.user_id,u.role,'PROCESS_RETURN',{returnId,status});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}
function requestVendorPayout(token,form){const lock=LockService.getScriptLock();try{lock.waitLock(12000);const ss=db_(),u=auth_(token);requireRole_(u,['vendor']);const shop=findBy_(ss,'Shops','owner_user_id',u.user_id);if(!shop||shop.status!=='approved')throw new Error('ไม่พบร้านค้าที่เปิดใช้งาน');const amount=Number(form.amount);if(!isFinite(amount)||amount<=0)throw new Error('จำนวนเงินไม่ถูกต้อง');const pending=records_(ss,'Payouts').filter(p=>p.shop_id===shop.shop_id&&p.status==='pending').reduce((s,p)=>s+Number(p.amount||0),0);if(amount>Number(shop.balance||0)-pending)throw new Error('ยอดเงินที่ถอนได้ไม่เพียงพอ');append_(ss,'Payouts',{payout_id:id_('OUT'),shop_id:shop.shop_id,amount,bank_name:clean_(form.bankName,100),account_name:clean_(form.accountName,120),account_number:clean_(form.accountNumber,60),status:'pending',admin_note:'',requested_at:now_(),processed_at:''});logActivity_(ss,u.user_id,u.role,'REQUEST_PAYOUT',{amount});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}
function processVendorPayout(token,payoutId,status,note){const lock=LockService.getScriptLock();try{lock.waitLock(15000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const p=findBy_(ss,'Payouts','payout_id',String(payoutId));if(!p||p.status!=='pending')throw new Error('ไม่พบคำขอหรือรายการนี้ถูกดำเนินการแล้ว');if(!['paid','rejected'].includes(status))throw new Error('สถานะไม่ถูกต้อง');if(status==='paid'){const sh=findBy_(ss,'Shops','shop_id',p.shop_id);if(!sh||Number(sh.balance)<Number(p.amount))throw new Error('ยอดเงินร้านค้าไม่เพียงพอ');updateById_(ss,'Shops','shop_id',sh.shop_id,{balance:Number(sh.balance)-Number(p.amount),updated_at:now_()});}updateById_(ss,'Payouts','payout_id',p.payout_id,{status,admin_note:clean_(note,1000),processed_at:now_()});logActivity_(ss,u.user_id,u.role,'PROCESS_PAYOUT',{payoutId,status,amount:p.amount});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}
function subscribeNewsletter(email){try{const ss=db_(),address=clean_(email,160).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(address))throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');const exists=records_(ss,'Subscribers').find(s=>s.email===address);if(exists){if(exists.status!=='active')updateById_(ss,'Subscribers','subscriber_id',exists.subscriber_id,{status:'active',updated_at:now_()});return ok_({message:'อีเมลนี้ลงทะเบียนรับข่าวสารแล้ว'});}append_(ss,'Subscribers',{subscriber_id:id_('SUB'),email:address,status:'active',source:'storefront',created_at:now_(),updated_at:now_()});return ok_({message:'ลงทะเบียนรับข่าวสารเรียบร้อย'});}catch(e){return fail_(e);}}
function createDemoData(token){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const shop=ensureOfficialStore_(ss);const samples=[['ชุดทดลองสินค้าอิเล็กทรอนิกส์','อิเล็กทรอนิกส์',990,20,'📦'],['ชุดทดลองแฟชั่น','แฟชั่น',490,35,'👕'],['ชุดทดลองของใช้ในบ้าน','บ้านและเครื่องใช้ไฟฟ้า',790,15,'🏠']];samples.forEach(x=>{const c=findBy_(ss,'Categories','name',x[1]);const p={product_id:id_('PRD'),shop_id:shop.shop_id,category_id:c?c.category_id:'',category_name:x[1],name:x[0],slug:slug_(x[0])+'-'+id_('X').slice(-5),description:'ข้อมูลตัวอย่างสำหรับทดสอบระบบเท่านั้น สามารถลบได้จากเมนูข้อมูลตัวอย่าง',price:x[2],compare_at_price:0,stock:x[3],sku:'DEMO-'+id_('SKU').slice(-6),image_url:'',gallery_json:'[]',status:'draft',featured:false,is_demo:true,created_at:now_(),updated_at:now_()};append_(ss,'Products',p);});logActivity_(ss,u.user_id,u.role,'CREATE_DEMO_DATA',{count:samples.length});return ok_({count:samples.length});}catch(e){return fail_(e);}}
function clearDemoData(token){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const demo=records_(ss,'Products').filter(p=>String(p.is_demo)==='true');demo.forEach(p=>{records_(ss,'FlashDeals').filter(d=>d.product_id===p.product_id).forEach(d=>deleteById_(ss,'FlashDeals','deal_id',d.deal_id));deleteById_(ss,'Products','product_id',p.product_id);});logActivity_(ss,u.user_id,u.role,'CLEAR_DEMO_DATA',{count:demo.length});return ok_({count:demo.length});}catch(e){return fail_(e);}}
function createDatabaseBackup(token){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const backup={name:'NOVA SHOP Backup',version:APP_CONFIG.APP_VERSION,createdAt:now_(),spreadsheetId:ss.getId(),tables:{}};Object.keys(TABLES).forEach(t=>{if(!['Sessions','PasswordResets','Backups'].includes(t))backup.tables[t]=records_(ss,t);});const folder=driveFolderForUser_(u);const file=folder.createFile('NOVA-SHOP-Backup-'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyyMMdd-HHmmss')+'.json',JSON.stringify(backup,null,2),MimeType.PLAIN_TEXT);append_(ss,'Backups',{backup_id:id_('BKP'),file_id:file.getId(),file_name:file.getName(),size_bytes:file.getSize(),created_at:now_(),created_by:u.user_id,status:'available'});logActivity_(ss,u.user_id,u.role,'CREATE_BACKUP',{fileId:file.getId()});return ok_({fileUrl:file.getUrl(),fileName:file.getName()});}catch(e){return fail_(e);}}
function restoreDatabaseBackup(token,backupId){const lock=LockService.getScriptLock();try{lock.waitLock(20000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const b=findBy_(ss,'Backups','backup_id',String(backupId));if(!b)throw new Error('ไม่พบไฟล์สำรอง');const file=DriveApp.getFileById(b.file_id);const data=JSON.parse(file.getBlob().getDataAsString());if(!data||!data.tables||!data.tables.Users)throw new Error('รูปแบบไฟล์สำรองไม่ถูกต้อง');Object.keys(data.tables).forEach(t=>{if(!TABLES[t]||['Sessions','PasswordResets','Backups'].includes(t))return;let sh=ss.getSheetByName(t);if(!sh){sh=ss.insertSheet(t);sh.getRange(1,1,1,TABLES[t].length).setValues([TABLES[t]]);}const headers=sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(String);if(sh.getLastRow()>1)sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).clearContent();const rows=data.tables[t].map(obj=>headers.map(h=>obj[h]===undefined?'':obj[h]));if(rows.length)sh.getRange(2,1,rows.length,headers.length).setValues(rows);});logActivity_(ss,u.user_id,u.role,'RESTORE_BACKUP',{backupId});return ok_({message:'กู้คืนข้อมูลเรียบร้อย กรุณาออกจากระบบและเข้าสู่ระบบใหม่'});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}

function normalizeGoogleId_(value, label) {
  const raw = String(value || '').trim();
  if (!raw) throw new Error('กรุณาระบุ ' + label);
  let match = raw.match(/\/d\/([a-zA-Z0-9_-]{20,})/);
  if (!match) match = raw.match(/\/folders\/([a-zA-Z0-9_-]{20,})/);
  const id = match ? match[1] : raw;
  if (!/^[a-zA-Z0-9_-]{20,}$/.test(id)) throw new Error(label + ' ไม่ถูกต้อง กรุณาใส่ ID หรือ URL ของ Google');
  return id;
}
function apiSpreadsheetId_(slot) {
  const letter = String(slot || 'A').toUpperCase();
  if (!['A','B','C','D'].includes(letter)) return '';
  const props = PropertiesService.getScriptProperties();
  const raw = letter === 'A'
    ? (props.getProperty('NOVA_SPREADSHEET_ID_A') || props.getProperty('NOVA_SPREADSHEET_ID') || '')
    : (props.getProperty('NOVA_SPREADSHEET_ID_' + letter) || '');
  return raw ? normalizeGoogleId_(raw, 'idsheet' + letter) : '';
}


const TENANT_STORE_TABLES_ = {
  // Customer-only information lives in the shared CUSTOMER database.
  // Orders, payments, returns and reviews remain canonical in ADMIN.
  customer: ['Customers','CustomerAddresses','Carts','CartItems','Wishlists','WishlistItems','CustomerNotifications','CustomerPreferences','CustomerActivity','WebhookEvents'],
  // Vendor database contains shop operations; transaction history is read from ADMIN by shop_id.
  vendor: ['VendorProfile','Shops','Products','InventoryLogs','Payouts','AccountPreferences','ChatMessages','ChatNotes','ChatCRM','ChatQuickReplies','WebhookEvents']
};
const TENANT_EXTRA_HEADERS_ = {
  Customers: ['user_id','username','email','name','phone','avatar_url','status','created_at','updated_at'],
  VendorProfile: ['user_id','shop_id','username','email','name','status','created_at','updated_at'],
  CustomerAddresses: ['address_id','user_id','label','recipient_name','phone','address_line','house_number','building','moo','soi','road','subdistrict','district','province','postal_code','landmark','additional_details','is_default','created_at','updated_at'],
  Carts: ['cart_id','user_id','status','created_at','updated_at'],
  CartItems: ['cart_item_id','cart_id','user_id','product_id','quantity','updated_at'],
  Wishlists: ['wishlist_id','user_id','name','created_at','updated_at'],
  WishlistItems: ['wishlist_item_id','wishlist_id','user_id','product_id','created_at'],
  CustomerNotifications: ['notification_id','user_id','notification_type','title','message','reference_type','reference_id','is_read','created_at'],
  CustomerPreferences: ['preference_id','user_id','role','display_name','phone','avatar_url','position_label','chat_available','sound_notifications','primary_address','address_label','address_recipient_name','address_phone','address_house_number','address_building','address_moo','address_soi','address_road','address_subdistrict','address_district','address_province','address_postal_code','address_landmark','address_additional_details','bank_name','bank_account_name','bank_account_number','updated_at'],
  CustomerActivity: ['activity_id','user_id','action','details_json','created_at']
};
const TENANT_TABLE_KEYS_ = {
  Customers:'user_id',VendorProfile:'user_id',Shops:'shop_id',CartItems:'cart_item_id',Carts:'cart_id',
  CustomerAddresses:'address_id',Wishlists:'wishlist_id',WishlistItems:'wishlist_item_id',
  CustomerNotifications:'notification_id',CustomerPreferences:'preference_id',CustomerActivity:'activity_id',
  Products:'product_id',InventoryLogs:'log_id',Payouts:'payout_id',ChatMessages:'message_id',
  ChatNotes:'note_id',ChatCRM:'crm_id',ChatQuickReplies:'quick_reply_id'
};

function tenantConnection_(ss,type,tenantId) {
  return records_(ss,'TenantConnections').find(row =>
    String(row.tenant_type)===String(type) &&
    String(row.tenant_id)===String(tenantId) &&
    String(row.status)==='active'
  ) || null;
}
function customerStorageForUser_(master,userOrId) {
  const userId=typeof userOrId==='object'&&userOrId?String(userOrId.user_id||''):String(userOrId||'');
  const connection=tenantConnection_(master,'customer','CUSTOMER');
  if(!connection)return master; // Backward-compatible until the CUSTOMER database is connected.
  const target=SpreadsheetApp.openById(normalizeGoogleId_(connection.spreadsheet_id,'CUSTOMER SHEET ID'));
  ensureTenantSchema_(target,'customer');
  return target;
}
function ensureCustomerCart_(customerDb,userId) {
  let cart=records_(customerDb,'Carts').find(row=>String(row.user_id)===String(userId)&&String(row.status||'active')==='active');
  if(!cart){
    cart={cart_id:'CART-'+String(userId),user_id:String(userId),status:'active',created_at:now_(),updated_at:now_()};
    append_(customerDb,'Carts',cart);
  }
  return cart;
}
function customerWishlistProductIds_(master,user) {
  const customerDb=customerStorageForUser_(master,user);
  if(customerDb.getId()===master.getId())return records_(master,'Wishlists').filter(row=>String(row.user_id)===String(user.user_id)).map(row=>String(row.product_id||'')).filter(Boolean);
  return records_(customerDb,'WishlistItems').filter(row=>String(row.user_id)===String(user.user_id)).map(row=>String(row.product_id||'')).filter(Boolean);
}
function upsertCustomerDefaultAddress_(master,user,address) {
  try{
    const customerDb=customerStorageForUser_(master,user),value=address||{};
    let row=records_(customerDb,'CustomerAddresses').find(item=>String(item.user_id)===String(user.user_id)&&String(item.is_default)==='true');
    const patch={
      label:clean_(value.label||row?.label||'ที่อยู่หลัก',40),
      recipient_name:clean_(value.recipient_name!==undefined?value.recipient_name:(row?.recipient_name||user.name),120),
      phone:normalizePhone_(value.phone!==undefined?value.phone:(row?.phone||user.phone||'')),
      address_line:clean_(value.address_line!==undefined?value.address_line:(row?.address_line||''),1500),
      is_default:true,updated_at:now_()
    };
    ['house_number','building','moo','soi','road','subdistrict','district','province','postal_code','landmark','additional_details'].forEach(key=>{
      patch[key]=clean_(value[key]!==undefined?value[key]:(row?.[key]||''),key==='additional_details'?1000:250);
    });
    if(row)updateById_(customerDb,'CustomerAddresses','address_id',row.address_id,patch);
    else append_(customerDb,'CustomerAddresses',Object.assign({address_id:id_('ADDR'),user_id:user.user_id,created_at:now_()},patch));
    return true;
  }catch(err){
    try{PropertiesService.getScriptProperties().setProperty('NOVA_CUSTOMER_ADDRESS_SYNC_ERROR',String(err&&err.message||err).slice(0,300));}catch(ignore){}
    return false;
  }
}
function createCustomerNotification_(master,userId,type,title,message,referenceType,referenceId) {
  try{
    const connection=tenantConnection_(master,'customer','CUSTOMER');
    if(!connection)return false;
    const customerDb=customerStorageForUser_(master,userId);
    append_(customerDb,'CustomerNotifications',{notification_id:id_('NTF'),user_id:String(userId),notification_type:clean_(type,60),title:clean_(title,160),message:clean_(message,1000),reference_type:clean_(referenceType,40),reference_id:clean_(referenceId,120),is_read:false,created_at:now_()});
    return true;
  }catch(err){
    try{PropertiesService.getScriptProperties().setProperty('NOVA_CUSTOMER_NOTIFICATION_SYNC_ERROR',String(err&&err.message||err).slice(0,300));}catch(ignore){}
    return false;
  }
}
function markCustomerNotificationRead(token,notificationId) {
  try{
    const master=db_(),user=auth_(token);requireRole_(user,['customer']);
    const customerDb=customerStorageForUser_(master,user);
    if(customerDb.getId()===master.getId())return ok_({updated:false});
    const row=records_(customerDb,'CustomerNotifications').find(item=>String(item.notification_id)===String(notificationId)&&String(item.user_id)===String(user.user_id));
    if(!row)throw new Error('ไม่พบการแจ้งเตือน');
    updateById_(customerDb,'CustomerNotifications','notification_id',row.notification_id,{is_read:true});
    return ok_({updated:true});
  }catch(err){return fail_(err);}
}
function migrateLegacyCustomerSchema_(customerDb) {
  // Convert the former one-row-per-product Wishlists tab into Wishlists + WishlistItems.
  const oldWishlists=records_(customerDb,'Wishlists').filter(row=>String(row.user_id||'')&&String(row.product_id||''));
  oldWishlists.forEach(row=>{
    const listId='WIS-'+String(row.user_id);
    if(!records_(customerDb,'Wishlists').some(item=>String(item.user_id)===String(row.user_id)&&!item.product_id)){
      append_(customerDb,'Wishlists',{wishlist_id:listId,user_id:row.user_id,name:'รายการโปรด',created_at:row.created_at||now_(),updated_at:now_()});
    }
    const itemId='WLI-'+String(row.wishlist_id||row.product_id);
    if(!records_(customerDb,'WishlistItems').some(item=>String(item.wishlist_item_id)===itemId)){
      append_(customerDb,'WishlistItems',{wishlist_item_id:itemId,wishlist_id:listId,user_id:row.user_id,product_id:row.product_id,created_at:row.created_at||now_()});
    }
    deleteById_(customerDb,'Wishlists','wishlist_id',row.wishlist_id);
  });
  // Keep existing customer-specific preferences but move them to the dedicated tab.
  records_(customerDb,'AccountPreferences').filter(row=>String(row.role||'customer')==='customer').forEach(row=>{
    if(!records_(customerDb,'CustomerPreferences').some(item=>String(item.user_id)===String(row.user_id))){
      upsertTenantRecord_(customerDb,'customer','CustomerPreferences',row);
    }
  });
  // Preserve previously mirrored customer profiles under the new Customers name.
  records_(customerDb,'CustomerProfile').forEach(row=>{
    if(!records_(customerDb,'Customers').some(item=>String(item.user_id)===String(row.user_id))){
      upsertTenantRecord_(customerDb,'customer','Customers',tenantProfileRecord_(row,null,'customer'));
    }
  });
  // Attach legacy cart rows to one cart per customer.
  records_(customerDb,'CartItems').filter(row=>!String(row.cart_id||'')&&String(row.user_id||'')).forEach(row=>{
    const cart=ensureCustomerCart_(customerDb,row.user_id);
    updateById_(customerDb,'CartItems','cart_item_id',row.cart_item_id,{cart_id:cart.cart_id});
  });
}
function roleConnectionProfile_(ss,scopeType,scopeId) {
  return records_(ss,'ConnectionProfiles').filter(row=>row.status==='active'&&row.scope_type===String(scopeType)&&String(row.scope_id)===String(scopeId)).sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')))[0]||null;
}
function saveRoleConnectionProfile_(ss,scopeType,scopeId,values) {
  const input=values||{},type=String(scopeType||''),id=String(scopeId||'');
  const sheetId=String(input.spreadsheetId||input.spreadsheet_id||''),folderId=String(input.folderId||input.folder_id||''),webAppUrl=String(input.webAppUrl||input.web_app_url||''),now=now_();
  const rows=records_(ss,'ConnectionProfiles').filter(row=>row.status==='active'&&row.scope_type===type&&String(row.scope_id)===id).sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')));
  const main=rows[0]||null,patch={scope_type:type,scope_id:id,connection_name:type==='admin'?'เจ้าของระบบ (ADMIN)':type==='customer'?'ลูกค้า (CUSTOMER)':'ฐานข้อมูลร้านค้า',spreadsheet_id:sheetId,folder_id:folderId,web_app_url:webAppUrl,use_for_uploads:folderId?'true':'false',status:'active',updated_at:now};
  let profileId='';
  if(main){profileId=String(main.profile_id);updateById_(ss,'ConnectionProfiles','profile_id',profileId,patch);}
  else {profileId=id_('CONN');append_(ss,'ConnectionProfiles',Object.assign({profile_id:profileId,created_at:now},patch));}
  rows.slice(1).forEach(row=>updateById_(ss,'ConnectionProfiles','profile_id',row.profile_id,{status:'inactive',use_for_uploads:'false',updated_at:now}));
  return profileId;
}
function tenantConnectionsObject_(ss) {
  const rows=records_(ss,'TenantConnections'),shops=records_(ss,'Shops');
  const customer=rows.filter(x=>x.tenant_type==='customer'&&x.tenant_id==='CUSTOMER')
    .sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')))[0]||null;
  const customerActive=customer&&customer.status==='active';
  const customerProfile=roleConnectionProfile_(ss,'customer','CUSTOMER');
  const customerBase={
    folderId:customerProfile?.folder_id||'',
    webAppUrl:customerProfile?.web_app_url||'',
    profileId:customerProfile?.profile_id||''
  };
  return {
    customer:Object.assign(customerActive?{
      configured:true,spreadsheetId:customer.spreadsheet_id,last4:customer.api_key_last4||'',
      apiConfigured:!!customer.api_key_hash,status:customer.status
    }:{
      configured:false,spreadsheetId:customerProfile?.spreadsheet_id||customer?.spreadsheet_id||'',
      last4:'',apiConfigured:false,status:'not-configured'
    },customerBase),
    vendors:shops.filter(shop=>String(shop.is_official)!=='true').map(shop=>{
      const connection=rows.filter(x=>x.tenant_type==='vendor'&&String(x.tenant_id)===String(shop.shop_id))
        .sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')))[0]||null;
      const active=connection&&connection.status==='active';
      const profile=roleConnectionProfile_(ss,'vendor',String(shop.shop_id));
      return {
        shopId:String(shop.shop_id),shopName:String(shop.shop_name||'ร้านค้า'),
        spreadsheetId:String(active?connection.spreadsheet_id:(profile?.spreadsheet_id||connection?.spreadsheet_id||'')),
        last4:active?String(connection.api_key_last4||''):'',
        apiConfigured:!!(active&&connection.api_key_hash),
        status:active?'active':'not-configured',
        folderId:profile?.folder_id||'',webAppUrl:profile?.web_app_url||'',profileId:profile?.profile_id||''
      };
    })
  };
}
function tenantHeaders_(type,table) {
  if(table==='WebhookEvents')return ['event_id','event_name','payload_json','received_at','source'];
  if(TENANT_EXTRA_HEADERS_[table])return TENANT_EXTRA_HEADERS_[table].slice();
  if(!TENANT_STORE_TABLES_[type]||TENANT_STORE_TABLES_[type].indexOf(table)<0||!TABLES[table])return null;
  return TABLES[table].slice();
}
function ensureTenantSchema_(ss,type) {
  if(!TENANT_STORE_TABLES_[type])throw new Error('ประเภทฐานข้อมูลแยกไม่ถูกต้อง');
  const schemaKey='NOVA_TENANT_SCHEMA_'+String(type).toUpperCase()+'_'+ss.getId();
  const schemaProps=PropertiesService.getScriptProperties();
  if(schemaProps.getProperty(schemaKey)===APP_CONFIG.VERSION)return;
  TENANT_STORE_TABLES_[type].forEach(table=>{
    const headers=tenantHeaders_(type,table);
    let sheet=ss.getSheetByName(table);
    if(!sheet)sheet=ss.insertSheet(table);
    if(sheet.getLastRow()===0){
      sheet.getRange(1,1,1,headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#2563eb').setFontColor('#ffffff');
    }else{
      const current=sheet.getRange(1,1,1,Math.max(sheet.getLastColumn(),1)).getDisplayValues()[0].map(String);
      headers.forEach(header=>{if(current.indexOf(header)<0)sheet.getRange(1,sheet.getLastColumn()+1).setValue(header);});
      sheet.setFrozenRows(1);
    }
  });
  if(type==='customer')migrateLegacyCustomerSchema_(ss);
  const defaultSheet=ss.getSheetByName('Sheet1');
  if(defaultSheet&&defaultSheet.getLastRow()===0&&ss.getSheets().length>1)ss.deleteSheet(defaultSheet);
  schemaProps.setProperty(schemaKey,APP_CONFIG.VERSION);
}
function tenantProfileRecord_(user,shop,type) {
  if(type==='customer')return {user_id:user.user_id,username:user.username||'',email:user.email||'',name:user.name||'',phone:normalizePhone_(user.phone),avatar_url:'',status:user.status||'',created_at:user.created_at||'',updated_at:user.updated_at||''};
  return {user_id:user.user_id,shop_id:shop?shop.shop_id:'',username:user.username||'',email:user.email||'',name:user.name||'',status:user.status||'',created_at:user.created_at||'',updated_at:user.updated_at||''};
}
function upsertTenantRecord_(target,type,table,record) {
  const headers=tenantHeaders_(type,table),key=TENANT_TABLE_KEYS_[table];
  if(!headers||!key||!record||record[key]===undefined)return false;
  let sheet=target.getSheetByName(table);
  if(!sheet){ensureTenantSchema_(target,type);sheet=target.getSheetByName(table);}
  const currentHeaders=sheet.getRange(1,1,1,Math.max(sheet.getLastColumn(),1)).getDisplayValues()[0].map(String);
  const idCol=currentHeaders.indexOf(key);
  const values=sheet.getDataRange().getValues();
  let rowNumber=0;
  if(idCol>=0)for(let r=1;r<values.length;r++){if(String(values[r][idCol])===String(record[key])){rowNumber=r+1;break;}}
  const previous=rowNumber?values[rowNumber-1]:[];
  const dataRow=currentHeaders.map((h,i)=>record[h]===undefined?(rowNumber?previous[i]:''):(isPhoneColumn_(h)?normalizePhone_(record[h]):record[h]));
  if(rowNumber){
    currentHeaders.forEach((h,i)=>{if(isPhoneColumn_(h))sheet.getRange(rowNumber,i+1).setNumberFormat('@');});
    sheet.getRange(rowNumber,1,1,currentHeaders.length).setValues([dataRow]);
  }else{
    rowNumber=sheet.getLastRow()+1;
    currentHeaders.forEach((h,i)=>{if(isPhoneColumn_(h))sheet.getRange(rowNumber,i+1).setNumberFormat('@');});
    sheet.getRange(rowNumber,1,1,currentHeaders.length).setValues([dataRow]);
  }
  return true;
}
function deleteTenantRecord_(target,type,table,recordId) {
  const key=TENANT_TABLE_KEYS_[table],sheet=target.getSheetByName(table);
  if(!key||!sheet||sheet.getLastRow()<2)return false;
  const values=sheet.getDataRange().getValues(),headers=values[0].map(String),col=headers.indexOf(key);
  if(col<0)return false;
  for(let r=values.length-1;r>=1;r--)if(String(values[r][col])===String(recordId)){sheet.deleteRow(r+1);return true;}
  return false;
}
function vendorShopForRecord_(ss,table,record) {
  if(record.shop_id)return findBy_(ss,'Shops','shop_id',record.shop_id);
  if(table==='Shops')return record;
  if(table==='Products'&&record.product_id){const product=findBy_(ss,'Products','product_id',record.product_id);return product?findBy_(ss,'Shops','shop_id',product.shop_id):null;}
  return null;
}
function tenantRecordTargets_(ss,table,record) {
  const targets=[];
  if(!record)return targets;
  const add=(type,id,tableName,row)=>{if(id&&row)targets.push({type,id,tableName,row});};
  const orderFor=(orderId)=>findBy_(ss,'Orders','order_id',orderId);
  if(table==='Users'){
    const role=String(record.role||'');
    if(role==='customer'){
      const c=tenantConnection_(ss,'customer','CUSTOMER');
      if(c)add('customer','CUSTOMER','Customers',tenantProfileRecord_(record,null,'customer'));
    }else if(role==='vendor'){
      const shop=findBy_(ss,'Shops','owner_user_id',record.user_id);
      const c=shop?tenantConnection_(ss,'vendor',shop.shop_id):null;
      if(c)add('vendor',shop.shop_id,'VendorProfile',tenantProfileRecord_(record,shop,'vendor'));
    }
    return targets;
  }
  if(table==='Shops'){
    const c=tenantConnection_(ss,'vendor',record.shop_id);
    if(c)add('vendor',record.shop_id,'Shops',record);
    return targets;
  }
  let shopId=String(record.shop_id||'');
  if(!shopId&&table==='OrderItems'){const order=orderFor(record.order_id);shopId=String(order&&order.shop_id||'');}
  if(!shopId&&table==='Payments'){const order=orderFor(record.order_id);shopId=String(order&&order.shop_id||'');}
  if(!shopId&&table==='Reviews'){const product=findBy_(ss,'Products','product_id',record.product_id);shopId=String(product&&product.shop_id||'');}
  if(shopId&&TENANT_STORE_TABLES_.vendor.indexOf(table)>=0&&(table!=='ChatCRM'||String(record.owner_role)==='vendor')){
    const c=tenantConnection_(ss,'vendor',shopId);
    if(c)add('vendor',shopId,table,record);
  }
  if(table==='AccountPreferences'&&String(record.role)==='vendor'){
    const shop=findBy_(ss,'Shops','owner_user_id',record.user_id),c=shop?tenantConnection_(ss,'vendor',shop.shop_id):null;
    if(c)add('vendor',shop.shop_id,'AccountPreferences',record);
  }
  // CUSTOMER cart, address, wishlist, preferences, notifications and activity are
  // written directly to the CUSTOMER spreadsheet by their owning service functions.
  // ADMIN retains the canonical orders/payments/returns/reviews ledger.
  return targets;
}
function mirrorTenantRecord_(ss,table,record) {
  try{
    if(!ss||ss.getId()!==configuredSpreadsheetId_()||!record)return;
    if(['TenantConnections','Sessions','PasswordResets','Settings','Announcements','ActivityLogs','Backups','WebhookEvents'].indexOf(table)>=0)return;
    const targets=tenantRecordTargets_(ss,table,record);
    targets.forEach(target=>{
      const c=tenantConnection_(ss,target.type,target.id);if(!c)return;
      const tenant=SpreadsheetApp.openById(c.spreadsheet_id);
      ensureTenantSchema_(tenant,target.type);
      upsertTenantRecord_(tenant,target.type,target.tableName,target.row);
    });
    if(targets.length)PropertiesService.getScriptProperties().deleteProperty('NOVA_TENANT_SYNC_LAST_ERROR');
  }catch(err){
    try{PropertiesService.getScriptProperties().setProperty('NOVA_TENANT_SYNC_LAST_ERROR',String(err&&err.message||err).slice(0,500));}catch(ignore){}
  }
}
function mirrorTenantDelete_(ss,table,recordId,record) {
  try{
    if(!ss||ss.getId()!==configuredSpreadsheetId_()||!record)return;
    const targets=tenantRecordTargets_(ss,table,record);
    targets.forEach(target=>{
      const c=tenantConnection_(ss,target.type,target.id);if(!c)return;
      const tenant=SpreadsheetApp.openById(c.spreadsheet_id);
      deleteTenantRecord_(tenant,target.type,target.tableName,recordId);
    });
    if(targets.length)PropertiesService.getScriptProperties().deleteProperty('NOVA_TENANT_SYNC_LAST_ERROR');
  }catch(err){
    try{PropertiesService.getScriptProperties().setProperty('NOVA_TENANT_SYNC_LAST_ERROR',String(err&&err.message||err).slice(0,500));}catch(ignore){}
  }
}
function tenantSnapshotRows_(master,type,tenantId) {
  const tables={};
  const pick=(name,predicate)=>tables[name]=records_(master,name).filter(predicate||(()=>true));
  if(type==='vendor'){
    const shop=findBy_(master,'Shops','shop_id',tenantId);
    if(!shop)throw new Error('ไม่พบร้านค้าที่ต้องการสร้างฐานข้อมูล');
    const user=findBy_(master,'Users','user_id',shop.owner_user_id);
    if(user)tables.VendorProfile=[tenantProfileRecord_(user,shop,'vendor')];
    tables.Shops=[shop];
    pick('Products',x=>String(x.shop_id)===String(tenantId));
    // Orders, order items, payments, returns and reviews are intentionally not copied.
    pick('InventoryLogs',x=>String(x.shop_id)===String(tenantId));
    pick('Payouts',x=>String(x.shop_id)===String(tenantId));
    const ownerPrefs=records_(master,'AccountPreferences').filter(x=>String(x.user_id)===String(shop.owner_user_id)&&String(x.role)==='vendor');
    if(ownerPrefs.length)tables.AccountPreferences=ownerPrefs;
    pick('ChatMessages',x=>String(x.shop_id)===String(tenantId));
    pick('ChatNotes',x=>String(x.shop_id)===String(tenantId));
    pick('ChatCRM',x=>String(x.shop_id)===String(tenantId)&&String(x.owner_role)==='vendor');
    pick('ChatQuickReplies',x=>String(x.shop_id)===String(tenantId));
    return tables;
  }
  if(String(tenantId)!=='CUSTOMER')throw new Error('Customer tenant ID ไม่ถูกต้อง');

  // When replacing an existing CUSTOMER spreadsheet, migrate from that database first.
  // For a first-time setup, migrate legacy cart/wishlist/preferences data from ADMIN.
  const currentConnection=tenantConnection_(master,'customer','CUSTOMER')||
    records_(master,'TenantConnections').filter(row=>String(row.tenant_type)==='customer'&&String(row.tenant_id)==='CUSTOMER').sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')))[0]||null;
  let source=master;
  if(currentConnection&&String(currentConnection.spreadsheet_id)!==String(master.getId())){
    try{source=SpreadsheetApp.openById(currentConnection.spreadsheet_id);ensureTenantSchema_(source,'customer');}
    catch(err){throw new Error('เปิดฐานข้อมูล CUSTOMER เดิมเพื่อย้ายข้อมูลไม่สำเร็จ: '+err.message);}
  }
  const customers=records_(master,'Users').filter(x=>x.role==='customer');
  const customerIds=new Set(customers.map(x=>String(x.user_id)));
  tables.Customers=customers.map(user=>tenantProfileRecord_(user,null,'customer'));

  const sourceCarts=source.getId()===master.getId()?[]:records_(source,'Carts');
  const cartByUser={};
  sourceCarts.forEach(c=>{if(customerIds.has(String(c.user_id)))cartByUser[String(c.user_id)]=c;});
  const sourceCartItems=records_(source,'CartItems').filter(x=>customerIds.has(String(x.user_id)));
  sourceCartItems.forEach(item=>{
    if(!cartByUser[String(item.user_id)])cartByUser[String(item.user_id)]={cart_id:'CART-'+String(item.user_id),user_id:item.user_id,status:'active',created_at:item.updated_at||now_(),updated_at:item.updated_at||now_()};
  });
  tables.Carts=Object.keys(cartByUser).map(key=>cartByUser[key]);
  tables.CartItems=sourceCartItems.map(item=>Object.assign({},item,{cart_id:String(item.cart_id||cartByUser[String(item.user_id)].cart_id)}));

  const legacyWishlists=records_(source,'Wishlists').filter(x=>customerIds.has(String(x.user_id)));
  const sourceWishlistItems=source.getId()===master.getId()?[]:records_(source,'WishlistItems').filter(x=>customerIds.has(String(x.user_id)));
  const wishlistUsers=new Set();
  legacyWishlists.forEach(row=>wishlistUsers.add(String(row.user_id)));
  sourceWishlistItems.forEach(row=>wishlistUsers.add(String(row.user_id)));
  tables.Wishlists=Array.from(wishlistUsers).map(userId=>{
    const existing=legacyWishlists.find(x=>String(x.user_id)===userId&&!x.product_id);
    return existing&&existing.name?existing:{wishlist_id:'WIS-'+userId,user_id:userId,name:'รายการโปรด',created_at:now_(),updated_at:now_()};
  });
  const wishlistItems=sourceWishlistItems.slice();
  legacyWishlists.filter(x=>x.product_id).forEach(row=>{
    wishlistItems.push({wishlist_item_id:'WLI-'+String(row.wishlist_id||id_('WLI')),wishlist_id:'WIS-'+String(row.user_id),user_id:row.user_id,product_id:row.product_id,created_at:row.created_at||now_()});
  });
  tables.WishlistItems=wishlistItems;

  let prefRows=[];
  if(source.getId()!==master.getId()&&source.getSheetByName('CustomerPreferences'))prefRows=records_(source,'CustomerPreferences');
  if(!prefRows.length)prefRows=records_(source,'AccountPreferences').filter(x=>customerIds.has(String(x.user_id))&&String(x.role||'customer')==='customer');
  tables.CustomerPreferences=prefRows.filter(x=>customerIds.has(String(x.user_id)));

  let addresses=source.getId()===master.getId()?[]:records_(source,'CustomerAddresses').filter(x=>customerIds.has(String(x.user_id)));
  const prefByUser={};tables.CustomerPreferences.forEach(p=>prefByUser[String(p.user_id)]=p);
  customers.forEach(user=>{
    const pref=prefByUser[String(user.user_id)]||{};
    if(!addresses.some(a=>String(a.user_id)===String(user.user_id))&&String(pref.primary_address||'').trim()){
      addresses.push({address_id:'ADDR-'+String(user.user_id),user_id:user.user_id,label:'ที่อยู่หลัก',recipient_name:pref.display_name||user.name||'',phone:normalizePhone_(pref.phone||user.phone||''),address_line:pref.primary_address,is_default:true,created_at:user.created_at||now_(),updated_at:pref.updated_at||now_()});
    }
  });
  tables.CustomerAddresses=addresses;
  tables.CustomerNotifications=source.getId()===master.getId()?[]:records_(source,'CustomerNotifications').filter(x=>customerIds.has(String(x.user_id)));
  tables.CustomerActivity=source.getId()===master.getId()?[]:records_(source,'CustomerActivity').filter(x=>customerIds.has(String(x.user_id)));
  return tables;
}
function seedTenantStorage_(master,tenant,type,tenantId) {
  ensureTenantSchema_(tenant,type);
  const tables=tenantSnapshotRows_(master,type,tenantId);
  Object.keys(tables).forEach(table=>(tables[table]||[]).forEach(row=>upsertTenantRecord_(tenant,type,table,row)));
  return Object.keys(tables).reduce((sum,k)=>sum+(tables[k]||[]).length,0);
}
function createTenantStorage(token,type,tenantId,spreadsheetInput) {
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(15000);
    const master=db_(),user=auth_(token);requireRole_(user,['admin']);
    const kind=String(type||'').toLowerCase(),id=String(tenantId||'').trim();
    if(!['customer','vendor'].includes(kind))throw new Error('ประเภทฐานข้อมูลไม่ถูกต้อง');
    if(kind==='customer'&&id!=='CUSTOMER')throw new Error('Customer tenant ID ไม่ถูกต้อง');
    if(kind==='vendor'&&!findBy_(master,'Shops','shop_id',id))throw new Error('ไม่พบร้านค้า');
    const existing=tenantConnection_(master,kind,id);
    if(existing)throw new Error('มีฐานข้อมูลสำหรับรายการนี้แล้ว กรุณาใช้ปุ่มสร้าง API ใหม่หรือเปลี่ยนการเชื่อมต่อ');
    let target;
    const input=String(spreadsheetInput||'').trim();
    if(input)target=SpreadsheetApp.openById(normalizeGoogleId_(input,'SHEET ID'));
    else target=SpreadsheetApp.create(kind==='customer'?'NOVA SHOP - Customer Database':'NOVA SHOP - Vendor - '+(findBy_(master,'Shops','shop_id',id).shop_name||id));
    const targetId=target.getId();
    if(targetId===configuredSpreadsheetId_())throw new Error('ห้ามใช้ SHEET ID เดียวกับฐานข้อมูลเจ้าของระบบ');
    const used=records_(master,'TenantConnections').some(x=>String(x.spreadsheet_id)===targetId&&(x.status==='active'||String(x.tenant_type)!==kind||String(x.tenant_id)!==id));
    if(used)throw new Error('SHEET ID นี้ถูกผูกกับฐานข้อมูลอื่นแล้ว');
    ensureTenantSchema_(target,kind);
    const copied=seedTenantStorage_(master,target,kind,id);
    const raw='nova_'+kind+'_live_'+randomToken_()+randomToken_();
    const now=now_();
    const row={connection_id:id_('CONN'),tenant_type:kind,tenant_id:id,shop_id:kind==='vendor'?id:'',spreadsheet_id:targetId,api_key_hash:tokenHash_(raw),api_key_last4:raw.slice(-4),status:'active',created_at:now,updated_at:now};
    append_(master,'TenantConnections',row);
    logActivity_(master,user.user_id,user.role,'CREATE_TENANT_STORAGE',{tenantType:kind,tenantId:id,spreadsheetId:targetId,copiedRecords:copied});
    return ok_({tenantType:kind,tenantId:id,spreadsheetId:targetId,spreadsheetName:target.getName(),spreadsheetUrl:target.getUrl(),apiKey:raw,last4:raw.slice(-4),copiedRecords:copied,webhookUrl:configuredWebAppUrl_()});
  }catch(err){return fail_(err);}finally{try{lock.releaseLock();}catch(ignore){}}
}
function updateTenantStorage(token,type,tenantId,spreadsheetInput) {
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(15000);
    const master=db_(),user=auth_(token);requireRole_(user,['admin']);
    const kind=String(type||'').toLowerCase(),id=String(tenantId||'').trim();
    if(!['customer','vendor'].includes(kind))throw new Error('ประเภทฐานข้อมูลไม่ถูกต้อง');
    if(kind==='customer'&&id!=='CUSTOMER')throw new Error('Customer tenant ID ไม่ถูกต้อง');
    if(kind==='vendor'&&!findBy_(master,'Shops','shop_id',id))throw new Error('ไม่พบร้านค้า');
    const connection=tenantConnection_(master,kind,id);
    if(!connection)throw new Error('ยังไม่มีการเชื่อมต่อฐานข้อมูลนี้ กรุณาสร้างใหม่ก่อน');
    const input=String(spreadsheetInput||'').trim();
    const newId=normalizeGoogleId_(input,'SHEET ID');
    if(newId===configuredSpreadsheetId_())throw new Error('ห้ามใช้ SHEET ID เดียวกับฐานข้อมูลเจ้าของระบบ');
    const duplicate=records_(master,'TenantConnections').find(x=>x.connection_id!==connection.connection_id&&String(x.spreadsheet_id)===newId&&(x.status==='active'||String(x.tenant_type)!==kind||String(x.tenant_id)!==id));
    if(duplicate)throw new Error('SHEET ID นี้ถูกผูกกับฐานข้อมูลอื่นแล้ว');
    const target=SpreadsheetApp.openById(newId);
    ensureTenantSchema_(target,kind);
    const copied=seedTenantStorage_(master,target,kind,id);
    const changed=newId!==String(connection.spreadsheet_id);
    const raw=changed?'nova_'+kind+'_live_'+randomToken_()+randomToken_():'';
    const patch={spreadsheet_id:newId,updated_at:now_()};
    if(changed){patch.api_key_hash=tokenHash_(raw);patch.api_key_last4=raw.slice(-4);}
    updateById_(master,'TenantConnections','connection_id',connection.connection_id,patch);
    logActivity_(master,user.user_id,user.role,'UPDATE_TENANT_STORAGE',{tenantType:kind,tenantId:id,spreadsheetId:newId,changed,copiedRecords:copied});
    return ok_({tenantType:kind,tenantId:id,spreadsheetId:newId,spreadsheetName:target.getName(),spreadsheetUrl:target.getUrl(),apiKey:raw,last4:changed?raw.slice(-4):connection.api_key_last4||'',apiRotated:changed,copiedRecords:copied,webhookUrl:configuredWebAppUrl_(),message:'บันทึกการตั้งค่าฐานข้อมูลแล้ว'});
  }catch(err){return fail_(err);}finally{try{lock.releaseLock();}catch(ignore){}}
}
function saveTenantConnectionSettings(token,type,tenantId,values) {
  const lock=LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const master=db_(), user=auth_(token);
    requireRole_(user,['admin']);
    const kind=String(type||'').toLowerCase();
    const id=String(tenantId||'').trim();
    const input=values||{};
    if(!['customer','vendor'].includes(kind)) throw new Error('ประเภทฐานข้อมูลไม่ถูกต้อง');
    if(kind==='customer'&&id!=='CUSTOMER') throw new Error('Customer tenant ID ไม่ถูกต้อง');
    const shop=kind==='vendor'?findBy_(master,'Shops','shop_id',id):null;
    if(kind==='vendor'&&!shop) throw new Error('ไม่พบร้านค้า');

    const folderInput=String(input.folderId||'').trim();
    let folderId='';
    if(folderInput) {
      folderId=normalizeGoogleId_(folderInput,'FOLDER ID');
      DriveApp.getFolderById(folderId);
    }
    const urlInput=String(input.webAppUrl||'').trim();
    let webAppUrl='';
    if(urlInput) {
      webAppUrl=urlInput.replace(/\/+$/,'');
      if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:[?#].*)?$/.test(webAppUrl)) {
        throw new Error('WEB APP URL ต้องเป็น Google Apps Script Web App URL ที่ลงท้ายด้วย /exec');
      }
    }
    const existing=tenantConnection_(master,kind,id);
    const sheetInput=String(input.spreadsheetId||input.sheetId||'').trim();
    let target=null, targetId='', rawApiKey='', copied=0, changed=false;
    if(existing) {
      targetId=sheetInput?normalizeGoogleId_(sheetInput,'SHEET ID'):String(existing.spreadsheet_id||'');
      if(!targetId) throw new Error('กรุณาระบุ SHEET ID');
      if(targetId===configuredSpreadsheetId_()) throw new Error('ห้ามใช้ SHEET ID เดียวกับฐานข้อมูลเจ้าของระบบ');
      const duplicate=records_(master,'TenantConnections').find(row=>
        row.connection_id!==existing.connection_id&&row.status==='active'&&String(row.spreadsheet_id)===targetId
      );
      if(duplicate) throw new Error('SHEET ID นี้ถูกผูกกับฐานข้อมูลอื่นแล้ว');
      target=SpreadsheetApp.openById(targetId);
      changed=targetId!==String(existing.spreadsheet_id);
      ensureTenantSchema_(target,kind);
      if(changed) {
        copied=seedTenantStorage_(master,target,kind,id);
        rawApiKey='nova_'+kind+'_live_'+randomToken_()+randomToken_();
        updateById_(master,'TenantConnections','connection_id',existing.connection_id,{
          spreadsheet_id:targetId,api_key_hash:tokenHash_(rawApiKey),api_key_last4:rawApiKey.slice(-4),updated_at:now_()
        });
      }
    } else {
      if(sheetInput) {
        targetId=normalizeGoogleId_(sheetInput,'SHEET ID');
        if(targetId===configuredSpreadsheetId_()) throw new Error('ห้ามใช้ SHEET ID เดียวกับฐานข้อมูลเจ้าของระบบ');
        const duplicate=records_(master,'TenantConnections').find(row=>row.status==='active'&&String(row.spreadsheet_id)===targetId);
        if(duplicate) throw new Error('SHEET ID นี้ถูกผูกกับฐานข้อมูลอื่นแล้ว');
        target=SpreadsheetApp.openById(targetId);
      } else {
        target=SpreadsheetApp.create(kind==='customer'?'NOVA SHOP - Customer Database':'NOVA SHOP - Vendor - '+(shop.shop_name||id));
        targetId=target.getId();
      }
      ensureTenantSchema_(target,kind);
      copied=seedTenantStorage_(master,target,kind,id);
      rawApiKey='nova_'+kind+'_live_'+randomToken_()+randomToken_();
      const now=now_();
      append_(master,'TenantConnections',{
        connection_id:id_('CONN'),tenant_type:kind,tenant_id:id,shop_id:kind==='vendor'?id:'',
        spreadsheet_id:targetId,api_key_hash:tokenHash_(rawApiKey),api_key_last4:rawApiKey.slice(-4),
        status:'active',created_at:now,updated_at:now
      });
      changed=true;
    }

    const profileId=saveRoleConnectionProfile_(master,kind,id,{spreadsheetId:targetId,folderId:folderId,webAppUrl:webAppUrl});
    logActivity_(master,user.user_id,user.role,'SAVE_TENANT_CONNECTION_SETTINGS',{
      tenantType:kind,tenantId:id,spreadsheetId:targetId,folderConfigured:!!folderId,
      webAppUrlConfigured:!!webAppUrl,changed:changed,copiedRecords:copied
    });
    return ok_({
      tenantType:kind,tenantId:id,spreadsheetId:targetId,
      spreadsheetName:target.getName(),spreadsheetUrl:target.getUrl(),
      folderId:folderId,webAppUrl:webAppUrl,profileId:profileId,apiKey:rawApiKey,
      last4:rawApiKey?rawApiKey.slice(-4):(existing?existing.api_key_last4||'':''),
      apiRotated:!!rawApiKey,copiedRecords:copied,
      webhookUrl:webAppUrl||configuredWebAppUrl_(),
      message:changed?'บันทึกการเชื่อมต่อและอัปเดต API ID แล้ว':'บันทึกการเชื่อมต่อแล้ว'
    });
  } catch(err) {
    return fail_(err);
  } finally {
    try { lock.releaseLock(); } catch(ignore) {}
  }
}

function deleteTenantStorage(token,type,tenantId) {
  try{
    const master=db_(),user=auth_(token);requireRole_(user,['admin']);
    const kind=String(type||'').toLowerCase(),id=String(tenantId||'').trim();
    if(!['customer','vendor'].includes(kind))throw new Error('ประเภทฐานข้อมูลไม่ถูกต้อง');
    if(kind==='customer'&&id!=='CUSTOMER')throw new Error('Customer tenant ID ไม่ถูกต้อง');
    const connection=tenantConnection_(master,kind,id);
    if(!connection)throw new Error('ไม่พบการเชื่อมต่อฐานข้อมูลที่ต้องการลบ');
    updateById_(master,'TenantConnections','connection_id',connection.connection_id,{status:'inactive',api_key_hash:'',api_key_last4:'',updated_at:now_()});
    logActivity_(master,user.user_id,user.role,'DELETE_TENANT_STORAGE',{tenantType:kind,tenantId:id,spreadsheetId:connection.spreadsheet_id});
    return ok_({tenantType:kind,tenantId:id,disconnected:true,message:'ยกเลิกการเชื่อมต่อแล้ว ไฟล์ Google Sheets เดิมไม่ได้ถูกลบ'});
  }catch(err){return fail_(err);}
}
function revokeSystemAdminApiKey(token) {
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const props=PropertiesService.getScriptProperties();
    props.deleteProperty('NOVA_API_KEY_HASH');props.deleteProperty('NOVA_API_KEY_LAST4');
    props.deleteProperty('NOVA_API_KEY_A_HASH');props.deleteProperty('NOVA_API_KEY_A_LAST4');
    logActivity_(ss,user.user_id,user.role,'REVOKE_ADMIN_API_KEY',{});
    return ok_({revoked:true,message:'ยกเลิก ADMIN API ID แล้ว'});
  }catch(err){return fail_(err);}
}
function rotateTenantApiKey(token,type,tenantId) {
  try{
    const master=db_(),user=auth_(token);requireRole_(user,['admin']);
    const kind=String(type||'').toLowerCase(),id=String(tenantId||'').trim();
    if(!['customer','vendor'].includes(kind))throw new Error('ประเภทฐานข้อมูลไม่ถูกต้อง');
    const connection=tenantConnection_(master,kind,id);
    if(!connection)throw new Error('ยังไม่ได้สร้างฐานข้อมูลสำหรับรายการนี้');
    const raw='nova_'+kind+'_live_'+randomToken_()+randomToken_();
    updateById_(master,'TenantConnections','connection_id',connection.connection_id,{api_key_hash:tokenHash_(raw),api_key_last4:raw.slice(-4),updated_at:now_()});
    logActivity_(master,user.user_id,user.role,'ROTATE_TENANT_API_KEY',{tenantType:kind,tenantId:id,last4:raw.slice(-4)});
    return ok_({tenantType:kind,tenantId:id,apiKey:raw,last4:raw.slice(-4),webhookUrl:configuredWebAppUrl_()});
  }catch(err){return fail_(err);}
}
function testTenantStorage(token,type,tenantId) {
  try{
    const master=db_(),user=auth_(token);requireRole_(user,['admin']);
    const kind=String(type||'').toLowerCase(),id=String(tenantId||'').trim();
    if(!['customer','vendor'].includes(kind))throw new Error('ประเภทฐานข้อมูลไม่ถูกต้อง');
    const connection=tenantConnection_(master,kind,id);
    if(!connection)throw new Error('ยังไม่ได้สร้างฐานข้อมูลสำหรับรายการนี้');
    const target=SpreadsheetApp.openById(connection.spreadsheet_id);
    ensureTenantSchema_(target,kind);
    const eventId=appendApiWebhookEvent_(target,kind+':'+id,'nova.tenant.test',JSON.stringify({test:true,tenantType:kind,tenantId:id,requestedBy:user.user_id}));
    logActivity_(master,user.user_id,user.role,'TEST_TENANT_STORAGE',{tenantType:kind,tenantId:id,eventId});
    return ok_({tenantType:kind,tenantId:id,spreadsheetName:target.getName(),eventId,testedAt:now_(),message:'ทดสอบฐานข้อมูลและ API สำเร็จ'});
  }catch(err){return fail_(err);}
}

function authorizeConnectionProfileServices() {
  ownerOnly_();
  // Run once from the Apps Script editor to grant Drive and external-request scopes
  // used by role-specific FOLDER ID uploads and WEB APP URL connectivity tests.
  const driveRootId=DriveApp.getRootFolder().getId();
  const response=UrlFetchApp.fetch('https://www.google.com/generate_204',{method:'get',muteHttpExceptions:true});
  const result={driveAuthorized:!!driveRootId,externalRequestAuthorized:true,httpStatus:response.getResponseCode()};
  Logger.log(JSON.stringify(result));
  return result;
}

function connectionProfilesObject_(ss) {
  return records_(ss,'ConnectionProfiles')
    .filter(row=>String(row.status||'active')==='active')
    .sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')))
    .map(row=>({
      profileId:String(row.profile_id||''),
      scopeType:String(row.scope_type||''),
      scopeId:String(row.scope_id||''),
      connectionName:String(row.connection_name||''),
      spreadsheetId:String(row.spreadsheet_id||''),
      folderId:String(row.folder_id||''),
      webAppUrl:String(row.web_app_url||''),
      useForUploads:String(row.use_for_uploads)==='true',
      status:String(row.status||'active'),
      createdAt:String(row.created_at||''),
      updatedAt:String(row.updated_at||'')
    }));
}

function testConnectionProfile(token,profileId) {
  try{
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const row=findBy_(ss,'ConnectionProfiles','profile_id',String(profileId||''));
    if(!row||row.status!=='active')throw new Error('ไม่พบการเชื่อมต่อที่ต้องการทดสอบ');
    const result={profileId:row.profile_id,connectionName:row.connection_name,spreadsheetName:'',folderName:'',webAppStatus:'ไม่ได้กำหนด'};
    if(row.spreadsheet_id)result.spreadsheetName=SpreadsheetApp.openById(normalizeGoogleId_(row.spreadsheet_id,'SHEET ID')).getName();
    if(row.folder_id)result.folderName=DriveApp.getFolderById(normalizeGoogleId_(row.folder_id,'FOLDER ID')).getName();
    if(row.web_app_url){
      const response=UrlFetchApp.fetch(String(row.web_app_url),{method:'get',followRedirects:true,muteHttpExceptions:true});
      const status=response.getResponseCode();
      if(status<200||status>=400)throw new Error('ทดสอบ WEB APP URL ไม่สำเร็จ (HTTP '+status+')');
      result.webAppStatus='เข้าถึงได้ (HTTP '+status+')';
    }
    logActivity_(ss,user.user_id,user.role,'TEST_CONNECTION_PROFILE',{profileId:row.profile_id,spreadsheetName:result.spreadsheetName,folderName:result.folderName,webAppStatus:result.webAppStatus});
    return ok_({result,message:'ทดสอบการเชื่อมต่อสำเร็จ'});
  }catch(err){return fail_(err);}
}

function driveFolderForUser_(user) {
  if(user&&['admin','customer','vendor'].includes(String(user.role||''))){
    const ss=db_();
    let scopeId='ADMIN';
    if(user.role==='customer')scopeId='CUSTOMER';
    if(user.role==='vendor'){
      const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);
      scopeId=shop?String(shop.shop_id):'';
    }
    if(scopeId){
      const profile=records_(ss,'ConnectionProfiles').filter(row=>
        row.status==='active'&&row.scope_type===String(user.role)&&row.scope_id===scopeId&&
        row.use_for_uploads==='true'&&row.folder_id
      ).sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')))[0];
      if(profile)return DriveApp.getFolderById(normalizeGoogleId_(profile.folder_id,'FOLDER ID'));
    }
  }
  return driveFolder_();
}

function connectionSettingsObject_(ss) {
  const props = PropertiesService.getScriptProperties();
  const result = {};
  ['A','B','C','D'].forEach(letter => {
    result['idsheet' + letter] = letter === 'A'
      ? (props.getProperty('NOVA_SPREADSHEET_ID_A') || props.getProperty('NOVA_SPREADSHEET_ID') || '')
      : (props.getProperty('NOVA_SPREADSHEET_ID_' + letter) || '');
  });
  result.folderId = props.getProperty('NOVA_DRIVE_FOLDER_ID') || '';
  try { result.webAppUrl = configuredWebAppUrl_(); } catch (err) { result.webAppUrl = ''; }
  result.apiSlots = {};
  ['A','B','C','D'].forEach(letter => {
    const hash = props.getProperty('NOVA_API_KEY_' + letter + '_HASH') || (letter === 'A' ? props.getProperty('NOVA_API_KEY_HASH') : '');
    const last4 = props.getProperty('NOVA_API_KEY_' + letter + '_LAST4') || (letter === 'A' ? props.getProperty('NOVA_API_KEY_LAST4') : '');
    result.apiSlots[letter] = {configured:!!hash,last4:last4 || ''};
  });
  const database = ss || db_();
  result.tenantConnections = tenantConnectionsObject_(database);
  const adminProfile=roleConnectionProfile_(database,'admin','ADMIN');
  result.adminConnection={profileId:adminProfile?.profile_id||'',spreadsheetId:result.idsheetA,folderId:result.folderId,webAppUrl:result.webAppUrl};
  result.tenantSyncError = props.getProperty('NOVA_TENANT_SYNC_LAST_ERROR') || '';
  return result;
}

function saveConnectionSettings(token, values) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sourceSs = db_(), user = auth_(token);
    requireRole_(user, ['admin']);
    const input = values || {};
    const ids = {};
    let targetPrimary = null;

    ['A','B','C','D'].forEach(letter => {
      const raw = String(input['idsheet' + letter] || '').trim();
      if (letter === 'A' && !raw) throw new Error('กรุณาระบุ idsheetA ซึ่งเป็นฐานข้อมูลหลัก');
      if (!raw) return;
      const id = normalizeGoogleId_(raw, 'idsheet' + letter);
      const opened = SpreadsheetApp.openById(id);
      ids[letter] = id;
      if (letter === 'A') targetPrimary = opened;
    });

    if (!targetPrimary) throw new Error('ไม่สามารถเปิด idsheetA ได้');
    const targetId = ids.A;
    const currentId = configuredSpreadsheetId_();
    if (targetId !== currentId) {
      if (!targetPrimary.getSheetByName('Users') || !targetPrimary.getSheetByName('Sessions')) {
        throw new Error('idsheetA ใหม่ยังไม่มีโครงสร้าง NOVA SHOP หรือยังไม่มี Users/Sessions กรุณาใช้ฐานข้อมูลเดิมหรือเตรียมสำเนาฐานข้อมูลก่อนสลับ');
      }
      const targetAdmin = records_(targetPrimary, 'Users').find(row => row.user_id === user.user_id && row.role === 'admin' && row.status === 'active');
      if (!targetAdmin || targetAdmin.password_hash !== user.password_hash) {
        throw new Error('idsheetA ใหม่ไม่ตรงกับบัญชีเจ้าของระบบปัจจุบัน เพื่อป้องกันการล็อกอินไม่ได้ กรุณาใช้สำเนาฐานข้อมูล NOVA SHOP ที่มีบัญชี admin เดิม');
      }
      ensureSchema_(targetPrimary);
      migrateUsernames_(targetPrimary);
      seedDefaults_(targetPrimary);
      ensureOfficialStore_(targetPrimary);
      const currentTokenHash = tokenHash_(token);
      const sourceSession = records_(sourceSs, 'Sessions').find(row => row.token_hash === currentTokenHash && row.status === 'active');
      if (!sourceSession) throw new Error('ไม่พบเซสชันปัจจุบัน กรุณาเข้าสู่ระบบใหม่แล้วลองอีกครั้ง');
      const exists = records_(targetPrimary, 'Sessions').some(row => row.token_hash === currentTokenHash && row.status === 'active');
      if (!exists) append_(targetPrimary, 'Sessions', sourceSession);
    }

    const folderRaw = String(input.FOLDER_ID || input.folderId || '').trim() || String(configuredFolderId_() || '');
    const folderId = normalizeGoogleId_(folderRaw, 'FOLDER_ID');
    const folder = DriveApp.getFolderById(folderId);

    const suppliedWebUrl = String(input.WEB_APP_URL || input.webAppUrl || '').trim();
    const webUrl = suppliedWebUrl || String(PropertiesService.getScriptProperties().getProperty('NOVA_WEB_APP_URL') || ScriptApp.getService().getUrl() || '').trim();
    if (webUrl && !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:[?#].*)?$/.test(webUrl)) {
      throw new Error('WEB_APP_URL ต้องเป็น URL ของ Google Apps Script Web App และลงท้ายด้วย /exec');
    }

    const props = PropertiesService.getScriptProperties();
    props.setProperty('NOVA_SPREADSHEET_ID_A', targetId);
    props.setProperty('NOVA_SPREADSHEET_ID', targetId);
    // Preserve existing legacy API Slot B-D connections when the settings UI
    // only submits the new ADMIN / CUSTOMER / per-shop configuration.
    ['B','C','D'].forEach(letter => {
      if (Object.prototype.hasOwnProperty.call(input,'idsheet' + letter)) {
        const raw=String(input['idsheet' + letter]||'').trim();
        if(raw)props.setProperty('NOVA_SPREADSHEET_ID_' + letter,normalizeGoogleId_(raw,'idsheet' + letter));
        else props.deleteProperty('NOVA_SPREADSHEET_ID_' + letter);
      }
    });
    props.setProperty('NOVA_DRIVE_FOLDER_ID', folder.getId());
    if (webUrl) props.setProperty('NOVA_WEB_APP_URL', webUrl);
    else props.deleteProperty('NOVA_WEB_APP_URL');
    saveRoleConnectionProfile_(targetPrimary,'admin','ADMIN',{spreadsheetId:targetId,folderId:folder.getId(),webAppUrl:webUrl});

    ensureSchema_(targetPrimary);
    migrateUsernames_(targetPrimary);
    seedDefaults_(targetPrimary);
    ensureOfficialStore_(targetPrimary);
    props.setProperty('NOVA_SCHEMA_VERSION', APP_CONFIG.VERSION);
    logActivity_(targetPrimary, user.user_id, user.role, 'SAVE_CONNECTION_SETTINGS', {
      idsheetSlots:Object.keys(ids),folderConfigured:true,webAppUrlConfigured:!!webUrl
    });
    return ok_({
      connections:connectionSettingsObject_(),
      primarySheetName:targetPrimary.getName(),
      folderName:folder.getName(),
      message:'บันทึกการเชื่อมต่อเรียบร้อย'
    });
  } catch (err) {
    return fail_(err);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function appendApiWebhookEvent_(ss, slot, eventName, payloadJson) {
  const headers = ['event_id','event_name','payload_json','received_at','source'];
  let sheet = ss.getSheetByName('WebhookEvents');
  if (!sheet) sheet = ss.insertSheet('WebhookEvents');
  let current = [];
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1,1,1,headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    current = headers.slice();
  } else {
    current = sheet.getRange(1,1,1,Math.max(sheet.getLastColumn(),1)).getDisplayValues()[0].map(String);
    headers.forEach(header => {
      if (!current.includes(header)) {
        current.push(header);
        sheet.getRange(1,current.length).setValue(header);
      }
    });
  }
  const record = {
    event_id:id_('WHK'),
    event_name:clean_(eventName || 'webhook.received',100),
    payload_json:String(payloadJson || '{}').slice(0,20000),
    received_at:now_(),
    source:'api-slot-' + String(slot || 'A')
  };
  sheet.appendRow(current.map(header => record[header] === undefined ? '' : record[header]));
  return record.event_id;
}

function configuredSpreadsheetId_() {
  return apiSpreadsheetId_('A');
}
function configuredFolderId_() {
  const fromProperties = PropertiesService.getScriptProperties().getProperty('NOVA_DRIVE_FOLDER_ID') || '';
  return fromProperties ? normalizeGoogleId_(fromProperties, 'NOVA_DRIVE_FOLDER_ID') : '';
}
function configuredWebAppUrl_() {
  const configured = String(PropertiesService.getScriptProperties().getProperty('NOVA_WEB_APP_URL') || '').trim();
  if (configured) {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:[?#].*)?$/.test(configured)) {
      throw new Error('WEB_APP_URL ต้องเป็น URL ที่ Deploy แล้วและลงท้ายด้วย /exec');
    }
    return configured;
  }
  try { return ScriptApp.getService().getUrl() || ''; } catch (err) { return ''; }
}
function driveFolder_() {
  const id = configuredFolderId_();
  if (!id) throw new Error('ยังไม่ได้กำหนด FOLDER_ID หรือ NOVA_DRIVE_FOLDER_ID กรุณารัน setupSystem()');
  return DriveApp.getFolderById(id);
}

function db_() {
  const id=configuredSpreadsheetId_();
  if(!id)throw new Error('ยังไม่ได้เชื่อมต่อฐานข้อมูล กรุณากำหนด idsheetA ในเมนูตั้งค่าระบบ หรือรัน setupSystem() ก่อน');
  const ss=SpreadsheetApp.openById(id);
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty('NOVA_SCHEMA_VERSION')!==APP_CONFIG.VERSION){ensureSchema_(ss);migrateUsernames_(ss);seedDefaults_(ss);ensureOfficialStore_(ss);props.setProperty('NOVA_SCHEMA_VERSION',APP_CONFIG.VERSION);}
  return ss;
}
function ensureSchema_(ss) {
  Object.keys(TABLES).forEach(name=>{
    let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);
    const headers=TABLES[name];
    if(sh.getLastRow()===0){sh.getRange(1,1,1,headers.length).setValues([headers]);sh.setFrozenRows(1);sh.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#ee4d2d').setFontColor('#ffffff');}
    else {
      const current=sh.getRange(1,1,1,Math.max(sh.getLastColumn(),1)).getDisplayValues()[0];
      headers.forEach(h=>{if(!current.includes(h)){sh.getRange(1,sh.getLastColumn()+1).setValue(h);}});
      sh.setFrozenRows(1);
    }
  });
}
function migrateUsernames_(ss) {
  const users = records_(ss,'Users');
  const used = new Set(users.map(u => String(u.username || '').toLowerCase()).filter(Boolean));
  users.forEach(u => {
    if (u.username) return;
    let base = String(u.email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g,'').replace(/^[^a-z0-9]+/,'');
    if (base.length < 4) base = ('user' + base).slice(0,24);
    base = base.slice(0,24) || 'member';
    let candidate = base;
    if (used.has(candidate)) {
      const suffix = String(u.user_id || '').replace(/[^a-z0-9]/gi,'').slice(-5).toLowerCase() || String(Math.floor(Math.random()*90000+10000));
      candidate = (base.slice(0, Math.max(4,24-suffix.length-1)) + '_' + suffix).slice(0,24);
    }
    let n = 2;
    while (used.has(candidate)) { const tail=String(n++); candidate=(base.slice(0,24-tail.length-1)+'_'+tail).slice(0,24); }
    updateById_(ss,'Users','user_id',u.user_id,{username:candidate});
    used.add(candidate);
  });
}
function seedDefaults_(ss) {
  const existing=records_(ss,'Settings');
  Object.keys(DEFAULT_SETTINGS).forEach(k=>{if(!existing.some(x=>x.key===k))append_(ss,'Settings',{key:k,value:DEFAULT_SETTINGS[k],updated_at:now_()});});
  const cats=records_(ss,'Categories');
  DEFAULT_CATEGORIES.forEach((name,i)=>{if(!cats.some(c=>c.name===name))append_(ss,'Categories',{category_id:id_('CAT'),name,slug:slug_(name),parent_id:'',status:'active',sort_order:i+1,created_at:now_()});});
}
function records_(ss, table) {
  const cacheKey=String(ss.getId())+'::'+String(table);
  if(Object.prototype.hasOwnProperty.call(NOVA_REQUEST_RECORD_CACHE,cacheKey))return NOVA_REQUEST_RECORD_CACHE[cacheKey];
  const sh=ss.getSheetByName(table);
  if(!sh||sh.getLastRow()<2){NOVA_REQUEST_RECORD_CACHE[cacheKey]=[];return NOVA_REQUEST_RECORD_CACHE[cacheKey];}
  const lastRow=sh.getLastRow(),lastCol=sh.getLastColumn();
  const values=sh.getRange(1,1,lastRow,lastCol).getValues(),headers=values[0].map(String);
  const rows=values.slice(1).filter(row=>row.some(v=>v!==''&&v!==null)).map(row=>{
    const o={};
    headers.forEach((h,i)=>{
      const value=row[i] instanceof Date?row[i].toISOString():row[i];
      o[h]=isPhoneColumn_(h)?normalizePhone_(value):value;
    });
    return o;
  });
  NOVA_REQUEST_RECORD_CACHE[cacheKey]=rows;
  return rows;
}
function append_(ss,table,obj) {
  const sh=ss.getSheetByName(table);
  const lastCol=sh.getLastColumn();
  const headers=sh.getRange(1,1,1,lastCol).getDisplayValues()[0].map(String);
  const row=headers.map(h=>obj[h]===undefined?'':(isPhoneColumn_(h)?normalizePhone_(obj[h]):obj[h]));
  const rowIndex=sh.getLastRow()+1;
  headers.forEach((h,i)=>{if(isPhoneColumn_(h))sh.getRange(rowIndex,i+1).setNumberFormat('@');});
  sh.getRange(rowIndex,1,1,headers.length).setValues([row]);
  invalidateRequestRecordCache_(ss,table);
  mirrorTenantRecord_(ss,table,obj);
}
function findBy_(ss,table,key,value){
  const cacheKey=String(ss.getId())+'::'+String(table);
  if(Object.prototype.hasOwnProperty.call(NOVA_REQUEST_RECORD_CACHE,cacheKey)){
    const wanted=String(value).toLowerCase();
    return NOVA_REQUEST_RECORD_CACHE[cacheKey].find(row=>String(row[key]).toLowerCase()===wanted)||null;
  }
  const sh=ss.getSheetByName(table);
  if(!sh||sh.getLastRow()<2)return null;
  const lastCol=sh.getLastColumn(),headers=sh.getRange(1,1,1,lastCol).getDisplayValues()[0].map(String),keyIndex=headers.indexOf(key);
  if(keyIndex<0)return null;
  const match=sh.getRange(2,keyIndex+1,sh.getLastRow()-1,1)
    .createTextFinder(String(value)).matchEntireCell(true).matchCase(true).findNext();
  if(!match)return null;
  const values=sh.getRange(match.getRow(),1,1,lastCol).getValues()[0],record={};
  headers.forEach((h,i)=>{
    const cell=values[i] instanceof Date?values[i].toISOString():values[i];
    record[h]=isPhoneColumn_(h)?normalizePhone_(cell):cell;
  });
  return record;
}

function findUserForLogin_(ss,identifier){
  const sh=ss.getSheetByName('Users');
  if(!sh||sh.getLastRow()<2)return null;
  const lastRow=sh.getLastRow(),lastCol=sh.getLastColumn();
  const headers=sh.getRange(1,1,1,lastCol).getDisplayValues()[0].map(String);
  const rowToRecord=rowNumber=>{
    const values=sh.getRange(rowNumber,1,1,lastCol).getValues()[0],record={};
    headers.forEach((header,index)=>{
      const value=values[index] instanceof Date?values[index].toISOString():values[index];
      record[header]=isPhoneColumn_(header)?normalizePhone_(value):value;
    });
    return record;
  };
  // Search username and email using exact-cell case-insensitive matching.
  for(const key of ['username','email']){
    const col=headers.indexOf(key);
    if(col<0)continue;
    const match=sh.getRange(2,col+1,lastRow-1,1)
      .createTextFinder(String(identifier)).matchEntireCell(true).matchCase(false).findNext();
    if(match)return rowToRecord(match.getRow());
  }
  // Phone numbers are compared after normalization so spaces, dashes and
  // international prefixes are handled consistently with the stored profile.
  const phoneCol=headers.findIndex(isPhoneColumn_);
  const normalizedIdentifier=normalizePhone_(identifier);
  if(phoneCol>=0&&normalizedIdentifier){
    const phones=sh.getRange(2,phoneCol+1,lastRow-1,1).getDisplayValues();
    const index=phones.findIndex(row=>normalizePhone_(row[0])===normalizedIdentifier);
    if(index>=0)return rowToRecord(index+2);
  }
  return null;
}
function updateById_(ss,table,key,id,patch){
  const sh=ss.getSheetByName(table);
  if(!sh||sh.getLastRow()<2)return false;
  const lastCol=sh.getLastColumn(),headers=sh.getRange(1,1,1,lastCol).getDisplayValues()[0].map(String);
  const keyIndex=headers.indexOf(key);
  if(keyIndex<0)return false;
  const match=sh.getRange(2,keyIndex+1,sh.getLastRow()-1,1)
    .createTextFinder(String(id)).matchEntireCell(true).matchCase(true).findNext();
  if(!match)return false;
  const rowNumber=match.getRow(),range=sh.getRange(rowNumber,1,1,lastCol);
  Object.keys(patch).forEach(k=>{
    const col=headers.indexOf(k);
    if(col>=0){
      const cell=sh.getRange(rowNumber,col+1);
      if(isPhoneColumn_(headers[col])){
        cell.setNumberFormat('@');
        cell.setValue(normalizePhone_(patch[k]));
      }else{
        cell.setValue(patch[k]);
      }
    }
  });
  // Read back only the changed row for the tenant mirror; unrelated formulas stay intact.
  const updated=range.getValues()[0],record={};
  headers.forEach((h,i)=>record[h]=updated[i] instanceof Date?updated[i].toISOString():updated[i]);
  invalidateRequestRecordCache_(ss,table);
  mirrorTenantRecord_(ss,table,record);
  return true;
}
function deleteById_(ss,table,key,id){
  const sh=ss.getSheetByName(table);
  if(!sh||sh.getLastRow()<2)return false;
  const lastCol=sh.getLastColumn(),headers=sh.getRange(1,1,1,lastCol).getDisplayValues()[0].map(String);
  const keyIndex=headers.indexOf(key);
  if(keyIndex<0)return false;
  const match=sh.getRange(2,keyIndex+1,sh.getLastRow()-1,1)
    .createTextFinder(String(id)).matchEntireCell(true).matchCase(true).findNext();
  if(!match)return false;
  const rowNumber=match.getRow(),values=sh.getRange(rowNumber,1,1,lastCol).getValues()[0],record={};
  headers.forEach((h,i)=>record[h]=values[i] instanceof Date?values[i].toISOString():values[i]);
  sh.deleteRow(rowNumber);
  invalidateRequestRecordCache_(ss,table);
  mirrorTenantDelete_(ss,table,id,record);
  return true;
}
function settingsObject_(ss){const out={};records_(ss,'Settings').forEach(x=>out[x.key]=String(x.value));return out;}
function platformBrandName_(ss){
  const settings=settingsObject_(ss);
  const configured=String(settings.platform_name||'').trim();
  if(configured)return configured;
  const official=records_(ss,'Shops').find(shop=>String(shop.is_official)==='true'&&String(shop.status)==='approved')||null;
  const savedName=String(official&&official.shop_name||'').trim();
  return savedName==='NOVA Official Store'?'':savedName;
}
function setSetting_(ss,key,value){const r=findBy_(ss,'Settings','key',key);if(r)updateById_(ss,'Settings','key',key,{value,updated_at:now_()});else append_(ss,'Settings',{key,value,updated_at:now_()});}
function auth_(token,allowRequiredPasswordChange){
  if(!token)throw new Error('กรุณาเข้าสู่ระบบ');
  const ss=db_(),hash=tokenHash_(token);
  const row=findBy_(ss,'Sessions','token_hash',hash);
  if(!row||row.status!=='active'||new Date(row.expires_at).getTime()<Date.now())throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
  const user=findBy_(ss,'Users','user_id',row.user_id);
  if(!user||user.status!=='active')throw new Error('บัญชีนี้ไม่สามารถใช้งานได้');
  if(user.role!=='admin'&&String(settingsObject_(ss).maintenance_mode||'false')==='true')throw new Error('ระบบอยู่ระหว่างปรับปรุงชั่วคราว กรุณาลองใหม่ภายหลัง');
  if(String(user.must_change_password||'false')==='true'&&!allowRequiredPasswordChange)throw new Error('บัญชีนี้ต้องเปลี่ยนรหัสผ่านก่อนใช้งานต่อ');
  if(Date.now()-new Date(row.last_seen_at||row.created_at).getTime()>300000)updateById_(ss,'Sessions','session_id',row.session_id,{last_seen_at:now_()});
  return user;
}
function createSession_(ss,userId,userAgent){
  const token=randomToken_()+randomToken_(),now=Date.now(),expires=new Date(now+APP_CONFIG.SESSION_HOURS*3600000).toISOString();
  const ua=clean_(userAgent,300),label=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iPhone / iPad':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'Mac':/Linux/i.test(ua)?'Linux':'อุปกรณ์ที่ไม่ระบุ';
  append_(ss,'Sessions',{session_id:id_('SES'),user_id:userId,token_hash:tokenHash_(token),expires_at:expires,created_at:new Date(now).toISOString(),last_seen_at:new Date(now).toISOString(),status:'active',user_agent:ua,device_label:label});
  return token;
}
function passwordHash_(password,salt){const pepper=PropertiesService.getScriptProperties().getProperty('NOVA_PASSWORD_PEPPER')||'NOVA-SHOP';return Utilities.base64Encode(Utilities.computeHmacSha256Signature(String(password)+'|'+salt,pepper));}
function tokenHash_(token){return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(token||'')));}
function publicUser_(u){return {userId:u.user_id,username:u.username||'',email:u.email,name:u.name,phone:normalizePhone_(u.phone),gender:String(u.gender||''),birthDate:String(u.birth_date||'').slice(0,10),walletBalance:Number(u.wallet_balance)||0,role:u.role,status:u.status};}
function publicShop_(s){return {shopId:s.shop_id,name:s.shop_name,description:s.description,logoUrl:s.logo_url,coverUrl:s.cover_url,status:s.status};}
function adminShop_(s){return Object.assign(publicShop_(s),{ownerUserId:s.owner_user_id||'',commissionRate:Number(s.commission_rate)||0,balance:Number(s.balance)||0,isOfficial:String(s.is_official)==='true',isDemo:String(s.is_demo)==='true'});}
function publicProduct_(p,shops,ss,allDeals,vendorChatAvailability){
  const shop=Array.isArray(shops)?shops.find(s=>String(s.shop_id)===String(p.shop_id)):(shops||{})[String(p.shop_id)];
  const availability=shop&&vendorChatAvailability?vendorChatAvailability[String(shop.owner_user_id)]!==false:true;
  const out=Object.assign(publicProductBasic_(p),{
    shopName:shop?shop.shop_name:'',shopId:p.shop_id,shopChatAvailable:availability
  });
  if(ss){
    const deal=Array.isArray(allDeals)?activeFlashDeal_(ss,p.product_id,allDeals):(allDeals||{})[String(p.product_id)]||null;
    if(deal){
      const value=Number(deal.discount_value)||0;
      const price=Math.max(0,Math.round((deal.discount_type==='percent'?Number(p.price)*(1-value/100):Number(p.price)-value)*100)/100);
      if(price<Number(p.price)){
        out.compareAtPrice=Number(p.price);out.price=price;out.flashDeal=true;
        const dealEnd=deal.end_at?new Date(deal.end_at):null;
        out.flashDealEndAt=dealEnd&&Number.isFinite(dealEnd.getTime())?dealEnd.toISOString():'';
        out.flashDealQuota=Math.max(0,Number(deal.quota)||0);
        out.flashDealSold=Math.max(0,Number(deal.sold)||0);
      }
    }
  }
  return out;
}
function normalizeDriveImageUrl_(value){
  let raw='';
  if(typeof value==='string')raw=value.trim();
  else if(value&&typeof value==='object')raw=String(value.url||value.src||value.imageUrl||value.image_url||value.downloadUrl||value.fileUrl||value.file_url||value.fileId||value.file_id||value.driveId||value.id||'').trim();
  if(!raw)return '';
  if(/^data:image\//i.test(raw))return raw;
  const patterns=[/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,/[?&]id=([a-zA-Z0-9_-]+)/i,/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i,/drive\.google\.com\/thumbnail\?id=([a-zA-Z0-9_-]+)/i];
  let fileId='';
  for(let i=0;i<patterns.length;i++){const match=raw.match(patterns[i]);if(match){fileId=match[1];break;}}
  if(!fileId&&/^[a-zA-Z0-9_-]{20,}$/.test(raw))fileId=raw;
  if(fileId)return 'https://lh3.googleusercontent.com/d/'+fileId;
  return /^https?:\/\//i.test(raw)?raw:'';
}
function productImageGallery_(p){
  const images=[];
  const add=value=>{const url=normalizeDriveImageUrl_(value);if(url&&!images.includes(url))images.push(url);};
  add(p&&p.image_url);
  let gallery=p&&p.gallery_json;
  if(typeof gallery==='string'&&gallery.trim()){try{gallery=JSON.parse(gallery)}catch(e){gallery=[]}}
  if(!Array.isArray(gallery))gallery=gallery?[gallery]:[];
  gallery.forEach(add);
  return images;
}
function publicProductBasic_(p){const images=productImageGallery_(p);return {productId:p.product_id,shopId:p.shop_id,categoryId:p.category_id,categoryName:p.category_name,name:p.name,description:p.description,price:Number(p.price)||0,compareAtPrice:Number(p.compare_at_price)||0,stock:Number(p.stock)||0,sku:p.sku,imageUrl:images[0]||'',imageGallery:images,videoUrl:String(p.video_url||''),status:p.status,featured:p.featured===true||String(p.featured)==='true',createdAt:p.created_at,updatedAt:p.updated_at||p.created_at};}
function cleanupCheckedOutCartItems_(master,cartDb,userId){
  try{
    const orders=records_(master,'Orders').filter(order=>String(order.customer_id)===String(userId));
    if(!orders.length)return 0;
    const orderIds=new Set(orders.map(order=>String(order.order_id)));
    const orderById={};orders.forEach(order=>orderById[String(order.order_id)]=order);
    const latestOrderByProduct={};
    records_(master,'OrderItems').filter(item=>orderIds.has(String(item.order_id))).forEach(item=>{
      const order=orderById[String(item.order_id)],key=String(item.product_id);
      if(order&&(!latestOrderByProduct[key]||String(order.created_at||'')>String(latestOrderByProduct[key].created_at||'')))latestOrderByProduct[key]=order;
    });
    let removed=0;
    records_(cartDb,'CartItems').filter(row=>String(row.user_id)===String(userId)).forEach(row=>{
      const order=latestOrderByProduct[String(row.product_id)];
      if(order&&String(row.updated_at||'')<=String(order.created_at||'')){
        if(deleteById_(cartDb,'CartItems','cart_item_id',row.cart_item_id))removed++;
      }
    });
    return removed;
  }catch(err){
    try{PropertiesService.getScriptProperties().setProperty('NOVA_CUSTOMER_CART_CLEANUP_ERROR',String(err&&err.message||err).slice(0,300));}catch(ignore){}
    return 0;
  }
}
function cartForUser_(ss,userId){const user=findBy_(ss,'Users','user_id',userId),cartDb=user&&user.role==='customer'?customerStorageForUser_(ss,user):ss;cleanupCheckedOutCartItems_(ss,cartDb,userId);const products=records_(ss,'Products'),shops=records_(ss,'Shops'),deals=records_(ss,'FlashDeals');return records_(cartDb,'CartItems').filter(c=>String(c.user_id)===String(userId)).map(c=>{const p=products.find(x=>x.product_id===c.product_id);const shop=p?shops.find(s=>s.shop_id===p.shop_id):null;return p?{product:publicProduct_(p,shops,ss,deals),quantity:Number(c.quantity)||0,shopName:shop?shop.shop_name:''}:null;}).filter(Boolean);}
function publicOrders_(orders,ss,allItems,allShops,allPayments,allHistory){
  const rows=orders||[];
  const orderIds=new Set(rows.map(o=>String(o.order_id)));
  const itemRows=allItems||records_(ss,'OrderItems');
  const shopRows=allShops||records_(ss,'Shops');
  const paymentRows=allPayments||records_(ss,'Payments');
  const historyRows=allHistory||records_(ss,'OrderStatusHistory');
  const itemsByOrder=Object.create(null),shopById=Object.create(null),paymentByOrder=Object.create(null),historyByOrder=Object.create(null);
  itemRows.forEach(item=>{
    const key=String(item.order_id||'');
    if(!orderIds.has(key))return;
    if(!itemsByOrder[key])itemsByOrder[key]=[];
    itemsByOrder[key].push({
      productId:item.product_id,name:item.product_name,imageUrl:item.product_image,
      unitPrice:Number(item.unit_price),quantity:Number(item.quantity),lineTotal:Number(item.line_total)
    });
  });
  shopRows.forEach(shop=>{shopById[String(shop.shop_id)]=shop;});
  paymentRows.forEach(payment=>{
    const key=String(payment.order_id||'');
    if(orderIds.has(key)&&!paymentByOrder[key])paymentByOrder[key]=payment;
  });
  historyRows.forEach(event=>{
    const key=String(event.order_id||'');
    if(!orderIds.has(key))return;
    if(!historyByOrder[key])historyByOrder[key]=[];
    historyByOrder[key].push({
      status:String(event.status||''),note:String(event.note||''),
      createdAt:String(event.created_at||''),role:String(event.created_role||'')
    });
  });
  return rows.map(o=>{
    const key=String(o.order_id||''),shop=shopById[String(o.shop_id)]||{},payment=paymentByOrder[key]||{};
    let events=(historyByOrder[key]||[]).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)));
    // For legacy orders, use only dates already present in the order/payment records.
    if(!events.length){
      events=[{status:'new',note:'รับคำสั่งซื้อแล้ว',createdAt:String(o.created_at||''),role:'system'}];
      if(String(payment.status||o.payment_status)==='paid'){
        events.push({status:'payment_paid',note:'ยืนยันการชำระเงินแล้ว',createdAt:String(payment.updated_at||o.updated_at||''),role:'system'});
      }
      if(String(o.status||'new')!=='new'){
        events.push({status:String(o.status),note:'สถานะล่าสุดของคำสั่งซื้อ',createdAt:String(o.updated_at||''),role:'system'});
      }
    }
    return {
      orderId:o.order_id,checkoutGroupId:o.checkout_group_id,shopId:o.shop_id,
      shopName:shop.shop_name||'',shopLogoUrl:shop.logo_url||'',
      subtotal:Number(o.subtotal),shippingFee:Number(o.shipping_fee),discount:Number(o.discount_amount),
      total:Number(o.total_amount),commission:Number(o.commission_amount),vendorNet:Number(o.vendor_net_amount),
      shippingName:o.shipping_name,shippingPhone:normalizePhone_(o.shipping_phone),address:o.shipping_address,
      paymentMethod:o.payment_method,paymentStatus:o.payment_status,hasProof:!!payment.proof_url,
      balanceCredited:String(o.balance_credited)==='true',status:o.status,
      isPinned:String(o.is_pinned||'').toLowerCase()==='true',
      shippingCarrier:String(o.shipping_carrier||''),trackingNumber:o.tracking_number,
      createdAt:o.created_at,updatedAt:o.updated_at,events,
      items:itemsByOrder[key]||[]
    };
  });
}
function publicOrder_(o,ss,allItems,allShops,allPayments){const sourceItems=allItems||records_(ss,'OrderItems');const items=sourceItems.filter(i=>i.order_id===o.order_id).map(i=>({productId:i.product_id,name:i.product_name,imageUrl:i.product_image,unitPrice:Number(i.unit_price),quantity:Number(i.quantity),lineTotal:Number(i.line_total)}));const sourceShops=allShops||records_(ss,'Shops');const sourcePayments=allPayments||records_(ss,'Payments');const sh=sourceShops.find(x=>x.shop_id===o.shop_id);const payment=sourcePayments.find(x=>x.order_id===o.order_id)||{};return {orderId:o.order_id,checkoutGroupId:o.checkout_group_id,shopId:o.shop_id,shopName:sh?sh.shop_name:'',subtotal:Number(o.subtotal),shippingFee:Number(o.shipping_fee),total:Number(o.total_amount),commission:Number(o.commission_amount),vendorNet:Number(o.vendor_net_amount),shippingName:o.shipping_name,shippingPhone:normalizePhone_(o.shipping_phone),address:o.shipping_address,paymentMethod:o.payment_method,paymentStatus:o.payment_status,hasProof:!!payment.proof_url,balanceCredited:String(o.balance_credited)==='true',status:o.status,trackingNumber:o.tracking_number,createdAt:o.created_at,items};}
function adminStats_(ss){const users=records_(ss,'Users'),shops=records_(ss,'Shops'),products=records_(ss,'Products'),orders=records_(ss,'Orders');const total=orders.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+(Number(o.total_amount)||0),0);return {sales:total,orders:orders.length,shops:shops.length,users:users.length,products:products.length,pendingShops:shops.filter(s=>s.status==='pending').length,pendingOrders:orders.filter(o=>o.status==='new').length};}
function creditVendorBalance_(ss,orderId){
  const order=findBy_(ss,'Orders','order_id',orderId);
  if(!order||String(order.balance_credited)==='true')return false;
  const shop=findBy_(ss,'Shops','shop_id',order.shop_id);
  if(!shop)return false;
  updateById_(ss,'Shops','shop_id',shop.shop_id,{balance:(Number(shop.balance)||0)+(Number(order.vendor_net_amount)||0),updated_at:now_()});
  updateById_(ss,'Orders','order_id',order.order_id,{balance_credited:true,updated_at:now_()});
  return true;
}
function restoreOrderStock_(ss,order,userId){records_(ss,'OrderItems').filter(i=>i.order_id===order.order_id).forEach(i=>{const p=findBy_(ss,'Products','product_id',i.product_id);if(p){const n=Number(p.stock)+Number(i.quantity);updateById_(ss,'Products','product_id',p.product_id,{stock:n,updated_at:now_()});append_(ss,'InventoryLogs',{log_id:id_('INV'),product_id:p.product_id,shop_id:p.shop_id,change_qty:Number(i.quantity),stock_after:n,reason:'ORDER_CANCELLED',reference_id:order.order_id,created_by:userId,created_at:now_()});}});}
function logActivity_(ss,userId,role,action,details){
  const detailsJson=JSON.stringify(details||{}),createdAt=now_();
  append_(ss,'ActivityLogs',{log_id:id_('LOG'),user_id:userId,role,action,details_json:detailsJson,created_at:createdAt});
  if(String(role)==='customer'&&tenantConnection_(ss,'customer','CUSTOMER')){
    try{
      const customerDb=customerStorageForUser_(ss,userId);
      append_(customerDb,'CustomerActivity',{activity_id:id_('CACT'),user_id:String(userId),action:String(action),details_json:detailsJson,created_at:createdAt});
    }catch(err){try{PropertiesService.getScriptProperties().setProperty('NOVA_CUSTOMER_ACTIVITY_SYNC_ERROR',String(err&&err.message||err).slice(0,300));}catch(ignore){}}
  }
}
function ownerOnly_(){
  const active=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
  const effective=String(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  if(!active||!effective||active!==effective)throw new Error('คำสั่งนี้อนุญาตให้เจ้าของสคริปต์เรียกจาก Apps Script Editor เท่านั้น');
}
function requireRole_(user,roles){if(!roles.includes(user.role))throw new Error('คุณไม่มีสิทธิ์ใช้งานส่วนนี้');}
function id_(prefix){return prefix+'-'+Utilities.getUuid().replace(/-/g,'').slice(0,16).toUpperCase();}
function randomToken_(){return Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');}
function now_(){return new Date().toISOString();}
function clean_(v,max){const value=String(v==null?'':v).replace(/[<>\u0000-\u001f]/g,' ').trim().slice(0,max||500);return /^\s*[=+\-@]/.test(value)?"'"+value:value;}
function slug_(s){return String(s||'item').toLowerCase().replace(/[^a-z0-9ก-๙]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'item';}
function descDate_(a,b){return String(b.created_at||'').localeCompare(String(a.created_at||''));}
function ok_(data){return Object.assign({ok:true},data||{});}
function fail_(err){return {ok:false,message:(err&&err.message)?err.message:String(err||'เกิดข้อผิดพลาด')};}

/**
 * Return live sidebar notification counts using existing platform sheets.
 * Counts are distinct unread conversations (not individual unread messages) for chat items,
 * plus pending items for orders / payouts / returns / approvals.
 */
function getSidebarNotificationCounts(token){
  try{
    const ss=db_(),u=auth_(token);
    requireRole_(u,['admin','vendor']);
    const shops=records_(ss,'Shops');
    const orders=records_(ss,'Orders');
    const payouts=records_(ss,'Payouts');
    const messages=records_(ss,'ChatMessages');
    const counts={};
    const officialShopIds=new Set(shops.filter(s=>s.is_official===true||String(s.is_official).toLowerCase()==='true'||String(s.is_official)==='1').map(s=>String(s.shop_id)));
    const unreadThreads=(rows,readField,accept)=>{
      const ids=new Set();
      rows.forEach(m=>{
        if(!m.thread_id||!accept(m)||chatBool_(m[readField]))return;
        ids.add(String(m.thread_id));
      });
      return ids.size;
    };
    if(u.role==='admin'){
      counts.chats=unreadThreads(messages,'read_by_admin',m=>String(m.conversation_type||'customer_shop')==='vendor_admin'&&String(m.sender_role)==='vendor');
      counts['official-chats']=unreadThreads(messages,'read_by_admin',m=>String(m.conversation_type||'customer_shop')==='customer_shop'&&String(m.sender_role)==='customer'&&officialShopIds.has(String(m.shop_id)));
      counts.payouts=payouts.filter(p=>String(p.status)==='pending').length;
      counts.orders=orders.filter(o=>String(o.status)==='new').length;
      counts.payments=records_(ss,'Payments').filter(p=>['pending','unpaid','awaiting_payment'].includes(String(p.status||'').toLowerCase())).length;
      counts.returns=records_(ss,'ReturnRequests').filter(r=>['requested','pending'].includes(String(r.status||'').toLowerCase())).length;
      counts.sellers=shops.filter(s=>String(s.status)==='pending'&&String(s.is_official)!=='true').length;
      return ok_({counts:{admin:counts}});
    }
    const shop=shops.find(s=>String(s.owner_user_id)===String(u.user_id));
    if(!shop)throw new Error('ไม่พบร้านค้าของบัญชีนี้');
    const shopId=String(shop.shop_id);
    const scopedMessages=messages.filter(m=>String(m.shop_id)===shopId);
    counts.chats=unreadThreads(scopedMessages,'read_by_vendor',m=>String(m.sender_role)==='customer'&&String(m.conversation_type||'customer_shop')==='customer_shop');
    counts.payouts=payouts.filter(p=>String(p.shop_id)===shopId&&String(p.status)==='pending').length;
    counts.orders=orders.filter(o=>String(o.shop_id)===shopId&&String(o.status)==='new').length;
    return ok_({counts:{vendor:counts}});
  }catch(e){return fail_(e);}
}


/** Admin-only shop profile editor. Shop rows are retained to preserve orders and financial history. */
function adminUpdateShopProfile(token,shopId,form){
  try{
    const ss=db_(),admin=auth_(token);requireRole_(admin,['admin']);
    const id=String(shopId||'').trim(),shop=findBy_(ss,'Shops','shop_id',id);
    if(!shop)throw new Error('ไม่พบข้อมูลร้านค้า');
    if(chatBool_(shop.is_official))throw new Error('ร้านค้าทางการต้องแก้ไขผ่านเมนูร้านค้าทางการ');
    const name=clean_(form&&form.shopName,120);
    if(!name)throw new Error('กรุณาระบุชื่อร้านค้า');
    const duplicate=records_(ss,'Shops').find(row=>String(row.shop_id)!==id&&String(row.shop_name||'').trim().toLowerCase()===name.toLowerCase());
    if(duplicate)throw new Error('มีชื่อร้านค้านี้อยู่แล้ว');
    const description=clean_(form&&form.description,1200);
    const logoUrl=clean_(form&&form.logoUrl,1000),coverUrl=clean_(form&&form.coverUrl,1000);
    updateById_(ss,'Shops','shop_id',id,{
      shop_name:name,slug:slug_(name)+'-'+id.slice(-5),description,
      logo_url:logoUrl,cover_url:coverUrl,updated_at:now_()
    });
    logActivity_(ss,admin.user_id,admin.role,'ADMIN_UPDATE_SHOP_PROFILE',{shopId:id,shopName:name});
    return ok_({message:'บันทึกข้อมูลร้านค้าแล้ว'});
  }catch(err){return fail_(err);}
}

/** Returns a fresh public-style storefront payload for an admin preview of any shop. */
function getAdminShopfrontData(token,shopId){
  resetRequestRecordCache_();
  try{
    const ss=db_(),admin=auth_(token);requireRole_(admin,['admin']);
    const id=String(shopId||'').trim(),shop=findBy_(ss,'Shops','shop_id',id);
    if(!shop)throw new Error('ไม่พบร้านค้าที่ต้องการดูหน้าร้าน');
    const allShops=records_(ss,'Shops'),shopById=Object.create(null);
    allShops.forEach(row=>shopById[String(row.shop_id)]=row);
    const ownerId=String(shop.owner_user_id||''),owner=findBy_(ss,'Users','user_id',ownerId)||{};
    const preferences=records_(ss,'AccountPreferences'),preferenceByUserId=Object.create(null);
    preferences.forEach(row=>preferenceByUserId[String(row.user_id)]=row);
    const ownerPreference=preferenceByUserId[ownerId]||{};
    const products=records_(ss,'Products').filter(row=>String(row.shop_id)===id&&String(row.status)==='active');
    const productIds=new Set(products.map(row=>String(row.product_id)));
    const allDeals=records_(ss,'FlashDeals'),now=Date.now(),dealByProduct=Object.create(null);
    allDeals.forEach(deal=>{
      const productId=String(deal.product_id||'');
      if(!productId||dealByProduct[productId])return;
      const startOk=!deal.start_at||new Date(deal.start_at).getTime()<=now;
      const endOk=!deal.end_at||new Date(deal.end_at).getTime()>=now;
      const quotaOk=!Number(deal.quota)||Number(deal.sold||0)<Number(deal.quota);
      if(String(deal.status)==='active'&&startOk&&endOk&&quotaOk)dealByProduct[productId]=deal;
    });
    const availability=Object.create(null);availability[ownerId]=String(ownerPreference.chat_available)!=='false';
    const soldByProduct=Object.create(null),reviewByProduct=Object.create(null);
    const allOrders=records_(ss,'Orders'),validOrders=allOrders.filter(row=>String(row.status)!=='cancelled');
    const validOrderIds=new Set(validOrders.map(row=>String(row.order_id)));
    records_(ss,'OrderItems').forEach(item=>{
      if(!validOrderIds.has(String(item.order_id)))return;
      const key=String(item.product_id||'');soldByProduct[key]=(soldByProduct[key]||0)+(Number(item.quantity)||0);
    });
    records_(ss,'Reviews').filter(row=>!row.status||String(row.status)==='approved').forEach(review=>{
      const key=String(review.product_id||'');
      if(!productIds.has(key))return;
      (reviewByProduct[key]||(reviewByProduct[key]=[])).push(Number(review.rating)||0);
    });
    const productRows=products.map(product=>{
      const base=publicProduct_(product,shopById,ss,dealByProduct,availability);
      const ratings=reviewByProduct[String(product.product_id)]||[];
      return Object.assign({},base,{
        soldCount:Number(soldByProduct[String(product.product_id)]||0),
        reviewCount:ratings.length,
        ratingAverage:ratings.length?Number((ratings.reduce((sum,value)=>sum+value,0)/ratings.length).toFixed(1)):0
      });
    }).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const followRows=records_(ss,'ShopFollows').filter(row=>String(row.status||'active')==='active');
    const shopReviews=Object.keys(reviewByProduct).reduce((total,key)=>total+reviewByProduct[key].length,0);
    const ratingTotal=Object.keys(reviewByProduct).reduce((total,key)=>total+reviewByProduct[key].reduce((sum,value)=>sum+value,0),0);
    const sessions=records_(ss,'Sessions').filter(row=>String(row.user_id)===ownerId).sort((a,b)=>String(b.last_seen_at||b.created_at||'').localeCompare(String(a.last_seen_at||a.created_at||'')));
    const shopOrders=validOrders.filter(row=>String(row.shop_id)===id);
    const publicShop=Object.assign(publicShop_(shop),{
      productCount:productRows.length,
      followerCount:followRows.filter(row=>String(row.shop_id)===id).length,
      followingCount:followRows.filter(row=>String(row.user_id)===ownerId).length,
      reviewCount:shopReviews,
      averageRating:shopReviews?Number((ratingTotal/shopReviews).toFixed(1)):0,
      chatAvailable:String(ownerPreference.chat_available)!=='false',
      lastLoginAt:sessions[0]?.last_seen_at||sessions[0]?.created_at||'',
      joinedAt:shop.created_at||'',
      salesCount:shopOrders.length,
      isFollowing:false,
      isOfficial:chatBool_(shop.is_official),
      ownerName:String(owner.name||owner.username||'')
    });
    const categories=records_(ss,'Categories').filter(row=>String(row.status)==='active').map(row=>({id:row.category_id,name:row.name}));
    const shopBanners=records_(ss,'ShopBanners').filter(row=>String(row.shop_id)===id&&String(row.status)==='active'&&(String(row.is_always)==='true'||((!row.start_at||new Date(row.start_at).getTime()<=now)&&(!row.end_at||new Date(row.end_at).getTime()>=now)))).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).map(shopBannerPublic_);
    const appearance=findBy_(ss,'ShopAppearanceSettings','shop_id',id)||{};
    publicShop.banners=shopBanners;
    publicShop.appearance={freeShippingBadge:appearance.free_shipping_badge===undefined||String(appearance.free_shipping_badge)==='true',bestSellerBadge:String(appearance.best_seller_badge)==='true',newArrivalBadge:String(appearance.new_arrival_badge)==='true',frameImageUrl:String(appearance.frame_image_url||'')};
    return ok_({data:{shop:publicShop,products:productRows,categories,serverTime:now_()}});
  }catch(err){return fail_(err);}
}
