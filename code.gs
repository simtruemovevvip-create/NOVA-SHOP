/**
 * NOVA SHOP Marketplace - Google Apps Script backend
 * Database: Google Sheets | Product images: Google Drive
 * Install: run setupSystem() once from the Apps Script editor.
 */
const APP_CONFIG = {
  NAME: 'NOVA SHOP',
  VERSION: '1.2.0',
  SESSION_HOURS: 24,
  MAX_IMAGE_BYTES: 3 * 1024 * 1024,
  DEFAULT_COMMISSION: 5,
  INITIAL_ADMIN_EMAIL: '' // Optional: enter your email before running setupSystem().
};

const TABLES = {
  Settings: ['key','value','updated_at'],
  Users: ['user_id','email','password_hash','salt','name','phone','role','status','created_at','updated_at','username'],
  Sessions: ['session_id','user_id','token_hash','expires_at','created_at','last_seen_at','status'],
  PasswordResets: ['reset_id','user_id','code_hash','expires_at','attempts','used','created_at'],
  Shops: ['shop_id','owner_user_id','shop_name','slug','description','logo_url','cover_url','commission_rate','balance','status','is_official','is_demo','created_at','updated_at'],
  Categories: ['category_id','name','slug','parent_id','status','sort_order','created_at'],
  Products: ['product_id','shop_id','category_id','category_name','name','slug','description','price','compare_at_price','stock','sku','image_url','gallery_json','status','featured','is_demo','created_at','updated_at'],
  CartItems: ['cart_item_id','user_id','product_id','quantity','updated_at'],
  Orders: ['order_id','checkout_group_id','customer_id','shop_id','subtotal','shipping_fee','discount_amount','total_amount','commission_amount','vendor_net_amount','shipping_name','shipping_phone','shipping_address','payment_method','payment_status','status','tracking_number','note','balance_credited','created_at','updated_at'],
  OrderItems: ['order_item_id','order_id','product_id','product_name','product_image','unit_price','quantity','line_total','created_at'],
  Payments: ['payment_id','order_id','method','amount','status','reference','proof_url','created_at','updated_at'],
  Reviews: ['review_id','product_id','order_id','customer_id','rating','comment','status','created_at'],
  Wishlists: ['wishlist_id','user_id','product_id','created_at'],
  InventoryLogs: ['log_id','product_id','shop_id','change_qty','stock_after','reason','reference_id','created_by','created_at'],
  Coupons: ['coupon_id','code','discount_type','discount_value','min_order','start_at','end_at','usage_limit','used_count','status','created_at','updated_at'],
  Payouts: ['payout_id','shop_id','amount','bank_name','account_name','account_number','status','admin_note','requested_at','processed_at'],
  ActivityLogs: ['log_id','user_id','role','action','details_json','created_at'],
  ChatMessages: ['message_id','thread_id','shop_id','customer_id','order_id','sender_id','sender_role','message','attachment_url','read_by_admin','read_by_customer','created_at'],
  ReturnRequests: ['return_id','order_id','customer_id','shop_id','reason','details','evidence_url','refund_amount','status','admin_note','restock_done','created_at','updated_at'],
  Promotions: ['promotion_id','name','description','discount_type','discount_value','start_at','end_at','status','created_at','updated_at'],
  FlashDeals: ['deal_id','product_id','discount_type','discount_value','start_at','end_at','quota','sold','status','created_at','updated_at'],
  Banners: ['banner_id','title','subtitle','image_url','target_url','position','sort_order','start_at','end_at','status','created_at','updated_at'],
  Subscribers: ['subscriber_id','email','status','source','created_at','updated_at'],
  Backups: ['backup_id','file_id','file_name','size_bytes','created_at','created_by','status']
};

const DEFAULT_CATEGORIES = [
  'อิเล็กทรอนิกส์','แฟชั่น','บ้านและเครื่องใช้ไฟฟ้า','สุขภาพและความงาม',
  'อาหารและเครื่องดื่ม','แม่และเด็ก','กีฬาและกิจกรรม','ยานยนต์และอุปกรณ์',
  'สัตว์เลี้ยง','เครื่องเขียนและสำนักงาน','สินค้าเกษตร','อื่น ๆ'
];

