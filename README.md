# Tatrarian

Eksploracja całych Tatr w przeglądarce, na modelu terenu z lotniczego skaningu laserowego.

```sh
npm ci
npm run dev        # podgląd
npm run build      # statyczna strona w dist/
npm test
pipeline/run.sh    # odbudowa danych w public/data (Python z GDAL i numpy)
```

Surowe dane (ok. 250 GB w szczycie podczas rozpakowywania) trafiają do `$TATRARIAN_RAW` (domyślnie `raw/`).

## Sterowanie

Cztery tryby: lis i turysta (na ziemi i w wodzie), orzeł (w powietrzu) oraz duch, którego zwierzęta nie widzą. `F` przełącza je po kolei.

| Klawisz | Działanie |
| --- | --- |
| przeciągnięcie myszą | rozglądanie się |
| `W S A D`, strzałki | ruch |
| `Shift` | szybciej |
| `1` `2` `3`, kółko | odległość kamery |
| `Spacja` | skok (lis, turysta), w górę (orzeł, duch) |
| `Q` `E` | w dół i w górę; orzeł siada, gdy zejdzie `Q` do ziemi |
| `M`, kliknięcie mapy | powiększenie mapy; na dużej kliknięcie przenosi w wybrane miejsce, `×` lub `Esc` ją zmniejsza |
| kliknięcie | nazwa miejsca, zwierzęcia lub kwiatu |

„Nazwy” otwierają wybór rodzajów miejsc i ich liczby. Przycisk w środku zegara zatrzymuje i puszcza czas razem z pogodą.

Miesiąc zmienia wysokość śniegu, kolory lasu i łąk oraz kwitnące kwiaty. Co minutę lub dwie w polu widzenia może zejść lawina (tam, gdzie na stromym stoku leży śnieg) albo oberwać się skała.

## Dane

- Teren: GUGiK, numeryczny model terenu; ÚGKK SR, DMR 5.0 (CC BY 4.0), przeliczone na siatkę 5 m
- Wysokość drzew: High Resolution Canopy Height Maps, Meta i World Resources Institute (CC BY 4.0)
- Nazwy, szlaki, wody, pokrycie, budynki: © autorzy OpenStreetMap (ODbL)
- Opisy miejsc: Wikipedia (CC BY-SA 4.0)

Drzewa stoją tam, gdzie wskazuje mapa koron, ale pojedyncze drzewa, kwiaty, głazy i wygląd budynków są wygenerowane.
Tory lawin wynikają z nachylenia stoków w modelu terenu; to ilustracja, nie ocena zagrożenia lawinowego.
Dno stawów jest przybliżone: głębokość rośnie z odległością od brzegu. Szerokość potoków wynika z długości biegu powyżej, a szlaki i nazwy nie zastępują mapy turystycznej.
