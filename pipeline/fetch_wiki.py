#!/usr/bin/env python3
"""Add short descriptions from the Polish Wikipedia (CC BY-SA 4.0) to places.json."""
import json, os, time, urllib.error, urllib.parse, urllib.request
from config import OUT, RAW

UA = {'User-Agent': 'tatrarian-pipeline/0.1 (educational map project)'}


def api(host, **q):
    url = f'https://{host}/w/api.php?' + urllib.parse.urlencode({**q, 'format': 'json'})
    for attempt in range(8):
        time.sleep(1)                                    # stay well under the rate limit
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            print(host, e.code, flush=True)
            time.sleep(int(e.headers.get('Retry-After') or 10 * (attempt + 1)))
        except OSError as e:
            print(host, e, flush=True)
            time.sleep(10 * (attempt + 1))
    raise SystemExit('Wikimedia API unreachable')


def chunks(seq, n):
    for i in range(0, len(seq), n):
        yield seq[i:i + n]


def main():
    places = json.load(open(os.path.join(OUT, 'places.json')))
    title = {}                                           # place index -> Polish article
    by_wd = {}
    for i, p in enumerate(places):
        wp = p.get('wp', '')
        if wp.startswith('pl:'):
            title[i] = wp[3:].split('#')[0]
        elif p.get('wd'):
            by_wd.setdefault(p['wd'], []).append(i)
    links = os.path.join(RAW, 'wikidata.json')            # both caches survive rebuilds
    article = json.load(open(links)) if os.path.exists(links) else {}
    for ids in chunks(sorted(set(by_wd) - set(article)), 50):
        data = api('www.wikidata.org', action='wbgetentities', ids='|'.join(ids),
                   props='sitelinks', sitefilter='plwiki')
        found = data.get('entities', {})
        article.update({q: found.get(q, {}).get('sitelinks', {}).get('plwiki', {}).get('title', '') for q in ids})
        json.dump(article, open(links, 'w'), ensure_ascii=False)
    for q, where in by_wd.items():
        if article.get(q):
            title.update(dict.fromkeys(where, article[q]))
    cache = os.path.join(RAW, 'wiki.json')
    text = json.load(open(cache)) if os.path.exists(cache) else {}
    for p in places:
        if 'd' in p:
            text[p['wiki']] = [p['wiki'], p['d']]
    for names in chunks(sorted(set(title.values()) - set(text)), 20):
        data = api('pl.wikipedia.org', action='query', prop='extracts', exintro=1, explaintext=1,
                   exsentences=3, exlimit=20, redirects=1, titles='|'.join(names))['query']
        alias = {}
        for step in ('normalized', 'redirects'):
            for r in data.get(step, []):
                alias[r['from']] = r['to']
        pages = {p['title']: p.get('extract', '') for p in data['pages'].values()}
        for n in names:
            t = n
            while t in alias:
                t = alias[t]
            if pages.get(t):
                text[n] = (t, pages[t].strip())
        json.dump(text, open(cache, 'w'), ensure_ascii=False)
    for i, p in enumerate(places):
        p.pop('wp', None)
        p.pop('wd', None)
        if title.get(i) in text:
            p['wiki'], p['d'] = text[title[i]]
    with open(os.path.join(OUT, 'places.json'), 'w') as f:
        json.dump(places, f, ensure_ascii=False, separators=(',', ':'))
    print('described', sum('d' in p for p in places), 'of', len(places))


if __name__ == '__main__':
    main()
