# คู่มือใช้งาน Restaurant Review Analytics – Al Saray

ระบบนี้ช่วยให้ผู้จัดการร้านดูแนวโน้มและค้นหารีวิว Google Maps ของสาขาสาทร ศูนย์วิจัย และสีลม ระบบดึงรีวิวผ่าน SerpApi และบันทึกใน MariaDB ผู้จัดการอ่านข้อมูลผ่าน Dashboard และ Reviews ส่วนผู้ดูแลใช้ Settings เพื่ออนุมัติเพดานคำขอและจัดการการซิงก์

## 1. สิ่งที่ต้องเตรียม

- เครื่อง Windows พร้อม PowerShell และเว็บเบราว์เซอร์
- Node.js 22.12 ขึ้นไปในสาย 22.x พร้อม npm [ดาวน์โหลด Node.js](https://nodejs.org/en/download) · [ข้อกำหนดของ Vite](https://vite.dev/guide/#scaffolding-your-first-vite-project)
- XAMPP สำหรับ MariaDB และ phpMyAdmin [ดาวน์โหลด XAMPP](https://www.apachefriends.org/download.html)
- บัญชี SerpApi, API key และรหัสสถานที่ของสาขาที่อนุญาตให้ระบบใช้ [หน้า API Key ของ SerpApi](https://serpapi.com/manage-api-key)

ติดตั้ง Node.js ด้วยตัวติดตั้ง Windows แล้วเปิด PowerShell ใหม่เพื่อตรวจคำสั่ง

```powershell
node --version
npm.cmd --version
```

## 2. เตรียมฐานข้อมูล MariaDB

1. เปิด **XAMPP Control Panel** แล้วกด **Start** ที่ **MySQL** กด **Start** ที่ **Apache** ด้วยสำหรับการเข้า phpMyAdmin
2. เปิด [phpMyAdmin](http://localhost/phpmyadmin/) เลือก **New** และสร้างฐาน `restaurant_review_db` โดยเลือก `utf8mb4_unicode_ci` หากมีฐานของโปรเจกต์อยู่แล้ว ให้เลือกฐานเดิม
3. เลือกฐานที่แถบด้านซ้าย เข้า **Import** เลือกไฟล์ [serpapi-reviews.sql](../database/serpapi-reviews.sql) แล้วนำเข้า
4. ตรวจว่ามีตาราง `serpapi_reviews`, `serpapi_review_sets`, `serpapi_sync_branches`, `serpapi_sync_runs` และ `serpapi_sync_settings`

ไฟล์ `serpapi-reviews.sql` ใช้ `CREATE TABLE IF NOT EXISTS` สำหรับสร้างตารางที่ฐานยังขาด

<a id="configuration"></a>

## 3. ตั้งค่า Environment Variables

สำหรับการติดตั้งครั้งแรก ให้เปิด PowerShell จากรากโปรเจกต์และคัดลอกไฟล์ตัวอย่างต่อไปนี้ หากมีไฟล์ `.env` อยู่แล้ว ให้แก้ไฟล์เดิม

```powershell
Copy-Item .\backend\.env.example .\backend\.env
Copy-Item .\frontend\.env.example .\frontend\.env
```

| ตัวแปรใน `backend/.env` | ค่าที่ใช้ |
| --- | --- |
| `PORT` | พอร์ต Backend ค่าเริ่มต้น `3000` |
| `FRONTEND_URL` | ที่อยู่ Frontend ที่ Backend อนุญาต ค่าเริ่มต้น `http://localhost:5173` |
| `DB_HOST`, `DB_PORT` | ที่อยู่และพอร์ต MySQL ใน XAMPP ค่าเริ่มต้น `127.0.0.1` และ `3306` |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | ใช้ชื่อฐานที่นำเข้าไฟล์ SQL และบัญชี MariaDB ที่เข้าถึงฐานได้ |
| `ENABLE_SERPAPI_PREVIEW` | ตั้ง `true` เพื่อเปิดเส้นทาง SerpApi |
| `SERPAPI_API_KEY` | คีย์จากบัญชี SerpApi เก็บในไฟล์ Backend |
| `SERPAPI_ADMIN_PASSWORD` | รหัสผ่านที่ใช้ใน Settings ตั้งให้ยาว 16–256 ตัวอักษร |
| `SESSION_SECRET` | ค่าสุ่มอย่างน้อย 32 ไบต์สำหรับเซ็นคุกกี้ของผู้ดูแล |
| `SERPAPI_LOCATIONS` | JSON บรรทัดเดียว ระบุ `id`, `title` และเลือก `dataId` หรือ `placeId` อย่างใดอย่างหนึ่งต่อสาขา ใช้รายการ Al Saray จาก [ไฟล์ตัวอย่าง](../backend/.env.example) ได้ |
| `SERPAPI_ALLOW_BULK_ANALYSIS` | ตั้ง `true` เมื่อยืนยันสิทธิ์ดึง แสดง และวิเคราะห์รีวิวตามขอบเขตของร้านแล้ว ระหว่างตรวจสิทธิ์ให้ตั้ง `false` |
| `SERPAPI_ALLOW_STORAGE` | ตั้ง `true` เมื่อได้รับสิทธิ์จัดเก็บถาวรและนำเข้า SQL แล้ว การซิงก์อัตโนมัติต้องใช้ทั้งสองตัวแปรเป็น `true` |

สร้างค่า `SESSION_SECRET` แล้วนำผลไปใส่ในไฟล์ Backend

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

ใน `frontend/.env` ตั้ง `VITE_API_URL=http://localhost:3000/api` หรือตั้งให้ตรงกับพอร์ต Backend ที่ใช้จริง เก็บ API key, รหัสผ่าน และ `SESSION_SECRET` ในไฟล์ Backend บนเครื่องที่รันระบบ [ข้อกำหนด SerpApi](https://serpapi.com/legal) · [ข้อกำหนด Google Maps](https://www.google.com/intl/en-GB_US/help/terms_maps/)

ผู้ดูแลสามารถเพิ่ม `SERPAPI_BULK_REQUEST_LIMIT` เพื่อกำหนดเพดานคำขอต่อรอบที่ Backend รับได้ ค่าเริ่มต้น 500 และช่วงที่รองรับ 1–1,000 ส่วน `SERPAPI_EDIT_LOOKBACK_DAYS` ใช้กำหนดช่วงตรวจย้อนหลังจากจุดซิงก์ล่าสุด ค่าเริ่มต้น 7 วันและช่วงที่รองรับ 1–30 วัน ตั้งค่าทั้งสองใน `backend/.env` ตามความจำเป็น

## 4. เปิดระบบ

เปิด PowerShell สองหน้าต่างจากรากโปรเจกต์ ใช้คำสั่ง `npm.cmd ci` เมื่อติดตั้งครั้งแรกหรือเมื่อไฟล์ lock เปลี่ยน

**Terminal 1 — Backend**

```powershell
Set-Location .\backend
npm.cmd ci
npm.cmd run dev
```

**Terminal 2 — Frontend**

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd run dev
```

เปิด [http://localhost:3000/api/health](http://localhost:3000/api/health) แล้วตรวจว่า `database` เป็น `connected` จากนั้นเปิด [หน้าเว็บ](http://localhost:5173) ตามพอร์ตที่ Vite แสดง เมื่อแก้ `.env` ให้รีสตาร์ตโปรแกรมที่อ่านไฟล์นั้น

<a id="sync"></a>

## 5. ตั้งค่าและสั่งซิงก์

### เปิด Automatic Sync ครั้งแรก

1. เข้า **Settings** ใส่รหัสผ่านผู้ดูแล แล้วกด **Unlock Review Access**
2. ใน **Automatic Sync** ใส่ **Initial request limit per branch** สำหรับดึงประวัติรีวิวต่อสาขา และ **Update request limit per branch** สำหรับอัปเดตต่อสาขาในแต่ละรอบ ตรวจยอดคำขอรวมที่หน้าจอแสดงให้เหมาะกับโควตา
3. ติ๊กยืนยันเพดานแล้วกด **Approve and Enable** ระบบเริ่มดึงประวัติของสาขาที่ยังซิงก์ครั้งแรกไม่เสร็จ ส่วนสาขาที่ดึงจบแล้วใช้รอบอัปเดตตามตาราง
4. ตรวจ **Status**, **Next sync** และผลล่าสุดของแต่ละสาขาใน **Manual Review Sync** หากต้องการแก้เพดาน ใช้ **Save Approved Limits** หรือกด **Pause Automatic Sync** เพื่อพักรอบอัตโนมัติ

ระบบตั้งรอบไว้ทุกวันเวลา **00:00 น. ตามเวลาประเทศไทย** และตรวจโควตาก่อนขอรีวิว ให้เปิด Backend และ MySQL ไว้เมื่อถึงเวลา หากพลาดรอบเที่ยงคืน ให้เปิดระบบรอรอบถัดไปหรือใช้ **Sync Now** หากต้องการอัปเดตทันที การเปลี่ยนสาขาใน Dashboard และ Reviews อ่านจากฐานโดยตรง [SerpApi Account API](https://serpapi.com/account-api)

### ซิงก์ด้วยตัวเอง

| ปุ่ม | ใช้กรณี |
| --- | --- |
| **Sync Now** | เลือกสาขาใน **Manual Review Sync** เพื่ออัปเดตทันทีโดยใช้เพดานที่อนุมัติ หาก Initial Sync ยังไม่เสร็จ ระบบพยายามทำต่อจากสถานะของสาขาภายในเพดานเริ่มต้น |
| **Fetch All Reviews** | ดึงประวัติของสาขาใหม่ เลือกขนาดหน้า 60 หรือ 30 แล้วกดปุ่มเพื่อขอหน้าแรกและดูประมาณการและโควตา จากนั้นตั้งเพดานรอบนั้นแล้วกด **Confirm and Fetch** ระบบใช้ผลหน้าแรกที่ขอไปแล้วต่อทันทีและรวมรีวิวเข้าฐานตามรหัสประจำรีวิว |

ผลล่าสุดใน Settings แสดงจำนวนคำขอ จำนวนหน้าที่อ่าน จำนวนรีวิวไม่ซ้ำที่ตรวจ และสถานะของรอบ โดยรอบ Initial Sync และรอบอัปเดตแสดงจำนวนรีวิวใหม่และจำนวนที่อัปเดตด้วย เมื่อมีปัญหาให้ดูข้อความและ **Search ID** หาก SerpApi ส่งมา สำหรับการดูประวัติในฐาน ให้เปิดตาราง `serpapi_sync_runs` ใน phpMyAdmin และเรียง `started_at` จากใหม่ไปเก่า เวลาที่ตารางนี้บันทึกใช้ UTC ส่วนเวลาบนหน้าเว็บใช้เวลาไทย

## 6. ใช้ Dashboard

1. เลือกสาขาใน **Google Location** ระบบอ่านรีวิวที่เก็บไว้ของสาขานั้นและแสดง **Stored Reviews** กับ **Last Sync Time**
2. ดู **Reported Branch Total** และ **Reported Branch Rating** ซึ่งเป็นยอดรวมและคะแนนเฉลี่ยที่ SerpApi รายงานแยกจากจำนวนที่บันทึก
3. อ่านกราฟทั้งสี่จากชุดที่บันทึกของสาขา **Rating Distribution** นับตามดาว **Monthly Review Trends** นับตามเดือน **Sentiment Analysis** จัดเป็นบวก กลาง หรือลบ และ **Category Analysis** จัดตามหัวข้อที่พบในข้อความ
4. ดู **Recent Reviews** จำนวน 5 รายการล่าสุด หรือกด **Browse Fetched Reviews** เพื่อเปิดหน้า Reviews พร้อมสาขาที่เลือก

ระบบวิเคราะห์ความรู้สึกด้วยกฎภาษาไทยและอังกฤษ และใช้คะแนนดาวเมื่อรีวิวไม่มีข้อความ รีวิวหนึ่งรายการอาจตรงกับหลายหมวดหมู่

## 7. ค้นหาและอ่านรีวิว

1. เปิด **Reviews** แล้วพิมพ์ชื่อลูกค้าหรือข้อความใน **Search Reviews**
2. ใช้ **Branch**, **Rating**, **Sentiment**, **From Date**, **To Date** และ **Sort by Date** ร่วมกันได้ ช่วงวันที่อิงวันตามเวลาไทยและรวมวันที่เลือกทั้งสองด้าน
3. ใช้ **Next** หรือ **Previous** เพื่อดูรายการหน้าละ 10 รีวิว และใช้ **Reset Filters** เพื่อกลับไปดูทั้งหมด
4. คลิกชื่อลูกค้าเพื่อเปิด **Review Details** อ่านข้อความเต็ม หมวดหมู่ และคำตอบร้านเมื่อมี **Reply Status** เป็น **Replied** เมื่อพบคำตอบของร้านในข้อมูลที่ซิงก์ และเป็น **Pending** เมื่อยังไม่พบคำตอบในข้อมูลนั้น

## 8. แก้ปัญหาเบื้องต้น

| อาการ | วิธีตรวจ |
| --- | --- |
| เปิดเว็บได้แต่ขึ้น **Unable to reach the API** | เช็ก Backend ใน Terminal ตรวจ `VITE_API_URL` และให้ `FRONTEND_URL` ตรงกับที่อยู่ Vite ที่ใช้อยู่ |
| Health แสดงฐานข้อมูล **disconnected** | เช็กว่า MySQL ใน XAMPP กำลังทำงาน และตรวจพอร์ต ชื่อฐาน ผู้ใช้ และรหัสผ่านใน `backend/.env` |
| Settings ขึ้น **Not configured** | ตรวจ `ENABLE_SERPAPI_PREVIEW`, API key, รหัสผ่านผู้ดูแล, `SESSION_SECRET` และ JSON ของสาขา แล้วรีสตาร์ต Backend |
| **Automatic sync is unavailable while MariaDB review storage is disabled** | ตรวจสิทธิ์การจัดเก็บ นำเข้า SQL แล้วเปิด `SERPAPI_ALLOW_BULK_ANALYSIS` และ `SERPAPI_ALLOW_STORAGE` ก่อนรีสตาร์ต Backend |
| **No reviews found** | ล้างตัวกรองในหน้า Reviews หรือตรวจผล Initial Sync ของสาขาใน Settings หากยังไม่มีรีวิวในฐาน |
| ได้ **Partial result** หรือหน้าถัดไปว่าง | ดูจำนวนรีวิวและเหตุผลที่หยุด หากรอบขนาด 60 รายการต่อหน้าค้าง ลองใช้ 30 ใน **Fetch All Reviews** แล้วตรวจประมาณการก่อนยืนยัน หากยังค้าง ให้เก็บ Search ID และรหัส HTTP เพื่ออ้างอิงกับ SerpApi |
| SerpApi แจ้ง **HTTP 429** หรือโควตาหมด | ตรวจโควตารายเดือนและรายชั่วโมงของบัญชี แล้วรอก่อนซิงก์ใหม่หรือปรับเพดานตามที่เหลือ |

## 9. ข้อจำกัดและการทดสอบ

- ยอดที่ SerpApi รายงานกับยอดรีวิวที่ดึงได้อาจต่างกันตามผลตอบกลับและโควตา ให้ดู **Stored Reviews** เพื่อทราบจำนวนที่ใช้คำนวณกราฟ [เอกสาร Google Maps Reviews API](https://serpapi.com/google-maps-reviews-api)
- รอบอัปเดตตรวจรีวิวในช่วงย้อนหลังที่ตั้งไว้ภายในเพดานคำขอ การแก้ไขรีวิวเก่าจะเห็นเมื่อ SerpApi ส่งรายการนั้นมาในหน้าที่ตรวจ
- หน้า Reviews เป็นหน้าสำหรับอ่านและวิเคราะห์รีวิว การตอบกลับทำในช่องทางจัดการ Google Maps ของร้าน
- ระบบจริงติดตั้งด้วยตาราง SerpApi ทั้ง 5 ตาราง ส่วน [schema.sql](../database/schema.sql), [seed.sql](../database/seed.sql), `USE_MOCK_DATA`, `SYNC_CRON` และ `SYNC_TIMEZONE` เป็นส่วนของต้นแบบเดิม ใช้ชุดทดสอบ Backend ตาม [README](../README.md#testing) เพื่อตรวจการทำงานด้วยผลตอบกลับจำลองโดยไม่ใช้เครดิต SerpApi

ดูภาพการไหลของข้อมูลใน [Data Flow Diagram](data-flow.md)
