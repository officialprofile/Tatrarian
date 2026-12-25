// Trees of the Tatras: what the forest is made of. from, to: metres above sea level where the tree grows.
export const TREES = {
  spruce: {n: 'Świerk pospolity', latin: 'Picea abies', from: 0, to: 1650,
    d: 'Główne drzewo Tatr. W reglu górnym tworzy prawie czyste bory, w dolnym w XIX wieku sadzono go w miejsce wyciętych buków i jodeł. Korzenie ma płytkie, dlatego halny potrafi położyć całe zbocze.'},
  larch: {n: 'Modrzew europejski', latin: 'Larix decidua', from: 900, to: 1700,
    d: 'Jedyne tutejsze drzewo iglaste, które zrzuca igły na zimę. W październiku złocieje. Rośnie na skalistych zboczach, liczniej po słowackiej stronie.'},
  pine: {n: 'Kosodrzewina', latin: 'Pinus mugo', from: 1450, to: 1900,
    d: 'Krzewiasta sosna, która powyżej granicy lasu tworzy zwarte zarośla. Sprężyste gałęzie uginają się pod śniegiem, a korzenie trzymają glebę na stromych zboczach.'},
  limba: {n: 'Limba', latin: 'Pinus cembra', from: 1300, to: 1750,
    d: 'Sosna górnej granicy lasu, dożywa kilkuset lat. Igły ma zebrane po pięć. Jej nasiona zakopuje na zimę orzechówka, a z zapomnianych wyrastają nowe drzewa.'},
  fir: {n: 'Jodła pospolita', latin: 'Abies alba', from: 0, to: 1250,
    d: 'Razem z bukiem tworzyła dawniej lasy regla dolnego. Płaskie igły mają od spodu dwa białe paski. Szyszki stoją na gałęziach pionowo i rozpadają się jeszcze na drzewie.'},
  beech: {n: 'Buk zwyczajny', latin: 'Fagus sylvatica', from: 0, to: 1250,
    d: 'Drzewo regla dolnego. Buczyny zachowały się głównie na wapieniach i dolomitach. Ma gładką, szarą korę, a jesienią miedziane liście.'},
  sycamore: {n: 'Klon jawor', latin: 'Acer pseudoplatanus', from: 0, to: 1350,
    d: 'Rośnie w reglu dolnym, w wilgotnych dolinach i na kamienistych zboczach. Kora starych drzew łuszczy się płatami.'},
  rowan: {n: 'Jarząb pospolity (jarzębina)', latin: 'Sorbus aucuparia', from: 0, to: 1700,
    d: 'Sięga aż do kosodrzewiny. Szybko zajmuje miejsca, w których wiatr lub kornik otworzył las. Czerwone owoce jesienią i zimą zjadają ptaki.'}
};
// The trees that grow at height h, without the one named.
export const neighbours = (h, but) => Object.keys(TREES).filter(k => k !== but && h >= TREES[k].from && h <= TREES[k].to);
