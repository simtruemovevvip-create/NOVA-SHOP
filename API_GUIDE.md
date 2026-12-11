# NOVA SHOP Webhook API Guide

คู่มือนี้อธิบายการเชื่อมต่อระบบภายนอกกับ NOVA SHOP ผ่าน Google Apps Script Web App และการแยกฐานข้อมูลสำหรับเจ้าของระบบ ลูกค้า และร้านค้า

## 1. โครงสร้างฐานข้อมูลแยกตามบทบาท (v1.5.3)

NOVA SHOP ใช้ฐานข้อมูล 3 ประเภท:

| ประเภท | SHEET ID | API ID | ขอบเขตข้อมูล |
|---|---|---|---|
| เจ้าของระบบ (ADMIN) | `idsheetA` | `idapiA` | บัญชีหลัก สิทธิ์ระบบ การตั้งค่า และบัญชีธุรกรรมกลาง |
| ลูกค้า (CUSTOMER) | `CUSTOMER SHEET ID` | `CUSTOMER API ID` | โปรไฟล์ ที่อยู่ ตะกร้า รายการโปรด การแจ้งเตือน และค่ากำหนดลูกค้า |
| ร้านค้า (VENDOR) | แยก SHEET ID ต่อร้าน | แยก API ID ต่อร้าน | โปรไฟล์ร้าน สินค้า สต็อก การจ่ายเงินออก และบทสนทนาของร้านนั้น |

- CUSTOMER เป็น Spreadsheet กลางเพียงชุดเดียวสำหรับลูกค้าทุกบัญชี แต่ข้อมูลแต่ละแถวต้องผูกกับ `user_id`
- CUSTOMER แยกแท็บตามงาน: `Customers`, `CustomerAddresses`, `Carts`, `CartItems`, `Wishlists`, `WishlistItems`, `CustomerNotifications`, `CustomerPreferences`, `CustomerActivity`
- ADMIN เป็นแหล่งข้อมูลต้นฉบับเพียงแห่งเดียวของ `Orders`, `OrderItems`, `Payments`, `ReturnRequests`, `Reviews` และข้อมูลการเงินของ Marketplace
- โค้ดปัจจุบันสร้างคำสั่งซื้อหนึ่งแถวต่อร้านใน `Orders` โดยเชื่อมกลุ่ม checkout ด้วย `checkout_group_id`; ไม่สร้าง `OrderShops` ซ้ำ เพราะ `Orders` มี `shop_id` อยู่แล้ว
- VENDOR แยก Spreadsheet ต่อร้าน เก็บข้อมูลร้าน สินค้า สต็อก การจ่ายเงินออก และแชต/CRM; หน้าร้านผู้ขายอ่านรายการออเดอร์จาก ADMIN โดยกรอง `shop_id` ไม่คัดลอกคำสั่งซื้อ/การชำระเงินไปเก็บซ้ำ
- ไม่คัดลอกรหัสผ่าน, Session Token, Password Reset Code หรือ Secret ของ 2FA ออกจาก ADMIN
- เมื่อเชื่อมต่อ CUSTOMER แล้ว ตะกร้า รายการโปรด ที่อยู่ ค่ากำหนด การแจ้งเตือน และประวัติกิจกรรมลูกค้าจะอ่าน/เขียนใน CUSTOMER โดยตรง ส่วนการยืนยันตัวตนและคำสั่งซื้อยังตรวจสอบและบันทึกใน ADMIN
- เพื่อความเข้ากันได้ หากยังไม่ได้เชื่อมต่อ CUSTOMER ระบบจะใช้ตารางลูกค้าแบบเดิมใน ADMIN ชั่วคราว เมื่อเชื่อมต่อใหม่ ระบบจะย้ายข้อมูลตะกร้า/รายการโปรด/ค่ากำหนดจากแหล่งเดิมโดยไม่ย้ายธุรกรรมออกจาก ADMIN

**ข้อมูลเก่าจากเวอร์ชันก่อนหน้า:** หาก CUSTOMER หรือ VENDOR SHEET มีแท็บ `Orders`, `OrderItems`, `Payments`, `ReturnRequests` หรือ `Reviews` จากระบบสำเนาเดิม เวอร์ชัน 1.5.0 จะไม่ลบแท็บเหล่านั้นและจะไม่ซิงก์ข้อมูลใหม่เข้าไป เพื่อป้องกันข้อมูลประวัติสูญหาย ADMIN คือแหล่งข้อมูลธุรกรรมหลักเพียงแห่งเดียว ผู้ดูแลสามารถสำรองข้อมูลและตรวจสอบว่าธุรกรรมครบใน ADMIN แล้วจึงค่อยเก็บถาวรแท็บเก่าได้

