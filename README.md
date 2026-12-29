# TinyASR Web — تفريغ صوتي عربي داخل المتصفح

تطبيق ويب ثابت (Static) يشغّل نموذج [TinyASR](https://github.com/dkaraush/tinyasr) بـ WebAssembly
داخل المتصفح بالكامل: لا خادم خلفي، والصوت لا يغادر جهاز المستخدم.

## التشغيل

- **الموقع:** https://abdullahalamodi.github.io/tinyasr-web/
- الميكروفون: زر **● Record** ثم تحدث (العربية هي اللغة الافتراضية).
- ملف صوتي/فيديو: زر **Transcribe a file…** أو اسحب الملف وأفلته في الصفحة.
- عند أول استخدام تُحمَّل حزمة اللغة (~31MB، مثل `ar.tzf.gz`) من CDN الرسمي
  لـ TinyASR على GitHub Pages وتُخزَّن في كاش المتصفح.

## كيف يعمل

| الملف | الوظيفة |
|---|---|
| `index.html` | الواجهة + منطق الصفحة (تسجيل، رفع ملفات، عرض النص) |
| `tinyasr*.wasm` | محرك TinyASR (نسخ عادية / Relaxed SIMD / متعددة الأنوية) |
| `sw.js` | Service Worker يضيف ترويسات COOP/COEP التي لا يستطيع GitHub Pages إرسالها، لتفعيل الخيوط المتعددة (`SharedArrayBuffer`) |
| Worker داخل `index.html` | يشغّل النموذج بعيداً عن الخيط الرئيسي حتى لا تتجمد الواجهة |

الصوت يُلتقط بـ Web Audio API ويُحوَّل إلى 16kHz Mono Float32، ثم يُرسل إلى الـ Worker.

## التطوير المحلي

```bash
python3 -m http.server 8000   # أو: npx serve .
# ثم افتح http://localhost:8000
```

> ملاحظة: التعرف متعدد الأنوية يتطلب cross-origin isolation؛ محلياً يعمل بخيط واحد
> ما لم يُقدَّم مع الترويسات المناسبة. الميكروفون يتطلب Secure Context (HTTPS أو localhost).

## النشر

النشر تلقائي عبر GitHub Actions (`.github/workflows/pages.yml`) عند كل `push` إلى `main`.

## الاعتمادات

مبني على الكود الرسمي لنموذج [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr)
(Apache License 2.0 — انظر `LICENSE`). النماذج تُحمَّل وقت التشغيل من
https://dkaraush.github.io/tinyasr/models/ ولا تُخزَّن في هذا المستودع.
