#!/usr/bin/env bash
# Production deploy: berilgan commit'ni (yoki origin/main) build qiladi va ishga tushiradi.
# Health check o'tmasa, avvalgi versiyaga qaytaradi.
#
#   scripts/deploy.sh [SHA]
#
# Serverda /home/ubuntu/onatili-prod papkasida ishlaydi (dev papkasidan alohida).
set -Eeuo pipefail

# git checkout skript faylining o'zini o'zgartiradi: bash uni qatorma-qator o'qigani uchun
# avval vaqtinchalik nusxaga ko'chib, o'shandan ishlaymiz
if [[ -z "${DEPLOY_REEXEC:-}" ]]; then
  tmp="$(mktemp /tmp/onatili-deploy.XXXXXX.sh)"
  cp "$0" "$tmp"
  DEPLOY_REEXEC=1 exec bash "$tmp" "$@"
fi

DIR="${DEPLOY_DIR:-/home/ubuntu/onatili-prod}"
LOG="$DIR/.deploy/deploy.log"
mkdir -p "$DIR/.deploy"
exec > >(tee -a "$LOG") 2>&1

cd "$DIR"
# Bir vaqtda ikkita deploy bo'lmasin
exec 9>"$DIR/.deploy/lock"
flock -n 9 || { echo "Boshqa deploy ketmoqda, to'xtatildi"; exit 1; }

TARGET="${1:-origin/main}"
if [[ "$TARGET" != "origin/main" && ! "$TARGET" =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "Noto'g'ri commit: $TARGET"; exit 2
fi

echo "=== $(date -Is) deploy boshlandi: $TARGET"
PREV="$(git rev-parse HEAD)"
git fetch --quiet origin main
# Serverda qo'lda o'zgartirilgan fayl checkout'ni to'xtatadi (2026-11-23: README). O'chirmaymiz, stash'ga olamiz
if ! git diff --quiet; then
  git stash push --quiet -m "deploy oldidan avtomatik: $(date -Is)"
  echo "!!! Serverdagi qo'lda o'zgarishlar git stash'ga olindi: git stash list"
fi
git checkout --quiet --detach "$TARGET"
NEW="$(git rev-parse HEAD)"
echo "Avvalgi: ${PREV:0:7}  Yangi: ${NEW:0:7}"

health() {
  # web konteyneri ichidan nginx -> api zanjirini tekshiramiz
  for _ in $(seq 1 30); do
    if docker exec onatili-web wget -qO- http://127.0.0.1/api/health 2>/dev/null | grep -q '"ok"'; then return 0; fi
    sleep 3
  done
  return 1
}

# Image'larni CI quradi (GHCR, teg = commit). Serverda build QILINMAYDI: CPU'ni 90% ga chiqarib, qo'shni saytlarni sekinlashtiradi.
# Image olinmasa deploy to'xtaydi, eski versiya ishlab turaveradi. Shoshilinch holatda (GHCR ishlamasa) qo'lda:
#   BUILD_ON_SERVER=1 scripts/deploy.sh <sha>
REGISTRY="${REGISTRY:-ghcr.io/oktamovsanjarorg}"
pull() {
  for _ in 1 2 3 4 5; do
    if timeout 300 docker pull --quiet "$1" >/dev/null; then return 0; fi
    sleep "${PULL_WAIT:-30}"
  done
  return 1
}

images() {
  local sha t
  sha="$(git rev-parse HEAD)"
  if [[ -z "${BUILD_ON_SERVER:-}" ]]; then
    for t in app web; do
      pull "$REGISTRY/onatili-$t:$sha" || { echo "!!! Image olinmadi: onatili-$t:${sha:0:7}"; return 1; }
    done
  fi
  # Hozirgi versiya saqlanadi: qaytarish registry'ga ham, build'ga ham bog'liq bo'lmasin
  for t in app web; do
    docker tag "onatili-$t:latest" "onatili-$t:prev" || echo "Avvalgi image yo'q: onatili-$t"
  done
  if [[ -n "${BUILD_ON_SERVER:-}" ]]; then
    echo "BUILD_ON_SERVER: serverda quriladi"
    docker compose build --pull=false api web
    return
  fi
  for t in app web; do
    docker tag "$REGISTRY/onatili-$t:$sha" "onatili-$t:latest" || return
    # Faqat GHCR tegi olinadi: eski versiya keyin "docker image prune" bilan tozalansin
    docker image rm "$REGISTRY/onatili-$t:$sha" >/dev/null || true
  done
  echo "CI qurgan image'lar olindi (${sha:0:7})"
}

up() {
  docker compose up -d --no-build --remove-orphans
}

restore() {
  docker tag onatili-app:prev onatili-app:latest && docker tag onatili-web:prev onatili-web:latest
}

if ! images; then
  git checkout --quiet --detach "$PREV"
  echo "=== $(date -Is) deploy to'xtatildi, ${PREV:0:7} ishlab turibdi"
  exit 1
fi

if up && health; then
  echo "$NEW" > "$DIR/.deploy/current"
  docker image prune -f >/dev/null || true
  # Build keshi har deploy'da o'sadi (2026-11 da 18 GB, disk 80%): oxirgi 3 GB qoladi, keyingi build tez
  docker builder prune -f --keep-storage 3gb >/dev/null 2>&1 || true
  echo "=== $(date -Is) muvaffaqiyatli: ${NEW:0:7}"
  exit 0
fi

echo "!!! Health check o'tmadi. ${PREV:0:7} ga qaytarilmoqda"
git checkout --quiet --detach "$PREV"
restore && up && health && echo "=== Qaytarildi: ${PREV:0:7}" || echo "!!! Qaytarish ham muvaffaqiyatsiz, qo'lda tekshiring"
exit 1
