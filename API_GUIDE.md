# NOVA SHOP Webhook API Guide

คู่มือนี้อธิบายการเชื่อมต่อระบบภายนอกกับ NOVA SHOP ผ่าน Google Apps Script Web App

## 1. API ในเวอร์ชันนี้ทำอะไรได้

API นี้เป็น **Webhook Receiver** สำหรับรับเหตุการณ์จากระบบภายนอกด้วย HTTP POST แล้วบันทึกข้อมูล JSON ลงชีต `WebhookEvents` ของ Google Spreadsheet ที่ผูกกับ API Slot นั้น

ตัวอย่างงานที่ส่งเข้ามาได้ เช่น:

- `order.created` — ระบบภายนอกแจ้งว่ามีคำสั่งซื้อใหม่
- `payment.confirmed` — ระบบชำระเงินแจ้งผลการชำระ
- `inventory.changed` — ระบบคลังสินค้าแจ้งการเปลี่ยนแปลง
- `customer.registered` — ระบบสมาชิกแจ้งผู้ใช้ใหม่

**หมายเหตุ:** Webhook Receiver จะบันทึกเหตุการณ์และข้อมูล JSON เท่านั้น ไม่ได้สั่งสร้างคำสั่งซื้อ เปลี่ยนสถานะการชำระเงิน หรือแก้ไขสินค้าใน Marketplace โดยอัตโนมัติ การทำ CRUD กับข้อมูล Marketplace ต้องเพิ่ม API route และกติกาการตรวจสอบสิทธิ์แยกต่างหาก

## 2. จับคู่ Sheet ID กับ API Key

เข้า NOVA SHOP ด้วยบัญชีเจ้าของระบบ แล้วเปิดเมนู **ตั้งค่าร้านค้า**:

| ช่องในหน้า Settings | ใช้ทำอะไร |
|---|---|
| `idsheetA` | Google Sheets ฐานข้อมูลหลักของ NOVA SHOP |
| `idsheetB` | Google Sheets ปลายทางเสริมของ API Slot B |
| `idsheetC` | Google Sheets ปลายทางเสริมของ API Slot C |
| `idsheetD` | Google Sheets ปลายทางเสริมของ API Slot D |
| `FOLDER_ID` | Google Drive Folder สำหรับรูปภาพและไฟล์สำรอง |
| `WEB_APP_URL` | URL ของ Apps Script Web App ที่ลงท้ายด้วย `/exec` |
| `idapiA`–`idapiD` | API Key ที่สร้างจากปุ่มในแต่ละ API Slot |

การทำงานของ Slot:

- API Key A จะเขียนลง `idsheetA`
- API Key B จะเขียนลง `idsheetB`
- API Key C จะเขียนลง `idsheetC`
- API Key D จะเขียนลง `idsheetD`

Slot B, C และ D ต้องใส่ Spreadsheet ID ก่อน จึงจะสร้าง API Key ของ Slot นั้นได้ ส่วน Slot A ใช้ฐานข้อมูล Marketplace หลัก

## 3. เตรียม Google Sheets, Drive และ Web App

1. เปิด Apps Script แล้วตรวจสอบว่ามีไฟล์ 3 ไฟล์คือ `code.gs`, `index.html` และ HTML file ชื่อ `client` (ใส่ source จาก GitHub ไฟล์ `client` โดยไม่ต้องครอบด้วยแท็ก script) เพราะ Frontend JavaScript ถูกโหลดแยกผ่าน ContentService เพื่อลดปัญหาการโหลด HTML ขนาดใหญ่
2. ใช้ Google Spreadsheet ที่มีข้อมูล NOVA SHOP เดิมเป็น `idsheetA` อย่าเลือกชีตเปล่าหรือชีตของระบบอื่น เพราะระบบจะตรวจสอบบัญชีเจ้าของระบบก่อนสลับฐานข้อมูล
2. สำหรับ `idsheetB`–`idsheetD` ให้สร้าง Google Spreadsheet แยกตามงานที่ต้องการรับ Webhook และให้บัญชีเจ้าของ Apps Script มีสิทธิ์แก้ไขไฟล์เหล่านั้น
3. ใส่ Google Drive Folder ID หรือ URL ของโฟลเดอร์ใน `FOLDER_ID` และให้บัญชีเจ้าของ Apps Script มีสิทธิ์แก้ไข
4. ใน Apps Script เลือก **Deploy → New deployment → Web app** ตั้งค่า **Execute as: Me** เพื่อให้ Web App ใช้สิทธิ์เจ้าของโปรเจกต์ในการเขียน Google Sheets และเลือก **Who has access: Anyone** สำหรับระบบต้นทางที่เรียก API แบบ Server-to-Server (องค์กรบางแห่งอาจปิดการเข้าถึงแบบ Anyone ตามนโยบาย Workspace)
5. Deploy แล้วคัดลอก URL ที่ลงท้ายด้วย `/exec` ใส่ใน `WEB_APP_URL`. อย่าใช้ URL สำหรับทดสอบที่ลงท้ายด้วย `/dev`.
6. กด **บันทึกการเชื่อมต่อ** ระบบจะตรวจสอบการเข้าถึง Spreadsheet, Drive Folder และรูปแบบ Web App URL ก่อนบันทึกค่าใน Script Properties

