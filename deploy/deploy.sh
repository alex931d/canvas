#!/usr/bin/env bash
# Build and start canvas on this server: the first time and after every
# update. From the canvas folder:
#
#   bash deploy/deploy.sh             pull the latest code, back up, rebuild, restart
#   bash deploy/deploy.sh --no-pull   the same with the code as it is here
#
# The first run only creates deploy/.env (with a database password) for you
# to fill in. Database changes (migrations) are applied when the app starts.
set -euo pipefail
cd "$(dirname "$0")"

pull=1
for arg in "$@"; do
  case "$arg" in
    --no-pull) pull=0 ;;
    *)
      echo "Unknown option: $arg (try --no-pull)" >&2
      exit 1
      ;;
  esac
done

fail() {
  echo "✗ $*" >&2
  exit 1
}
setting() { sed -n "s/^$1=//p" .env | tail -1 | sed 's/^"\(.*\)"$/\1/'; }

docker info >/dev/null 2>&1 || fail "Can't use Docker. Run deploy/setup-vps.sh first, or log in again (or use sudo) so you're in the docker group."

# ---------------------------------------------------------------- settings
random_hex() { openssl rand -hex "$1" 2>/dev/null || head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }

if [ ! -f .env ]; then
  cp .env.example .env
  chmod 600 .env
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(random_hex 24)/" .env
  sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$(random_hex 32)/" .env
  echo "Created deploy/.env with a database password and an encryption key."
  echo "Fill in DOMAIN, Stripe and email there (nano deploy/.env), then run this again."
  exit 0
fi

# deploy/.env files made before two-factor sign-in existed: add the key once.
if [ -z "$(setting ENCRYPTION_KEY)" ]; then
  if grep -q '^ENCRYPTION_KEY=' .env; then
    sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$(random_hex 32)/" .env
  else
    printf '\n# Encrypts two-factor sign-in keys. Keep it, and keep a copy somewhere safe.\nENCRYPTION_KEY=%s\n' "$(random_hex 32)" >>.env
  fi
  echo "Added an ENCRYPTION_KEY to deploy/.env (for two-factor sign-in). Keep a copy somewhere safe."
fi

# Analytics (Umami): its own secret, made once.
if [ -z "$(setting UMAMI_APP_SECRET)" ]; then
  sed -i '/^UMAMI_APP_SECRET=/d' .env
  printf '\n# Signs analytics (Umami) logins. Made by deploy.sh; changing it signs everyone out.\nUMAMI_APP_SECRET=%s\n' "$(random_hex 32)" >>.env
fi

domain=$(setting DOMAIN)
[ -n "$domain" ] && [ "$domain" != canvas.example.com ] || fail "Set DOMAIN in deploy/.env to your domain."
[[ "$(setting POSTGRES_PASSWORD)" =~ ^[A-Za-z0-9]{16,}$ ]] ||
  fail "POSTGRES_PASSWORD in deploy/.env must be at least 16 letters and digits (openssl rand -hex 24 makes one)."
for name in STRIPE_SECRET_KEY STRIPE_PRICE_ID STRIPE_WEBHOOK_SECRET SMTP_URL; do
  case "$name" in STRIPE_*) what="memberships" ;; *) what="emails (sign-up codes, password resets)" ;; esac
  [ -n "$(setting "$name")" ] || echo "! $name is empty in deploy/.env: $what won't work until it's set."
done
getent ahosts "$domain" >/dev/null || echo "! $domain doesn't resolve yet: point its DNS at this server, or HTTPS can't start."

# -------------------------------------------------------------------- code
if [ "$pull" = 1 ] && git -C .. rev-parse --abbrev-ref '@{upstream}' >/dev/null 2>&1; then
  echo "== Pulling the latest code"
  git -C .. pull --ff-only
fi
DEPLOYMENT_ID=$(git -C .. rev-parse --short=7 HEAD 2>/dev/null || date +%s)
export DEPLOYMENT_ID

# Use the image GitHub builds for every push to main (.github/workflows/image.yml),
# unless BUILD_ON_SERVER=1 in deploy/.env: building needs more memory than a
# small server has. IMAGE in deploy/.env overrides where it comes from.
build_here=$(setting BUILD_ON_SERVER)
if [ "$build_here" = 1 ]; then
  app_image=canvas-app:latest