## 2. ตั้งค่าฐานข้อมูลและ API ID

เมนู **การตั้งค่า** แยกเป็น 3 หน้าย่อย ได้แก่ **ตั้งค่าทั่วไป**, **ตั้งค่าประกาศ**, และ **ตั้งค่าระบบ** โดยหน้า **ตั้งค่าระบบ** มี 3 การ์ดประจำบทบาท ไม่มีปุ่มเพิ่มชุดการเชื่อมต่ออีกต่อไป ให้แก้ไข ID เดิมในช่องกรอกของการ์ด แล้วบันทึกที่การ์ดนั้น

1. **เจ้าของระบบ (ADMIN)** — แก้ไข idsheetA, FOLDER_ID และ WEB_APP_URL ในฟอร์ม ADMIN แล้วกด **บันทึก ADMIN** ระบบจะตรวจสอบฐานข้อมูลหลักและบันทึกโฟลเดอร์/URL ประจำ ADMIN
2. **ลูกค้า (CUSTOMER)** — แก้ไข SHEET ID, FOLDER ID และ WEB APP URL ในการ์ด CUSTOMER แล้วกด **บันทึก CUSTOMER**
3. **ฐานข้อมูลร้านค้าแยกรายร้าน** — แต่ละร้านมีช่อง SHEET ID, FOLDER ID และ WEB APP URL ของตนเอง กด **บันทึก** ในรายการร้านนั้น
4. ใช้ ID ใหม่แทนค่าเดิมได้โดยตรง ระบบตรวจสอบสิทธิ์เปิด Google Sheets และ Google Drive ตอนบันทึก
5. หาก CUSTOMER/VENDOR เปลี่ยน SHEET ID ระบบจะคัดลอกข้อมูลที่อยู่ในขอบเขตเดิมไปยังชีตใหม่และสร้าง API ID ใหม่ ค่า API ID แบบเต็มจะแสดงเพียงครั้งเดียว ต้องคัดลอกไปอัปเดตในระบบต้นทาง ส่วนการแก้เฉพาะ FOLDER ID หรือ WEB APP URL โดยไม่เปลี่ยน SHEET ID จะไม่หมุน API ID
6. หาก CUSTOMER/VENDOR ยังไม่มีฐานข้อมูลและเว้น SHEET ID ว่างไว้ ระบบจะสร้าง Google Sheets ใหม่ให้อัตโนมัติ พร้อม API ID
7. FOLDER ID ที่กำหนดแยกตามบทบาทจะใช้เก็บรูปภาพ ไฟล์แนบแชต และหลักฐานชำระเงินใหม่ของบทบาทนั้น หากเว้นว่างจะใช้ FOLDER ID หลักเดิม
8. ค่า WEB APP URL ของ CUSTOMER/VENDOR ถูกจัดเก็บแยกตามบทบาทและตรวจสอบการเข้าถึงได้ แต่การกำหนดค่านี้ไม่ได้ย้ายหรือเปลี่ยนโค้ด doPost ไปยัง Apps Script project อื่นโดยอัตโนมัติ

ระบบเก็บข้อมูล FOLDER ID และ WEB APP URL ของแต่ละบทบาทในแท็บ ConnectionProfiles ของฐานข้อมูล ADMIN โดยเก็บรายการใช้งานหลักหนึ่งรายการต่อบทบาท ตารางจะถูกสร้าง/ปรับหัวตารางอัตโนมัติเมื่ออัปเดต code.gs เวอร์ชัน 1.5.0 และเปิดระบบ ไม่ต้องรัน setupSystem() ซ้ำ หลังอัปเดตให้รัน authorizeConnectionProfileServices() หนึ่งครั้งจาก Apps Script Editor เพื่ออนุญาตสิทธิ์ Drive และ External Request

## 3. การทำงานของ API Router

API ใช้ URL เดียวกัน คือค่า `WEB_APP_URL` ที่ลงท้ายด้วย `/exec` และใช้ HTTP POST พร้อม JSON

