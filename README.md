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

Trzy tryby: turysta (na ziemi, w wodzie i pod nią, w jaskiniach i budynkach), orzeł (w powietrzu) oraz wolna kamera, którą można też zanurzyć w jeziorze. `F` przełącza je po kolei.

| Klawisz | Działanie |
| --- | --- |
| przeciągnięcie myszą | rozglądanie się |
| `W S A D`, strzałki | ruch |
| `Shift` | szybciej |
| `1` `2` `3`, kółko | odległość kamery; kółkiem można odsunąć ją kilkanaście razy dalej |
| `Spacja` | skok (turysta), w górę (orzeł, wolna kamera) |
| `Q` `E` | w dół i w górę (orzeł, wolna kamera, nurkujący turysta); turysta w wodzie nurkuje klawiszem `Q` |
| `E` | wejście do jaskini, budynku lub namiotu, przed którym stoi turysta, i wyjście |
| `G` | głaskanie zwierzęcia, które stoi obok turysty |
| `C` | turysta siada na ziemi, orzeł ląduje; ponownie `C` lub ruch: wstanie, start |
| `M`, kliknięcie mapy | powiększenie mapy; na dużej kliknięcie przenosi w wybrane miejsce, `×` lub `Esc` ją zmniejsza |
| kółko nad mapą | przybliżenie mapy, na dużej pojawia się wtedy więcej nazw; dużą można przesuwać |
| dwa kliknięcia | opis miejsca, zwierzęcia, rośliny lub rzeczy na dnie jeziora |
| `Z` | zen: sam widok, bez paneli; `Esc` przywraca panele (tylko z klawiatury) |

Wyszukiwarka i opis miejsca to jeden panel; podróż zaczyna dopiero przycisk „Przenieś”. Kliknięcie zdjęcia powiększa je; strzałki prowadzą do kolejnych zdjęć z artykułu o tym miejscu w polskiej Wikipedii, jeśli są. „Miejsca” otwierają wybór rodzajów miejsc i ich liczby, a oko obok chowa wszystkie naraz. Im bardziej znane jest miejsce (odsłony artykułu w polskiej Wikipedii) i im wyżej szczyt wyrasta ponad otoczenie, tym z większej odległości widać jego nazwę; z bliska pojawiają się też drobne turnie i żleby. „Szlaki” pozwalają wybrać, czy kolory zanikają już z daleka, dopiero z bliska, wcale, czy widać je tylko w pobliżu; oko obok zabiera kolory, ścieżki zostają. „Atlas” zbiera 86 gatunków roślin i zwierząt Tatr: „Tu i teraz” pokazuje te, które żyją na tej wysokości w wybranym miesiącu, a karta gatunku mówi, na jakiej wysokości i kiedy go szukać. Przycisk „Pokaż” na karcie prowadzi turystę do najbliższego miejsca, w którym gatunek widać; obraz wraca do zwykłego widoku, gdy turysta ruszy. Po przyjściu w nowe miejsce jego nazwa pokazuje się na chwilę u góry. „Teraz w Tatrach” ustawia obecny miesiąc, godzinę i pogodę. Kropla obok wypuszcza wodę ze wszystkich jezior i rzek: poziom opada, po dnie można chodzić, a drugie kliknięcie wodę przywraca. Przycisk w środku zegara zatrzymuje i puszcza czas razem z pogodą. Kliknięcie głośnika wycisza dźwięk, suwak ustawia głośność. Ptaki i ssaki odzywają się rzadko i z daleka, każdy gatunek w swoim piętrze, miesiącu i porze dnia; we wrześniu i październiku słychać rykowisko. W ciepłe noce od lipca do października na łąkach grają pasikoniki; świerszczy polnych w Tatrach prawie nie ma. Dźwięk jest włączony od początku, ale przeglądarki pozwalają mu zabrzmieć dopiero po pierwszym kliknięciu lub naciśnięciu klawisza.

Turysta może o każdej porze rozpalić ognisko, rozbić namiot i zapalić czołówkę, a przy ognisku upiec kiełbasę. Przy namiocie przycisk „Wejdź” kładzie turystę spać na karimacie; budzi go „Wyjdź” albo pierwszy krok. Zanurkować można wszędzie, gdzie woda sięga powyżej 80 cm. Zwierzęta nie uciekają; ciekawsze same podchodzą, a po chwili odchodzą. Pogłaskać można większe, od lisa wzwyż.

Do siedmiu jaskiń udostępnionych turystom i do budynków z drzwiami prowadzi też przycisk „Wejdź” na karcie miejsca. W jaskini turysta wspina się na progi sam, wystarczy iść. Mapa pokazuje wtedy plan jaskini, a pod wodą głębokość jeziora.

Miesiąc decyduje, czy opady to deszcz, czy śnieg. Zmienia też wysokość śniegu na stokach, kolory lasu i łąk oraz kwitnące kwiaty. Co minutę lub dwie w polu widzenia może zejść lawina (tam, gdzie na stromym stoku leży śnieg), a co kilka minut oberwać się skała; słychać ją tylko z bliska. W oknie informacji można ustawić, jak często schodzą lawiny i spadają skały, ile jest zwierząt i czy na starcie pokazywać klawisze; przeglądarka zapamiętuje ten wybór.

