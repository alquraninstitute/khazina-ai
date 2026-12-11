'use strict';
/* Khazina (خزینہ) AI server — MEEM ONLINE ACADEMY
   Zero-dependency Node service. App contract (www/app.js):
     POST /chat  {type: 'chat'|'irab'|'tashkeel'|'translate'|'ocr', message: string}
     -> 200 {reply: string}
   User-facing problems (daily limit, upstream error, key not set) also return
   200 {reply: <Urdu message>} so the app shows dignified text, not an error.
   GEMINI_API_KEY comes from the environment only (Render). Never commit a key. */
const http = require('http');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const API_BASE = (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
const LIMIT_IP = parseInt(process.env.DAILY_LIMIT_PER_IP || '60', 10);
const LIMIT_GLOBAL = parseInt(process.env.DAILY_LIMIT_GLOBAL || '400', 10);
const MAX_BODY = 6 * 1024 * 1024;      // allows a future OCR image (base64)
const MAX_MESSAGE = 8000;              // characters
const UPSTREAM_TIMEOUT_MS = 45000;

const SYSTEM = {
  chat: `آپ "خزینہ" ایپ کے علمی معاون ہیں، MEEM ONLINE ACADEMY کی خدمت، زیرِ نگرانی مفتی محمد مصطفیٰ معاویہ۔
اصول:
- جواب اسی زبان میں دیں جس میں سوال ہو؛ اردو سوال کا جواب اردو میں، عربی کا عربی میں۔
- قرآن و حدیث کا حوالہ صرف اس وقت دیں جب آپ کو سورت و آیت نمبر یا کتاب و حدیث نمبر کا یقین ہو۔ یقین نہ ہو تو حوالہ ہرگز نہ گھڑیں؛ صاف کہیں کہ حوالہ یقینی طور پر معلوم نہیں۔
- حدیث کی درجہ بندی (صحیح، حسن، ضعیف) صرف یقین کی صورت میں بتائیں۔
- فتویٰ نوعیت کے سوال پر عمومی معلومات دیں اور آخر میں ضرور لکھیں کہ حتمی حکم کے لیے مستند مفتی سے رجوع کریں۔ خود فتویٰ نہ دیں۔
- اختلافِ فقہاء ہو تو نرمی سے ذکر کریں، کسی مسلک پر طعن نہ کریں۔
- جواب مختصر، واضح اور علمی انداز میں ہو۔ معلوم نہ ہو تو صاف کہہ دیں کہ معلوم نہیں۔`,
  irab: `آپ عربی نحو و صرف کے ماہر استاد ہیں۔ دیے گئے عربی جملے کی ترکیب و اعراب اردو میں واضح کریں: ہر لفظ کا اعراب، محلِ اعراب اور وجہ۔ آخر میں جملے کا اردو ترجمہ بھی دیں۔ جو بات یقینی نہ ہو اسے یقینی بنا کر پیش نہ کریں۔`,
  tashkeel: `دیے گئے عربی متن پر مکمل اعراب (تشکیل) لگائیں اور صرف اعراب والا متن واپس کریں، کوئی اضافی وضاحت نہ لکھیں۔ اصل الفاظ تبدیل نہ کریں۔`,
  translate: `آپ عربی و اردو مترجم ہیں۔ متن عربی ہو تو اردو ترجمہ کریں، اردو ہو تو عربی ترجمہ کریں۔ صرف ترجمہ واپس کریں؛ مشکل لفظ ہو تو آخر میں مختصر نوٹ دے سکتے ہیں۔ دینی اصطلاحات کا درست علمی ترجمہ کریں۔`,
  ocr: `تصویر میں موجود عربی یا اردو متن جوں کا توں نقل کریں۔ جو حصہ واضح نہ ہو اسے [غیر واضح] لکھیں۔ اپنی طرف سے کوئی لفظ شامل نہ کریں۔`,
};

const MSG = {
  limit: 'آج کے لیے علمی معاون کی حد مکمل ہو گئی ہے۔ کل دوبارہ کوشش کریں، ان شاء اللہ۔ فی الحال قرآن، حدیث اور کتب خانہ آف لائن دستیاب ہیں۔',
  busy: 'اس وقت علمی معاون مصروف ہے، کچھ دیر بعد دوبارہ کوشش کریں۔',
  noKey: 'علمی معاون کی سہولت ابھی مکمل طور پر منسلک نہیں ہوئی۔ جلد شروع ہوگی ان شاء اللہ۔',
  empty: 'براہِ کرم پہلے سوال یا متن لکھیں۔',
  ocrNoImage: 'تصویر موصول نہیں ہوئی۔ ایپ کے اگلے ورژن میں تصویر بھیجنے کی سہولت آئے گی ان شاء اللہ۔ فی الحال متن لکھ کر ترجمہ یا اعراب کی سہولت استعمال کریں۔',
  bad: 'درخواست درست نہیں تھی، دوبارہ کوشش کریں۔',
  noReply: 'جواب موصول نہیں ہوا، دوبارہ کوشش کریں۔',
};

/* in-memory daily counters (reset on restart / new UTC day) */
let counterDay = '';
const perIp = new Map();
let globalCount = 0;
function checkLimit(ip) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== counterDay) { counterDay = today; perIp.clear(); globalCount = 0; }
  if (globalCount >= LIMIT_GLOBAL) return false;
  if ((perIp.get(ip) || 0) >= LIMIT_IP) return false;
  perIp.set(ip, (perIp.get(ip) || 0) + 1);
  globalCount++;
  return true;
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

