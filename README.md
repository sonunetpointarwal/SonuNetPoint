# Sonu Net Point — Portal + Self-Service Print (`cyber-cafe-print`)

Ek unified website jo ek hi Express + SQLite server se 3 hisse chalati hai:
1. **Public Info Portal (`/`)** — Latest Jobs, Admit Card, Result, Answer Key, Syllabus, Admission, Sarkari Yojana, Scholarship aur search. Sabhi content areas admin dashboard se add hote hain (starting empty-state UI ke saath).
2. **Self-Service Print Service (`/print`)** — Customer QR scan karke Aadhaar / PAN / Driving Licence / Voter ID / Photo / PDF upload karta hai, **OpenCV.js** edges auto-crop karke seedha karta hai, customer A4 preview check karke **UPI** se pay karta hai, aur cafe ke Windows PC par **SumatraPDF** silent auto-print chalta hai. Print hone ke baad PDF aur photos server aur PC se **turant delete** ho jati hain.
3. **Hidden Admin Dashboard (`ADMIN_PATH` from `.env`, e.g. `/sn-panel-x7k2`)** — Mobile-friendly CMS (Posts, Rich Editor, Image Upload, Categories, Ad Slots Manager, Site Settings) + Print Rates, Daily Earnings, Alerts aur Failed Print Retry/Refund. Guessed `/admin` URL normal `404` return karta hai aur search engines ke liye `noindex` + `robots.txt` Disallow hai.

---

## Folder Structure

```text
Sonu net point Arwal/
├── server/
│   ├── src/
│   │   ├── views/          # SSR Public pages + /print wrapper shell + Tasker layout
│   │   ├── routes/         # public.js, orders.js, agent.js, webhook.js, admin.js, adminCms.js
│   │   ├── services/       # adSlots, sanitizer, pricing, pdfService, paymentGateway, cleanup, fileStore
│   │   └── scripts/        # seed-admin.js (.env se first admin user seed karta hai)
│   └── test/               # Order state, webhook HMAC/idempotency, hidden admin & CMS tests
├── web/
│   ├── assets/             # Portal Tasker CSS/JS + yahan apna logo.png rakhein (/web/assets/logo.png)
│   ├── vendor/             # Local OpenCV.js + pdf-lib.min.js
│   └── app.js, cropper.js, pdfBuilder.js, styles.css  # /print frontend
├── admin/                  # Hidden Admin Dashboard HTML/CSS/JS
├── print-agent/            # Cafe Windows PC auto-print service + start.bat
├── scripts/                # Counter QR generator (/print URL ke liye) + A5 poster HTML
├── .env.example
├── Dockerfile
└── README.md
```

---

## 1. Windows Par Local Setup (Step-by-Step Hinglish)

