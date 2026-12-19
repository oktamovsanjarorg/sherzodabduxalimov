# Staging

Staging ish-serverda (AWS, `~/staging`) Docker'da ishlaydi va `stg` buyrug'i bilan boshqariladi. Production Contabo `apps1` da, staging unga tegmaydi.
Har bir o'zgarish avval staging'da sinaladi, keyin `main` ga tushadi; `main` ga tushgan narsa 2 daqiqada production'ga chiqadi ([DEPLOY.md](DEPLOY.md)).

```
branch → stg update onatili <branch> → staging'da sinash → PR → main → production
```

**Qoida:** production serverda kod tahrirlanmaydi. Prod'ga faqat `main` orqali chiqiladi.

## Manzil

`https://staging.sherzodabduxalimov.uz`

```
Internet → edge nginx (80/443, SNI) → stg-caddy (TLS) → onatili-staging-web → api, worker, postgres, redis
```

Docker loyiha nomi `onatili-staging`, kod `~/projects/sherzodabduxalimov`, sirlar `~/staging/secrets/onatili.env` (git'da yo'q).

## Buyruqlar (ish-serverda)

```bash
stg ps onatili                       # konteynerlar holati
stg update onatili <branch>          # branch'ni build qilib staging'ga chiqaradi (PR yopilguncha yoki 12 soat, keyin main'ga qaytadi)
stg up onatili | stg down onatili    # ko'tarish / to'xtatish (ma'lumot qoladi)
stg logs onatili api worker          # jurnallar
stg check                            # DNS, HTTPS, health, disk, RAM
stg set-token onatili <BOT_TOKEN>    # test bot tokenini yozadi va botni yoqadi
```

`stg update` har loyiha uchun qulf bilan: bir vaqtda bittadan. Test bot tokeni soxta bo'lsa bot ko'tarilmaydi (API va web ishlayveradi).

## Qoidalar

- Faqat **test bot** (BotFather'da alohida). Prod tokeni staging'ga yozilmaydi; bitta bot ikki joyda ishlay olmaydi.
- Haqiqiy o'quvchi ma'lumoti staging'ga tushmaydi. Baza bo'sh, faqat demo kontent (`prisma/seed.ts`).
- Server 16 GB, ishchilar bilan bo'lishiladi. Testdan keyin `ci-*` konteynerlarini to'xtating.
- Alohida `JWT_SECRET` va `QUEUE_PREFIX=onatili-staging`, worker CPU cheklangan.
- Hamma loyiha uchun umumiy yo'riqnoma: `~/staging/README.md` (ish-serverda).

## Tekshirish

```bash
curl -s https://staging.sherzodabduxalimov.uz/api/health    # {"status":"ok"}
stg ps onatili                                              # hammasi Up (healthy)
```
