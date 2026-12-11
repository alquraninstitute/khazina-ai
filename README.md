# Khazina AI Server — خزینہ علمی معاون سرور

Zero-dependency Node service connecting the Khazina app to Google Gemini (free tier).
App contract: `POST /chat {type, message}` → `{reply}`. Types: `chat`, `irab`, `tashkeel`, `translate`, `ocr`.
Health: `GET /`. The Gemini key lives only in the server environment (`GEMINI_API_KEY`), never in the app or code.

Verified 2026-12-11: Mufti Ji's free Gemini key works (models list HTTP 200, 70 models;
`gemini-3.5-flash-lite` generateContent HTTP 200). Local harness 12/12 PASS with mock upstream
(`bun test/harness.js` or `npm test`).

Env: `GEMINI_API_KEY` (required), `GEMINI_MODEL` (default `gemini-3.5-flash-lite`),
`DAILY_LIMIT_PER_IP` (60), `DAILY_LIMIT_GLOBAL` (400), `PORT` (set by Render).
Limits/errors return HTTP 200 with a dignified Urdu `reply` so the app never shows a raw error.
Free Render services sleep after ~15 minutes idle; the first reply after sleep can take about a minute.

Known app-side gap: Khazina v1.0.0 OCR screen does not actually send the chosen image
(it posts an empty message), so OCR replies that the image was not received. Fix in app v1.0.1:
send `{type:'ocr', message:'', imageBase64, mimeType}` — the server already accepts it.

---

## مفتی جی کے لیے: سرور لگانے کے آسان مراحل (فری)

چابی Muse کے پاس محفوظ خانے میں ہے، وہاں سے نکالی نہیں جا سکتی، اس لیے Render پر چابی آپ کو خود لگانی ہوگی۔ ایک ہی بار کا کام ہے:

1. **GitHub پر کوڈ رکھیں:** github.com پر اکاؤنٹ بنائیں (اگر نہیں ہے)، پھر نئی repository بنائیں، نام `khazina-ai` رکھیں۔ اس فولڈر کی فائلیں (`server.js`، `package.json`، `render.yaml`) وہاں Upload کر دیں۔
2. **Render اکاؤنٹ:** render.com پر جائیں، "Get Started" → GitHub سے سائن ان کریں۔ کارڈ نہیں مانگے گا۔
3. **سروس بنائیں:** Dashboard میں **New +** → **Web Service** → اپنی `khazina-ai` repository منتخب کریں۔
4. **ترتیبات:** Name: `khazina-ai`، Plan: **Free**، Start Command: `node server.js` (باقی خود آ جائے گا)۔
5. **چابی لگائیں:** نیچے **Environment Variables** میں **Add** کریں: نام `GEMINI_API_KEY` اور سامنے اپنی Gemini چابی پیسٹ کریں (جو آپ نے AI Studio سے بنائی تھی)۔
6. **Deploy:** **Create Web Service** دبائیں۔ چند منٹ میں اوپر لنک آ جائے گا، مثلاً `https://khazina-ai.onrender.com`
7. **ایپ میں پتہ ڈالیں:** خزینہ ایپ کھولیں، اوپر والے نام کو 2 سیکنڈ دبا کر ایڈمن پینل کھولیں، PIN ڈالیں، "سرور" والے حصے میں یہ پتہ لکھ کر محفوظ کریں:
   `https://khazina-ai.onrender.com/chat`
   (آخر میں `/chat` ضرور لکھیں۔)
8. اب علمی معاون اور عربی اوزار چل پڑیں گے ان شاء اللہ۔ پہلا جواب آنے میں ایک منٹ لگ سکتا ہے کیونکہ فری سرور سو جاتا ہے، یہ معمول کی بات ہے۔

کوئی مرحلہ اٹکے تو اسکرین شاٹ بھیج دیں، میں ساتھ ساتھ بتاتی جاؤں گی۔
