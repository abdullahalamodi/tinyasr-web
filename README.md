# مختبر الصوت — نماذج مفتوحة المصدر داخل المتصفح

مختبر ويب ثابت للنماذج الصوتية مفتوحة المصدر، للتفريغ الصوتي وتحويل النص إلى صوت عبر WebAssembly داخل المتصفح. لا خادم خلفي، ولا يُرفع الصوت أو النص. TinyASR هو أحد النماذج الأربعة المتاحة؛ بقي رابط المشروع ومساراته القديمة كما هي.

## التشغيل

- **الموقع:** https://abdullahalamodi.github.io/tinyasr-web/
- **الكود المصدري للواجهة:** https://github.com/abdullahalamodi/tinyasr-web (متاح أيضًا عبر أيقونة GitHub في الموقع).
- الميكروفون: زر **● تسجيل** ثم تحدث (العربية هي اللغة الافتراضية).
- ملف صوتي/فيديو: زر **📁 تفريغ ملف…** أو اسحب الملف وأفلته في الصفحة.
- نموذج العربية وحزمته المساعدة موجودة داخل المستودع في `models/` (~36MB مضغوط):
  `ar.tzf.gz` وSilero VAD وtinylid وtinypar. لا يوجد تنزيل منفصل للنموذج من CDN
  عند استخدام العربية. النماذج الاختيارية للغات الأخرى فقط تُحمّل من المصدر الرسمي
  إذا اختارها المستخدم.

> **تنبيه:** تُعرض أحجام ملفات التشغيل قبل التحميل، ويبدأ تنزيل النموذج عند الضغط على زر التحميل فقط. بعد اكتماله تُخزّن الملفات في Cache Storage وتُقرأ منه في الزيارات التالية؛ إذا حذف المستخدم بيانات الموقع يلزم تنزيلها مرة أخرى.
> لا يمكن تشغيل نموذج 30MB في المتصفح من دون نقل بايتاته مرة واحدة على الأقل.

## الإعدادات (⚙️)

لوحة إعدادات منزلقة تُحفظ في `localStorage` وتشمل إعدادات حقيقية للمحرك:

| الإعداد | التأثير |
|---|---|
| عرض الحزمة Beam (1/2/4، الافتراضي 4) | دقة المراجعة النهائية مقابل السرعة؛ يُطبَّق من التسجيل التالي |
| كسب الميكروفون Gain | مضاعف لعينات الصوت قبل إرسالها للمحرك (0.3×–2.5×) |
| صوت خام | إلغاء معالجة AEC/NS/AGC في المتصفح (النموذج مدرَّب على صوت خام) |
| عدد الأنوية Threads | حد أقصى 1/2/4 (يحتاج إعادة تحميل) |
| ثقة كشف اللغة tinylid | منخفضة/متوسطة/عالية — تزيح عتبات الكشف |
| تقسيم الفقرات | تفعيل/إلغاء نموذج tinypar |
| التحميل المسبق للعربية | تهيئة النموذج العربي بعد الموافقة على تنزيل ملفات التشغيل |
| المظهر وحجم الخط والطوابع الزمنية | واجهة فقط |

> لا توجد إعدادات مثل "Temperature" أو "حساسية VAD" — نموذج ASR ليس نموذج LLM،
> وعتبات الـ VAD مدمجة داخل ملف النموذج `.tzf` نفسه ولا يعرّضها الـ API.

أزرار إجراءات: نسخ النص الحقيقي (دون النص الإرشادي أو الطوابع الزمنية)، تنزيل ‎.txt‎، حفظ التسجيل ‎.wav‎، مسح. واجهة عربية متجاوبة، عداد كلمات ووقت تسجيل، وحفظ اختيار النموذج واللهجة. العربية الفصحى هي الاختيار الأول، مع 11 لهجة أخرى تشمل اليمنية والخليجية. يعمل التطبيق بعد التحميل الأول بلا اتصال طالما احتفظ المتصفح بالكاش.

عند تحديث ملفات النموذج أو WASM، غيّر اسم `ASSET_CACHE` في `index.html` حتى لا تستخدم النسخ السابقة. تُخزّن ملفات النموذج العربي مباشرة من المستودع؛ النماذج الأخرى تُجلب عند الطلب من المصدر الرسمي.

## كيف يعمل