## Dane

- Teren: GUGiK, numeryczny model terenu; ÚGKK SR, DMR 5.0 (CC BY 4.0), przeliczone na siatkę 5 m, w skalistych partiach 2,5 m
- Wysokość drzew: High Resolution Canopy Height Maps, Meta i World Resources Institute (CC BY 4.0)
- Rodzaj drzew (iglaste, liściaste, modrzew): zdjęcia satelitów Copernicus Sentinel-2 z wiosny, lata i jesieni, z archiwum Element 84 na AWS
- Nazwy, szlaki, drogi, koleje linowe, wody, pokrycie, budynki: © autorzy OpenStreetMap (ODbL)
- Opisy miejsc, głębokości stawów, wymiary jaskiń: Wikipedia (CC BY-SA 4.0)
- Skały i nachylenie warstw w jaskiniach: Szczegółowa mapa geologiczna Tatr 1:10 000, Państwowy Instytut Geologiczny – PIB, a dla Jaskini Bielskiej artykuły w czasopiśmie „Aragonit” (Správa slovenských jaskýň)
- Zagłębienia wirowe w Jaskini Mylnej: M. Pluta, G. Siemek, „Landform Analysis” 42, 2023
- Gwiazdy: baza HYG, David Nash (CC BY-SA 4.0)
- Droga Mleczna: Deep Star Maps 2020, NASA/Goddard Space Flight Center Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC
- Atlas roślin i zwierząt: opisy na podstawie polskiej Wikipedii (CC BY-SA 4.0), zakresy wysokości z obserwacji zebranych przez GBIF.org
- Zdjęcia: Wikimedia Commons, wczytywane stamtąd; autor i licencja są przy każdym zdjęciu
- Głosy zwierząt, kroki i szum potoku (Bystra w Zakopanem): nagrania z Freesound, iNaturalist, xeno-canto i Wikimedia Commons; autorzy i licencje (CC0, CC BY, CC BY-SA, domena publiczna) w [public/voices/autorzy.txt](public/voices/autorzy.txt). Pozostałe dźwięki są syntezowane
- Obecna pogoda: Open-Meteo (CC BY 4.0)

Drzewa stoją tam, gdzie wskazuje mapa koron, a z map satelitarnych wynika, czy są iglaste, liściaste, czy to modrzewie. Gatunek pojedynczego drzewa jest dobrany do wysokości, stoku, bliskości potoku i strony Tatr według obserwacji z GBIF. Kwiaty, głazy i wygląd budynków są wygenerowane.
Tory lawin wynikają z nachylenia stoków w modelu terenu; to ilustracja, nie ocena zagrożenia lawinowego.
Przebieg kolei linowych i większość słupów pochodzą z OpenStreetMap; wysokość słupów, zwis lin i wygląd wagoników są obliczone.
Krzyże, kapliczki, wieże, maszty i skocznie stoją tam, gdzie wskazuje OpenStreetMap; ich kształt jest uproszczony.
Koryta potoków są wcięte w model terenu tak, żeby woda płynęła w dół.
Największa głębokość i objętość większości stawów są zmierzone (wykaz w polskiej Wikipedii), ale kształt dna jest modelem dopasowanym do tych dwóch liczb i do stoków nad wodą. Stawy bez pomiarów mają głębokość oszacowaną. Ryby pływają tylko w stawach, w których żyją naprawdę.
Wrak „Syreny” leży w Morskim Oku, ale jego dokładne miejsce nie zostało podane; tutaj jest przybliżone.
Plany jaskiń Mylnej, Raptawickiej, Obłazkowej, Mroźnej i Smoczej Jamy pochodzą z OpenStreetMap, a wysokości między znanymi punktami są obliczone. Dziura ma zgodny z pomiarami przekrój, ale kierunek korytarza wynika tylko z kształtu zbocza. Jaskinia Bielska ma plan schematyczny: zgadza się kolejność i wielkość komór. Rodzaj skały w polskich jaskiniach pochodzi z mapy geologicznej, a nachylenie warstw z pomiarów zaznaczonych na niej w odległości od 66 do 273 m; grubość i kolor warstw są przybliżone.
Gwiazdy i Droga Mleczna stoją tam, gdzie naprawdę widać je z Tatr o wybranej godzinie w wybranym miesiącu. Księżyc wschodzi, wędruje z gwiazdami i zachodzi, ale jego faza zależy tylko od miesiąca: do czerwca przybywa go, potem ubywa.
Wnętrza części schronisk, muzeów i kościołów urządzono według opisów i zdjęć, a schronisk Téryego i Zamkovskiego według planów. Wymiary i wnętrza pozostałych budynków są wymyślone.
Szerokość potoków wynika z długości biegu powyżej, a szlaki i nazwy nie zastępują mapy turystycznej.