### Step 1: Prerequisites Install Karein
- **Node.js v20+** (Recommended: Node.js 24 LTS) — Terminal mein `node -v` se check karein.
- **SumatraPDF** (Cafe PC par printing ke liye): [sumatrapdfreader.org](https://www.sumatrapdfreader.org/download-free-pdf-viewer) se 64-bit installer install karein (`C:\Program Files\SumatraPDF\SumatraPDF.exe`).

### Step 2: Dependencies Install Karein
Project root folder (`c:\Sonu net point Arwal`) mein PowerShell kholein:
```powershell
npm --prefix server install
```
*(Print-agent mein zero extra packages hain — seedhe Node.js par chalta hai.)*

### Step 3: Apna Logo Add Karein (Optional)
Apna navy + orange logo file yahan save karein:
- `web/assets/logo.png` *(jab tak file nahi hogi, site neat `SN` badge dikhayegi)*

### Step 4: `.env` Configure Karein
```powershell
copy .env.example .env
```
`.env` file open karke ye values zaroor set karein:
- `ADMIN_PATH=/sn-panel-x7k2` — Ise apni pasand ke secret path par rakh sakte hain (jaise `/my-secret-cafe-84`). **Public site par kahin iska link nahi hoga — bookmark kar lein.**
- `ADMIN_USERNAME=admin`
- `ADMIN_PASSWORD=` — Strong password set karein.
- `ADMIN_SESSION_SECRET=` & `AGENT_SECRET=` — 32+ chars random string generate karein:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- Local testing ke liye `PAYMENT_MODE=mock` rehne dein.

### Step 5: First Admin User Seed Karein (`.env` se bcrypt hash)
Admin login database mein `.env` se hash banakar save karne ke liye ek baar chalayein:
```powershell
npm run seed-admin
```
*(Kabhi password change karna ho to `.env` update karke dobara `npm run seed-admin` chala dein.)*

### Step 6: Website + Print Tool Start Karein (Single Command)
```powershell
npm run dev
```
*(Ya production mode ke liye `npm start`.)*

Ab browser mein kholein:
- **Public Portal:** `http://localhost:3000/`
- **Self-Service Print Tool:** `http://localhost:3000/print`
- **Hidden Admin Panel:** `http://localhost:3000/sn-panel-x7k2` *(jo `.env` ke `ADMIN_PATH` mein rakha ho)*
- `/admin` ya `/api/admin` kholne par public `404` milega.

---

## 2. Windows Print Agent Setup (Cafe PC Auto-Print)

### Step 1: Agent `.env` Set Karein
```powershell
copy print-agent\.env.example print-agent\.env
```
`print-agent\.env` edit karein:
- `SERVER_URL=http://localhost:3000` (live server ke liye `https://aapkadomain.com`)
- `AGENT_SECRET=` (bilkul wahi secret jo server `.env` mein hai)
- `PRINTER_NAME=default` (ya exact Windows printer naam jaise `HP LaserJet Pro M102w`)
- `SUMATRA_PATH=C:\Program Files\SumatraPDF\SumatraPDF.exe`

### Step 2: Run & Test Karein
```powershell
cd print-agent
start.bat
```
*(Bina printer testing ke liye `print-agent\.env` mein `MOCK_PRINT=true` set kar sakte hain.)*

### Step 3: Windows Boot Par Auto-Start
1. `Win + R` dabayein -> `shell:startup` likh kar Enter karein.
2. `print-agent\start.bat` par right-click -> **Create shortcut** karein aur Startup folder mein daal dein.

---

## 3. Counter QR Code aur A5 Poster (`/print` ke liye)

Counter QR automatic aapke `/print` page par le jata hai:
```powershell
npm run generate-qr
```
Ya custom live URL ke saath:
```powershell
npm run generate-qr -- https://sonunetpoint.com/print
```
Isse `scripts/qr-code.png`, `scripts/qr-code.svg`, aur `scripts/poster-a5.html` banengi (browser se A5 print kar sakte hain).

---

## 4. Real UPI Payment Setup (YouPI-PG)

**[YouPI-PG](https://github.com/youpi-pg/YouPI-PG)** ke saath server `.env` mein:
- `PAYMENT_MODE=youpi`
- `YOUPI_API_URL`, `YOUPI_MERCHANT_ID`, `YOUPI_MERCHANT_KEY`, `YOUPI_WEBHOOK_SECRET` set karein.
- YouPI-PG merchant dashboard mein Webhook URL `https://aapkadomain.com/api/webhook/payment` aur `YOUPI_ALLOWED_RETURN_ORIGINS` mein `https://aapkadomain.com` daalein.
- Strict reconciliation ke liye `YOUPI_ACCEPT_OBSERVED_SUCCESS=false` default hai; SMS/Gmail alert par turant print chahiye to risk samajh kar `true` kar sakte hain.

---

## 5. Production Deploy Notes

- Production (`NODE_ENV=production`) par hamesha **HTTPS** + strong secrets (`AGENT_SECRET`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, custom `ADMIN_PATH`) zaroori hain.
- Persistent storage volumes mount karein:
  - `/app/server/data` (SQLite DB)
  - `/app/server/tmp_uploads` (private temporary print PDFs)
  - `/app/server/public_uploads` (public uploaded post images)

---

## 6. Automated Tests Run Karna

```powershell
npm test
```
