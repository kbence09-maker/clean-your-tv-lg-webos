# Duna Glass LG webOS-re

A Duna Glass önálló üvegfelületet és ötoszlopos alkalmazásrácsot ad a Clean Your TV v1.31.0 kezdőképernyőjéhez. Az aktív csempét világos keret jelöli. A felső sor dokként működik, az alsó sorokban a többi alkalmazás érhető el. Az alapértelmezett nyelv magyar. A korábban kifejezetten kiválasztott nyelv és téma elsőbbséget élvez. A Duna Glass később a **Beállítások → Témák** menüben választható ki.

## Telepítés root nélküli LG tévére

1. Ha a tévén még nincs Clean Your TV, először állítsa be a gyári **Developer Mode** alkalmazást és telepítse a Clean Your TV v1.31.0 **No-root** kiadását a hivatalos telepítővel. Így a tévé megkapja a saját alkalmazáslistáját és a hozzá illő Home Helper-beállításokat. [Telepítési útmutató](INSTALL.md)
2. Tartsa meg a hivatalos, azonos felbontású Home IPK-t a visszaállításhoz. Ha vannak fontos beállításai, mentse a profilt a hivatalos telepítő karbantartási útmutatója szerint. [Karbantartás](MAINTENANCE.md)
3. Ellenőrizze a letöltéseket a csomag mappájában a `sha256sum -c SHA256SUMS` paranccsal. A `lgtv` helyére az ares eszközprofilja kerüljön. Az alábbi példa 1080p-re szól. A 720p-s kiadáshoz válassza a `720p` végződésű csomagot.

   ```sh
   ares-install -d lgtv com.gathin.tvhome_1.23.1_duna_1080p_all.ipk
   ares-launch -d lgtv com.gathin.tvhome
   ```

A csomag azonos alkalmazásazonosítóval települ a meglévő Home helyére. A v1.31.0 eredeti Home Helperének azonosítója `com.local.nativehome`, a verziója `0.11.8`. A csomag a kezdőképernyőt és annak meglévő szolgáltatását tartalmazza. Egy hivatalos szoftverfrissítés visszateheti a hivatalos kezdőképernyőt.

## Használat

- A nyilak léptetik a fókuszt. Rövid **OK** megnyitja az alkalmazást, hosszan nyomva a csempe rendezhető. A Magic Remote mutatójával is kiválasztható a csempe.
- A **Beállítások → Háttérképek** menüben módosítható a háttér és annak sötétítése. Saját fotóhoz válassza a **Fájl hozzáadása → Feltöltés telefonról** lehetőséget, majd olvassa be a tévén megjelenő QR-kódot az azonos helyi hálózatra csatlakozó telefonnal.
- Az LG Home egyszer megnyitható a kezdőképernyő megfelelő beállításával. A Home Helper vészleállításához nyomja meg háromszor a **Home** gombot két másodpercen belül. A Helper újbóli elindítása ismét engedélyezi a Home-átirányítást. [Gyári helyreállítási útmutató](MANUAL_INSTALL.md#no-root-checks-and-recovery)

## Visszaállítás

1. Állítsa le a Home Helpert a háromszori **Home** gombnyomással, hogy a művelet közben a gyári LG Home legyen elérhető.
2. Telepítse vissza a hivatalos v1.31.0 kiadásból származó, azonos felbontású IPK-t ugyanarra az eszközre. A letöltési csomag `upstream/` könyvtárában található hozzá a hivatalos ellenőrző összeg. [Hivatalos v1.31.0 kiadás](https://github.com/Razdva122/clean-your-tv-lg-webos/releases/tag/v1.31.0)

   ```sh
   ares-install -d lgtv upstream/com.gathin.tvhome_1.23.1_all.ipk
   ares-launch -d lgtv com.gathin.tvhome
   ```

   A 720p-s eredeti fájl neve `com.gathin.tvhome_1.23.1_720p_all.ipk`. Ha a tévé visszautasítja a rátelepítést, használja a hivatalos No-root telepítő helyreállítási lehetőségét és a mentett profilt. Az alkalmazás kézi eltávolítása törölheti a helyi beállításait.

3. Ha ellenőrizte a hivatalos Home megnyitását, indítsa el a meglévő **Home Helper** alkalmazást, amennyiben ismét szeretné használni a Home-átirányítást. Az LG gyári felületének használatához hagyja leállítva.

## Újraépítés

A fejlesztői ág neve `hu/uveg-kezdofelulet`, a kiindulópont a `v1.31.0` címke. A build a projekt szokásos webOS webes és szolgáltatásfordítóját használja. Node.js 20.19+ és Python 3.12 szükséges.

```sh
npm ci --ignore-scripts --no-audit --no-fund
python3 -m venv .venv-cytv
.venv-cytv/bin/pip install -r scripts/build-requirements.txt
.venv-cytv/bin/python scripts/build-duna-home.py --output dist/duna
```

A böngészős előnézet mintakatalógust és szimulált webOS szolgáltatásokat használ.

```sh
.venv-cytv/bin/python scripts/preview.py --build build/duna-preview
.venv-cytv/bin/python -m http.server 3000 --directory build/duna-preview
```

Az előnézet a `http://localhost:3000/launcher/` címen nyílik meg. A böngészős teszt a `node tests/themes/duna-glass-ui.cjs` paranccsal futtatható. A Chromium elérési útja a `DUNA_CHROMIUM`, a képernyőképek célmappája a `DUNA_SCREENSHOTS` változóban adható meg.

## Teljesítmény és ellenőrzési határok

Az alapértelmezett háttér egy körülbelül 28 KiB-os, 1280×720-as JPEG. A téma átmeneteihez nem szükséges videódekóder vagy élő elmosás. Az ikonok keretszínéhez a kód kis mintavászonról olvas, így a képfeldolgozás nem foglal csempénként teljes ikonméretű vásznat. A Duna Glass a csempékhez külön állandó kompozitálási réteget sem kér.

A csomagok SHA-256 ellenőrzése sikeres. Az IPK-k belső jegyzékeiben a megfelelő alkalmazásazonosító, felbontás és No-root szolgáltatás szerepel. A visszaállításhoz mellékelt eredeti Home csomagok és a Home Helper ellenőrző összege megegyezik a v1.31.0 kiadásban közzétett értékekkel.

Chromiumban a lefordított Home felület 1280×720 és 1920×1080 méreten is átment a téma, a magyar feliratok, a nyilakkal és mutatóval végzett fókuszálás, a szimulált alkalmazásindítás, valamint egy saját fotó alkalmazásának és újratöltés utáni megőrzésének tesztjén. A témamotor, a rácsgeometria, a háttérkép-kezelés és a régi webOS-motorhoz fordított webes kód célzott tesztjei is sikeresek.

Fizikai LG tévé nélkül az IPK telepítése, az alkalmazások indítása, a Home gomb átirányítása, a fizikai Magic Remote működése, a telefonos háttérképátvitel, a készenléti viselkedés és a készüléken mért indulási idő és memóriahasználat külön ellenőrzést igényel. A rendszerüzenetek, az alkalmazásnevek és a külső kiadási megjegyzések nyelvét az LG vagy a tartalomszolgáltató határozza meg.
