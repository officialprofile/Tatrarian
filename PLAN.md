# Tatrarian: plan

> Aktualizacja: aplikacja powstała od zera, bez sierra-water; siatka terenu ma 5 m w całych Tatrach, do wyboru są lis, orzeł, turysta i duch, głosy zwierząt i potoku to nagrania, pozostałe dźwięki są syntezowane. Aktualny opis: README.md.

Przeglądarkowa eksploracja Tatr na prawdziwym modelu terenu z lotniczego skaningu (LiDAR). Statyczna strona na GitHub Pages, bez serwera.

## 1. Co bierzemy z sierra-water

Dolina w sierra-water jest wymyślona. Teren to funkcja `ground(x,z)` w `src/world.js`, zbudowana wokół jednej rzeki o długości 460 m, i importuje ją większość modułów. Podmienić samego terenu się nie da. Tatrarian to osobna aplikacja (three.js r180 i Vite, jak w sierra-water), do której przenosimy wybrane części.

| Bierzemy | Po co |
| --- | --- |
| `sky.js`, `sun.js`, `solar.js`, chmury | niebo, słońce, pora dnia |
| `lake-optics.js`, spektrum fal, fragmenty shadera wody | stawy |
| atlas drzew, pomysły z `forest.js` i `crowns.js` | świerki i kosodrzewina |
| tekstury skał, żwiru i trawy (Poly Haven, CC0) | zbliżenia |
| część `audio.js` (wiatr, woda) | dźwięk |

Nie bierzemy: solvera rzeki, łódek, wiru, zatopionego miasta, wyścigu.

Licencje: kod MIT, grafika CC BY 4.0. Wymagane przypisanie „Sierra Water by Rehan”.

## 2. Skąd dane

