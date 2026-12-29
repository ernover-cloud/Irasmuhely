# Írásműhely 2.22 – PWA

Az eredeti 2.19-es Mac/iPad Írásműhely webes felületéből készült telepíthető változat.
A forráscsomag nem tartalmazza a személyes születésnapi/évfordulós listát vagy az írásaidat.

## Közzététel saját GitHub Pages címen
1. Jelentkezz be a saját GitHub-fiókodba, és hozz létre egy új irasmuhely tárolót.
2. A ZIP csomag **belsejében lévő fájlokat és mappákat** töltsd fel a main ágba.
   Az index.html, sw.js, manifest.webmanifest, icloud-folder.js, web-bridge.js, pwa.js, Media/, icons/, pdfjs/ és .nojekyll a gyökérben legyen.
3. Settings → Pages → Build and deployment → Deploy from a branch → main, /(root) → Save.
4. Várd meg a GitHub Pages közzétételt, majd a megjelenő HTTPS-címet nyisd meg.
5. FONTOS: a személyes naptár JSON-fájlját, írásaid ZIP-mentéseit vagy más privát fájljaidat soha ne töltsd fel a GitHubra.

## Telepítés iPhone/iPad készülékre
Nyisd meg a közzétett HTTPS-címet a Safariban → Megosztás → Hozzáadás a Főképernyőhöz → Megnyitás webappként (ha látható) → Hozzáadás.
A főképernyő ikonjáról indítsd, és az első alkalommal maradj online, amíg az offline alkalmazásfájlok letöltődnek.
Macen Chrome-ban vagy az ezt támogató Safari-verzióban webalkalmazásként is telepíthető.

## Meglévő könyvtár átvitele
A Macen a Finderből készíts ZIP-et a meglévő Irasmuhely-adatok-v1 mappáról **a teljes tartalmával**, a Mellekletek mappát is beleértve.
Az Írásműhely PWA Könyvtár / mentések menüjében válaszd a ZIP-importálást. A program a régi formátumú írásváltozatokat és a mellékletfájlokat importálja.
A személyes naptár külön JSON-ból importálható. Ne publikáld a JSON-t: csak saját eszközödön válaszd ki a Fájlokból.
Az import egyesít, nem cseréli le az egész könyvtárat. Első alkalommal teszteld a régi könyvtár másolatával.

## Tárolás és szinkronizálás
A webkód: HTTPS-webtárhely. Az írások és mellékletek: az adott böngésző/webapp **IndexedDB** helyi adatbázisa.
A személyes naptár: helyi böngészőtároló.
A fájlmentés ZIP-exporttal működik, amit az iCloud Drive-ba menthetsz, majd kézzel importálhatsz másik eszközön.
**Új: közvetlen iCloud Drive-mappaszinkron Macen, a mappahozzáférést támogató böngészőben (például Chrome).** A szinkronizálás kétirányú a helyi böngészőtár és a kiválasztott, helyileg elérhető iCloud Drive-mappa között; az iCloud felhőfeltöltését a macOS kezeli. Nem biztosít automatikus hozzáférést az iPhone/iPad Safariban futó webalkalmazásnak. A fájlok csak a felhasználó által engedélyezett mappába kerülnek, a GitHubra nem.

### iCloud Drive-mappa kapcsolása Macen
1. A Finderben készíts teljes biztonsági másolatot a meglévő `Irasmuhely-adatok-v1` mappáról, minden mellékletével; első próbához használj egy másolati könyvtárat. Ha már vannak böngészős írásaid, készíts azokból is ZIP-mentést.
2. A Chrome-ban nyisd meg a webalkalmazást, majd a láblécben az „iCloud: nincs kapcsolva” gombot (Könyvtár és biztonsági mentések).
3. Válaszd az iCloud Drive-mappa összekapcsolását és a Finder-fájlválasztóban pontosan az `Irasmuhely-adatok-v1` nevű mappát – ne a teljes iCloud Drive-ot. Adj írási/olvasási engedélyt és erősítsd meg a kétirányú egyesítést. Azonos rev-azonosító eltérő tartalmánál megáll a szinkronizálás, nincs felülírás. Meglévő fájlok nem törlődnek; minden új revízió új fájl. A mellékletek az eredeti Mellekletek mappába kerülnek. A natív app által képzett `.slides.pdf` segédfájlokat nem módosítjuk.
4. A Finderben ellenőrizd a letöltésre váró iCloud-fájlokat (lehetőség szerint tartsd letöltve a könyvtárat). A lábléc „mappa naprakész” állapota a helyi mappa ellenőrzését jelzi, nem a felhőfeltöltés igazolását. A webalkalmazás mentés után és nyitva tartott állapotban időszakosan ellenőriz; a böngésző kérheti a jogosultság újbóli jóváhagyását. A kapcsolat a menüből megszüntethető, törlés nélkül.
5. A személyes ismétlődő naptárlista továbbra is helyi, külön JSON/ZIP-mentéssel vihető át. iPhone/iPad webalkalmazásban továbbra is ZIP-import szükséges, amíg közös webes háttértár nincs. A Mac mappaszinkron működését valódi iCloud Drive-mappával kell tesztelni, a szinkron algoritmus próbaállományokon ellenőrzött.
Rendszeresen készíts teljes mentést; böngészőadatok törlése, tárhelytisztítás vagy URL-váltás adatvesztést okozhat.
A PWA telepítése és a Safari ugyanazon címe iOS-en esetleg külön tárolóként működik, ezért az adatokat a telepített webappba importáld.

## Frissítés
Módosításkor a sw.js CACHE verzióját növeld, majd töltsd fel a friss fájlokat.
Az új Service Worker letölti az új alkalmazásfájlokat. A „Frissítés elérhető” gomb csak mentés után tölti újra az alkalmazást.
Nem kell újratelepíteni a főképernyő ikonját. Az IndexedDB-könyvtár nem része az alkalmazásgyorsítótárnak.

## Funkciók és korlátok
- Megmaradt a 2.19 webes szerkesztő, naptár, mappák, keresés, szemétláda, nyomtatási előnézet, Word-export, fókusz mód, táblázat és formázás.
- A helyesírás a böngésző szótárát használja; a natív Apple helyesírási motor és saját hibajelölése nem érhető el.
- A PDF mentése a böngésző nyomtatási/megosztási funkciójával történik. A DOCX eredeti szövegexport-korlátai megmaradtak.
- PPTX előnézet: a meglévő offline megjelenítő. PDF-oldalak: helyben futó PDF.js. Az összetett PPTX-elemek továbbra is eltérhetnek az eredetitől.
- A külön diaablak Macen kézzel áthúzható a kiterjesztett kijelzőre. Az iPad natív külön kijelzős szolgáltatása nem vihető át változatlanul; a webböngésző ablakkezelésétől és a kijelzőkapcsolattól függ. A régi .ppt automatikus Keynote/LibreOffice konverziója helyett PPTX/PDF kell.
- A teljes böngészős és fizikai iOS-teszt még hátravan. A JavaScript szintaktikai ellenőrzés és a fájlhivatkozások ellenőrzése megtörtént.

A JSZip és PDF.js licences fájljai a megfelelő mappákban találhatók.

A mappaszinkron tesztje szintetikus fájlkezelőkkel: `node tests/folder-sync.test.js`. Ez nem helyettesíti a valódi Mac/iCloud Drive-próbát.
