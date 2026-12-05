#!/usr/bin/env bash
# Menjalankan website Lapor Ayam di latar belakang setiap kali Codespace menyala,
# lalu menjadikan port 3000 publik agar link bisa dibuka siapa saja.
cd "$(dirname "$0")/.." || exit 1

if ! curl -fs -o /dev/null http://127.0.0.1:3000/; then
  setsid nohup npm start > /tmp/lapor-ayam.log 2>&1 < /dev/null &
fi

for _ in $(seq 1 30); do
  curl -fs -o /dev/null http://127.0.0.1:3000/ && break
  sleep 1
done

if [ -n "$CODESPACE_NAME" ]; then
  gh codespace ports visibility 3000:public -c "$CODESPACE_NAME" > /dev/null 2>&1 \
    || echo "Atur port 3000 menjadi Public lewat tab PORTS (klik kanan > Port Visibility > Public)."
fi
echo "Website Lapor Ayam berjalan. Log: /tmp/lapor-ayam.log"