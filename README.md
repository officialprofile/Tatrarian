# Tatrarian

Eksploracja całych Tatr w przeglądarce, na modelu terenu z lotniczego skaningu laserowego.

```sh
npm ci
npm run dev        # podgląd
npm run build      # statyczna strona w dist/
npm test
pipeline/run.sh    # odbudowa danych w public/data (Python z GDAL, numpy, scipy i numba)
```

Surowe dane (ok. 250 GB w szczycie podczas rozpakowywania) trafiają do `$TATRARIAN_RAW` (domyślnie `raw/`).

## Sterowanie

Cztery tryby: lis i turysta (na ziemi i w wodzie), orzeł (w powietrzu) oraz duch, którego zwierzęta nie widzą. `F` przełącza je po kolei.

| Klawisz | Działanie |
| --- | --- |
| przeciągnięcie myszą | rozglądanie się |
| `W S A D`, strzałki | ruch |
| `Shift` | szybciej |
| `1` `2` `3`, kółko | odległość kamery; kółkiem można odsunąć ją kilkanaście razy dalej |
| `Spacja` | skok (lis, turysta), w górę (orzeł, duch) |
| `Q` `E` | w dół i w górę |
| `C` | turysta i lis siadają na ziemi, orzeł ląduje; ponownie `C` lub ruch: wstanie, start |
| `M`, kliknięcie mapy | powiększenie mapy; na dużej kliknięcie przenosi w wybrane miejsce, `×` lub `Esc` ją zmniejsza |
| kółko nad mapą | przybliżenie mapy; dużą można przesuwać |
| kliknięcie | nazwa miejsca, zwierzęcia lub kwiatu |
| `Z` | zen: sam widok, bez paneli; `Esc` przywraca panele (tylko z klawiatury) |

Wyszukiwarka i opis miejsca to jeden panel; podróż zaczyna dopiero przycisk „Przenieś”. Kliknięcie zdjęcia powiększa je; strzałki prowadzą do kolejnych zdjęć z artykułu o tym miejscu w polskiej Wikipedii, jeśli są. „Miejsca” otwierają wybór rodzajów miejsc i ich liczby, a oko obok chowa wszystkie naraz. „Szlaki” pozwalają wybrać kolory zanikające z bliska albo stałe; oko obok zabiera kolory, ścieżki zostają. „Teraz w Tatrach” ustawia obecny miesiąc, godzinę i pogodę. Przycisk w środku zegara zatrzymuje i puszcza czas razem z pogodą. Dźwięk jest włączony od początku, ale przeglądarki pozwalają mu zabrzmieć dopiero po pierwszym kliknięciu lub naciśnięciu klawisza.

Miesiąc zmienia wysokość śniegu, kolory lasu i łąk oraz kwitnące kwiaty. Co minutę lub dwie w polu widzenia może zejść lawina (tam, gdzie na stromym stoku leży śnieg) albo oberwać się skała.

## Dane

- Teren: GUGiK, numeryczny model terenu; ÚGKK SR, DMR 5.0 (CC BY 4.0), przeliczone na siatkę 5 m
- Wysokość drzew: High Resolution Canopy Height Maps, Meta i World Resources Institute (CC BY 4.0)
- Nazwy, szlaki, drogi, koleje linowe, wody, pokrycie, budynki: © autorzy OpenStreetMap (ODbL)
- Opisy miejsc: Wikipedia (CC BY-SA 4.0)
- Zdjęcia: Wikimedia Commons, wczytywane stamtąd; autor i licencja są przy każdym zdjęciu
- Obecna pogoda: Open-Meteo (CC BY 4.0)

Drzewa stoją tam, gdzie wskazuje mapa koron, ale pojedyncze drzewa, kwiaty, głazy i wygląd budynków są wygenerowane.
Tory lawin wynikają z nachylenia stoków w modelu terenu; to ilustracja, nie ocena zagrożenia lawinowego.
Przebieg kolei linowych i większość słupów pochodzą z OpenStreetMap; wysokość słupów, zwis lin i wygląd wagoników są obliczone.
Krzyże, kapliczki, wieże, maszty i skocznie stoją tam, gdzie wskazuje OpenStreetMap; ich kształt jest uproszczony.
Koryta potoków są wcięte w model terenu tak, żeby woda płynęła w dół.
Dno stawów jest przybliżone: głębokość rośnie z odległością od brzegu. Szerokość potoków wynika z długości biegu powyżej, a szlaki i nazwy nie zastępują mapy turystycznej.
