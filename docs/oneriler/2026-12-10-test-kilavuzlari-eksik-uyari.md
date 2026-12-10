# Test kılavuzlarında eksik uyarı denetimi (2026-12-10, B)

`npm run kilavuz -- uyari-denetimi` 7 test kılavuzunda çalıştırıldı (yanlış alarm süzgeciyle; önce 114 aday, süzgeçten sonra 48; #114 ayıklayıcısıyla). Her aday için karar ve önerilen uyarı metni (kılavuz dilinde) aşağıda; kararlar `musteriler/<firma>/<model>/islenmis/uyari-adaylari.en.json` dosyalarında (`kabul`, `uyari`). Bunlar **test kılavuzları**: uyarıyı üretici değil biz öneriyoruz, gerçek müşteride karar üreticinin teknik sorumlusundadır.

**Sonuç:** 27 ekle, 21 gerek yok (JUKI EN yeni bölümlemeyle, TEST r2). Pakete uygulanınca (`uyari-ekle`) 21 satır eklenir (aynı bölümdeki aynı uyarı bir kez girer) ve eklenen adımlar yeniden denetimde listeden düşer. Kalan adaylar yalnızca "gerek yok" dediklerimiz.

**Uygulandı (2026-12-10, PR #116):** paketlere eklendi, test DB'de yeni revizyonlar TEST onayıyla yayında (ABI/Avantco/EMAX/RIDGID/JUKI EN TEST r2, Prusa Handbook r3; eski revizyonlar `superseded`). Yayındaki kılavuz değişmediği için (içerik kilidi) her kılavuz yeni revizyon olarak aktarıldı. Bir paket için komut:

```
npm run kilavuz -- uyari-ekle musteriler/<firma>/<model>/islenmis/paket.en.json musteriler/<firma>/<model>/islenmis/uyari-adaylari.en.json --cikti musteriler/<firma>/<model>/islenmis/paket.en.json
```

(sonra pakette `kilavuz.revizyon` artırılır, `aktar` + `yayinla --onaylayan "TEST — üretici onayı değildir"`).

| Kılavuz | Sayfa | Talimat | Karar |
| --- | --- | --- | --- |
| 3m-matic | 15 | Lift off fiberboard cover off pallet after removing staples at bottom. | gerek yok (ambalaj açma) |
| 3m-matic | 20 | To restart machine, rotate E-stop switch (releases switch latch) and then restart machine by pressing electrical switch "I" (On) button on s | gerek yok (kumanda ile yeniden başlatma) |
| 3m-matic | 20 | If more pressure is needed to center box, turn knob clockwise to desired pressure. | gerek yok (regülatör düğmesi, kumanda) |
| 3m-matic | 20 | If box is being crushed, turn knob counterclockwise to relieve pressure. | gerek yok (regülatör düğmesi, kumanda) |
| 3m-matic | 22 | Push electrical switch "On" to start drive belts | gerek yok (normal çalıştırma) |
| abi-attachments | 6 | 4) With the Rotary Tiller positioned on level ground, adjust the tractor lift arms so that when lifted, the rotor bar remains parallel to th | **ekle**: Adjust the lift arms only with the tractor engine shut off, the PTO disengaged and the key removed. |
| avantco | 3 | Remove the tray and unscrew the front guard. | **ekle**: Unplug the grinder before removing the tray or the front guard; the cutting blade is sharp. |
| emax | 11 | These pressures settings are the compressor’s operating pressure settings, Top Range Transducer, High Pressure Alarm, Stop Pressure, etc. | gerek yok (açıklama, talimat değil) |
| emax | 23 | Low air pressure can be used to blow them off or if needed, use waterbased solvent to clean. | **ekle**: Shut the compressor off and relieve system pressure first; wear eye protection when blowing parts clean with compressed air. |
| emax | 23 | Low air pressure can be used to blow them off or if needed, use water-based solvent to clean. | **ekle**: Shut the compressor off and relieve system pressure first; wear eye protection when blowing parts clean with compressed air. |
| emax | 27 | Check “Emergency Stop” function by pressing the button shortly after pressing ON button. | gerek yok (emniyet işlevinin denenmesi, kendisi önlem) |
| emax | 33 | Power supply problem | gerek yok (arıza başlığı, talimat değil) |
| emax | 33 | Check complete circuit for proper voltage, ensure all electrical connections are secure; once power is restored, press Enter button on contr | **ekle**: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel. |
| emax | 33 | Replace fuse(s) as needed | **ekle**: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel. |
| emax | 33 | Check for correct voltage and make sure all fuses are functioning | **ekle**: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel. |
| emax | 34 | Check for proper voltage – 220V required | **ekle**: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel. |
| emax | 34 | Check pressure settings in PLC; make sure unload pressure is set properly | gerek yok (PLC menü ayarı) |
| emax | 34 | Reset additional compressor pressure settings to 145 psi or lower | gerek yok (PLC menü ayarı) |
| emax | 36 | Replace fuse or reset breaker | **ekle**: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel. |
| emax | 36 | Replace E-Stop button | **ekle**: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel. |
| emax | 36 | Bypass dryer, if available; allow dryer to thaw; if symptom persist, make adjustments to dryer | gerek yok (kurutucu devre dışı; emniyet donanımı değil) |
| juki | 28 | To return to the normal sewing state, press switch 7.(caution) Modes F100 to F500 have been factoryset in the oFF state at the time of deliv | gerek yok (menü kipi) |
| juki | 32 | (Output of solenoid is prohibited. : Thread trimmer and wiper) 0/i 9 0 33 i0 Setting of needle bar stop position when the sewing machine sto | gerek yok (tablo satırı, talimat değil) |
| juki | 54 | 3) Open the cover referring to "#-13. removing the rear cover" p.46. | gerek yok (aynı prosedürün 1-2. adımı gücü kesip fişi çektiriyor) |
| juki | 55 | 2. adjusting the machine head (caution) When the slip between the white marker dot on the handwheel and the concave of the cover is excessiv | gerek yok (kumanda paneliyle ayar) |
| juki | 57 | • Check whether the thread has been entangled in the motor pulley. | **ekle**: Turn the power switch OFF before checking the motor pulley. |
| juki | 58 | • Check whether the machine head is tilted without turning OFF the power switch (sewing machine operation is prohibited for safety sake). | gerek yok (kendisi emniyet kuralı) |
| juki | 59 | • Check whether the pneumatic pressure is adequate. | gerek yok (basınç göstergesine bakmak) |
| juki | 59 | • Check whether the solenoid is abnormally heated. | **ekle**: Turn the power switch OFF and let the solenoid cool down before touching it; it can be hot. |
| juki | 59 | • Check whether the applied power voltage is higher than the rated voltage + (plus) 10% or more. | **ekle**: Voltage and fuse checks must be done by a qualified electrician with the power switch OFF and the power plug removed where possible. |
| juki | 60 | • Check whether the voltage is lower than the rated voltage - (minus) i0% or less. | **ekle**: Voltage and fuse checks must be done by a qualified electrician with the power switch OFF and the power plug removed where possible. |
| juki | 60 | • Check whether fuse or regenerative resistance is broken. | **ekle**: Voltage and fuse checks must be done by a qualified electrician with the power switch OFF and the power plug removed where possible. |
| prusa | 39 | When inserting Flex, loosen the pressure on the idler as much as possible. | gerek yok (filament baskı yayı, tehlike yok) |
| prusa | 40 | Heatbed: If you print on a smooth sheet, apply a separation layer on it (glue stick or Kapton tape should work). | gerek yok (yapıştırıcı sürmek; soğuk tablada yapılır, kılavuz başka yerde söylüyor) |
| prusa | 44 | Move the heatbed back and forth on the Y-axis. | **ekle**: Turn the printer off and let the heatbed cool down before moving it by hand. |
| prusa | 52 | Inspect whether the filament sensor is connected correctly and that the wiring is not damaged. | **ekle**: Turn the printer off and unplug it before checking or reconnecting the wiring. |
| prusa | 52 | Loosen the three screws that connect the whole Z-axis assembly to the Y-axis (heatbed). | **ekle**: Turn the printer off and let the heatbed and nozzle cool down before loosening the screws. |
| prusa | 53 | If your printer stops with a red screen and error related to heating, please check the wiring of the heaters and thermistors. | **ekle**: Turn the printer off, unplug it and let the hotend and heatbed cool down before checking the wiring. |
| prusa | 54 | If your printer stops operating and displays an error related to fans, please check the wiring of both print head fans (hotend fan and print | **ekle**: Turn the printer off and unplug it before checking or reconnecting the wiring. |
| prusa | 54 | Make sure you connected all the cables leading to the electronics box correctly. | **ekle**: Turn the printer off and unplug it before opening the electronics box. |
| ridgid | 5 | Check for misalignment or binding of moving parts, breakage of parts and any other condition that may affect the power tool’s operation. | gerek yok (genel bakım kuralı, kendisi önlem) |
| ridgid | 15 | Detach the On-Board Wrenches located on the Right Side of the Saw behind blade guard storage in Figure 19 Q by loosening and removing M8 Win | gerek yok (anahtarları yerinden almak) |
| ridgid | 18 | Lift the Blade Guard Assembly Lock Tab A to the unlocked position as seen in Figure 16. | **ekle**: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting. |
| ridgid | 18 | Rotate the Guard back and slide the Pin from the Riving Knife slot. | **ekle**: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting. |
| ridgid | 20 | Remove blade guard and anti-kickback pawls. | **ekle**: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting. |
| ridgid | 25 | Remove the guard, anti-kickback pawls, and throat plate and raise blade to the full height above the table. | **ekle**: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting. |
| ridgid | 32 | Remove blade guard and anti-kickback pawls | **ekle**: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting. |
| ridgid | 37 | Also, check for blown fuses or open circuit breakers in your power line. | **ekle**: Breaker and fuse checks in the building's power line must be done by a qualified electrician. |
