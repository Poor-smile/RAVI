# صفحهٔ دانلود راوی ۲.۴.۱۲

[صفحهٔ عمومی](https://ravi.poorsmile.ir/) · [انتشار در گیت‌هاب](https://github.com/Poor-smile/RAVI/releases/tag/v2.4.12) · [گزارش ساخت مک](https://github.com/Poor-smile/RAVI/actions/runs/50617914965)

این نسخه برای دانلود دستی منتشر شده است. کانال به‌روزرسانی خودکار تغییر نکرده است.
ویندوز بدون Authenticode و هر دو معماری مک بدون Developer ID و notarization هستند.
فایل‌های زیر از هر دو میزبان دریافت و با SHA-256 بررسی شدند.

- [Raavi-2.4.12-macOS-arm64-build-report.txt](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-arm64-build-report.txt) — 258 bytes — `4dcb6f645a1554c9b1bfb2c0de69bd014220ec5275a121bd14cfce0a60f73ab1`
- [Raavi-2.4.12-macOS-arm64-unsigned.dmg](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-arm64-unsigned.dmg) — 156856441 bytes — `15f1a84333abcd30f5338d85ea43c756889a75418c60193ac3e163550fd6b8c1`
- [Raavi-2.4.12-macOS-arm64-unsigned.zip](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-arm64-unsigned.zip) — 156038711 bytes — `d11f26df052ac0e010a91e60097c395ade6f9e622e4c3e151f16a77e4abe1a88`
- [Raavi-2.4.12-macOS-SHA256SUMS.txt](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-SHA256SUMS.txt) — 412 bytes — `cc1655473a7dbac0e08039b17964726443197aeec4bcda958fb34cb79c378a99`
- [Raavi-2.4.12-macOS-x64-build-report.txt](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-x64-build-report.txt) — 259 bytes — `53eb39822b9c8eed43ca714a6075e26917fe69428ee4f9bd7d035a3dd9924fa7`
- [Raavi-2.4.12-macOS-x64-unsigned.dmg](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-x64-unsigned.dmg) — 161769828 bytes — `c73b95cffd8046179fe62d66088b3e49aa006f9dbc39ed4ee2937e1fc73668d4`
- [Raavi-2.4.12-macOS-x64-unsigned.zip](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-2.4.12-macOS-x64-unsigned.zip) — 161013134 bytes — `643a439403318baac25acf783ab3b4ac65f977c141c58a9af4b02106399ce07d`
- [Raavi-Setup-2.4.12-x64.exe](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-Setup-2.4.12-x64.exe) — 122419293 bytes — `3dc942bc57c5313e796167a22125741f18933cb016dc2fdee25f8989fc664933`
- [Raavi-Setup-2.4.12-x64.exe.sha256](https://dl.gptt.ir/raavi/stable/2.4.12/Raavi-Setup-2.4.12-x64.exe.sha256) — 94 bytes — `b1343f25949242fff9bdeb49f6124888eb15f0d57032e93a8b1ed19de9cfedcb`

## بارگذاری روی هاست

از `npm run build:landing` برای ساخت بسته استفاده کنید. فایل‌های صفحه و پوشهٔ
`assets` باید مستقیم زیر `/home3/hpoorsma/ravi.poorsmile.ir/` قرار بگیرند.
پوشه‌های `updates`، `privacy` و نسخه‌های قدیمی را حذف نکنید.

انتشار صفحه فقط پس از تکمیل و بررسی هر دو معماری مک مجاز است. `stable.json`
طبق راهنمای انتشار همیشه آخرین فایل فعال‌سازی است.

## ویرایش محتوا

ساختار صفحه در `index.html`، ظاهر در `style.css` و رفتار در `app.js` است.
متن نمونه در `landing.md` نگهداری و هنگام بسته‌بندی داخل HTML نیز قرار می‌گیرد.
تصاویر برنامه در `assets/screens` و فونت‌ها در `assets/fonts` قرار دارند.
فایل `CHANGELOG.md` باید کنار صفحه باقی بماند.