ระบบตรวจสอบ Hash ของ API ID แล้วเลือกปลายทางจากข้อมูลที่บันทึกฝั่ง ADMIN:
- ADMIN API ID เขียนได้เฉพาะฐานข้อมูล ADMIN
- CUSTOMER API ID เขียนได้เฉพาะ CUSTOMER SHEET
- VENDOR API ID ของร้านหนึ่งเขียนได้เฉพาะ SHEET ID ของร้านนั้น
- ไม่ต้องส่ง `tenantId` หรือ `shopId` มาเพื่อเลือกฐานข้อมูล เพราะระบบใช้ API ID เป็นตัวระบุปลายทาง ไม่เชื่อข้อมูลประเภท tenant จาก request body

API ในเอกสารนี้เป็น **Webhook Receiver** สำหรับบันทึกเหตุการณ์ JSON ลงแท็บ `WebhookEvents` เท่านั้น ไม่ได้สั่งสร้างคำสั่งซื้อ เปลี่ยนสถานะการชำระเงิน หรือแก้ไขสินค้าโดยอัตโนมัติ การทำ CRUD ผ่าน API ต้องเพิ่ม route และกติกาตรวจสอบสิทธิ์เฉพาะเพิ่มเติม

### API Slot เดิม A–D

ยังคงรองรับ API Slot เดิมเพื่อไม่ให้การเชื่อมต่อเดิมเสีย:
- Slot A เป็น ADMIN API เดิม
- Slot B–D เป็นปลายทาง Webhook แบบเดิมที่ตั้งค่าไว้ก่อนหน้านี้
- สำหรับการเชื่อมต่อใหม่ แนะนำให้ใช้ ADMIN / CUSTOMER / VENDOR API ID ในส่วนฐานข้อมูลแยกตามบทบาทแทน Slot B–D

## 4. เตรียม Google Sheets, Drive และ Web App

1. ตรวจสอบไฟล์ใน Apps Script ว่ามี `code.gs`, `index.html` และ HTML file ชื่อ `client` (ใส่ source จาก GitHub ไฟล์ `client` โดยไม่ต้องครอบด้วยแท็ก script)
2. ใช้ Google Spreadsheet เดิมที่มีข้อมูล NOVA SHOP เป็น `idsheetA` อย่าเปลี่ยนไปใช้ชีตว่าง เพราะบัญชีเจ้าของระบบและข้อมูลเดิมอยู่ในฐานข้อมูลนี้
3. ตั้งค่า `FOLDER_ID` และ `WEB_APP_URL` ในการ์ดเจ้าของระบบ (ADMIN) ในหน้าตั้งค่าระบบ
4. Deploy เป็น Web App โดยเลือก **Execute as: Me** และกำหนดสิทธิ์เข้าถึงให้ระบบต้นทางเรียก API ได้ตามนโยบายของบัญชี Google Workspace
5. เมื่ออัปเดตโค้ดเป็นเวอร์ชันใหม่ ระบบจะเพิ่มแท็บ `TenantConnections` ให้อัตโนมัติเมื่อมีการเชื่อมต่อครั้งแรก ไม่ต้องรัน `setupSystem()` ซ้ำ ให้รัน `authorizeConnectionProfileServices()` จาก Apps Script Editor หนึ่งครั้งเพื่ออนุญาตสิทธิ์ Drive และ External Request สำหรับการตรวจสอบ URL/โฟลเดอร์
6. สร้าง CUSTOMER และ VENDOR SHEET จากหน้าตั้งค่าระบบตามข้อ 2

## 5. การรักษาความปลอดภัยและขอบเขตข้อมูล

- เก็บ API ID ใน Secret Manager หรือ Environment Variables ฝั่ง Backend ของระบบต้นทางเท่านั้น
- รหัสผ่านใหม่จากการสมัครสมาชิก การเปลี่ยนรหัสผ่าน และการกู้คืนรหัสผ่าน ต้องมีอย่างน้อย 8 ตัวอักษร หน้าเว็บมีปุ่มแสดง/ซ่อนรหัสผ่าน
- ห้ามฝัง API ID ใน `index.html`, `client`, `app.js`, URL หรือโค้ดที่ส่งไปยัง Browser
- ระบบเก็บ API ID เป็น Hash ในฐานข้อมูล ADMIN และแสดงเฉพาะ 4 ตัวท้ายหลังสร้างเสร็จ
- จำกัดสิทธิ์แชร์ CUSTOMER SHEET และ VENDOR SHEET เฉพาะบัญชีผู้ดูแลที่จำเป็น เพราะข้อมูลลูกค้าอาจมีชื่อ เบอร์โทรศัพท์ ที่อยู่ และรายละเอียดคำสั่งซื้อ
- เจ้าของ Apps Script ต้องมีสิทธิ์แก้ไข Spreadsheet ทุกไฟล์ที่นำมาเชื่อมต่อ
- หากสงสัยว่า API ID รั่ว ให้หมุนคีย์เฉพาะ tenant นั้นทันที

