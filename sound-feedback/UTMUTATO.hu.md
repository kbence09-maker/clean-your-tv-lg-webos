# Samsung Sound Feedback LG webOS-re

Önálló, magyar nyelvű Homebrew-alkalmazás. A MOVE, SELECT, BACK és HOME eseményhez külön választható a három beépített hang, a saját WAV vagy a néma mód. A hangerő csak a visszajelző hangokra vonatkozik. A gyári LG Home, a rendszerfájlok és a Duna Glass külön maradnak.

## Telepítés és használat

1. Telepítsd és állítsd be az LG **Developer Mode** alkalmazását, majd párosítsd a tévét az LG webOS CLI-ben. [LG Developer Mode útmutató](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
2. Töltsd le a kiadás IPK-ját és a `SHA256SUMS` fájlt. Az azonos mappába mentett fájlokat ellenőrizheted a `sha256sum -c SHA256SUMS` paranccsal.
3. Cseréld a `lgtv` nevet a saját ares-eszközprofilodra, és futtasd:

   ```sh
   ares-install -d lgtv io.github.kbence09.soundfeedback_1.0.3_all.ipk
   ares-launch -d lgtv io.github.kbence09.soundfeedback
   ```

4. A **Próba** gombbal külön meghallgathatod a hangokat. A **Bekapcsolás** alaphelyzetben az alkalmazás saját menüjében ad visszajelzést. A **Kikapcsolás** leállítja a navigációs hangokat. A beállított hangerőt, hangokat és módot az alkalmazás megjegyzi.
5. Az **LG Home mód** választható és kísérleti. A háttérszolgáltatás csak akkor engedi megszólalni a hangot, ha a párosított SSAP az LG Home-ot jelenti előtérben, és a PulseAudio sikeres, üres hangfolyamlistát ad. Az üres listát kísérő figyelmeztetést a diagnosztika külön mutatja. Ha bármelyik vizsgálat hibázik, csendben marad. A HOME gomb megnyomása néma maradhat alkalmazásból kilépve, amíg az LG Home nincs igazoltan előtérben.

### Frissítés 1.0.2-ről

Telepítsd az 1.0.3 IPK-t a meglévő alkalmazásra az `ares-install` paranccsal. Az alkalmazás azonosítója, a beállítások böngészőtára és a WAV-fájlok szolgáltatáson belüli útvonala azonos. A csomag az adatkönyvtárban csak a korábbi tájékoztató fájlt szállítja. Az eltávolítás törölheti a helyi adatokat, ezért frissítés előtt tartsd meg a feltöltött WAV-ok telefonos eredetijét. A tényleges LG telepítő adatmegőrzését a készüléken kell ellenőrizni.

### SSAP-párosítás és diagnosztika

1. Nyisd meg az alkalmazást és válaszd az **LG Home és diagnosztika → SSAP-párosítás** gombot. Hagyd jóvá a tévén megjelenő párosítási kérést. A kapcsolat a tévé saját hálózati címére megy, és az alkalmazás a párosítás adatait a saját helyi könyvtárában tárolja.
2. Válaszd az **LG Home mód** lehetőséget, kapcsold be a hangokat, majd menj a gyári LG Home-ra és nyomj meg egy nyilat. Visszatérve a **Részletek** alatt ellenőrizd az **Utolsó háttérkísérlet** sort. Az **Előtér lekérdezése** gomb az éppen előtérben lévő alkalmazást vizsgálja, ezért az alkalmazás menüjében a saját azonosító megjelenése természetes.
3. A diagnosztika külön mutatja a háttéraktivitást, az eseményolvasót, az SSAP-kapcsolatot, az aktuális lekérdezés eredményét, a hangfolyam-ellenőrzést és a lejátszást. Ha a szolgáltatás újraindult, az elérhető korábbi állapot is megjelenik. A mentett összefoglaló csak állapotkódokat tartalmaz.

Az 1.0.2 időszakosan SSAP-on ellenőrzi, megjelent-e az LG Home. Az előtérváltozást akkor is felismerheti, ha a webböngésző az LG Home megjelenésekor még láthatónak jelzi az alkalmazást. Az olvasó csak a háttéraktivitás létrejötte és az LG Home azonosítása után nyitja meg az event0 eszközt. A hangtól továbbra is friss SSAP-válasz és sikeres, üres PulseAudio-hangfolyamlista szükséges. A kiadás Node.js-ből olvassa az eszközt, így külön `input.py` folyamat az 1.0.2-ben nem indul. A háttéraktivitás a szolgáltatás aktuális munkamenetére szól, és rendszerindítási bejegyzést nem hoz létre. [SSAP kliens és végpontok](https://github.com/home-assistant-libs/aiowebostv/blob/main/aiowebostv/endpoints.py) · [LG Activity Manager](https://webostv.developer.lge.com/develop/references/activity-manager)

Az **Eszközök ellenőrzése** automatikusan megnyitja a teljes képernyős diagnosztikát. A **Fel** és **Le** gomb görget. A távirányító **Vissza** gombja vagy a fejléc **Vissza** gombja visszavisz az előző vezérlőre. A **Részletek** az utolsó eredményeket nyitja meg új ellenőrzés indítása nélkül. Az eszközpróba az alkalmazás saját szolgáltatásából fut. Kiírja a valós és tényleges UID/GID-t, a csoportazonosítókat, az event0 tulajdonosát, csoportját, módját és az olvasási megnyitás eredményét. Külön mutatja a `paplay` futtathatóságát, a tényleges `pactl` próbát és a régi Python-olvasóhoz szükséges Python 3 elérhetőségét. A próba nem olvas távirányító-eseményeket és nem játszik le hangot. A diagnosztikai állapot a felületen olvasható akkor is, ha az eltérő SSH-felhasználó nem nyithatja meg a szolgáltatás privát fájlját.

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

A beépített minták monó, 24 kHz-es és 46–97 ms-os fájlok. Egyszerre egy `paplay` folyamat játszik. A szolgáltatás a 120 ms-nál gyorsabb eseményeket eldobja, kihagyja a nyomva tartás ismétléseit, és nem tart állandó audiofolyamot. A távirányító-olvasó csak az igazolt LG Home előtérben fut. A szolgáltatás kis, újrahasznált pufferbe, nem blokkoló és csak olvasható leíróval olvas. Eszközhiba esetén bezárja az olvasót és kijelzi a hibakódot.

**A fizikai tévén visszajelzett eredmény:** az 1.0.1-ben az SSAP párosítása, a saját WAV és az alkalmazáson belüli navigáció működött. Az LG Home néma maradt. A szolgáltatás a jelentés szerint UID 5135, GID 5000 alatt, 44-es és 777-es kiegészítő csoporttal futott. Az SSH `prisoner` UID 5255, GID 5000 alatt az `audio` (29), `video` (44), `compositor` (505), `se` (509) és `crashd` (777) csoportokhoz tartozott. A jelentett `root:compositor`, `0660` event0 hozzáférése a szolgáltatás ismert csoportjaival a szokásos Linux-jogosultságok alapján nem várható. Az 1.0.2 tényleges olvasási próbája mutatja meg a futó csomag eredményét. A Python hiánya a folyamatlistából önmagában nem különbözteti meg az el sem indult és a gyorsan kilépett folyamatot.

**Az 1.0.2 felhőtesztjei:** a 32 és 64 bites evdev-rekordok értelmezése, jogosultsági hibák, az olvasó megállítása folyamatban lévő kérés közben, az LG Home előtér feloldása változatlan böngészős láthatóság mellett, a hangfolyam-ellenőrzés és az SSAP-tiltás, a WAV-import és az IPK ellenőrzése.

**A fizikai LG 43UA74003LB készüléken ellenőrizendő (webOS 25 10.3.2-34, firmware 33.31.80):** az adatmegőrző rátelepítés, a tényleges UID/GID és csoportok, az event0 olvasási próba, az aktivitás életben maradása, az LG Home hangja és a film/HDMI melletti némítás. A készülék hozzáférését a felhőteszt nem igazolja. Ha a próba `EACCES` vagy `EPERM` hibát ad, ebből a szolgáltatásból az LG Home mód alapjául szolgáló eseményolvasás nem érhető el. Az alkalmazáson belüli hang és a WAV-import ettől független.

## Újraépítés

Node.js 22 és Python 3.12 mellett telepítsd az LG CLI-t (`npm install -g @webos-tools/cli@3.2.6`). A fork gyökerében futtasd:

```sh
node --test sound-feedback/tests/*.test.cjs
python3 sound-feedback/build.py --output dist/sound-feedback
python3 sound-feedback/tests/package_test.py dist/sound-feedback/*.ipk
```