| Dane | Źródło | Rozdzielczość | Licencja | Sprawdzone 24.12.2026 |
| --- | --- | --- | --- | --- |
| Teren, Polska | GUGiK NMT, WCS `mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF` | 1 m | bezpłatne (usługa: „Fees: none”) | pobrany 1 km² Morskiego Oka, 4 MB, 5 s |
| Teren, Słowacja | ÚGKK SR, DMR 5.0, [gku.sk](https://www.gku.sk/gku/produkty-sluzby/na-stiahnutie/zbgis.html) | 1 m | CC BY 4.0 | strona i archiwum dostępne |
| Szlaki, szczyty, stawy, schroniska | OpenStreetMap (Overpass) | wektor | ODbL | 230 relacji szlaków pieszych w obszarze |
| Ortofotomapa (opcja) | GUGiK WMTS | ok. 25 cm | do potwierdzenia | usługa odpowiada i ma CORS |
| Wysokość roślin (opcja) | GUGiK NMPT i ÚGKK DMP 1.0, minus teren | 1 m | jak teren | pokrycie Tatr polskich niesprawdzone |

Uwagi:

- **WCS GUGiK nie wysyła nagłówka CORS.** Przeglądarka nie pobierze terenu na żywo. Kafle przygotowujemy raz, offline, i wrzucamy do repozytorium.
- **Układ wysokości.** Polski GeoTIFF jest w KRON86. Po słowackiej stronie bierzemy wariant S-JTSK + Bpv. Wariant ETRS89 ma wysokości elipsoidalne, przesunięte o około 40 m.
- **Słowackie pobieranie.** Całość to ZIP 184 GB, a GeoTIFF w środku jest skompresowany (151 GB), więc nie da się wyciąć fragmentu zdalnie. Dwie drogi:
  1. eksport w [MAPKA → Terén](https://zbgis.skgeodesy.sk/mapka/sk/teren/export), do 400 km² na raz; dla Tatr 2 eksporty, ręcznie w przeglądarce;
  2. skrypt pobiera całe archiwum na dysk, wycina Tatry i usuwa resztę.
- **Dna stawów.** LiDAR widzi lustro wody. Otwartego modelu dna nie znalazłem. Dno generujemy z linii brzegowej i opublikowanej głębokości maksymalnej, więc jest przybliżone.
- Dla porównania globalne DEM (Copernicus GLO-30) mają 30 m. Grań i żleby się w nich zlewają.

## 3. Lekkość

Zmierzone na prawdziwych kaflach 1 × 1 km (PNG 16-bit, krok wysokości 5 cm):

| Rozdzielczość | Staw i dolina | Stromy teren |
| --- | --- | --- |
| 1 m | 492 KB | 837 KB |
| 2 m | 160 KB | 256 KB |
| 4 m | 51 KB | 76 KB |
| 8 m | 16 KB | 22 KB |

Obszar: 19,75–20,30° E, 49,12–49,30° N, około 800 km².

| Warstwa | Gdzie | Szacowany rozmiar | Kiedy się ładuje |
| --- | --- | --- | --- |
| 32 m | całość | ok. 1–2 MB | na starcie |
| 8 m | całość | ok. 18 MB | kaflami, w pobliżu kamery |
| 2 m | ok. 150 km² (Morskie Oko, Pięć Stawów, Gąsienicowa, Rysy, Gerlach) | ok. 40 MB | tylko z bliska |

Cele: start poniżej 5 MB, cała strona poniżej 150 MB. Limit GitHub Pages to 1 GB strony i miękkie 100 GB transferu miesięcznie ([dokumentacja](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)). 1 m w całym obszarze (ok. 500 MB) pomijamy.

Przeglądarka nie odczyta 16-bitowego PNG przez canvas bez utraty precyzji. Format docelowy to skompresowana tablica Int16 (różnice sąsiednich wartości, gzip, `DecompressionStream`). Rozmiary powinny być zbliżone do tabeli, do sprawdzenia w etapie 0.

## 4. Architektura

```
tatrarian/
  pipeline/   Python + GDAL: pobranie → scalenie PL+SK → kafle → wektory OSM
  public/     gotowe kafle i JSON (to trafia na Pages)
  src/        three.js: teren LOD, niebo, woda, las, szlaki, kamera, UI
  tests/
  .github/workflows/pages.yml
raw/          surowe GeoTIFF i pośrednie (poza gitem)
```

- Wspólny układ: płaskie metry PL-1992 (EPSG:2180), dane słowackie przeliczone do niego.
- Teren: drzewo czwórkowe kafli, dekodowanie w Web Workerze, „fartuchy” na łączeniach.
- Kolor terenu: liczony z wysokości, nachylenia i pokrycia z OSM. Ortofotomapa jako przełącznik, jeśli licencja na to pozwoli.

## 5. Funkcje pierwszej wersji

- Lot swobodny i chodzenie po terenie, przyciąganie do szlaku.
- Szlaki w kolorach PTTK, nazwy i wysokości szczytów, stawy, schroniska.
- Skok do miejsca z listy.
- Pora dnia i roku z prawdziwym położeniem słońca.
- Profil wysokości wybranego szlaku, minimapa.
- Sterowanie myszą, klawiaturą i dotykiem. Panele zawierają same kontrolki.

## 6. Etapy

| Etap | Zakres | Sprawdzenie |
| --- | --- | --- |
| 0 | 5 × 5 km wokół Morskiego Oka, kafle, prosty podgląd, publikacja na Pages | wysokości w znanych punktach ±2 m; strona działa z adresu `github.io` |
| 1 | całe Tatry, scalenie PL i SK, LOD | szew na grani granicznej bez uskoku > 1 m; Gerlach 2655 m ±2; budżet rozmiaru |
| 2 | szlaki, szczyty, stawy, schroniska, skok do miejsca | liczby obiektów zgodne z OSM; szlaki leżą na terenie |
| 3 | niebo, słońce, woda, las, dźwięk z sierra-water | płynność na laptopie ze zintegrowaną grafiką i na telefonie |
| 4 | chodzenie, profil szlaku, minimapa | testy sterowania na desktopie i dotyku |

## 7. Do decyzji

1. Zakres: całe Tatry (rekomendowane) czy tylko polska strona na początek?
2. Słowackie dane: eksport ręczny w MAPKA czy skrypt pobierający 184 GB (rekomendowane, powtarzalne)?
3. Charakter: spokojna eksploracja (rekomendowane) czy także elementy gry, np. zdobywanie szczytów?