## 6. รูปแบบการเรียก API

**Endpoint:** ค่า `WEB_APP_URL` ใน Settings

**Method:** `POST`

**Content-Type:** `application/json`

ตัวอย่าง JSON:

```json
{
  "apiKey": "YOUR_API_KEY",
  "event": "order.created",
  "data": {
    "orderId": "ORD-001",
    "amount": 1250,
    "currency": "THB",
    "source": "external-system"
  }
}
```

### ตัวอย่าง cURL

แทนค่า URL และ API Key ด้วยค่าจริงจากระบบของคุณ:

```bash
curl -L -X POST "YOUR_WEB_APP_URL" \
  -H "Content-Type: application/json" \
  -d '{
    "apiKey": "YOUR_API_KEY",
    "event": "order.created",
    "data": {
      "orderId": "ORD-001",
      "amount": 1250,
      "currency": "THB"
    }
  }'
```

### ตัวอย่าง Node.js (เรียกจาก Backend เท่านั้น)

เก็บ URL และ API Key ใน Environment Variables เช่น `NOVA_WEB_APP_URL` และ `NOVA_API_KEY_A` ห้ามฝังคีย์ใน Frontend:

```javascript
const endpoint = process.env.NOVA_WEB_APP_URL;
const apiKey = process.env.NOVA_API_KEY_A;

async function sendNovaWebhook(event, data) {
  if (!endpoint || !apiKey) {
    throw new Error("Missing NOVA_WEB_APP_URL or NOVA_API_KEY_A");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, event, data })
  });

  const result = await response.json();
  if (!result.ok) {
    throw new Error(result.message || "NOVA webhook request failed");
  }
  return result;
}

// Example:
// await sendNovaWebhook("payment.confirmed", {
//   orderId: "ORD-001",
//   amount: 1250,
//   currency: "THB"
// });
```

### ตัวอย่าง Google Apps Script (ระบบต้นทาง)

```javascript
function sendEventToNovaShop() {
  const endpoint = PropertiesService.getScriptProperties().getProperty("NOVA_WEB_APP_URL");
  const apiKey = PropertiesService.getScriptProperties().getProperty("NOVA_API_KEY_A");
  if (!endpoint || !apiKey) throw new Error("กรุณาตั้งค่า NOVA_WEB_APP_URL และ NOVA_API_KEY_A");

  const payload = {
    apiKey: apiKey,
    event: "inventory.changed",
    data: {
      sku: "SKU-1001",
      quantity: 25,
      source: "warehouse"
    }
  };

  const response = UrlFetchApp.fetch(endpoint, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  Logger.log(response.getContentText());
}
```

หมายเหตุ: ในตัวอย่างระบบต้นทาง ให้บันทึก API Key ด้วย Script Properties ของ **โปรเจกต์ระบบต้นทาง** ไม่ใช่ใน NOVA SHOP และอย่าแชร์คีย์ให้ผู้ใช้ทั่วไป

## 7. ตัวอย่างผลตอบกลับ

เมื่อรับข้อมูลสำเร็จ:

```json
{
  "ok": true,
  "accepted": true,
  "event": "order.created",
  "eventId": "WHK-XXXXXXXXXXXX",
  "slot": "A",
  "receivedAt": "2026-12-11T00:00:00.000Z"
}
```

เมื่อ API Key ไม่ถูกต้อง จะตอบกลับ `ok:false` และ `Unauthorized`. เมื่อ Spreadsheet ปลายทางไม่สามารถเข้าถึงได้หรือยังไม่ได้ตั้งค่า Slot ระบบจะส่งข้อความแสดงข้อผิดพลาดกลับมา

## 8. ตรวจสอบข้อมูลที่รับเข้ามา

เปิด Google Spreadsheet ตาม Slot ที่ใช้ แล้วเปิดแท็บ `WebhookEvents` ระบบจะสร้างแท็บและหัวตารางให้อัตโนมัติเมื่อได้รับข้อมูลครั้งแรก:

| คอลัมน์ | ความหมาย |
|---|---|
| `event_id` | รหัสเหตุการณ์ใน NOVA SHOP |
| `event_name` | ชื่อเหตุการณ์จากระบบต้นทาง |
| `payload_json` | ข้อมูล JSON ที่ระบบรับมา |
| `received_at` | วันเวลาที่รับข้อมูล |
| `source` | API Slot ที่รับข้อมูล |

