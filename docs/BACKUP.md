# Zaxira nusxa (backup) va tiklash

## Nima saqlanadi

- **Baza** (o'quvchilar, to'lovlar, davomat, natijalar, darslar, testlar, esselar) — `pg_dump`
- **Media** (cheklar, esse rasmlari) — har kuni `tar.gz`
- **Videolar** — bitta ko'zgu nusxa `/home/ubuntu/onatili-backups/videos/`: har kuni faqat yangi fayllar qo'shiladi
  (14 ta to'liq nusxa diskni to'ldirib qo'ymasligi uchun). Server o'zi yo'qolishiga qarshi videolarning
  asl fayllarini kompyuterda ham saqlab qo'ying

## Qachon va qayerda

- Har kuni **03:20** (Toshkent), production serverda (Contabo `apps1`): baza, media va sozlamalar.
- Serverda: `/home/ubuntu/onatili-backups/` (14 kun). Server tashqarisida: **S3** (`s3://uzbek-talim-backups-…/onatili/`, 90 kun). S3 kaliti `~/.aws/onatili.env` (IAM `onatili-contabo-backup`, o'chirish huquqi yo'q).
- Xato bo'lsa egalarga Telegram'da ogohlantirish keladi. Jurnal: `~/onatili-backups/backup.log`.
- Tekshirish (ish-serverdan): `ssh prod "sudo prod-check backups"`: oxirgi baza va media fayllari hamda «zaxira OK» qatori. Migratsiyali PR'dan oldin shu yangi bo'lishi shart.

> `scripts/backup.sh` repo'dagi eski nusxa (Telegram orqali yuborish, 03:00). Amaldagi skript prod serverda va undan farq qiladi ([DEPLOY.md](DEPLOY.md), «Zaxira»).

## Shifrlash kaliti

`/home/ubuntu/.onatili/backup.key` (prod serverda). **Uning nusxasi server tashqarisida (parol menejeri, qog'oz) saqlanishi shart**:
server yo'qolsa, shifrlangan nusxani faqat shu kalit bilan ochish mumkin.

## Tiklash

```bash
scripts/restore.sh --test                          # oxirgi nusxani vaqtinchalik bazaga tiklab tekshirish (prod'ga tegmaydi)
KEY_FILE=kalit.txt scripts/restore.sh --decrypt onatili-XXXX.tar.enc   # Telegram'dagi faylni ochish -> ./restored
scripts/restore.sh --prod ./restored               # PROD'ni almashtirish (avval joriy holat ham saqlanadi, "HA" tasdig'i)
```

## Himoya choralari (ilovada)

- To'lov tarixi bor o'quvchini o'chirib bo'lmaydi (bloklash mumkin); o'quvchilar topshirgan testni o'chirib bo'lmaydi
- Barcha muhim o'zgarishlar `AuditLog` jadvalida (kim, qachon, nima)
- So'rovlar chegarasi: IP'dan daqiqasiga 600, kirish uchun 30
- Baza va Redis faqat server ichida (127.0.0.1); `.env` faqat egasiga o'qiladi (600)
