# Samsung Sound Feedback LG webOS-re

Önálló, magyar nyelvű Homebrew-alkalmazás. A MOVE, SELECT, BACK és HOME eseményhez külön választható a három beépített hang, a saját WAV vagy a néma mód. A hangerő csak a visszajelző hangokra vonatkozik. A gyári LG Home, a rendszerfájlok és a Duna Glass külön maradnak.

## Telepítés és használat

1. Telepítsd és állítsd be az LG **Developer Mode** alkalmazását, majd párosítsd a tévét az LG webOS CLI-ben. [LG Developer Mode útmutató](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
2. Töltsd le a kiadás IPK-ját és a `SHA256SUMS` fájlt. Az azonos mappába mentett fájlokat ellenőrizheted a `sha256sum -c SHA256SUMS` paranccsal.
3. Cseréld a `lgtv` nevet a saját ares-eszközprofilodra, és futtasd:

   ```sh
   ares-install -d lgtv io.github.kbence09.soundfeedback_1.0.0_all.ipk
   ares-launch -d lgtv io.github.kbence09.soundfeedback
   ```

4. A **Próba** gombbal külön meghallgathatod a hangokat. A **Bekapcsolás** alaphelyzetben az alkalmazás saját menüjében ad visszajelzést. A **Kikapcsolás** leállítja a navigációs hangokat. A beállított hangerőt, hangokat és módot az alkalmazás megjegyzi.
5. Az **LG Home mód** választható és kísérleti. A háttérszolgáltatás csak akkor engedi megszólalni a hangot, ha a Luna az LG Home-ot jelenti előtérben, és a PulseAudio nem jelez aktív hangfolyamot. Ha bármelyik vizsgálat hibázik, csendben marad. A HOME gomb megnyomása néma maradhat alkalmazásból kilépve, amíg az LG Home nincs igazoltan előtérben.

A futó háttérmód leállításához nyisd meg újra az alkalmazást, és válaszd a **Kikapcsolás** gombot. Eltávolítás: `ares-install -d lgtv --remove io.github.kbence09.soundfeedback`. Eltávolításkor a tévén mentett egyéni hangok törlődhetnek.

## Saját hang feltöltése telefonról

1. Csatlakoztasd a tévét és a telefont ugyanahhoz a megbízható helyi hálózathoz. A tévén nyomd meg a **Telefonos feltöltés megnyitása** gombot.
2. A telefon böngészőjében gépeld be a tévén megjelenő teljes `http://` címet. Válaszd ki a műveletet, add meg a hatjegyű PIN-t, válaszd ki a WAV-ot, és nyomd meg a feltöltés gombot.
3. A megfelelő műveletnél állítsd a hangot **Saját WAV** értékre, majd hallgasd meg a **Próba** gombbal. Az új fájl az adott művelet korábbi WAV-ját cseréli. A többi művelethez rendelt hang és a hangerő megmarad.

A formátum 16 bites PCM WAV, 8–48 kHz, mono vagy sztereó, legfeljebb 0,5 másodperc és 128 KiB. A fájl a tévé saját, szolgáltatásnak szánt könyvtárába kerül. A feltöltő legfeljebb három percig és az alkalmazás előterében él. Öt hibás PIN után újra kell megnyitni. A kapcsolat helyi HTTP; az alkalmazás nem használ távoli tárolót. A build csak a forrásból szintetizált hangokat csomagolja.

## Kiadott hangok és automatikus indulás

A Samsung TVAudioControl dokumentációjában megtalálható a MOVE, SELECT és BACK hang API-ja. A Samsung Developer, a nyilvános Tizen-dokumentáció és a Samsung nyílt forrású kiadásai alapján nem találtam az eredeti hullámformákat olyan letöltésként, amelyhez továbbterjesztési engedély is tartozik. Mind a tizenkét beépített hang eredeti, Pythonból előállított PCM. [Samsung TVAudioControl](https://developer.samsung.com/smarttv/develop/api-references/tizen-web-device-api-references/tvaudiocontrol-api.html) · [Samsung Open Source](https://opensource.samsung.com/)

Az LG dokumentált TV API-jai lehetővé teszik, hogy egy JS-szolgáltatás munkát végezzen az alkalmazás hátterében. A gyártó tájékoztatása szerint a tévé bekapcsolásához nincs támogatott automatikus alkalmazásindítási API. A kiadás kézi aktiválást használ egy LG Activityvel. A készenléti visszatérés és a hidegindítás külön készülékteszt. [LG JS szolgáltatások](https://webostv.developer.lge.com/develop/guides/js-service-basics) · [LG válasz a bekapcsoláskori indításról](https://forum.webostv.developer.lge.com/t/implementing-user-controlled-js-services/3352)

## Teljesítmény és ellenőrzés

A beépített minták monó, 24 kHz-es és 46–97 ms-os fájlok. Egyszerre egy `paplay` folyamat játszik. A szolgáltatás a 120 ms-nál gyorsabb eseményeket eldobja, kihagyja a nyomva tartás ismétléseit, és nem tart állandó audiofolyamot. Az infravörös olvasó csak az opcionális háttérmódban fut, blokkoló eseményvárással és csak olvasható eszközleíróval. A szolgáltatás nem ment távirányító-eseményeket.

**Felhőben ellenőrizve:** evdev-rekordok értelmezése és szűrése, műveletenkénti választás és némítás, háttérhang letiltása aktív vagy ismeretlen lejátszásnál és eltérő előtérnél, PIN-es WAV-import helyi HTTP-n, metaadatok eltávolítása, a külön WAV fájlok megőrzése és IPK-tartalom.

**A fizikai LG 43UA74003LB készüléken ellenőrizendő (webOS 25 10.3.2-34, firmware 33.31.80):** telepítés, a csomagolt JS-szolgáltatás hozzáférése a Pythonhoz, a `/dev/input/event0` eszközhöz, a `paplay` és `pactl` parancsokhoz, valamint a Luna előtérlekérdezéshez. Tesztelendő a valódi hangkésleltetés, a film és HDMI üzem, a telefonos elérés és a hangok megmaradása újraindítás után. A prisoner SSH alatt már ellenőrzött hozzáférés és hanglejátszás a szolgáltatás futtatókörnyezetében továbbra is külön ellenőrzést igényel.

## Újraépítés

Node.js 22 és Python 3.12 mellett telepítsd az LG CLI-t (`npm install -g @webos-tools/cli@3.2.6`). A fork gyökerében futtasd:

```sh
python3 sound-feedback/tests/input_test.py
node --test sound-feedback/tests/*.test.cjs
python3 sound-feedback/build.py --output dist/sound-feedback
python3 sound-feedback/tests/package_test.py dist/sound-feedback/*.ipk
```
