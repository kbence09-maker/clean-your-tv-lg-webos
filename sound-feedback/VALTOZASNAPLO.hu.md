# Samsung Sound Feedback 1.0.3

- Külön, teljes képernyős nézetben jelenik meg a diagnosztika. A távirányító Fel és Le gombja görget, a Vissza gomb pedig az előző vezérlőre visz.
- Az **Eszközök ellenőrzése** azonnal megnyitja a nézetet. A beérkező eredmények és az állapotfrissítések megőrzik a görgetési helyet.
- A többi funkcióra és a mentett adatok tárolására az 1.0.2 viselkedése érvényes.

## Samsung Sound Feedback 1.0.2

## Háttérműködés és diagnosztika

- A háttérfigyelés a párosított SSAP által jelentett LG Home előtérhez igazodik. Ezzel az 1.0.1 azon függése megszűnt, hogy a beállító alkalmazást a böngésző rejtettnek jelentse.
- Az eseményolvasó közvetlen, csak olvasható evdev-megnyitást használ a meglévő Node.js szolgáltatásban. Megjeleníti az indulási vagy olvasási hibakódot, például `EACCES`, `EPERM` vagy `ENOENT`.
- Az **Eszközök ellenőrzése** a szolgáltatás saját futtatási környezetéből mutatja a UID/GID értékeket, a csoportokat, az event0 módját és megnyithatóságát, a `paplay`, a `pactl` és a régi Python-olvasó elérhetőségét. Az **Utolsó háttérkísérlet** már az aktivitás vagy az olvasó hibáját, illetve a távirányítóra várást is mutatja.
- Rátelepítéshez az alkalmazásazonosító, a böngésző tárolókulcsa és az SSAP- valamint WAV-adatok szolgáltatáson belüli könyvtára azonos maradt. A csomagban egyetlen importált WAV vagy párosítási kulcs sincs.

## A natív Home Helper vizsgálata

A Clean Your TV v1.31.0 kiadásából származó, SHA-256 alapján ellenőrzött Home Helper 0.11.8 ARM IPK egy `type: native` alkalmazást és egy külön JS-szolgáltatást csomagol. A natív `detach` bináris a manuális ablak futtatóját vagy a leválasztott Node-vezérlőt indítja. A csomag saját natív input relayt és Activity Manager-alapú indulási útvonalat használ. A binárisok futtathatók, setuid és setgid bitek nélkül. Ez a külön alkalmazási belépési út eltér a Sound Feedback jelenlegi, jailben futó JS-szolgáltatásától. A csoporttagságot a konkrét tévé futtatókörnyezete szabja meg. [Home Helper 0.11.8 forrás és kiadás](https://github.com/Razdva122/clean-your-tv-lg-webos/tree/v1.31.0/native) · [Közzétett IPK](https://github.com/Razdva122/clean-your-tv-lg-webos/releases/tag/v1.31.0)

Az LG fogyasztói webOS TV dokumentációjában nem találtam olyan támogatott Developer Mode natív szolgáltatást, amely egy önálló alkalmazásnak garantálja a compositor és audio csoportokat. A tévén jelzett `root:compositor 0660` event0 nem olvasható egy olyan szolgáltatásból, amelynek ezek a hozzáférései hiányoznak. A Node-olvasó és a próba ezt mérhetővé teszi. Az 1.0.2 nem változtat rendszerjogosultságot, a gyári kezdőlapot vagy rendszerfájlokat. [LG fejlesztői folyamat](https://webostv.developer.lge.com/develop/getting-started/developer-workflow)

Az Activity Manager az aktív munkamenetet tartja életben. A natív Home Helper saját, célzott boot eljárásából nem következik általános hidegindítási támogatás más alkalmazásoknak. Az LG TV-hez nem találtam támogatott API-t a bekapcsoláskori automatikus alkalmazásindításhoz. A kiadás kézi aktiválású. [LG Activity Manager](https://webostv.developer.lge.com/develop/references/activity-manager) · [LG tájékoztatás a bekapcsoláskori indításról](https://forum.webostv.developer.lge.com/t/how-to-make-the-app-launch-automatically-after-power-on/28121)

## Ellenőrzés

- **Felhőben:** evdev-formátumok és leállítási versenyhelyzet, engedélymegtagadás kijelzése, háttérmód SSAP-előtérváltáskor, hangfolyamvédelem, WAV-import és az IPK tartalma.
- **Fizikai tévén ellenőrizendő:** az eszköz tényleges megnyitása a jailből, a háttéraktivitás élettartama, a gyári LG Home hangja, a filmek és HDMI melletti némítás, valamint a beállítások, párosítás és WAV-ok megmaradása a frissítés után.
