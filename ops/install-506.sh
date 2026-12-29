#!/usr/bin/env bash
set -euo pipefail

upload=$1
hash=$2
[[ $upload =~ ^/home/ubuntu/506-site\.[[:alnum:]]+$ ]]
[[ $hash =~ ^[a-f0-9]{64}$ ]]
printf '%s  %s\n' "$hash" "$upload" | sha256sum --quiet -c -

domain=506.threedog.art
caddyfile=/etc/caddy/Caddyfile
root=/srv/www/506
mark='# BEGIN 506.threedog.art'
end='# END 506.threedog.art'

exec 9>/run/lock/caddy-506-site.lock
flock 9
systemctl is-active --quiet caddy
curl -fsS --max-time 8 --resolve jc.threedog.art:443:127.0.0.1 https://jc.threedog.art/ping >/dev/null

config_before=$(mktemp /etc/caddy/.506-before.XXXXXXXX)
config_next=$(mktemp /etc/caddy/.506-next.XXXXXXXX)
index_before=
index_next=
config_replaced=0
content_replaced=0
complete=0
cleanup() {
  code=$?
  if [ "$complete" -eq 0 ]; then
    if [ "$config_replaced" -eq 1 ]; then
      mv -f "$config_before" "$caddyfile"
      systemctl reload caddy || true
    fi
    if [ "$content_replaced" -eq 1 ]; then
      if [ -n "$index_before" ]; then mv -f "$index_before" "$root/index.html"; else rm -f "$root/index.html"; fi
    fi
  fi
  rm -f "$config_before" "$config_next" "$upload"
  if [ -n "$index_before" ]; then rm -f "$index_before"; fi
  if [ -n "$index_next" ]; then rm -f "$index_next"; fi
  exit "$code"
}
trap cleanup EXIT
cp -p -- "$caddyfile" "$config_before"
if grep -Fxq "$mark" "$config_before"; then
  grep -Fxq "$end" "$config_before"
else
  if grep -Fq "$domain" "$config_before" || [ -e "$root/index.html" ]; then
    echo "A separate 506 site already exists. Resolve its configuration before republishing."
    exit 1
  fi
  cp -p -- "$config_before" "$config_next"
  cat >> "$config_next" <<'CADDY'

# BEGIN 506.threedog.art
506.threedog.art {
    root * /srv/www/506
    encode zstd gzip
    file_server
}
# END 506.threedog.art
CADDY
  caddy validate --config "$config_next" --adapter caddyfile
fi

install -d -m 0755 "$root"
if [ -e "$root/index.html" ]; then
  index_before=$(mktemp "$root/.506-before.XXXXXXXX")
  cp -p -- "$root/index.html" "$index_before"
fi
index_next=$(mktemp "$root/.506-next.XXXXXXXX")
install -m 0644 -- "$upload" "$index_next"
mv -f -- "$index_next" "$root/index.html"
content_replaced=1

if [ -s "$config_next" ]; then
  cmp -s -- "$config_before" "$caddyfile"
  mv -f -- "$config_next" "$caddyfile"
  config_replaced=1
  systemctl reload caddy
fi

redirect=$(curl -sS --max-time 8 --resolve "$domain:80:127.0.0.1" -o /dev/null -w '%{redirect_url}' "http://$domain/")
test "$redirect" = "https://$domain/"
curl -fsS --max-time 8 --resolve jc.threedog.art:443:127.0.0.1 https://jc.threedog.art/ping >/dev/null
printf '%s  %s\n' "$hash" "$root/index.html" | sha256sum --quiet -c -
complete=1
echo "Deployed 506.threedog.art and verified that the Jingchu site still responds."
