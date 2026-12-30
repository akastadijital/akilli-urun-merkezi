#!/usr/bin/env bash
# Mekân görsellerini baştan üretir. Kullanım: BLENDER=<blender yolu> scripts/tas/uret-mekan.sh <geçici klasör> [örnek sayısı]
set -e
mkdir -p "$1"
for m in banyo lobi mutfak; do
  "$BLENDER" --background --factory-startup --python scripts/tas/mekan.py -- "$1" $m "${2:-256}" > "$1/$m.log" 2>&1 &
done
wait
grep -hE "TAMAM|Error" "$1"/*.log
node scripts/tas/webp.mjs mekan "$1"