const DEFAULT_SETTINGS = {
  platform_name: 'NOVA SHOP',
  currency: 'THB',
  commission_rate: String(APP_CONFIG.DEFAULT_COMMISSION),
  shipping_flat: '0',
  allow_vendor_registration: 'true',
  allow_customer_registration: 'true',
  store_announcement: 'ยินดีต้อนรับสู่ NOVA SHOP Marketplace',
  support_email: '',
  bank_transfer_instructions: ''
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle(APP_CONFIG.NAME + ' | Marketplace')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/** Run once from Apps Script editor. Creates the database, Drive folder and initial owner account. */
function setupSystem() {
  ownerOnly_();
  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty('NOVA_SPREADSHEET_ID');
  let folderId = props.getProperty('NOVA_DRIVE_FOLDER_ID');
  let ss;
  if (ssId) {
    try { ss = SpreadsheetApp.openById(ssId); } catch (err) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('NOVA SHOP - Marketplace Database');
    ssId = ss.getId();
    props.setProperty('NOVA_SPREADSHEET_ID', ssId);
  }
  let folder;
  if (folderId) {
    try { folder = DriveApp.getFolderById(folderId); } catch (err) { folder = null; }
  }
  if (!folder) {
    folder = DriveApp.createFolder('NOVA SHOP - Product Images');
    folderId = folder.getId();
    props.setProperty('NOVA_DRIVE_FOLDER_ID', folderId);
  }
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

/** Connect this project to existing Google storage. Run manually from the editor as the owner. */
function connectExistingStorage(spreadsheetId, driveFolderId) {
  ownerOnly_();
  if (!spreadsheetId || !driveFolderId) throw new Error('กรุณาระบุ Spreadsheet ID และ Drive Folder ID');
  const ss = SpreadsheetApp.openById(String(spreadsheetId).trim());
  const folder = DriveApp.getFolderById(String(driveFolderId).trim());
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
 * Run this from the Apps Script editor to verify that the Sheets backend is reachable.
 * This bypasses the HTML/OAuth iframe and writes a safe summary to the execution log.
 */
function testNOVAConnection() {
  const result = getAppData('');
  if (!result || result.ok !== true) {
    const message = result && result.message ? result.message : 'ไม่สามารถอ่านข้อมูล NOVA SHOP ได้';
    Logger.log('NOVA CONNECTION FAILED: ' + message);
    throw new Error(message);
  }
  const report = {
    connected: true,
    categories: (result.categories || []).length,
    products: (result.products || []).length,
    shops: (result.shops || []).length,
    checkedAt: now_()
  };
  Logger.log('NOVA CONNECTION OK: ' + JSON.stringify(report));
  return report;
}

function getAppData(token) {
  try {
    const ss = db_();
    const settings = settingsObject_(ss);
    const categories = records_(ss, 'Categories').filter(x => x.status === 'active').sort((a,b) => Number(a.sort_order)-Number(b.sort_order));
    const shops = records_(ss, 'Shops').filter(x => x.status === 'approved');
    const approvedShopIds = new Set(shops.map(x => x.shop_id));
    const allDeals=records_(ss,'FlashDeals');
    const products = records_(ss, 'Products').filter(p => p.status === 'active' && approvedShopIds.has(p.shop_id))
      .map(p => publicProduct_(p, shops, ss, allDeals));
    let user = null;
    if (token) {
      try { user = publicUser_(auth_(token)); } catch (e) { user = null; }
    }
    const now=Date.now();
    const banners=records_(ss,'Banners').filter(b=>b.status==='active'&&(!b.start_at||new Date(b.start_at).getTime()<=now)&&(!b.end_at||new Date(b.end_at).getTime()>=now)).sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).map(b=>({title:b.title,subtitle:b.subtitle,imageUrl:b.image_url,targetUrl:b.target_url}));
    const promotions=records_(ss,'Promotions').filter(x=>x.status==='active'&&(!x.start_at||new Date(x.start_at).getTime()<=now)&&(!x.end_at||new Date(x.end_at).getTime()>=now)).map(x=>({name:x.name,description:x.description,discountType:x.discount_type,discountValue:Number(x.discount_value)||0}));
    return ok_({settings, categories: categories.map(c => ({id:c.category_id,name:c.name})), products, shops:shops.map(publicShop_), banners, promotions, user});
  } catch (err) { return fail_(err); }
}

function registerUser(form) {
  const lock=LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = db_();
    const name = clean_(form && form.name, 100);
    const email = clean_(form && form.email, 160).toLowerCase();
    const username = clean_(form && form.username, 32).toLowerCase();
    const password = String((form && form.password) || '');
    const role = String((form && form.role) || 'customer');
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('กรุณากรอกชื่อและอีเมลให้ถูกต้อง');
    if (!/^[a-z0-9][a-z0-9._-]{3,23}$/.test(username)) throw new Error('ชื่อผู้ใช้ต้องมี 4–24 ตัว ใช้ a-z, 0-9, จุด ขีดกลาง หรือขีดล่าง');
    if (password.length < 8) throw new Error('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
    if (!['customer','vendor'].includes(role)) throw new Error('ประเภทบัญชีไม่ถูกต้อง');
    const settings = settingsObject_(ss);
    if (role === 'vendor' && settings.allow_vendor_registration !== 'true') throw new Error('ขณะนี้ปิดรับสมัครร้านค้า');
    const shopName = role === 'vendor' ? clean_(form && form.shopName, 120) : '';
    if (role === 'vendor' && !shopName) throw new Error('กรุณาระบุชื่อร้านค้า');
    if (role === 'customer' && settings.allow_customer_registration !== 'true') throw new Error('ขณะนี้ปิดรับสมัครสมาชิก');
    const users = records_(ss, 'Users');
    if (users.some(u => String(u.email).toLowerCase() === email)) throw new Error('อีเมลนี้มีบัญชีอยู่แล้ว');
    if (users.some(u => String(u.username || '').toLowerCase() === username)) throw new Error('ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น');
    const now = now_(), userId = id_('USR'), salt = randomToken_();
    const user = {user_id:userId,email,username,password_hash:passwordHash_(password,salt),salt,name,phone:clean_(form.phone,40),role,status:'active',created_at:now,updated_at:now};
    append_(ss, 'Users', user);
    if (role === 'vendor') {
      append_(ss, 'Shops', {shop_id:id_('SHP'),owner_user_id:userId,shop_name:shopName,slug:slug_(shopName)+'-'+userId.slice(-5),description:clean_(form.description,1000),logo_url:'',cover_url:'',commission_rate:'',balance:0,status:'pending',created_at:now,updated_at:now});
    }
    logActivity_(ss, userId, role, 'REGISTER', {email, username, role});
    const token = createSession_(ss, userId);
    return ok_({token,user:publicUser_(user),message:role==='vendor'?'สมัครสำเร็จ ร้านค้ารอเจ้าของระบบอนุมัติก่อนเปิดขาย':'สมัครสมาชิกสำเร็จ'});
  } catch (err) { return fail_(err); } finally { try { lock.releaseLock(); } catch(e) {} }
}

function loginUser(form) {
  try {
    const ss = db_();
    const identifier = clean_(form && (form.identifier || form.username || form.email),160).toLowerCase();
    const password = String((form && form.password) || '');
    const requestedRole = String((form && form.role) || '').toLowerCase();
    if (!identifier || !password) throw new Error('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
    if (requestedRole && !['admin','vendor','customer'].includes(requestedRole)) throw new Error('กรุณาเลือกบทบาทให้ถูกต้อง');
    const user = records_(ss,'Users').find(u => String(u.username || '').toLowerCase() === identifier || String(u.email || '').toLowerCase() === identifier);
    if (!user || user.status !== 'active' || (requestedRole && user.role !== requestedRole) || passwordHash_(password,user.salt) !== user.password_hash) {
      throw new Error('ชื่อผู้ใช้ รหัสผ่าน หรือบทบาทไม่ถูกต้อง หรือบัญชีถูกระงับ');
    }
    const token = createSession_(ss,user.user_id);
    logActivity_(ss,user.user_id,user.role,'LOGIN',{identifier,role:user.role});
    return ok_({token,user:publicUser_(user)});
  } catch(err) { return fail_(err); }
}

function logoutUser(token) {
  try {
    const ss = db_();
    const hash = tokenHash_(token);
    const sessions = records_(ss,'Sessions');
    const row = sessions.find(s => s.token_hash === hash && s.status === 'active');
    if (row) updateById_(ss,'Sessions','session_id',row.session_id,{status:'revoked',last_seen_at:now_()});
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
    const subject = 'รหัสยืนยันการตั้งรหัสผ่านใหม่ - NOVA SHOP';
    const body = 'เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชี NOVA SHOP ของคุณ\n\nรหัสยืนยัน: '+code+'\nรหัสนี้ใช้งานได้ 10 นาที และใช้ได้ครั้งเดียว\n\nหากคุณไม่ได้ร้องขอ สามารถละเว้นอีเมลฉบับนี้ได้';
    const htmlBody = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#333"><h2 style="color:#ee4d2d">NOVA SHOP</h2><p>เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ</p><div style="font-size:30px;font-weight:bold;letter-spacing:8px;background:#fff3ef;padding:18px;text-align:center;border-radius:10px">'+code+'</div><p>รหัสนี้ใช้งานได้ <b>10 นาที</b> และใช้ได้เพียงครั้งเดียว</p><p style="color:#888;font-size:12px">หากคุณไม่ได้ร้องขอ สามารถละเว้นอีเมลฉบับนี้ได้</p></div>';
    try { MailApp.sendEmail({to:user.email,subject,body,htmlBody,name:'NOVA SHOP'}); }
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
    if (next.length < 10) throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 10 ตัวอักษร');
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
  try {
    const ss = db_(), user = auth_(token);
    const data = {user:publicUser_(user),orders:[],cart:[],wishlist:[]};
    const allOrders=records_(ss,'Orders'), allItems=records_(ss,'OrderItems'), allShops=records_(ss,'Shops'), allPayments=records_(ss,'Payments');
    const mapOrder=o=>publicOrder_(o,ss,allItems,allShops,allPayments);
    if (user.role === 'customer') {
      data.orders = allOrders.filter(o=>o.customer_id===user.user_id).sort(descDate_).map(mapOrder);
      data.returns = records_(ss,'ReturnRequests').filter(r=>r.customer_id===user.user_id).sort(descDate_);
      data.chats = records_(ss,'ChatMessages').filter(m=>m.customer_id===user.user_id).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
      data.cart = cartForUser_(ss,user.user_id);
      data.wishlist = records_(ss,'Wishlists').filter(w=>w.user_id===user.user_id).map(w=>w.product_id);
    } else if (user.role === 'vendor') {
      const shop = findBy_(ss,'Shops','owner_user_id',user.user_id);
      data.shop = shop ? adminShop_(shop) : null;
      if (shop) {
        data.products = records_(ss,'Products').filter(p=>p.shop_id===shop.shop_id).map(publicProductBasic_);
        data.orders = allOrders.filter(o=>o.shop_id===shop.shop_id).sort(descDate_).map(mapOrder);
        const messages=records_(ss,'ChatMessages').filter(m=>m.shop_id===shop.shop_id).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
        const people=records_(ss,'Users');data.chats=messages.map(m=>Object.assign({},m,{customerName:(people.find(x=>x.user_id===m.customer_id)||{}).name||'ลูกค้า'}));
        data.payouts=records_(ss,'Payouts').filter(p=>p.shop_id===shop.shop_id).sort(descDate_);
      }
    } else if (user.role === 'admin') {
      data.stats = adminStats_(ss);
      data.shops = records_(ss,'Shops').sort(descDate_).map(adminShop_);
      data.orders = allOrders.sort(descDate_).slice(0,100).map(mapOrder);
      data.users = records_(ss,'Users').map(publicUser_);
      data.products = records_(ss,'Products').map(publicProductBasic_);
      data.settings = settingsObject_(ss);
      data.adminModules = true;
    }
    return ok_(data);
  } catch(err) { return fail_(err); }
}

function addCartItem(token, productId, quantity) {
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['customer']);
    const p=findBy_(ss,'Products','product_id',String(productId));
    if(!p || p.status!=='active') throw new Error('ไม่พบสินค้าหรือสินค้าปิดขายแล้ว');
    const shop=findBy_(ss,'Shops','shop_id',p.shop_id);
    if(!shop || shop.status!=='approved') throw new Error('ร้านค้านี้ยังไม่เปิดขาย');
    const qty=Math.max(1,Math.min(99,Number(quantity)||1));
    const existing=records_(ss,'CartItems').find(x=>x.user_id===user.user_id&&x.product_id===p.product_id);
    const newQty=(existing?Number(existing.quantity):0)+qty;
    if(newQty>Number(p.stock)) throw new Error('จำนวนสินค้าในสต็อกไม่เพียงพอ');
    if(existing) updateById_(ss,'CartItems','cart_item_id',existing.cart_item_id,{quantity:newQty,updated_at:now_()});
    else append_(ss,'CartItems',{cart_item_id:id_('CRT'),user_id:user.user_id,product_id:p.product_id,quantity:qty,updated_at:now_()});
    return ok_({cart:cartForUser_(ss,user.user_id)});
  } catch(err){return fail_(err);}
}

function updateCartItem(token, productId, quantity) {
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['customer']);
    const row=records_(ss,'CartItems').find(x=>x.user_id===user.user_id&&x.product_id===String(productId));
    if(!row) throw new Error('ไม่พบสินค้าในตะกร้า');
    const qty=Number(quantity);
    if(qty<=0){deleteById_(ss,'CartItems','cart_item_id',row.cart_item_id);return ok_({cart:cartForUser_(ss,user.user_id)});}
    const p=findBy_(ss,'Products','product_id',row.product_id);
    if(!p||qty>Number(p.stock)) throw new Error('จำนวนสินค้าเกินสต็อก');
    updateById_(ss,'CartItems','cart_item_id',row.cart_item_id,{quantity:Math.min(99,qty),updated_at:now_()});
    return ok_({cart:cartForUser_(ss,user.user_id)});
  } catch(err){return fail_(err);}
}