ขนาดข้อมูล `data` จำกัดไม่เกิน 20 KB ต่อคำขอ

## 9. แนวทางความปลอดภัย

- เก็บ API Key ใน Environment Variables หรือ Secret Manager ฝั่ง Backend เท่านั้น
- ห้ามใส่ API Key ใน `index.html`, `app.js`, URL, GitHub หรือโค้ดที่ส่งไปยัง Browser
- API Key จะถูกจัดเก็บใน Script Properties เป็น Hash และไม่สามารถเรียกดูค่าเดิมแบบเต็มได้
- หากสงสัยว่าคีย์รั่ว ให้สร้าง API Key ใหม่ใน Slot นั้น แล้วอัปเดตระบบต้นทางทันที
- เปลี่ยนรหัสผ่านเจ้าของระบบจากการ์ดความปลอดภัย และตรวจสอบสิทธิ์แชร์ Google Sheets/Drive ให้เหมาะสม
- การเปลี่ยน `idsheetA` คือการเปลี่ยนฐานข้อมูลหลัก ต้องใช้ Spreadsheet ที่มีข้อมูลและบัญชี admin เดิมเท่านั้น


## วิธีแก้กรณีหน้าเว็บโหลดแล้วขึ้น SyntaxError

ไฟล์ JavaScript ฝั่ง Browser อยู่ใน Apps Script HTML file ชื่อ `client` แยกจาก `index` และ Backend จะส่งเป็น `ContentService.MimeType.JAVASCRIPT` ผ่าน `/exec?asset=client`. ต้องคัดลอกไฟล์ `client` ไปใส่ใน Apps Script ด้วย ห้ามเอา JavaScript ทั้งก้อนไปวางกลับใน `index` เพราะจะทำให้ HTML payload กลับมามีขนาดใหญ่และอาจเกิดปัญหาจากตัวโหลด HtmlService ของ Google อีกครั้ง

## 1.1 ประกาศแพลตฟอร์ม (v1.5.3)

ระบบสร้างแท็บ `Announcements` ในฐานข้อมูล ADMIN โดยอัตโนมัติเมื่อเปิดระบบหลังอัปเดต `code.gs` มีคอลัมน์ `announcement_id`, `title`, `message`, `type`, `display_mode`, `image_url`, `target_url`, `audience`, `page_target`, `sort_order`, `start_at`, `end_at`, `status`, `created_at`, `updated_at`

เจ้าของระบบจัดการประกาศได้จากเมนู **การตั้งค่า > ตั้งค่าประกาศ** หน้าแรกเป็นตารางรายการประกาศพร้อมปุ่มสร้างใหม่ สวิตช์เปิด/ปิดทันที และปุ่มแก้ไข/ลบ ส่วนการสร้างและแก้ไขเปิดใน Slide-over Drawer อัปโหลดภาพไป Google Drive, URL ปลายทาง, Live Preview, กลุ่มเป้าหมาย (`customer` หรือ `vendor`), ตำแหน่งหน้า (`page_target`) และช่วงเวลาแสดงผล โดย CUSTOMER ใช้ได้เฉพาะ `top_bar` และ `popup`; VENDOR ใช้ได้เฉพาะ `inline` และ `marquee` ประกาศที่มี `status=active` และอยู่ในช่วงวันที่กำหนดจะถูกส่งไปยังหน้า Marketplace ผ่าน `getAppData()` โดยคัดกรองตามบทบาทผู้ใช้งาน: `customer` แสดงบนหน้าลูกค้า และ `vendor` แสดงบนหน้าแอดมินร้านค้า

ค่ารูปแบบเดิมที่ไม่มี `display_mode` จะถูกตีความเป็น `inline`; ค่า `audience` ที่ว่างจะถือเป็น `all` สำหรับการอ่านข้อมูลเก่าเท่านั้น และฝั่งแสดงผลยังกรองตามรูปแบบที่อนุญาตของแต่ละบทบาท การอัปเดต Schema จะเพิ่มคอลัมน์ใหม่โดยไม่ลบแถวเก่า

รูปแบบ `page_target` ที่รองรับ:

- CUSTOMER: `all`, `home`, `account`, `orders`.
- VENDOR: `all`, `overview`, `products`, `orders`, `chats`, `payouts`, `shop`, `account`.

ระบบเพิ่มคอลัมน์ `page_target` เข้าใน `Announcements` โดยไม่ลบแถวประกาศเดิม เมื่อเปิดระบบด้วย Backend v1.5.3.