การเปลี่ยน `idsheetA` จะทำได้เมื่อชีตปลายทางมีบัญชี admin เดิมที่ตรงกับระบบปัจจุบัน เพื่อป้องกันการสลับไปฐานข้อมูลที่ไม่มีบัญชีเจ้าของระบบและทำให้ล็อกอินไม่ได้ หากต้องการใช้ฐานข้อมูลใหม่ ให้เตรียมสำเนาฐานข้อมูล NOVA SHOP ให้ครบก่อน

## 4. สร้าง API Key

1. ในการ์ด **API Connections** เลือก Slot A, B, C หรือ D
2. กด **สร้าง API Key**
3. คัดลอก API Key จากหน้าต่างที่แสดงขึ้นมา แล้วเก็บใน Secret/Environment Variable ของระบบต้นทาง
4. API Key แบบเต็มจะแสดงเพียงครั้งเดียว หน้า Settings จะแสดงเพียงสถานะและอักขระ 4 ตัวท้าย
5. กด **ทดสอบ API** เพื่อให้ NOVA SHOP ทดลองเขียนเหตุการณ์ `nova.api.test` ลงในแท็บ `WebhookEvents` ของ Spreadsheet ปลายทาง

เมื่อสร้างคีย์ใหม่ คีย์เดิมของ Slot นั้นจะใช้ไม่ได้ทันที

## 5. รูปแบบการเรียก API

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

## 6. ตัวอย่างผลตอบกลับ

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

## 7. ตรวจสอบข้อมูลที่รับเข้ามา

เปิด Google Spreadsheet ตาม Slot ที่ใช้ แล้วเปิดแท็บ `WebhookEvents` ระบบจะสร้างแท็บและหัวตารางให้อัตโนมัติเมื่อได้รับข้อมูลครั้งแรก:

| คอลัมน์ | ความหมาย |
|---|---|
| `event_id` | รหัสเหตุการณ์ใน NOVA SHOP |
| `event_name` | ชื่อเหตุการณ์จากระบบต้นทาง |
| `payload_json` | ข้อมูล JSON ที่ระบบรับมา |
| `received_at` | วันเวลาที่รับข้อมูล |
| `source` | API Slot ที่รับข้อมูล |

ขนาดข้อมูล `data` จำกัดไม่เกิน 20 KB ต่อคำขอ

## 8. แนวทางความปลอดภัย

- เก็บ API Key ใน Environment Variables หรือ Secret Manager ฝั่ง Backend เท่านั้น
- ห้ามใส่ API Key ใน `index.html`, `app.js`, URL, GitHub หรือโค้ดที่ส่งไปยัง Browser
- API Key จะถูกจัดเก็บใน Script Properties เป็น Hash และไม่สามารถเรียกดูค่าเดิมแบบเต็มได้
- หากสงสัยว่าคีย์รั่ว ให้สร้าง API Key ใหม่ใน Slot นั้น แล้วอัปเดตระบบต้นทางทันที
- เปลี่ยนรหัสผ่านเจ้าของระบบจากการ์ดความปลอดภัย และตรวจสอบสิทธิ์แชร์ Google Sheets/Drive ให้เหมาะสม
- การเปลี่ยน `idsheetA` คือการเปลี่ยนฐานข้อมูลหลัก ต้องใช้ Spreadsheet ที่มีข้อมูลและบัญชี admin เดิมเท่านั้น


## วิธีแก้กรณีหน้าเว็บโหลดแล้วขึ้น SyntaxError

ไฟล์ JavaScript ฝั่ง Browser อยู่ใน Apps Script HTML file ชื่อ `client` แยกจาก `index` และ Backend จะส่งเป็น `ContentService.MimeType.JAVASCRIPT` ผ่าน `/exec?asset=client`. ต้องคัดลอกไฟล์ `client` ไปใส่ใน Apps Script ด้วย ห้ามเอา JavaScript ทั้งก้อนไปวางกลับใน `index` เพราะจะทำให้ HTML payload กลับมามีขนาดใหญ่และอาจเกิดปัญหาจากตัวโหลด HtmlService ของ Google อีกครั้ง
