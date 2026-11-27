# Restaurant Review Analytics – Al Saray

ระบบรวบรวมรีวิว Google Maps ของร้าน Al Saray ผ่าน SerpApi เก็บลง MariaDB แล้วแสดงข้อมูลของสาขาสาทร ศูนย์วิจัย และสีลมผ่าน Dashboard และหน้า Reviews

## เมนูหลัก

| เมนู | การใช้งาน |
| --- | --- |
| **Dashboard** | เลือกสาขา ดูจำนวนรีวิวที่บันทึกไว้ ยอดและคะแนนเฉลี่ยที่ SerpApi รายงาน กราฟวิเคราะห์ 4 แบบ รีวิวล่าสุด 5 รายการ และเวลาซิงก์ล่าสุด |
| **Reviews** | ค้นหาชื่อลูกค้าหรือข้อความ กรองตามสาขา ดาว ความรู้สึก และช่วงวันที่ เรียงตามวันที่ และเปิดดูรายละเอียดรวมถึงคำตอบร้าน |
| **Settings** | ผู้ดูแลกำหนดเพดานคำขอ เปิดหรือพัก Automatic Sync ดูผลล่าสุดรายสาขา และสั่ง Sync Now หรือ Fetch All Reviews |

Dashboard และ Reviews อ่านจาก MariaDB การเปลี่ยนสาขา ค้นหา หรือเปลี่ยนหน้าจึงไม่ใช้โควตา SerpApi

## เริ่มใช้งานบน Windows

ใช้ Node.js 22.12 ขึ้นไปในสาย 22.x และ XAMPP ที่มี MariaDB Frontend ใช้ Vue 3 Options API, Vite, Vue Router, Tailwind CSS, Chart.js และ `fetch()` ส่วน Backend ใช้ Express แบบ CommonJS, `mysql2/promise` และ `node-cron` [ข้อกำหนด Node.js ของ Vite](https://vite.dev/guide/#scaffolding-your-first-vite-project)

1. เปิด **MySQL** ใน XAMPP และเปิด **Apache** หากจะใช้ phpMyAdmin สร้างฐาน `restaurant_review_db` ด้วย `utf8mb4_unicode_ci` แล้วเลือกฐานนั้นและนำเข้า [database/serpapi-reviews.sql](database/serpapi-reviews.sql)
2. คัดลอก [backend/.env.example](backend/.env.example) เป็น `backend/.env` และ [frontend/.env.example](frontend/.env.example) เป็น `frontend/.env` สำหรับการติดตั้งครั้งแรก ตั้งค่า MariaDB, SerpApi key, รหัสผ่านผู้ดูแล และ `SESSION_SECRET` ตาม [คู่มือการตั้งค่า](docs/user-manual-th.md#configuration)
3. เปิด PowerShell สองหน้าต่างจากรากโปรเจกต์ แล้วรันคำสั่งต่อไปนี้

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

4. ตรวจว่า Backend ตอบที่ [localhost:3000/api/health](http://localhost:3000/api/health) และเปิดเว็บที่ [localhost:5173](http://localhost:5173)
5. เมื่อตรวจสิทธิ์การดึง แสดง วิเคราะห์ และจัดเก็บข้อมูลแล้ว ให้เปิดการจัดเก็บตามคู่มือ จากนั้นเข้า **Settings → Unlock Review Access → Automatic Sync** ใส่เพดานคำขอต่อสาขา แล้วกด **Approve and Enable** เพื่อเริ่มซิงก์สาขาที่ยังค้าง

Automatic Sync ทำงานทุกวันเวลา **00:00 น. ตามเวลาประเทศไทย** ขณะที่ Backend และ MariaDB ทำงานอยู่ ระบบตรวจโควตาก่อนดึงและใช้ `branch_id` คู่กับ `review_id` ในการอัปเดตรีวิวเดิม [รายละเอียดการซิงก์](docs/user-manual-th.md#sync)

## โครงสร้างโปรเจกต์

| พาธ | หน้าที่ |
| --- | --- |
| [frontend/](frontend/) | ส่วนติดต่อผู้ใช้ Dashboard, Reviews และ Settings |
| [backend/routes/serpApi.js](backend/routes/serpApi.js) | API อ่านข้อมูลและจัดการงานซิงก์ |
| [backend/services/](backend/services/) | เรียก SerpApi จัดเก็บ กรอง และวิเคราะห์รีวิว |
| [backend/jobs/serpApiSyncSchedule.js](backend/jobs/serpApiSyncSchedule.js) | กำหนดรอบ Automatic Sync |
| [database/serpapi-reviews.sql](database/serpapi-reviews.sql) | โครงสร้างตารางสำหรับติดตั้งระบบ SerpApi |

<a id="testing"></a>

## ทดสอบและ build

เปิด PowerShell จากรากโปรเจกต์และรันแต่ละชุดใน Terminal แยกกัน ชุดทดสอบ Backend ใช้ผลตอบกลับ SerpApi จำลอง

```powershell
Set-Location .\backend
node --test test/*.test.js
```

```powershell
Set-Location .\frontend
npm.cmd run build
```

## เอกสาร

- [Data Flow Diagram — Context, Level 0 และ Level 1](docs/data-flow.md)
- [คู่มือติดตั้งและใช้งานภาษาไทย](docs/user-manual-th.md)
