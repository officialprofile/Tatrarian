// Photographs of a place: those in its article in the Polish Wikipedia, enlarged one after another.
const NOT_PHOTOS = /\b(map|mapa|mapka|location|locator|plan|herb|coat of arms|flag|flaga|logo|icon)\b/i, FREE = /^(cc|public|pd|attribution|fal|gfdl|no restrictions)/i;
const plain = html => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;|\s+/g, ' ').trim();
const nameOf = title => title.slice(title.indexOf(':') + 1).replace(/_/g, ' ');

// first: [file, width, height, author, licence] from places.json; pages: the answer of the Wikipedia API.
// Returns [{small, large, text, href}], first the photograph that is on the card.
export function album(first, pages) {
  const file = encodeURIComponent(first[0]), at = `https://commons.wikimedia.org/wiki/Special:FilePath/${file}`;
  const credit = (author, licence) => ['fot.', author, '·', licence].filter(Boolean).join(' ');
  const list = [{small: `${at}?width=500`, large: `${at}?width=1280`, text: credit(first[3], first[4]), href: `https://commons.wikimedia.org/wiki/File:${file}`}];
  for (const {title, imageinfo: [i] = []} of pages) {
    const name = nameOf(title), meta = i?.extmetadata || {}, licence = plain(meta.LicenseShortName?.value || '');
    if (!i || i.mime !== 'image/jpeg' || i.width < 600 || NOT_PHOTOS.test(name) || !FREE.test(licence) || name === first[0].replace(/_/g, ' ')) continue;
    const author = plain(meta.Artist?.value || '').replace(/^No machine-readable author provided\. (.+?) assumed.*/, '$1');
    list.push({small: i.thumburl || i.url, large: i.thumburl || i.url, text: credit(author.slice(0, 120), licence), href: i.descriptionurl});
  }
  return list;
}

const known = new Map();
function ask(article) {
  if (!known.has(article)) {
    const query = new URLSearchParams({action: 'query', format: 'json', formatversion: 2, origin: '*', redirects: 1, generator: 'images', gimlimit: 50, titles: article,
      prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName', iiurlwidth: 1280});
    known.set(article, fetch(`https://pl.wikipedia.org/w/api.php?${query}`, {signal: AbortSignal.timeout(9000)}).then(r => r.json()).then(a => a.query?.pages || [])
      .catch(() => { known.delete(article); return []; }));
  }
  return known.get(article);
}

// box: the dialog with .photo, .credit, .count, .back, .next, .close
export function createGallery(box) {
  const get = cls => box.querySelector('.' + cls), img = get('photo'), credit = get('credit'), count = get('count'), back = get('back'), next = get('next');
  let list = [], at = 0, before = null, turn = 0;
  function show(k) {
    at = (k + list.length) % list.length;
    const {small, large, text, href} = list[at], mine = ++turn;
    // The small picture is there at once; the large one takes its place when it has arrived.
    img.src = small;
    const full = new Image();
    full.onload = () => { if (mine === turn) img.src = large; };
    full.src = large;
    credit.textContent = text;
    credit.href = href;
    count.textContent = list.length > 1 ? `${at + 1} / ${list.length}` : '';
    back.hidden = next.hidden = list.length < 2;
    if (list.length > 1) new Image().src = list[(at + 1) % list.length].large;
  }
  const close = () => { box.hidden = true; list = []; turn++; img.removeAttribute('src'); before?.focus?.(); };
  const step = d => { if (list.length > 1) show(at + d); };
  back.onclick = () => step(-1);
  next.onclick = () => step(1);
  get('close').onclick = close;
  box.addEventListener('click', e => { if (e.target === box) close(); });
  let from = null;
  box.addEventListener('pointerdown', e => { from = e.clientX; });
  box.addEventListener('pointerup', e => { const d = from === null ? 0 : e.clientX - from; from = null; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); });
  // While it is open the keys belong to it.
  addEventListener('keydown', e => {
    if (box.hidden) return;
    const act = {Escape: close, ArrowLeft: () => step(-1), ArrowRight: () => step(1)}[e.code];
    if (act) { act(); e.preventDefault(); }
    if (act || e.code !== 'Tab' && e.code !== 'Enter' && e.code !== 'Space') e.stopImmediatePropagation();
  }, true);
  return {
    // photo: as in places.json; article: its page in the Polish Wikipedia, if it has one.
    async open(photo, article) {
      before = document.activeElement;
      const mine = list = album(photo, []);
      show(0);
      box.hidden = false;
      get('close').focus({preventScroll: true});
      const pages = article ? await ask(article) : [];
      if (list !== mine || !pages.length) return;
      list = album(photo, pages);
      count.textContent = list.length > 1 ? `${at + 1} / ${list.length}` : '';
      back.hidden = next.hidden = list.length < 2;
    }
  };
}