else
  repo=$(setting IMAGE)
  if [ -z "$repo" ]; then
    origin=$(git -C .. remote get-url origin 2>/dev/null || true)
    path=$(printf '%s' "$origin" | sed -E 's#^(https://github\.com/|git@github\.com:)##; s#\.git$##')
    [ -n "$path" ] && [ "$path" != "$origin" ] ||
      fail "Can't tell which GitHub repository this is. Set IMAGE=ghcr.io/<owner>/<repo> in deploy/.env, or BUILD_ON_SERVER=1."
    repo="ghcr.io/$(printf '%s' "$path" | tr '[:upper:]' '[:lower:]')"
  fi
  app_image="$repo:sha-$DEPLOYMENT_ID"
fi
# compose.yml reads APP_IMAGE from deploy/.env, so later docker compose
# commands (logs, restart, up) keep using this version.
if grep -q '^APP_IMAGE=' .env; then
  sed -i "s#^APP_IMAGE=.*#APP_IMAGE=$app_image#" .env
else
  printf '\n# Set by deploy.sh: the app version running now.\nAPP_IMAGE=%s\n' "$app_image" >>.env
fi

# ----------------------------------------------------------------- backup
if docker compose ps --status running --services 2>/dev/null | grep -qx backup; then
  echo "== Backing up the database first"
  docker compose exec -T backup sh /backup/backup.sh || fail "The backup failed, so nothing was changed. See above."
fi

# ------------------------------------------------------------ build & run
if [ "$build_here" = 1 ]; then
  echo "== Building version ${DEPLOYMENT_ID} here (a few minutes; needs 4 GB of memory or swap)"
  docker compose build app
else
  # GitHub starts building when the commit is pushed; wait for it if needed.
  echo "== Downloading version ${DEPLOYMENT_ID} ($app_image)"
  tries=0
  hinted=0
  until out=$(docker pull -q "$app_image" 2>&1); do
    tries=$((tries + 1))
    [ "$tries" = 1 ] && echo "   Not there yet: GitHub is probably still building it (the \"Build image\" run in the repository's Actions tab). Checking every 30 seconds…"
    if [ "$hinted" = 0 ] && printf '%s' "$out" | grep -qiE 'denied|unauthorized'; then
      hinted=1
      pkg=${app_image%:*}
      pkg=${pkg##*/}
      echo "   GitHub also says \"denied\". If the build has finished, the image is still private: on GitHub, open your profile › Packages › ${pkg} › Package settings, and change the visibility to Public. It holds no secrets."
    fi
    [ "$tries" -lt 40 ] || fail "Still no image for ${DEPLOYMENT_ID} after 20 minutes. Check the Actions tab on GitHub, and that the package is public. (Last answer: $out)"
    sleep 30
  done
fi
echo "== Starting"
# Umami keeps its data in its own database next to the app's: make it once.
docker compose up -d --no-build --wait db >/dev/null
if ! docker compose exec -T db psql -U canvas -d canvas -tAc "select 1 from pg_database where datname = 'umami'" | grep -qx 1; then
  docker compose exec -T db createdb -U canvas umami || fail "Couldn't make the analytics database."
fi
if ! docker compose up -d --no-build --remove-orphans --wait --wait-timeout 300; then
  docker compose ps
  docker compose logs --tail 60 app
  fail "Something didn't start: see the logs above (docker compose logs app, from deploy/)."
fi
# Caddy reads deploy/Caddyfile only when it starts, and "up" leaves a running
# Caddy alone when only that file changed: have it read the file again.
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 ||
  echo "  (Couldn't reload Caddy's settings; restart it with: docker compose restart caddy)"
docker image prune -f >/dev/null

echo "✓ canvas ${DEPLOYMENT_ID} is running: https://${domain}"
echo "  (The first start gets the HTTPS certificate, which can take a minute.)"
if [ -z "$(setting UMAMI_WEBSITE_ID)" ]; then
  echo "  Analytics: open https://analytics.${domain} (admin / umami, then change the password),"
  echo "  add the website ${domain}, and put its website ID in deploy/.env as UMAMI_WEBSITE_ID=…, then run this again."
fi
