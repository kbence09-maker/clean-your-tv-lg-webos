# Samsung Sound Feedback LG webOS-re

Önálló, magyar nyelvű Homebrew-alkalmazás. A MOVE, SELECT, BACK és HOME eseményhez külön választható a három beépített hang, a saját WAV vagy a néma mód. A hangerő csak a visszajelző hangokra vonatkozik. A gyári LG Home, a rendszerfájlok és a Duna Glass külön maradnak.

## Telepítés és használat

1. Telepítsd és állítsd be az LG **Developer Mode** alkalmazását, majd párosítsd a tévét az LG webOS CLI-ben. [LG Developer Mode útmutató](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
2. Töltsd le a kiadás IPK-ját és a `SHA256SUMS` fájlt. Az azonos mappába mentett fájlokat ellenőrizheted a `sha256sum -c SHA256SUMS` paranccsal.
3. Cseréld a `lgtv` nevet a saját ares-eszközprofilodra, és futtasd:

   ```sh
   ares-install -d lgtv io.github.kbence09.soundfeedback_1.0.1_all.ipk
   ares-launch -d lgtv io.github.kbence09.soundfeedback
   ```

4. A **Próba** gombbal külön meghallgathatod a hangokat. A **Bekapcsolás** alaphelyzetben az alkalmazás saját menüjében ad visszajelzést. A **Kikapcsolás** leállítja a navigációs hangokat. A beállított hangerőt, hangokat és módot az alkalmazás megjegyzi.
5. Az **LG Home mód** választható és kísérleti. A háttérszolgáltatás csak akkor engedi megszólalni a hangot, ha a párosított SSAP az LG Home-ot jelenti előtérben, és a PulseAudio sikeres, üres hangfolyamlistát ad. Az üres listát kísérő figyelmeztetést a diagnosztika külön mutatja. Ha bármelyik vizsgálat hibázik, csendben marad. A HOME gomb megnyomása néma maradhat alkalmazásból kilépve, amíg az LG Home nincs igazoltan előtérben.

### Frissítés 1.0.0-ról

Telepítsd az 1.0.1 IPK-t a meglévő alkalmazásra az `ares-install` paranccsal. Az alkalmazás azonosítója, a beállítások böngészőtára és a WAV-fájlok szolgáltatáson belüli útvonala azonos. A csomag az adatkönyvtárban csak a korábbi tájékoztató fájlt szállítja. Az eltávolítás törölheti a helyi adatokat, ezért frissítés előtt tartsd meg a feltöltött WAV-ok telefonos eredetijét. A tényleges LG telepítő adatmegőrzését a készüléken kell ellenőrizni.

### SSAP-párosítás és diagnosztika

1. Nyisd meg az alkalmazást és válaszd az **LG Home és diagnosztika → SSAP-párosítás** gombot. Hagyd jóvá a tévén megjelenő párosítási kérést. A kapcsolat a tévé saját hálózati címére megy, és az alkalmazás a párosítás adatait a saját helyi könyvtárában tárolja.
2. Válaszd az **LG Home mód** lehetőséget, kapcsold be a hangokat, majd menj a gyári LG Home-ra és nyomj meg egy nyilat. Visszatérve a **Részletek** alatt ellenőrizd az **Utolsó háttérkísérlet** sort. Az **Előtér lekérdezése** gomb az éppen előtérben lévő alkalmazást vizsgálja, ezért az alkalmazás menüjében a saját azonosító megjelenése természetes.
3. A diagnosztika külön mutatja a háttéraktivitást, az eseményolvasót, az SSAP-kapcsolatot, az aktuális lekérdezés eredményét, a hangfolyam-ellenőrzést és a lejátszást. Ha a szolgáltatás újraindult, az elérhető korábbi állapot is megjelenik. A mentett összefoglaló csak állapotkódokat tartalmaz.

Az 1.0.0 a jelzett készüléken jogosultsági hibát kapott a Luna előtérmetódusra. Az 1.0.1 a felhasználó által jóváhagyott SSAP-regisztrációval olvassa az előteret. A helyi Luna-hívást a kiadásból eltávolítottuk. A háttéraktivitás egy munkamenetre szól, rendszerindítási bejegyzést nem hoz létre. [SSAP kliens és végpontok](https://github.com/home-assistant-libs/aiowebostv/blob/main/aiowebostv/endpoints.py) · [LG Activity Manager](https://webostv.developer.lge.com/develop/references/activity-manager)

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

**Az 1.0.0 készüléken visszajelzett eredménye:** a telepítés, a saját WAV importálása és előnézete, valamint az alkalmazáson belüli navigációs hang működött. Az LG Home néma maradt, a helyi Luna előtérlekérdezés jogosultsági hibát adott.

**Az 1.0.1 felhőtesztjei:** SSAP-regisztráció, mentett párosítás és tanúsítványváltozás kezelése szimulált tévével. A háttéraktivitás élettartama, az előtér és a PulseAudio-védelem együttműködése, a figyelmeztetéssel érkező üres hangfolyamlista, a WAV-import regressziótesztje és az IPK-tartalom ellenőrzése.

**A fizikai LG 43UA74003LB készüléken ellenőrizendő (webOS 25 10.3.2-34, firmware 33.31.80):** az 1.0.0 → 1.0.1 adatmegőrző frissítés, a helyi SSAP-párosítás és az LG Home előtér felismerése, az Activity és az eseményolvasó életciklusa, valamint a csomagolt szolgáltatás `pactl` hozzáférése. Tesztelendő a valódi hangkésleltetés, a film és HDMI üzem, a telefonos elérés és a hangok megmaradása újraindítás után. A prisoner SSH alatt már ellenőrzött hozzáférés és hanglejátszás a szolgáltatás futtatókörnyezetében továbbra is külön ellenőrzést igényel.

## Újraépítés

Node.js 22 és Python 3.12 mellett telepítsd az LG CLI-t (`npm install -g @webos-tools/cli@3.2.6`). A fork gyökerében futtasd:

```sh
python3 sound-feedback/tests/input_test.py
node --test sound-feedback/tests/*.test.cjs
python3 sound-feedback/build.py --output dist/sound-feedback
python3 sound-feedback/tests/package_test.py dist/sound-feedback/*.ipk
```