function removeCartItem(token, productId) { return updateCartItem(token,productId,0); }

function createOrder(token, form) {
  const lock=LockService.getScriptLock();
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['customer']);
    lock.waitLock(20000);
    const name=clean_(form&&form.name,120),phone=clean_(form&&form.phone,40),address=clean_(form&&form.address,1000);
    const method=String((form&&form.paymentMethod)||'cod');
    if(!name||!phone||!address) throw new Error('กรุณากรอกข้อมูลจัดส่งให้ครบ');
    if(!['cod','bank_transfer'].includes(method)) throw new Error('วิธีชำระเงินไม่ถูกต้อง');
    const cart=records_(ss,'CartItems').filter(c=>c.user_id===user.user_id);
    if(!cart.length) throw new Error('ตะกร้าสินค้าว่าง');
    const shopsMap={};
    cart.forEach(c=>{
      const p=findBy_(ss,'Products','product_id',c.product_id);
      if(!p||p.status!=='active') throw new Error('มีสินค้าบางรายการไม่พร้อมจำหน่าย กรุณาตรวจสอบตะกร้า');
      const sh=findBy_(ss,'Shops','shop_id',p.shop_id);
      if(!sh||sh.status!=='approved') throw new Error('มีร้านค้าบางร้านยังไม่เปิดขาย');
      if(Number(p.stock)<Number(c.quantity)) throw new Error('สต็อกสินค้า '+p.name+' ไม่เพียงพอ');
      if(!shopsMap[p.shop_id]) shopsMap[p.shop_id]={shop:sh,items:[]};
      shopsMap[p.shop_id].items.push({cart:c,product:p,quantity:Number(c.quantity)});
    });
    const settings=settingsObject_(ss), defaultShipping=Math.max(0,Number(settings.shipping_flat)||0), allDeals=records_(ss,'FlashDeals');
    const coupon=form&&form.couponCode?validateCoupon_(ss,form.couponCode,shopsMap,allDeals):null;
    const totalBeforeDiscount=totalItemsValue_(ss,shopsMap,allDeals);
    const groupId=id_('CHK'), created=[];
    Object.keys(shopsMap).forEach(shopId=>{
      const group=shopsMap[shopId], subtotal=group.items.reduce((s,x)=>s+effectiveProductPrice_(ss,x.product,allDeals)*x.quantity,0);
      const shipping=defaultShipping;
      const rate=(group.shop.commission_rate!==''&&group.shop.commission_rate!=null)?Number(group.shop.commission_rate):Number(settings.commission_rate||APP_CONFIG.DEFAULT_COMMISSION);
      const groupDiscount=coupon?Math.round(coupon.discount*(subtotal/totalBeforeDiscount)*100)/100:0;
      const total=subtotal+shipping-groupDiscount;
      const commission=Math.round((subtotal-groupDiscount)*rate)/100, net=subtotal-groupDiscount-commission;
      const orderId=id_('ORD'), now=now_();
      append_(ss,'Orders',{order_id:orderId,checkout_group_id:groupId,customer_id:user.user_id,shop_id:shopId,subtotal,shipping_fee:shipping,discount_amount:groupDiscount,total_amount:total,commission_amount:commission,vendor_net_amount:net,shipping_name:name,shipping_phone:phone,shipping_address:address,payment_method:method,payment_status:'pending',status:'new',tracking_number:'',note:clean_(form.note,500),balance_credited:false,created_at:now,updated_at:now});
      group.items.forEach(x=>{
        const unitPrice=effectiveProductPrice_(ss,x.product,allDeals);
        append_(ss,'OrderItems',{order_item_id:id_('ITM'),order_id:orderId,product_id:x.product.product_id,product_name:x.product.name,product_image:x.product.image_url,unit_price:unitPrice,quantity:x.quantity,line_total:unitPrice*x.quantity,created_at:now});
        const activeDeal=activeFlashDeal_(ss,x.product.product_id,allDeals);if(activeDeal){const nextSold=Number(activeDeal.sold||0)+x.quantity;updateById_(ss,'FlashDeals','deal_id',activeDeal.deal_id,{sold:nextSold});activeDeal.sold=nextSold;}
        const newStock=Number(x.product.stock)-x.quantity;
        updateById_(ss,'Products','product_id',x.product.product_id,{stock:newStock,updated_at:now});
        append_(ss,'InventoryLogs',{log_id:id_('INV'),product_id:x.product.product_id,shop_id:shopId,change_qty:-x.quantity,stock_after:newStock,reason:'ORDER',reference_id:orderId,created_by:user.user_id,created_at:now});
      });
      append_(ss,'Payments',{payment_id:id_('PAY'),order_id:orderId,method,amount:total,status:'pending',reference:'',proof_url:'',created_at:now,updated_at:now});
      created.push(orderId);
    });
    if(coupon){const c=coupon.coupon;updateById_(ss,'Coupons','coupon_id',c.coupon_id,{used_count:Number(c.used_count||0)+1});}
    cart.forEach(c=>deleteById_(ss,'CartItems','cart_item_id',c.cart_item_id));
    logActivity_(ss,user.user_id,user.role,'CREATE_ORDER',{orderIds:created,checkoutGroupId:groupId});
    return ok_({orderIds:created,checkoutGroupId:groupId,message:'สร้างคำสั่งซื้อเรียบร้อย'});
  }catch(err){return fail_(err);}finally{try{lock.releaseLock();}catch(e){}}
}

