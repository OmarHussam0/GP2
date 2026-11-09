# GP2 — نظام إدارة عيادة الأسنان

نظام لإدارة عيادة أسنان (فرعان: عمّان، إربد). واجهة عربية RTL + إنجليزي.
التقنيات: React + Vite (الواجهة)، Node.js + Express (الباك اند)، Microsoft SQL Server (قاعدة البيانات).

> هذا المشروع يُشغَّل **محلياً** على جهاز كل عضو. لا يوجد رابط مستضاف.

---

## المتطلبات (ثبّتها أولاً)

- **Node.js** الإصدار 18 أو أحدث — <https://nodejs.org>
- **Microsoft SQL Server** (نسخة Developer أو Express مجانية)
- **SQL Server Management Studio (SSMS)** لإدارة قاعدة البيانات
- **Git** — <https://git-scm.com>

---

## 1) تحميل المشروع

```bash
git clone https://github.com/OmarHussam0/GP2.git
cd GP2
```

---

## 2) إعداد قاعدة البيانات

افتح **SSMS** واتصل بخادم SQL Server عندك (مثلاً `localhost` أو `localhost,1433`).

**أ. أنشئ القاعدة ومستخدم التطبيق** (نافذة استعلام جديدة):

```sql
CREATE DATABASE DentalClinicDB_dev;
GO

-- مستخدم التطبيق (نفس الاسم المستخدم في الكود)
CREATE LOGIN gp2_app WITH PASSWORD = 'ضع_كلمة_مرور_قوية';
GO
USE DentalClinicDB_dev;
CREATE USER gp2_app FOR LOGIN gp2_app;
ALTER ROLE db_datareader ADD MEMBER gp2_app;
ALTER ROLE db_datawriter ADD MEMBER gp2_app;
GO
```

**ب. شغّل ملفات الـ SQL بالترتيب** من مجلد `sql/`، من `0002` حتى `0018` (كل الملفات الموجودة في المجلد بالترتيب الرقمي):

```
0002_branches_and_numbers.sql
0003_users_roles_employees.sql
0004_patients_and_blacklist.sql
0005_sales_and_whatsapp.sql
0006_doctors_appointments_visits.sql
0007_patients_extended_fields.sql
0008_test_login_user.sql
0009_appointments_notes.sql
0010_visits_soft_delete.sql
0011_sales_leads_expand.sql
0012_procedures_catalog.sql
0013_procedures_reconcile.sql
0014_consultations.sql
0015_consultation_health_and_other.sql
0016_sales_cases.sql
0017_case_code.sql
0018_legal.sql
```

لكل ملف: افتحه في SSMS، تأكد أن النافذة متصلة بقاعدة `DentalClinicDB_dev`، ثم حدّد الكل (Ctrl+A) وشغّل (F5).
> ملاحظة: ملفات تعديل الهيكل (ALTER) تحتاج صلاحية مدير، فشغّلها باتصال **Windows Authentication** أو مستخدم `sa`، وليس `gp2_app`.

---

## 3) تشغيل الباك اند (Backend)

```bash
cd backend
npm install
```

انسخ ملف الإعداد واملأ القيم:

```bash
copy .env.example .env     # على ويندوز
# أو:  cp .env.example .env
```

افتح `backend/.env` واضبط القيم حسب خادمك:

```
DB_SERVER=localhost
DB_PORT=1433              # منفذ SQL Server عندك (الافتراضي 1433)
DB_NAME=DentalClinicDB_dev
DB_USER=gp2_app
DB_PASSWORD=كلمة_المرور_التي_أنشأتها_للـ gp2_app
PORT=4000
```

ثم شغّله:

```bash
npm run dev    # أثناء التطوير: يعيد تشغيل الباك إند تلقائيًا عند تعديل الملفات (nodemon)
# أو: npm start  (تشغيل عادي بدون إعادة تحميل)
```

يعمل على: <http://localhost:4000>

---

## 4) تشغيل الواجهة (Frontend)

في نافذة طرفية **جديدة**:

```bash
cd frontend
npm install
npm run dev
```

تفتح على: <http://localhost:5173>

---

## 5) تسجيل الدخول

- **اسم المستخدم:** `admin`
- **كلمة المرور:** `Admin123!`

(مستخدم تجريبي يُنشأ تلقائياً من ملف `0008`.)

---

## ملاحظات مهمة

- ملف `backend/.env` **لا يُرفع** على GitHub (محمي بـ `.gitignore`). كل عضو ينشئ نسخته الخاصة من `.env.example`.
- كلمات المرور حالياً مخزّنة **كنص عادي** لأغراض التطوير فقط. يجب تحويلها إلى تشفير (bcrypt) قبل أي استخدام حقيقي.
- قاعدة البيانات لا تُرفع — كل عضو يبنيها محلياً بتشغيل ملفات `sql`.
- أرقام الهاتف في النظام بصيغة `9627` + 8 أرقام.

---

## رفع تعديلاتك إلى GitHub

```bash
git add .
git commit -m "وصف التعديل"
git push
```
