# Deploy

Avval o'zgarishni staging'da sinang: [STAGING.md](STAGING.md).

Production serveri (2026-12-09 dan): Contabo Cloud VPS 6 `apps1` (x86_64, 6 vCPU, 12 GB, bir nechta loyihaga umumiy), `77.216.231.250`. Kirish: `ssh apps1`, keyin `sudo -iu ubuntu`. Papkalar AWS'dagi bilan bir xil. Vaqt zonasi `Asia/Tashkent`.

## Qanday ishlaydi

1. `main` ga push bo'ladi. GitHub Actions tekshiradi (build, typecheck, testlar) va docker image'larni GHCR'ga chiqaradi (`ghcr.io/oktamovsanjarorg/onatili-app|web:<sha>`), serverga ulanmaydi.
2. Serverdagi cron har 2 daqiqada `~/.onatili/auto-deploy.sh` ni ishga tushiradi. U `origin/main` ni tekshiradi. Yangi commit bo'lsa, GitHub API orqali CI natijasini so'raydi: "Build, typecheck, test" va "Docker images" ikkalasi yashil bo'lsagina `scripts/deploy.sh` ni chaqiradi. CI hali ishlayotgan bo'lsa, kutadi. CI qizil bo'lsa, commit o'tkazib yuboriladi (`.deploy/auto.log` da yoziladi).
3. `scripts/deploy.sh` ish tartibi (`/home/ubuntu/onatili-prod`):
   - `git checkout <sha>`;
   - CI qurgan image'larni GHCR'dan oladi (3 marta urinadi), keyin `up -d --no-build`. Olinmasa serverda quradi; bu ham yiqilsa deploy to'xtaydi va eski versiya ishlab turaveradi. GHCR paketlari **public** bo'lishi kerak (serverda registry kaliti yo'q);
   - health check (nginx → api);
   - muvaffaqiyatsiz bo'lsa, **avvalgi commit'ga qaytaradi**.
   - Jurnallar: `.deploy/auto.log` va `.deploy/deploy.log`.

Bitta commit ikkinchi marta urinilmaydi, hatto muvaffaqiyatsiz bo'lsa ham. Keyingi commit kutiladi.

Production faqat `/home/ubuntu/onatili-prod` dan ishga tushiriladi. Dev papkasidan `docker compose up` qilmang.

## Git'da yo'q server fayllari

- `docker-compose.override.yml`: worker CPU limiti, tashqi media volume, log limitlari.
- `~/edge/`: `edge-caddy` (HTTPS, reverse proxy; portlar umumiy `apps1-edge` da). Nusxasi repo'da: `infra/edge/`. Serverda o'zgartirsangiz, repo'dagini ham yangilang.
- `~/ustoz-site/`: landing (`sherzodabduxalimov.uz`). Fayllari repo'da: `sites/landing/`.
- `~/.onatili/auto-deploy.sh`: `scripts/auto-deploy.sh` nusxasi. Skript o'zgarsa, qo'lda yangilang.
- `~/onatili-backups/backup.sh`: amaldagi zaxira skripti (`scripts/backup.sh` dan farq qiladi).

## Telegram skripti nusxasi

`telegram-web-app.js` o'z serverimizdan beriladi, shunda `telegram.org` javob bermasa ham ilova va admin panel ochiladi. Fayl: `apps/miniapp/public/assets/telegram-web-app-<xesh>.js` (admin'da unga symlink). Telegram yangi imkoniyat chiqarsa va u kerak bo'lsa: `https://telegram.org/js/telegram-web-app.js` ni yangi xeshli nom bilan saqlang (`/assets/` 1 yil keshlanadi, shuning uchun nom o'zgarishi shart), ikkala `index.html` va symlink'ni yangilang.

## Zaxira

Har kuni 03:20 (Toshkent): baza va media `~/onatili-backups` ga (14 kun) va S3 ga (90 kun) yoziladi. S3 kaliti: `~/.aws/onatili.env` (IAM user `onatili-contabo-backup`, o'chirish huquqi yo'q). Xato bo'lsa, egalarga Telegram orqali ogohlantirish keladi. Jurnal: `~/onatili-backups/backup.log`.

## Qo'lda deploy

```bash
/home/ubuntu/onatili-prod/scripts/deploy.sh          # origin/main
/home/ubuntu/onatili-prod/scripts/deploy.sh <sha>    # aniq commit (orqaga qaytarish uchun ham)
```
