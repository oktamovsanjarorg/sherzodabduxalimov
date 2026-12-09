# edge-caddy

Loyiha domenlarining HTTPS kirish nuqtasi (`/home/ubuntu/edge`). Barcha domenlar shu `Caddyfile` da.
80/443 portlari server bo'yicha umumiy edge'da (repo `apps1-edge`): yangi domen uning `nginx.conf` iga ham yoziladi.
O'zgartirgandan keyin serverda: `docker exec edge-caddy caddy reload --config /etc/caddy/Caddyfile`
