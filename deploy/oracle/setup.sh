#!/usr/bin/env bash
# Installs or updates the ARZEN store on one Ubuntu 24.04 server (made for Oracle Cloud, Ampere A1).
#   first time:  sudo bash setup.sh <domain> <owner email>
#   update:      sudo arzen-update
#   replacing a site that runs on the same server: ARZEN_STAGE=1 installs everything beside it without touching ports 80/443;
#   after the old site is stopped, "sudo arzen-setup golive" puts this store on the domain within seconds.
# Safe to re-run. Secrets are generated on the server, once, in /etc/arzen/env, and never leave it.
# Everything runs from main() so a half-downloaded script does nothing.
set -Eeuo pipefail

# the watch store has its own repository and its own server: both are named by hand, never the perfume store's
REPO=${ARZEN_REPO:?set ARZEN_REPO to the repository of the watch store}
BRANCH=${ARZEN_BRANCH:-main}
BASE=/opt/arzen; DATA=/var/lib/arzen; ENV=/etc/arzen/env; OWNER=/etc/arzen/owner.env; NODE_MAJOR=22

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mSTOPPED: %s\033[0m\n' "$*" >&2; exit 1; }
trap 'printf "\n\033[1;31mSTOPPED at line %s. The running store was not switched. Send the lines above to Claude.\033[0m\n" "$LINENO" >&2' ERR
# run a command as the arzen user, in the given folder, with the store's settings
as_arzen() { local dir=$1; shift; runuser -u arzen -- bash -c 'set -a; . /etc/arzen/env; set +a; export HOME=/var/lib/arzen; cd "$1"; shift; exec "$@"' _ "$dir" "$@"; }

main() {
  [ "$(id -u)" = 0 ] || die "run it with sudo"
  . /etc/os-release; [ "${ID:-}" = ubuntu ] && [ "${VERSION_ID:-}" = 24.04 ] || die "this server is not Ubuntu 24.04"
  if [ "${1:-}" = golive ]; then golive; return; fi
  local domain=${1:-} email=${2:-} stage=${ARZEN_STAGE:-}
  if [ -f "$ENV" ]; then
    domain=$(sed -n 's/^APP_URL=https:\/\///p' "$ENV")
  else
    domain=${domain#https://}; domain=${domain#www.}; domain=${domain%/}; domain=${domain,,}
    [[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || die "usage: sudo bash setup.sh <domain> <owner email>"
    [[ $email =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || die "usage: sudo bash setup.sh <domain> <owner email>"
  fi

  # never take over a server that already runs another site: its web settings and ports would be replaced.
  # /etc/arzen marks a server this script already started on, so a stopped install can be run again
  if [ ! -d /etc/arzen ]; then
    local busy ports='sport = :80 or sport = :443 or sport = :3000 or sport = :5432'
    [ -z "$stage" ] || ports='sport = :3000 or sport = :5432'
    busy=$(ss -Hltnp "( $ports )" 2>/dev/null | awk '{print $4, $6}')
    [ -z "$busy" ] || die "another site is already running on this server, nothing was changed: $busy"
    [ ! -s /etc/caddy/Caddyfile ] || die "Caddy is already set up on this server for another site, nothing was changed"
    mkdir -m 750 /etc/arzen
  fi

  say "Memory"
  local mem; mem=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
  [ "$mem" -ge 3500 ] || die "this server has ${mem} MB of memory; choose VM.Standard.A1.Flex with 12 GB"

  say "System packages"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -yq ca-certificates curl git gnupg xz-utils openssl postgresql-16 iptables-persistent unattended-upgrades
  systemctl enable --now postgresql >/dev/null

  say "Firewall: open ports 80 and 443"
  # rules are saved only when one was missing: a save would also store Docker's own port rules on a server that runs containers
  local p opened=
  for p in 443 80; do
    iptables -S INPUT | grep -Eq -- "^-A INPUT -p tcp .*--dport $p .*-j ACCEPT" || { iptables -I INPUT 1 -p tcp --dport "$p" -m conntrack --ctstate NEW -j ACCEPT; opened=1; }
  done
  [ -z "$opened" ] || netfilter-persistent save >/dev/null 2>&1

  say "Node.js $NODE_MAJOR"
  local arch; case $(uname -m) in aarch64) arch=arm64;; x86_64) arch=x64;; *) die "unsupported processor";; esac
  if ! /opt/node/bin/node -v 2>/dev/null | grep -q "^v$NODE_MAJOR\."; then
    local url=https://nodejs.org/dist/latest-v$NODE_MAJOR.x tmp name; tmp=$(mktemp -d)
    curl -fsSL "$url/SHASUMS256.txt" -o "$tmp/sums"
    name=$(awk -v s="linux-$arch.tar.xz" 'index($2,s){print $2}' "$tmp/sums")
    curl -fsSL "$url/$name" -o "$tmp/$name"
    (cd "$tmp" && grep " $name\$" sums | sha256sum -c -)
    rm -rf /opt/node; mkdir -p /opt/node; tar -xJf "$tmp/$name" -C /opt/node --strip-components=1; rm -rf "$tmp"
  fi

  say "Caddy (HTTPS)"
  if ! command -v caddy >/dev/null; then
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
    chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
    # masked while installing beside another site, so its first start does not ask for the busy ports
    [ -z "$stage" ] || systemctl mask caddy >/dev/null 2>&1
    apt-get update -q; apt-get install -yq caddy
    [ -z "$stage" ] || { systemctl unmask caddy >/dev/null 2>&1; systemctl disable -q caddy; }
  fi

  say "Database and settings"
  id arzen >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin arzen
  install -d -o arzen -g arzen -m 750 "$DATA" "$DATA/storage" "$DATA/backups"
  install -d -m 755 "$BASE" "$BASE/releases"; install -d -m 750 -g arzen /etc/arzen
  if [ ! -f "$ENV" ]; then
    local pw; pw=$(openssl rand -hex 24)
    (cd / && runuser -u postgres -- psql -qtAc "SELECT 1 FROM pg_roles WHERE rolname='arzen'" | grep -q 1 || runuser -u postgres -- createuser arzen)
    printf "ALTER ROLE arzen LOGIN PASSWORD '%s';\n" "$pw" | (cd / && runuser -u postgres -- psql -q -v ON_ERROR_STOP=1)
    (cd / && runuser -u postgres -- psql -qtAc "SELECT 1 FROM pg_database WHERE datname='arzen'" | grep -q 1 || runuser -u postgres -- createdb -O arzen arzen)
    (umask 027; cat > "$ENV.new" <<EOF
APP_ENV=production
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
PATH=/opt/node/bin:/usr/local/bin:/usr/bin:/bin
DATABASE_URL=postgresql://arzen:$pw@127.0.0.1:5432/arzen
DB_POOL_MAX=10
APP_URL=https://$domain
APP_ENCRYPTION_KEY=$(openssl rand -hex 32)
WEBHOOK_SECRET_PAYMENT=$(openssl rand -hex 32)
WEBHOOK_SECRET_CARRIER=$(openssl rand -hex 32)
STORAGE_DIR=$DATA/storage
BACKUP_DIR=$DATA/backups
BACKUP_ENCRYPTION_KEY=$(openssl rand -hex 32)
WORKER_INTERVAL_SECONDS=30
EOF
    ); chgrp arzen "$ENV.new"; mv "$ENV.new" "$ENV"
  fi

  if [ -e "$BASE/current/package.json" ] && ! grep -q '"name": "arzen-watch"' "$BASE/current/package.json"; then die "this server already runs another store: use a separate server for the watches"; fi
  say "Download the store"
  local rel; rel=$BASE/releases/$(date -u +%Y%m%d-%H%M%S)
  git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$rel"
  echo "version $(git -C "$rel" rev-parse --short HEAD)"
  chown -R arzen:arzen "$rel"

  say "Build the store (a few minutes)"
  as_arzen "$rel" npm ci --include=dev --no-audit --no-fund
  as_arzen "$rel" npm run build

  if [ -e "$BASE/current" ]; then say "Backup before the update"; backup; fi
  say "Database tables"
  # the owner of the tables is used here only; the site itself signs in to the database with an account that cannot change them
  if [ -f "$OWNER" ]; then (set -a; . "$OWNER"; set +a; as_arzen "$rel" npm run migrate); else as_arzen "$rel" npm run migrate; fi
  site_account "$rel"
  say "Services"
  units
  [ -n "$stage" ] || caddyfile "$domain"
  ln -sfn "$rel" "$BASE/current.new"; mv -T "$BASE/current.new" "$BASE/current"
  install -m 755 "$rel/deploy/oracle/setup.sh" /usr/local/sbin/arzen-setup
  printf '#!/bin/bash\n# fetch the newest installer first, then update the store\nset -e\nt=$(mktemp -d); trap "rm -rf $t" EXIT\ngit clone -q --depth 1 --branch %q %q "$t/src"\nARZEN_REPO=%q ARZEN_BRANCH=%q bash "$t/src/deploy/oracle/setup.sh"\n' "$BRANCH" "$REPO" "$REPO" "$BRANCH" > /usr/local/sbin/arzen-update
  chmod 755 /usr/local/sbin/arzen-update
  systemctl daemon-reload
  systemctl enable -q arzen-web arzen-worker arzen-backup.timer
  systemctl restart arzen-web arzen-worker; systemctl start arzen-backup.timer
  [ -n "$stage" ] || { systemctl enable -q caddy; systemctl reload-or-restart caddy; }
  local i; for i in $(seq 1 60); do curl -fsS -o /dev/null -H "Host: $domain" -H "X-Forwarded-Proto: https" http://localhost:3000/ar 2>/dev/null && break; [ "$i" = 60 ] && die "the store did not start: journalctl -u arzen-web -n 50"; sleep 2; done

  owner_password

  # keep the three newest versions
  ls -1d "$BASE"/releases/*/ | sort | head -n -3 | xargs -r rm -rf

  if [ -n "$email" ] && [ "$(cd / && runuser -u postgres -- psql -d arzen -tAc "SELECT COUNT(*) FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE r.code='owner'")" = 0 ]; then
    say "Owner account: write this password down, it is shown once"
    as_arzen "$rel" npm run -s create-owner -- "$email" "Owner"
  fi
  if [ -n "$stage" ]; then say "Installed beside the running site. After stopping that site: sudo arzen-setup golive"; return; fi
  online "$domain"
}

pg() { (cd / && runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 "$@"); }

# the site's own database account: rows only (deploy/oracle/app-role.sql). A server installed before it existed is moved to it here;
# the running store keeps its old sign-in until it is restarted a few lines further on
site_account() {
  local moved= pw
  if ! grep -q '^DATABASE_URL=postgresql://arzen_app:' "$ENV"; then
    moved=1; pw=$(openssl rand -hex 24)
    [ -n "$(pg -tAc "SELECT 1 FROM pg_roles WHERE rolname='arzen_app'")" ] || pg -c "CREATE ROLE arzen_app NOSUPERUSER NOCREATEDB NOCREATEROLE"
    printf "ALTER ROLE arzen_app LOGIN PASSWORD '%s';\n" "$pw" | pg
  fi
  pg -d arzen < "$1/deploy/oracle/app-role.sql"
  [ -n "$moved" ] || return 0
  # try it before anything depends on it
  PGPASSWORD=$pw psql -h 127.0.0.1 -U arzen_app -d arzen -qtAc "SELECT COUNT(*) FROM products" >/dev/null || die "the site's new database account does not work; nothing was switched"
  (umask 077; sed -n 's/^DATABASE_URL=postgresql:\/\/arzen:/MIGRATE_DATABASE_URL=postgresql:\/\/arzen:/p' "$ENV" > "$OWNER.new")
  [ -s "$OWNER.new" ] || die "the database address in $ENV is not the one this script wrote; nothing was switched"
  (umask 027; sed "s/^DATABASE_URL=.*/DATABASE_URL=postgresql:\/\/arzen_app:$pw@127.0.0.1:5432\/arzen/" "$ENV" > "$ENV.new"); chgrp arzen "$ENV.new"
  touch /etc/arzen/owner-password-old
  mv "$OWNER.new" "$OWNER"; mv "$ENV.new" "$ENV"
}

# the owner's password stood in the site's settings before: once the store runs without it, it gets a new one only root can read
owner_password() {
  [ -f /etc/arzen/owner-password-old ] || return 0
  local pw; pw=$(openssl rand -hex 24)
  (umask 077; echo "MIGRATE_DATABASE_URL=postgresql://arzen:$pw@127.0.0.1:5432/arzen" > "$OWNER.new")
  printf "ALTER ROLE arzen PASSWORD '%s';\n" "$pw" | pg
  mv "$OWNER.new" "$OWNER"; rm /etc/arzen/owner-password-old
}

golive() {
  [ -L "$BASE/current" ] && [ -f "$ENV" ] || die "install the store first"
  local domain busy; domain=$(sed -n 's/^APP_URL=https:\/\///p' "$ENV")
  busy=$(ss -Hltnp '( sport = :80 or sport = :443 )' 2>/dev/null | awk '!/"caddy"/{print $4, $6}')
  [ -z "$busy" ] || die "ports 80/443 are still used by the other site: $busy"
  caddyfile "$domain"
  systemctl enable -q caddy; systemctl restart caddy
  online "$domain"
}

online() {
  local domain=$1
  say "The store is running"
  if curl -fsS -m 40 -o /dev/null "https://$domain/" 2>/dev/null; then echo "https://$domain answers with HTTPS."; else
    echo "https://$domain does not answer yet. Point the domain's A record to this server's public IP and open ports 80 and 443 in Oracle;"
    echo "the HTTPS certificate then arrives by itself. If it was already done, run: sudo systemctl restart caddy"; fi
}

backup() { systemctl start arzen-backup.service; }

units() {
  local common="User=arzen
Group=arzen
WorkingDirectory=$BASE/current
EnvironmentFile=$ENV
Environment=HOME=$DATA
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true"
  cat > /etc/systemd/system/arzen-web.service <<EOF
[Unit]
Description=ARZEN store
After=network-online.target postgresql.service
Wants=network-online.target
[Service]
$common
# "localhost", not 127.0.0.1: behind HTTPS, Next treats the /ar and /en rewrites as another host otherwise (500)
ExecStart=/opt/node/bin/node node_modules/next/dist/bin/next start -H localhost -p 3000
# open browser connections keep the old process waiting; without a limit an update takes the store down for 90 s
TimeoutStopSec=5
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOF
  cat > /etc/systemd/system/arzen-worker.service <<EOF
[Unit]
Description=ARZEN background jobs
After=arzen-web.service
[Service]
$common
ExecStart=/opt/node/bin/node node_modules/tsx/dist/cli.mjs scripts/worker.ts
Restart=always
RestartSec=10
[Install]
WantedBy=multi-user.target
EOF
  # database dump (encrypted by the app) + photos, 14 days kept on the server
  cat > /etc/systemd/system/arzen-backup.service <<EOF
[Unit]
Description=ARZEN daily backup
[Service]
Type=oneshot
$common
ExecStart=/opt/node/bin/node node_modules/tsx/dist/cli.mjs scripts/backup.ts
ExecStart=/bin/tar -C $DATA -czf $DATA/backups/photos.tar.gz.new storage
ExecStart=/bin/mv $DATA/backups/photos.tar.gz.new $DATA/backups/photos.tar.gz
ExecStart=/usr/bin/find $DATA/backups -name 'arzen-*' -type f -mtime +14 -delete
EOF
  cat > /etc/systemd/system/arzen-backup.timer <<EOF
[Unit]
Description=ARZEN daily backup at 04:00
[Timer]
OnCalendar=*-*-* 04:00:00 Africa/Casablanca
Persistent=true
[Install]
WantedBy=timers.target
EOF
}

caddyfile() {
  # the server's own additions (such as redirects from an earlier site) survive updates in /etc/caddy/extra
  install -d -m 755 /etc/caddy/extra
  # the store now sends the previous store's links itself (src/lib/old-urls.ts). The earlier Caddy version of that map also
  # sent /ar/… to the root, which is the Arabic store today: it is set aside, not deleted.
  local f; for f in /etc/caddy/extra/*.caddy; do
    if [ -e "$f" ] && grep -q '@old_store' "$f"; then mv "$f" "$f.replaced-by-the-store"; fi
  done
  cat > /etc/caddy/Caddyfile <<EOF
$1 {
	encode gzip
	import /etc/caddy/extra/*.caddy
	request_body {
		max_size 70MB
	}
	reverse_proxy localhost:3000
}
www.$1 {
	redir https://$1{uri} permanent
}
EOF
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || die "Caddy settings are not valid"
}

main "$@"