function totalItemsValue_(ss,shopsMap,allDeals){return Object.keys(shopsMap).reduce((sum,id)=>sum+shopsMap[id].items.reduce((v,x)=>v+effectiveProductPrice_(ss,x.product,allDeals)*x.quantity,0),0);}
function couponByCode_(ss,code){return records_(ss,'Coupons').find(c=>String(c.code).toUpperCase()===String(code||'').trim().toUpperCase()&&c.status==='active')||null;}
function validateCoupon_(ss,code,shopsMap,allDeals){const c=couponByCode_(ss,code);if(!c)throw new Error('ไม่พบคูปองหรือคูปองไม่พร้อมใช้งาน');const now=Date.now();if(c.start_at&&new Date(c.start_at).getTime()>now)throw new Error('คูปองยังไม่ถึงเวลาเริ่มใช้งาน');if(c.end_at&&new Date(c.end_at).getTime()<now)throw new Error('คูปองหมดอายุแล้ว');if(Number(c.usage_limit)>0&&Number(c.used_count||0)>=Number(c.usage_limit))throw new Error('คูปองถูกใช้ครบจำนวนแล้ว');const subtotal=totalItemsValue_(ss,shopsMap,allDeals);if(subtotal<=0)throw new Error('ยอดสินค้าไม่ถูกต้องสำหรับการใช้คูปอง');if(subtotal<Number(c.min_order||0))throw new Error('ยอดซื้อไม่ถึงขั้นต่ำของคูปอง');const raw=c.discount_type==='percent'?subtotal*Number(c.discount_value)/100:Number(c.discount_value);return {coupon:c,discount:Math.min(subtotal,Math.max(0,raw))};}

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
    const now=now_(), values={shop_id:old?old.shop_id:shop.shop_id,category_id:cat.category_id,category_name:cat.name,name,slug:slug_(name)+'-'+(id||id_('PRD')).slice(-5),description:clean_(form.description,3000),price,compare_at_price:Math.max(0,Number(form.compareAtPrice)||0),stock,sku:clean_(form.sku,80),image_url:clean_(form.imageUrl,1000),gallery_json:'[]',status,featured:old?old.featured:false,is_demo:old?old.is_demo:false,updated_at:now};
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
    const folder=DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('NOVA_DRIVE_FOLDER_ID'));
    const file=folder.createFile(blob).setName('NOVA-'+id_('IMG')+'.'+ext);
    try{file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);}catch(shareErr){file.setTrashed(true);throw new Error('ไม่สามารถเปิดสิทธิ์ดูรูปภาพผ่านลิงก์ได้ โปรดตรวจสอบนโยบาย Google Drive ของบัญชี');}
    return ok_({url:'https://drive.google.com/uc?export=view&id='+file.getId(),fileId:file.getId()});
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
    const folder=DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('NOVA_DRIVE_FOLDER_ID'));
    const file=folder.createFile(blob).setName('NOVA-PAYMENT-'+id_('SLIP')+'.'+ext);
    // Payment slips contain banking data; keep the Drive file private to the script owner.
    const payment=findBy_(ss,'Payments','order_id',order.order_id);if(!payment)throw new Error('ไม่พบรายการชำระเงิน');
    updateById_(ss,'Payments','payment_id',payment.payment_id,{proof_url:'https://drive.google.com/uc?export=view&id='+file.getId(),reference:file.getId(),updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'UPLOAD_PAYMENT_PROOF',{orderId:order.order_id,fileId:file.getId()});
    return ok_({message:'อัปโหลดหลักฐานการโอนเงินแล้ว'});
  }catch(err){return fail_(err);}
}

function updateOrderStatus(token, orderId, status, trackingNumber) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['vendor','admin']);
    const order=findBy_(ss,'Orders','order_id',String(orderId));if(!order)throw new Error('ไม่พบคำสั่งซื้อ');
    if(user.role==='vendor'){const shop=findBy_(ss,'Shops','owner_user_id',user.user_id);if(!shop||shop.shop_id!==order.shop_id)throw new Error('ไม่มีสิทธิ์แก้ไขคำสั่งซื้อนี้');}
    const allowed=['new','confirmed','packing','shipped','completed','cancelled'];if(!allowed.includes(status))throw new Error('สถานะไม่ถูกต้อง');
    const transitions={new:['confirmed','cancelled'],confirmed:['packing','cancelled'],packing:['shipped','cancelled'],shipped:['completed'],completed:[],cancelled:[]};
    if(status!==order.status&&!(transitions[order.status]||[]).includes(status))throw new Error('ไม่สามารถเปลี่ยนสถานะจาก '+order.status+' ไปยังสถานะที่เลือกได้');
    if(status==='cancelled'&&order.status!=='cancelled') restoreOrderStock_(ss,order,user.user_id);
    const patch={status,tracking_number:clean_(trackingNumber,100),updated_at:now_()};
    if(status==='completed'&&order.payment_method==='cod'){
      patch.payment_status='paid';
      const payment=findBy_(ss,'Payments','order_id',order.order_id);if(payment)updateById_(ss,'Payments','payment_id',payment.payment_id,{status:'paid',updated_at:now_()});
    }
    updateById_(ss,'Orders','order_id',order.order_id,patch);
    if(status==='completed'&&(patch.payment_status==='paid'||order.payment_status==='paid'))creditVendorBalance_(ss,order.order_id);
    logActivity_(ss,user.user_id,user.role,'UPDATE_ORDER_STATUS',{orderId,status});
    return ok_({message:'อัปเดตสถานะแล้ว'});
  }catch(err){return fail_(err);}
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

function approveShop(token, shopId, status) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    if(!['approved','rejected','suspended','pending'].includes(status))throw new Error('สถานะไม่ถูกต้อง');
    const shop=findBy_(ss,'Shops','shop_id',String(shopId));if(!shop)throw new Error('ไม่พบร้านค้า');
    updateById_(ss,'Shops','shop_id',shop.shop_id,{status,updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'SHOP_STATUS',{shopId,status});
    return ok_({message:'บันทึกสถานะร้านค้าแล้ว'});
  }catch(err){return fail_(err);}
}

function updatePlatformSettings(token, values) {
  try {
    const ss=db_(),user=auth_(token);requireRole_(user,['admin']);
    const allowed={platform_name:160,currency:8,commission_rate:10,shipping_flat:20,store_announcement:500,support_email:160,bank_transfer_instructions:1000};
    Object.keys(allowed).forEach(k=>{if(values&&values[k]!==undefined){let v=clean_(values[k],allowed[k]);if(['commission_rate','shipping_flat'].includes(k)&&(!isFinite(Number(v))||Number(v)<0||Number(v)>100&&k==='commission_rate'))throw new Error('ค่าตั้งค่า '+k+' ไม่ถูกต้อง');setSetting_(ss,k,v);}});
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
    updateById_(ss,'Shops','shop_id',shop.shop_id,{shop_name:name,slug:slug_(name)+'-'+shop.shop_id.slice(-5),description,updated_at:now_()});
    logActivity_(ss,user.user_id,user.role,'UPDATE_SHOP_PROFILE',{shopId:shop.shop_id});
    return ok_({message:'บันทึกข้อมูลร้านค้าแล้ว'});
  }catch(err){return fail_(err);}
}