| الملف | الوظيفة |
|---|---|
| `index.html` | الواجهة + منطق الصفحة (تسجيل، رفع ملفات، عرض النص) |
| `tinyasr*.wasm` | محرك TinyASR (نسخ عادية / Relaxed SIMD / متعددة الأنوية) |
| `sw.js` | Service Worker يضيف ترويسات COOP/COEP التي لا يستطيع GitHub Pages إرسالها، لتفعيل الخيوط المتعددة (`SharedArrayBuffer`) |
| `models/` | النموذج العربي وملفات الدعم مضمنة مع الموقع |
| `fonts/` | IBM Plex Sans Arabic مرخّص SIL OFL 1.1 |
| `tests/` | اختبارات تخزين النموذج، التشغيل دون اتصال والإعدادات الأساسية |
| Worker داخل `index.html` | يشغّل النموذج بعيداً عن الخيط الرئيسي حتى لا تتجمد الواجهة |

الصوت يُلتقط بـ Web Audio API ويُحوَّل إلى 16kHz Mono Float32، ثم يُرسل إلى الـ Worker.

## التطوير المحلي

```bash
python3 -m http.server 8000   # أو: npx serve .
# ثم افتح http://localhost:8000
```

> ملاحظة: التعرف متعدد الأنوية يتطلب cross-origin isolation؛ محلياً يعمل بخيط واحد
> ما لم يُقدَّم مع الترويسات المناسبة. الميكروفون يتطلب Secure Context (HTTPS أو localhost).

## الفحص

```bash
node --test tests/*.test.cjs
```

## النشر

النشر تلقائي عبر GitHub Actions (`.github/workflows/pages.yml`) عند كل `push` إلى `main`.

## الاعتمادات

مبني على الكود الرسمي لنموذج [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr)
(Apache License 2.0 — انظر `LICENSE`). النموذج العربي وملفات الدعم موجودة في هذا
المستودع؛ النماذج الاختيارية الأخرى يمكن جلبها وقت التشغيل من
https://dkaraush.github.io/tinyasr/models/.

### Arabic text-to-speech (Tiny Voca)

The site also includes a separate [text-to-speech workspace](https://abdullahalamodi.github.io/tinyasr-web/tts/) with eight synthetic MSA voices, public model-size variants, speed, pitch shift, intonation, automatic diacritization, and WAV export. The default is Tiny Voca Arabic v2.1, assistant male, speed 1, neutral pitch, normal intonation, and the second published model-card sample. Text never leaves the browser. The five model-card examples use exact precomputed phoneme packets, so the default voice model plus WASM runtime downloads approximately 33 MB; new text loads the Python frontend and compact CATT-ED INT8 models (approximately 74 MB total). Full-precision CATT remains selectable (~139 MB total). The ASR page does not load these assets. The size of required and uncached files is displayed before any heavy download; the visitor explicitly selects Download files. Assets are cached by the service worker. See [TTS sources and attribution](tts/NOTICE.md).

## Local model lab navigation
The shared RTL sidebar is generated from a single registry in `model-nav.js`.
- TinyASR (root): Arabic speech to text and its existing controls.
- Whisper.cpp (`/whisper/`): multilingual speech to text (Arabic by default), two independently selectable Q5 models, language, task, thread count, timestamps, microphone, file input, copy and TXT export. Tiny download: 33,961,592 bytes (~34.0 MB) including runtime. Base download: 61,516,544 bytes (~61.5 MB) including runtime; only the selected model is transferred. See `whisper/NOTICE.md`.
- Tiny Voca (`/tts/`): Arabic text to speech with its own settings and download gate.
Each engine loads only on its own page, reusable local models are cached and the settings remain independent. To add another model, add its page and registry entry (and lightweight offline shell routes where applicable).

- Tiny Voca Mix ([/mixed/](https://abdullahalamodi.github.io/tinyasr-web/mixed/)): نموذج Arabic Code-Switching لصوت عربي ممزوج بالإنجليزية بصوتين، صوت رجل وامرأة. النسخة المضغوطة من مشروع وَصْل بحزمة تشغيل تقارب 13.6 MB (النموذج نفسه 6.58 MB مضغوطًا)، وتشكيل محلي عبر Tashkeel Kitab. تنزيل صريح، فحص SHA-256، معالجة داخل المتصفح، WAV 24 kHz، والتحكم بالسرعة والنبرة والتشكيل. [المصادر والتراخيص](mixed/NOTICE.md).

مشروع [وَصْل](https://khaled-alshamaa.github.io/ar-php/ocr/) يستخدم أيضًا TinyASR نفسه الموجود بالفعل هنا؛ أبقينا نسخة المختبر الأحدث متعددة اللهجات وإعداداتها ولم نكرر النموذج.
