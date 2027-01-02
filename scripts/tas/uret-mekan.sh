#!/usr/bin/env bash
# Mekân görsellerini baştan üretir: ham dosyaları indirir, üç odayı sırayla çizer (ekran kartıyla ~20 dk), web boyutuna çevirir.
# Kullanım: BLENDER=<blender yolu> scripts/tas/uret-mekan.sh <deponun dışında geçici klasör> [örnek sayısı]
# Sahne ya da kamera değiştiyse <klasör>/<mekân>.json içindeki köşeler src/modules/tas/mekan.ts'e yazılır: node scripts/tas/kose-yaz.mjs <klasör>
set -e
mkdir -p "$1/varlik"
[ -d "$1/varlik/hotel_room" ] || node scripts/tas/varlik-indir.mjs "$1/varlik"
for m in banyo lobi mutfak; do
  "$BLENDER" --background --factory-startup --python scripts/tas/mekan.py -- "$1/varlik" "$1" $m "${2:-320}" > "$1/$m.log" 2>&1 < /dev/null
  grep -hE "TAMAM|Error" "$1/$m.log"
done
node scripts/tas/webp.mjs mekan "$1"