function changePassword(token, currentPassword, newPassword) {
  try {
    const ss=db_(),user=auth_(token);
    const next=String(newPassword||'');
    if(passwordHash_(String(currentPassword||''),user.salt)!==user.password_hash)throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    if(next.length<10)throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 10 ตัวอักษร');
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
    const exists=records_(ss,'Wishlists').find(w=>w.user_id===user.user_id&&w.product_id===String(productId));
    if(exists)deleteById_(ss,'Wishlists','wishlist_id',exists.wishlist_id);else append_(ss,'Wishlists',{wishlist_id:id_('WIS'),user_id:user.user_id,product_id:String(productId),created_at:now_()});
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
    shop={shop_id:id_('SHP'),owner_user_id:admin.user_id,shop_name:'NOVA Official Store',slug:'nova-official-store',description:'ร้านค้าอย่างเป็นทางการของ NOVA SHOP',logo_url:'',cover_url:'',commission_rate:0,balance:0,status:'approved',is_official:true,created_at:now,updated_at:now};
    append_(ss,'Shops',shop);
  } else if (shop.status!=='approved' || String(shop.is_official)!=='true') {
    updateById_(ss,'Shops','shop_id',shop.shop_id,{status:'approved',is_official:true,updated_at:now_()});
  }
  setSetting_(ss,'official_shop_id',shop.shop_id);
  return findBy_(ss,'Shops','shop_id',shop.shop_id);
}

function getAdminModuleData(token, module) {
  try {
    const ss=db_(), user=auth_(token); requireRole_(user,['admin']);
    const mod=String(module||'dashboard');
    const users=records_(ss,'Users'), shops=records_(ss,'Shops'), products=records_(ss,'Products');
    const orders=records_(ss,'Orders').sort(descDate_), items=records_(ss,'OrderItems'), payments=records_(ss,'Payments');
    const official=shops.find(s=>String(s.is_official)==='true')||null;
    const mapOrders=arr=>arr.map(o=>publicOrder_(o,ss,items,shops,payments));
    const mapProducts=arr=>arr.map(p=>Object.assign(publicProductBasic_(p),{shopName:(shops.find(s=>s.shop_id===p.shop_id)||{}).shop_name||''}));
    const data={module:mod};
    switch(mod){
      case 'dashboard': {
        const stats=adminStats_(ss);
        const paid=orders.filter(o=>o.payment_status==='paid'&&o.status!=='cancelled').reduce((s,o)=>s+(Number(o.total_amount)||0),0);
        data.stats=Object.assign({},stats,{paidSales:paid,returns:records_(ss,'ReturnRequests').filter(r=>['requested','approved','received'].includes(r.status)).length,pendingPayouts:records_(ss,'Payouts').filter(p=>p.status==='pending').length,lowStock:products.filter(p=>Number(p.stock)<=5&&p.status==='active').length});
        data.recentOrders=mapOrders(orders.slice(0,12)); data.pendingShops=shops.filter(s=>s.status==='pending').map(adminShop_);
        data.lowStock=mapProducts(products.filter(p=>Number(p.stock)<=5&&p.status==='active').slice(0,15));
        data.recentActivity=records_(ss,'ActivityLogs').sort(descDate_).slice(0,12); break;
      }
      case 'products': data.products=mapProducts(products);data.shops=shops.map(adminShop_);data.categories=records_(ss,'Categories');break;
      case 'categories': data.categories=records_(ss,'Categories').sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));data.productCounts=products.reduce((o,p)=>(o[p.category_id]=(o[p.category_id]||0)+1,o),{});break;
      case 'inventory': data.products=mapProducts(products);data.logs=records_(ss,'InventoryLogs').sort(descDate_).slice(0,250);break;
      case 'orders': data.orders=mapOrders(orders);break;
      case 'payments': data.payments=payments.slice().sort(descDate_).map(p=>{const o=orders.find(x=>x.order_id===p.order_id)||{};return {payment_id:p.payment_id,order_id:p.order_id,orderId:p.order_id,method:p.method,amount:Number(p.amount)||0,status:p.status,hasProof:!!p.proof_url,created_at:p.created_at,updated_at:p.updated_at,customerName:o.shipping_name||'',customerPhone:o.shipping_phone||'',shopName:(shops.find(s=>s.shop_id===o.shop_id)||{}).shop_name||'',orderStatus:o.status||''};});break;
      case 'shipping': data.orders=mapOrders(orders.filter(o=>!['completed','cancelled'].includes(o.status)));break;
      case 'customers': data.users=users.filter(u=>u.role==='customer').map(publicUser_);data.orderCounts=orders.reduce((o,x)=>(o[x.customer_id]=(o[x.customer_id]||0)+1,o),{});break;
      case 'sellers': data.shops=shops.filter(s=>String(s.is_official)!=='true').map(adminShop_);data.users=users.filter(u=>u.role==='vendor').map(publicUser_);data.productCounts=products.reduce((o,p)=>(o[p.shop_id]=(o[p.shop_id]||0)+1,o),{});break;
      case 'chats':
      case 'official-chats': {
        const msgs=records_(ss,'ChatMessages').sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
        data.messages=mod==='official-chats'&&official?msgs.filter(m=>m.shop_id===official.shop_id):msgs;
        data.shops=shops.map(adminShop_);data.users=users.map(publicUser_);break;
      }
      case 'official-store': data.shop=official?adminShop_(official):null;data.products=official?mapProducts(products.filter(p=>p.shop_id===official.shop_id)):[];break;
      case 'official-products': data.products=official?mapProducts(products.filter(p=>p.shop_id===official.shop_id)):[];data.shop=official?adminShop_(official):null;data.categories=records_(ss,'Categories');break;
      case 'official-orders': data.orders=official?mapOrders(orders.filter(o=>o.shop_id===official.shop_id)):[];break;
      case 'flash-deals': data.deals=records_(ss,'FlashDeals').sort(descDate_);data.products=mapProducts(products.filter(p=>p.status!=='deleted'));break;
      case 'returns': data.returns=records_(ss,'ReturnRequests').sort(descDate_).map(r=>{const o=orders.find(x=>x.order_id===r.order_id)||{};return Object.assign({},r,{orderId:r.order_id,customerName:o.shipping_name||'',shopName:(shops.find(s=>s.shop_id===r.shop_id)||{}).shop_name||''});});break;
      case 'payouts': data.payouts=records_(ss,'Payouts').sort(descDate_).map(p=>Object.assign({},p,{shopName:(shops.find(s=>s.shop_id===p.shop_id)||{}).shop_name||''}));break;
      case 'promotions': data.promotions=records_(ss,'Promotions').sort(descDate_);break;
      case 'coupons': data.coupons=records_(ss,'Coupons').sort(descDate_);break;
      case 'reviews': data.reviews=records_(ss,'Reviews').sort(descDate_).map(r=>{const p=products.find(x=>x.product_id===r.product_id)||{};const u=users.find(x=>x.user_id===r.customer_id)||{};return Object.assign({},r,{productName:p.name||'',customerName:u.name||''});});break;
      case 'banners': data.banners=records_(ss,'Banners').sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));break;
      case 'reports': data.reports=buildReports_(ss);break;
      case 'store-settings': data.settings=settingsObject_(ss);data.shop=official?adminShop_(official):null;break;
      case 'roles': data.users=users.map(publicUser_);break;
      case 'activity': data.logs=records_(ss,'ActivityLogs').sort(descDate_).slice(0,500).map(x=>Object.assign({},x,{userName:(users.find(u=>u.user_id===x.user_id)||{}).name||'บัญชีที่ไม่พบ'}));break;
      case 'subscribers': data.subscribers=records_(ss,'Subscribers').sort(descDate_);break;
      case 'demo-data': data.products=products.filter(p=>String(p.is_demo)==='true').map(p=>Object.assign(publicProductBasic_(p),{shopName:(shops.find(s=>s.shop_id===p.shop_id)||{}).shop_name||''}));data.counts={products:data.products.length,shops:shops.filter(s=>String(s.is_demo)==='true').length};break;
      case 'backups': data.backups=records_(ss,'Backups').sort(descDate_);break;
      default: throw new Error('ไม่พบโมดูลผู้ดูแลระบบ');
    }
    return ok_({data});
  } catch(err) { return fail_(err); }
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
function saveBanner(token,form){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const title=clean_(form.title,120);if(!title)throw new Error('กรุณาระบุชื่อแบนเนอร์');const imageUrl=clean_(form.imageUrl,1500),targetUrl=clean_(form.targetUrl,1500);if(imageUrl&&!/^https:\/\//i.test(imageUrl))throw new Error('URL รูปภาพต้องเริ่มด้วย https://');if(targetUrl&&!/^https?:\/\//i.test(targetUrl))throw new Error('ลิงก์ปลายทางต้องเป็น http:// หรือ https://');const obj={title,subtitle:clean_(form.subtitle,300),image_url:imageUrl,target_url:targetUrl,position:clean_(form.position,30)||'home',sort_order:Number(form.sortOrder)||0,start_at:form.startAt?new Date(form.startAt).toISOString():'',end_at:form.endAt?new Date(form.endAt).toISOString():'',status:form.status==='inactive'?'inactive':'active',updated_at:now_()};const id=String(form.bannerId||'');if(id)updateById_(ss,'Banners','banner_id',id,obj);else append_(ss,'Banners',Object.assign({banner_id:id_('BAN'),created_at:now_()},obj));logActivity_(ss,u.user_id,u.role,'SAVE_BANNER',{title});return ok_({});}catch(e){return fail_(e);}}
function deleteBanner(token,id){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);deleteById_(ss,'Banners','banner_id',String(id));return ok_({});}catch(e){return fail_(e);}}
function updateUserRole(token,userId,role){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);if(!['customer','vendor'].includes(role))throw new Error('กำหนดได้เฉพาะบทบาทลูกค้าหรือผู้ขาย');const target=findBy_(ss,'Users','user_id',String(userId));if(!target||target.role==='admin')throw new Error('ไม่สามารถแก้ไขบัญชีเจ้าของระบบ');if(role==='vendor'&&!findBy_(ss,'Shops','owner_user_id',target.user_id))throw new Error('ผู้ใช้นี้ยังไม่มีข้อมูลร้านค้า');updateById_(ss,'Users','user_id',target.user_id,{role,updated_at:now_()});logActivity_(ss,u.user_id,u.role,'CHANGE_USER_ROLE',{targetUserId:userId,role});return ok_({});}catch(e){return fail_(e);}}

