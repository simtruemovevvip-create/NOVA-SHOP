# NOVA SHOP Webhook API Guide

คู่มือนี้อธิบายการเชื่อมต่อระบบภายนอกกับ NOVA SHOP ผ่าน Google Apps Script Web App และการแยกฐานข้อมูลสำหรับเจ้าของระบบ ลูกค้า และร้านค้า

## 1. โครงสร้างฐานข้อมูลแยกตามบทบาท

NOVA SHOP ใช้ฐานข้อมูล 3 ประเภท:

| ประเภท | SHEET ID | API ID | ขอบเขตข้อมูล |
|---|---|---|---|
| เจ้าของระบบ (ADMIN) | `idsheetA` | `idapiA` | บัญชีหลัก สิทธิ์ระบบ การตั้งค่า และบัญชีธุรกรรมกลาง |
| ลูกค้า (CUSTOMER) | `CUSTOMER SHEET ID` | `CUSTOMER API ID` | โปรไฟล์ลูกค้า ตะกร้า รายการโปรด คำสั่งซื้อ และข้อมูลที่ลูกค้าเป็นเจ้าของ |
| ร้านค้า (VENDOR) | แยก SHEET ID ต่อร้าน | แยก API ID ต่อร้าน | โปรไฟล์ร้าน สินค้า สต็อก คำสั่งซื้อ การเงิน และบทสนทนาของร้านนั้น |

- ฐานข้อมูลลูกค้าเป็นฐานข้อมูลร่วมสำหรับบัญชีลูกค้าทั้งหมด แต่จะแยกจาก ADMIN และ VENDOR
- ร้านค้าแต่ละร้านจะมี Spreadsheet และ API Key ของตัวเอง ไม่ใช้ API Key ร่วมกัน
- เมื่อสร้างฐานข้อมูลใหม่ ระบบจะคัดลอกเฉพาะข้อมูลที่อยู่ในขอบเขตของลูกค้าหรือร้านค้านั้นไปยังชีตใหม่ และซิงก์รายการที่ถูกเพิ่ม แก้ไข หรือลบจากการทำงานของระบบต่อไป
- ไม่คัดลอกรหัสผ่าน, Session Token, Password Reset Code หรือ Secret ของ 2FA ไปยังฐานข้อมูลลูกค้า/ร้านค้า
- **ข้อสำคัญ:** ฐานข้อมูล ADMIN ยังคงเป็นแหล่งข้อมูลหลักสำหรับบัญชีผู้ใช้และบัญชีธุรกรรมกลาง เช่น การรวมคำสั่งซื้อ การชำระเงิน และค่าธรรมเนียม เพื่อรักษาความถูกต้องข้ามร้าน ส่วน SHEET ID ของลูกค้าและร้านค้าเป็นฐานข้อมูลข้อมูลเฉพาะขอบเขตและสำเนาซิงก์ที่แยกสิทธิ์กัน ไม่ใช่การย้ายฐานข้อมูลกลางออกทั้งหมด

## 2. ตั้งค่าฐานข้อมูลและ API ID

1. เข้าสู่ระบบด้วยบัญชีเจ้าของระบบ แล้วเปิดเมนู **ตั้งค่าระบบ**
2. การ์ด **เจ้าของระบบ (ADMIN)** แสดงการเชื่อมต่อฐานข้อมูลหลักและ API Slot A เดิม ซึ่งยังคงทำงานตาม Script Properties ที่ตั้งไว้ก่อนหน้า
3. ในแต่ละการ์ด ADMIN, CUSTOMER และแต่ละร้านค้า กด **เพิ่มการเชื่อมต่อ** เพื่อสร้างชุดการเชื่อมต่อเพิ่มเติม โดยตั้งชื่อรายการและกรอกได้แยกกัน:
   - `SHEET ID`: Google Spreadsheet ID หรือ URL
   - `FOLDER ID`: Google Drive Folder ID หรือ URL
   - `WEB APP URL`: URL ของ Apps Script Web App ที่ลงท้ายด้วย `/exec`
4. สามารถเพิ่มหลายชุดต่อบทบาท แก้ไข ทดสอบ และลบรายการได้ การลบโปรไฟล์จะไม่ลบไฟล์ Google Sheets หรือ Google Drive ต้นทาง
5. ตอนบันทึก ระบบจะตรวจสอบสิทธิ์เปิด SHEET ID และ FOLDER ID ส่วน WEB APP URL จะถูกตรวจสอบเมื่อกด **ทดสอบ**
6. เลือก **ใช้ FOLDER ID นี้เป็นโฟลเดอร์อัปโหลดหลัก** ในโปรไฟล์ที่ต้องการ ไฟล์รูปภาพ หลักฐานการชำระเงิน และไฟล์แนบแชตใหม่ของบทบาทนั้นจะถูกเก็บในโฟลเดอร์ดังกล่าว หากไม่ได้เลือก ระบบใช้ FOLDER ID หลักเดิม
7. รายการเพิ่มเติมถูกเก็บในแท็บ `ConnectionProfiles` ของฐานข้อมูล ADMIN โดยระบบสร้างแท็บและหัวตารางให้อัตโนมัติเมื่อเปิดฐานข้อมูลครั้งแรกหลังอัปเดต `code.gs` เวอร์ชัน 1.4.2 ไม่ต้องรัน `setupSystem()` ซ้ำ ให้รัน `authorizeConnectionProfileServices()` จาก Apps Script Editor หนึ่งครั้งเพื่ออนุญาตสิทธิ์ Drive และ External Request สำหรับการตรวจสอบ URL/โฟลเดอร์
8. การเชื่อมต่อเพิ่มเติมไม่เปลี่ยน `idsheetA` ซึ่งเป็นฐานข้อมูลหลัก และไม่เปลี่ยนเส้นทางฐานข้อมูล CUSTOMER/VENDOR หรือ API ID เดิมโดยอัตโนมัติ ค่าที่เพิ่มเป็นโปรไฟล์การเชื่อมต่อแยกต่างหาก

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
