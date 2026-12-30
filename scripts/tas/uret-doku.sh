#!/usr/bin/env bash
# Demo plaka dokularını baştan üretir. Kullanım: BLENDER=<blender yolu> scripts/tas/uret-doku.sh <geçici klasör>
set -e
mkdir -p "$1"
for g in "beyaz altin" "kahve siyah" "yesil traverten" "oniks granit"; do
  "$BLENDER" --background --factory-startup --python scripts/tas/doku.py -- "$1" $g 2>&1 | grep -E "TAMAM|Error|line" &
done
wait
node scripts/tas/webp.mjs doku "$1"