function sendChatMessage(token, form){try{const ss=db_(),u=auth_(token);const shopId=String(form.shopId||'');let customerId=String(form.customerId||'');const message=clean_(form.message,2000);if(!message)throw new Error('กรุณาพิมพ์ข้อความ');const shop=findBy_(ss,'Shops','shop_id',shopId);if(!shop)throw new Error('ไม่พบร้านค้า');let customer=customerId?findBy_(ss,'Users','user_id',customerId):null;let threadId=String(form.threadId||'');if(u.role==='customer'){customerId=u.user_id;customer=u;requireRole_(u,['customer']);if(shop.status!=='approved')throw new Error('ร้านค้านี้ไม่เปิดให้ติดต่อ');}else if(u.role==='vendor'){const own=findBy_(ss,'Shops','owner_user_id',u.user_id);if(!own||own.shop_id!==shopId)throw new Error('ไม่มีสิทธิ์ตอบแชตร้านค้านี้');if(!customer||customer.role!=='customer')throw new Error('ไม่พบลูกค้า');const hasThread=records_(ss,'ChatMessages').some(m=>m.thread_id===threadId&&m.shop_id===shopId&&m.customer_id===customerId);const hasOrder=records_(ss,'Orders').some(o=>o.shop_id===shopId&&o.customer_id===customerId);if(!hasThread&&!hasOrder)throw new Error('ร้านค้าตอบกลับได้เฉพาะลูกค้าที่มีบทสนทนาหรือคำสั่งซื้อกับร้าน');}else requireRole_(u,['admin']);if(!customer||customer.role!=='customer')throw new Error('ไม่พบข้อมูลลูกค้า');if(!threadId)threadId='CHAT-'+customer.user_id+'-'+shop.shop_id;const now=now_();append_(ss,'ChatMessages',{message_id:id_('MSG'),thread_id:threadId,shop_id:shop.shop_id,customer_id:customer.user_id,order_id:clean_(form.orderId,100),sender_id:u.user_id,sender_role:u.role,message,attachment_url:clean_(form.attachmentUrl,1000),read_by_admin:u.role==='admin',read_by_customer:u.role==='customer',created_at:now});logActivity_(ss,u.user_id,u.role,'SEND_CHAT_MESSAGE',{threadId,shopId});return ok_({threadId});}catch(e){return fail_(e);}}
function createReturnRequest(token,form){try{const ss=db_(),u=auth_(token);requireRole_(u,['customer']);const order=findBy_(ss,'Orders','order_id',String(form.orderId));if(!order||order.customer_id!==u.user_id)throw new Error('ไม่พบคำสั่งซื้อ');if(order.status!=='completed')throw new Error('สามารถขอคืนสินค้าได้หลังจากคำสั่งซื้อสำเร็จ/ได้รับสินค้าแล้วเท่านั้น');if(records_(ss,'ReturnRequests').some(r=>r.order_id===order.order_id&&!['rejected'].includes(r.status)))throw new Error('คำสั่งซื้อนี้มีคำขอคืนสินค้าอยู่แล้ว');append_(ss,'ReturnRequests',{return_id:id_('RET'),order_id:order.order_id,customer_id:u.user_id,shop_id:order.shop_id,reason:clean_(form.reason,150),details:clean_(form.details,1500),evidence_url:clean_(form.evidenceUrl,1000),refund_amount:Number(order.total_amount)||0,status:'requested',admin_note:'',restock_done:false,created_at:now_(),updated_at:now_()});logActivity_(ss,u.user_id,u.role,'REQUEST_RETURN',{orderId:order.order_id});return ok_({});}catch(e){return fail_(e);}}
function processReturnRequest(token,returnId,status,note){const lock=LockService.getScriptLock();try{lock.waitLock(15000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const r=findBy_(ss,'ReturnRequests','return_id',String(returnId));if(!r)throw new Error('ไม่พบคำขอคืนสินค้า');const allowed=['approved','rejected','received','refunded'];if(!allowed.includes(status))throw new Error('สถานะไม่ถูกต้อง');if(status===r.status)return ok_({message:'รายการนี้อยู่ในสถานะดังกล่าวแล้ว'});const transitions={requested:['approved','rejected'],approved:['received','rejected'],received:['refunded'],rejected:[],refunded:[]};if(!(transitions[r.status]||[]).includes(status))throw new Error('ไม่สามารถเปลี่ยนสถานะคำขอนี้ได้');const order=findBy_(ss,'Orders','order_id',r.order_id);if(status==='received'&&String(r.restock_done)!=='true'){if(order)restoreOrderStock_(ss,order,u.user_id);updateById_(ss,'ReturnRequests','return_id',r.return_id,{restock_done:true});}if(status==='refunded'){if(!order)throw new Error('ไม่พบคำสั่งซื้อสำหรับคืนเงิน');const pay=findBy_(ss,'Payments','order_id',r.order_id);if(!pay||pay.status!=='paid')throw new Error('ต้องตรวจสอบว่ายอดชำระถูกบันทึกว่าได้รับเงินจริงก่อนคืนเงิน');if(String(order.balance_credited)==='true'){const shop=findBy_(ss,'Shops','shop_id',order.shop_id);if(shop){const adjusted=Number(shop.balance||0)-Number(order.vendor_net_amount||0);updateById_(ss,'Shops','shop_id',shop.shop_id,{balance:adjusted,updated_at:now_()});logActivity_(ss,u.user_id,u.role,'REFUND_VENDOR_BALANCE_DEBIT',{returnId:r.return_id,orderId:order.order_id,amount:order.vendor_net_amount,resultingBalance:adjusted});}}updateById_(ss,'Payments','payment_id',pay.payment_id,{status:'refunded',updated_at:now_()});updateById_(ss,'Orders','order_id',order.order_id,{payment_status:'refunded',updated_at:now_()});}updateById_(ss,'ReturnRequests','return_id',r.return_id,{status,admin_note:clean_(note,1000),updated_at:now_()});logActivity_(ss,u.user_id,u.role,'PROCESS_RETURN',{returnId,status});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}
function requestVendorPayout(token,form){const lock=LockService.getScriptLock();try{lock.waitLock(12000);const ss=db_(),u=auth_(token);requireRole_(u,['vendor']);const shop=findBy_(ss,'Shops','owner_user_id',u.user_id);if(!shop||shop.status!=='approved')throw new Error('ไม่พบร้านค้าที่เปิดใช้งาน');const amount=Number(form.amount);if(!isFinite(amount)||amount<=0)throw new Error('จำนวนเงินไม่ถูกต้อง');const pending=records_(ss,'Payouts').filter(p=>p.shop_id===shop.shop_id&&p.status==='pending').reduce((s,p)=>s+Number(p.amount||0),0);if(amount>Number(shop.balance||0)-pending)throw new Error('ยอดเงินที่ถอนได้ไม่เพียงพอ');append_(ss,'Payouts',{payout_id:id_('OUT'),shop_id:shop.shop_id,amount,bank_name:clean_(form.bankName,100),account_name:clean_(form.accountName,120),account_number:clean_(form.accountNumber,60),status:'pending',admin_note:'',requested_at:now_(),processed_at:''});logActivity_(ss,u.user_id,u.role,'REQUEST_PAYOUT',{amount});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}
function processVendorPayout(token,payoutId,status,note){const lock=LockService.getScriptLock();try{lock.waitLock(15000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const p=findBy_(ss,'Payouts','payout_id',String(payoutId));if(!p||p.status!=='pending')throw new Error('ไม่พบคำขอหรือรายการนี้ถูกดำเนินการแล้ว');if(!['paid','rejected'].includes(status))throw new Error('สถานะไม่ถูกต้อง');if(status==='paid'){const sh=findBy_(ss,'Shops','shop_id',p.shop_id);if(!sh||Number(sh.balance)<Number(p.amount))throw new Error('ยอดเงินร้านค้าไม่เพียงพอ');updateById_(ss,'Shops','shop_id',sh.shop_id,{balance:Number(sh.balance)-Number(p.amount),updated_at:now_()});}updateById_(ss,'Payouts','payout_id',p.payout_id,{status,admin_note:clean_(note,1000),processed_at:now_()});logActivity_(ss,u.user_id,u.role,'PROCESS_PAYOUT',{payoutId,status,amount:p.amount});return ok_({});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}
function subscribeNewsletter(email){try{const ss=db_(),address=clean_(email,160).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(address))throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');const exists=records_(ss,'Subscribers').find(s=>s.email===address);if(exists){if(exists.status!=='active')updateById_(ss,'Subscribers','subscriber_id',exists.subscriber_id,{status:'active',updated_at:now_()});return ok_({message:'อีเมลนี้ลงทะเบียนรับข่าวสารแล้ว'});}append_(ss,'Subscribers',{subscriber_id:id_('SUB'),email:address,status:'active',source:'storefront',created_at:now_(),updated_at:now_()});return ok_({message:'ลงทะเบียนรับข่าวสารเรียบร้อย'});}catch(e){return fail_(e);}}
function createDemoData(token){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const shop=ensureOfficialStore_(ss);const samples=[['ชุดทดลองสินค้าอิเล็กทรอนิกส์','อิเล็กทรอนิกส์',990,20,'📦'],['ชุดทดลองแฟชั่น','แฟชั่น',490,35,'👕'],['ชุดทดลองของใช้ในบ้าน','บ้านและเครื่องใช้ไฟฟ้า',790,15,'🏠']];samples.forEach(x=>{const c=findBy_(ss,'Categories','name',x[1]);const p={product_id:id_('PRD'),shop_id:shop.shop_id,category_id:c?c.category_id:'',category_name:x[1],name:x[0],slug:slug_(x[0])+'-'+id_('X').slice(-5),description:'ข้อมูลตัวอย่างสำหรับทดสอบระบบเท่านั้น สามารถลบได้จากเมนูข้อมูลตัวอย่าง',price:x[2],compare_at_price:0,stock:x[3],sku:'DEMO-'+id_('SKU').slice(-6),image_url:'',gallery_json:'[]',status:'draft',featured:false,is_demo:true,created_at:now_(),updated_at:now_()};append_(ss,'Products',p);});logActivity_(ss,u.user_id,u.role,'CREATE_DEMO_DATA',{count:samples.length});return ok_({count:samples.length});}catch(e){return fail_(e);}}
function clearDemoData(token){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const demo=records_(ss,'Products').filter(p=>String(p.is_demo)==='true');demo.forEach(p=>{records_(ss,'FlashDeals').filter(d=>d.product_id===p.product_id).forEach(d=>deleteById_(ss,'FlashDeals','deal_id',d.deal_id));deleteById_(ss,'Products','product_id',p.product_id);});logActivity_(ss,u.user_id,u.role,'CLEAR_DEMO_DATA',{count:demo.length});return ok_({count:demo.length});}catch(e){return fail_(e);}}
function createDatabaseBackup(token){try{const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const backup={name:'NOVA SHOP Backup',version:APP_CONFIG.VERSION,createdAt:now_(),spreadsheetId:ss.getId(),tables:{}};Object.keys(TABLES).forEach(t=>{if(!['Sessions','PasswordResets','Backups'].includes(t))backup.tables[t]=records_(ss,t);});const folder=DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('NOVA_DRIVE_FOLDER_ID'));const file=folder.createFile('NOVA-SHOP-Backup-'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyyMMdd-HHmmss')+'.json',JSON.stringify(backup,null,2),MimeType.PLAIN_TEXT);append_(ss,'Backups',{backup_id:id_('BKP'),file_id:file.getId(),file_name:file.getName(),size_bytes:file.getSize(),created_at:now_(),created_by:u.user_id,status:'available'});logActivity_(ss,u.user_id,u.role,'CREATE_BACKUP',{fileId:file.getId()});return ok_({fileUrl:file.getUrl(),fileName:file.getName()});}catch(e){return fail_(e);}}
function restoreDatabaseBackup(token,backupId){const lock=LockService.getScriptLock();try{lock.waitLock(20000);const ss=db_(),u=auth_(token);requireRole_(u,['admin']);const b=findBy_(ss,'Backups','backup_id',String(backupId));if(!b)throw new Error('ไม่พบไฟล์สำรอง');const file=DriveApp.getFileById(b.file_id);const data=JSON.parse(file.getBlob().getDataAsString());if(!data||!data.tables||!data.tables.Users)throw new Error('รูปแบบไฟล์สำรองไม่ถูกต้อง');Object.keys(data.tables).forEach(t=>{if(!TABLES[t]||['Sessions','PasswordResets','Backups'].includes(t))return;let sh=ss.getSheetByName(t);if(!sh){sh=ss.insertSheet(t);sh.getRange(1,1,1,TABLES[t].length).setValues([TABLES[t]]);}const headers=sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(String);if(sh.getLastRow()>1)sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).clearContent();const rows=data.tables[t].map(obj=>headers.map(h=>obj[h]===undefined?'':obj[h]));if(rows.length)sh.getRange(2,1,rows.length,headers.length).setValues(rows);});logActivity_(ss,u.user_id,u.role,'RESTORE_BACKUP',{backupId});return ok_({message:'กู้คืนข้อมูลเรียบร้อย กรุณาออกจากระบบและเข้าสู่ระบบใหม่'});}catch(e){return fail_(e);}finally{try{lock.releaseLock();}catch(x){}}}

function db_() {
  const id=PropertiesService.getScriptProperties().getProperty('NOVA_SPREADSHEET_ID');
  if(!id)throw new Error('ยังไม่ได้ติดตั้งฐานข้อมูล กรุณาเปิด Apps Script แล้วรัน setupSystem() ก่อน');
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
  const sh=ss.getSheetByName(table);if(!sh||sh.getLastRow()<2)return [];
  const values=sh.getDataRange().getValues(),headers=values[0].map(String);
  return values.slice(1).filter(row=>row.some(v=>v!==''&&v!==null)).map(row=>{const o={};headers.forEach((h,i)=>o[h]=row[i] instanceof Date?row[i].toISOString():row[i]);return o;});
}
function append_(ss,table,obj) {
  const sh=ss.getSheetByName(table);
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(String);
  const row=headers.map(h=>obj[h]===undefined?'':obj[h]);sh.appendRow(row);
}
function findBy_(ss,table,key,value){return records_(ss,table).find(o=>String(o[key])===String(value))||null;}
function updateById_(ss,table,key,id,patch){
  const sh=ss.getSheetByName(table),values=sh.getDataRange().getValues(),headers=values[0].map(String),idx=headers.indexOf(key);if(idx<0)return false;
  for(let r=1;r<values.length;r++){if(String(values[r][idx])===String(id)){Object.keys(patch).forEach(k=>{const c=headers.indexOf(k);if(c>=0)sh.getRange(r+1,c+1).setValue(patch[k]);});return true;}}return false;
}
function deleteById_(ss,table,key,id){
  const sh=ss.getSheetByName(table),values=sh.getDataRange().getValues(),headers=values[0].map(String),idx=headers.indexOf(key);
  for(let r=values.length-1;r>=1;r--)if(String(values[r][idx])===String(id)){sh.deleteRow(r+1);return true;}return false;
}
function settingsObject_(ss){const out={};records_(ss,'Settings').forEach(x=>out[x.key]=String(x.value));return out;}
function setSetting_(ss,key,value){const r=findBy_(ss,'Settings','key',key);if(r)updateById_(ss,'Settings','key',key,{value,updated_at:now_()});else append_(ss,'Settings',{key,value,updated_at:now_()});}
function auth_(token){
  if(!token)throw new Error('กรุณาเข้าสู่ระบบ');
  const ss=db_(),hash=tokenHash_(token),row=records_(ss,'Sessions').find(s=>s.token_hash===hash&&s.status==='active');
  if(!row||new Date(row.expires_at).getTime()<Date.now())throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
  const user=findBy_(ss,'Users','user_id',row.user_id);if(!user||user.status!=='active')throw new Error('บัญชีนี้ไม่สามารถใช้งานได้');
  if(Date.now()-new Date(row.last_seen_at||row.created_at).getTime()>300000)updateById_(ss,'Sessions','session_id',row.session_id,{last_seen_at:now_()});return user;
}
function createSession_(ss,userId){
  const token=randomToken_()+randomToken_(),now=Date.now(),expires=new Date(now+APP_CONFIG.SESSION_HOURS*3600000).toISOString();
  append_(ss,'Sessions',{session_id:id_('SES'),user_id:userId,token_hash:tokenHash_(token),expires_at:expires,created_at:new Date(now).toISOString(),last_seen_at:new Date(now).toISOString(),status:'active'});
  return token;
}
function passwordHash_(password,salt){const pepper=PropertiesService.getScriptProperties().getProperty('NOVA_PASSWORD_PEPPER')||'NOVA-SHOP';return Utilities.base64Encode(Utilities.computeHmacSha256Signature(String(password)+'|'+salt,pepper));}
function tokenHash_(token){return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(token||'')));}
function publicUser_(u){return {userId:u.user_id,username:u.username||'',email:u.email,name:u.name,phone:u.phone,role:u.role,status:u.status};}
function publicShop_(s){return {shopId:s.shop_id,name:s.shop_name,description:s.description,logoUrl:s.logo_url,coverUrl:s.cover_url,status:s.status};}
function adminShop_(s){return Object.assign(publicShop_(s),{ownerUserId:s.owner_user_id||'',commissionRate:Number(s.commission_rate)||0,balance:Number(s.balance)||0,isOfficial:String(s.is_official)==='true',isDemo:String(s.is_demo)==='true'});}
function publicProduct_(p,shops,ss,allDeals){const shop=shops.find(s=>s.shop_id===p.shop_id);const out=Object.assign(publicProductBasic_(p),{shopName:shop?shop.shop_name:'',shopId:p.shop_id});if(ss){const price=effectiveProductPrice_(ss,p,allDeals);if(price<Number(p.price)){out.compareAtPrice=Number(p.price);out.price=price;out.flashDeal=true;}}return out;}
function publicProductBasic_(p){return {productId:p.product_id,shopId:p.shop_id,categoryId:p.category_id,categoryName:p.category_name,name:p.name,description:p.description,price:Number(p.price)||0,compareAtPrice:Number(p.compare_at_price)||0,stock:Number(p.stock)||0,sku:p.sku,imageUrl:p.image_url,status:p.status,featured:p.featured===true||String(p.featured)==='true',createdAt:p.created_at};}
function cartForUser_(ss,userId){const products=records_(ss,'Products'),shops=records_(ss,'Shops'),deals=records_(ss,'FlashDeals');return records_(ss,'CartItems').filter(c=>c.user_id===userId).map(c=>{const p=products.find(x=>x.product_id===c.product_id);const shop=p?shops.find(s=>s.shop_id===p.shop_id):null;return p?{product:publicProduct_(p,shops,ss,deals),quantity:Number(c.quantity)||0,shopName:shop?shop.shop_name:''}:null;}).filter(Boolean);}
function publicOrder_(o,ss,allItems,allShops,allPayments){const sourceItems=allItems||records_(ss,'OrderItems');const items=sourceItems.filter(i=>i.order_id===o.order_id).map(i=>({productId:i.product_id,name:i.product_name,imageUrl:i.product_image,unitPrice:Number(i.unit_price),quantity:Number(i.quantity),lineTotal:Number(i.line_total)}));const sourceShops=allShops||records_(ss,'Shops');const sourcePayments=allPayments||records_(ss,'Payments');const sh=sourceShops.find(x=>x.shop_id===o.shop_id);const payment=sourcePayments.find(x=>x.order_id===o.order_id)||{};return {orderId:o.order_id,checkoutGroupId:o.checkout_group_id,shopName:sh?sh.shop_name:'',subtotal:Number(o.subtotal),shippingFee:Number(o.shipping_fee),total:Number(o.total_amount),commission:Number(o.commission_amount),vendorNet:Number(o.vendor_net_amount),shippingName:o.shipping_name,shippingPhone:o.shipping_phone,address:o.shipping_address,paymentMethod:o.payment_method,paymentStatus:o.payment_status,hasProof:!!payment.proof_url,balanceCredited:String(o.balance_credited)==='true',status:o.status,trackingNumber:o.tracking_number,createdAt:o.created_at,items};}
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
function logActivity_(ss,userId,role,action,details){append_(ss,'ActivityLogs',{log_id:id_('LOG'),user_id:userId,role,action,details_json:JSON.stringify(details||{}),created_at:now_()});}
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