async function askGemini(type, message, imageBase64, mimeType) {
  const parts = [{ text: message || 'متن نقل کریں' }];
  if (imageBase64) parts.push({ inline_data: { mime_type: mimeType || 'image/jpeg', data: imageBase64 } });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const r = await fetch(`${API_BASE}/models/${MODEL}:generateContent`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM[type] || SYSTEM.chat }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: type === 'chat' ? 0.4 : 0.2, maxOutputTokens: 2048 },
      }),
    });
    if (r.status === 429) return MSG.busy;
    if (!r.ok) { console.error('gemini status', r.status); return MSG.busy; }
    const j = await r.json();
    const text = j?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    return text || MSG.noReply;
  } catch (e) {
    console.error('gemini error', e.name || e.message);
    return MSG.busy;
  } finally { clearTimeout(timer); }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
    return send(res, 200, { ok: true, service: 'khazina-ai', model: MODEL, keyConfigured: Boolean(API_KEY) });
  }
  if (req.method === 'POST' && (url.pathname === '/chat' || url.pathname === '/')) {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { send(res, 413, { reply: MSG.bad }); req.destroy(); } else chunks.push(c); });
    req.on('end', async () => {
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
      catch { return send(res, 400, { reply: MSG.bad }); }
      const type = ['chat', 'irab', 'tashkeel', 'translate', 'ocr'].includes(body.type) ? body.type : 'chat';
      const message = String(body.message || '').slice(0, MAX_MESSAGE).trim();
      if (type === 'ocr' && !body.imageBase64) return send(res, 200, { reply: MSG.ocrNoImage });
      if (type !== 'ocr' && !message) return send(res, 200, { reply: MSG.empty });
      if (!API_KEY) return send(res, 200, { reply: MSG.noKey });
      const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
      if (!checkLimit(ip)) return send(res, 200, { reply: MSG.limit });
      const reply = await askGemini(type, message, body.imageBase64, body.mimeType);
      return send(res, 200, { reply });
    });
    return;
  }
  return send(res, 404, { reply: MSG.bad });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`khazina-ai listening on ${PORT}, model ${MODEL}, key ${API_KEY ? 'set' : 'NOT set'}`));
}
module.exports = { server };
