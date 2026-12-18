"""Агент с правилами отбора и ранжированием по нескольким критериям."""


def recommend(catalog, pantry, favorites, category='', minutes=0, exclude='',
              ready=False, order='match', saved=False):
    pantry, favorites = set(pantry), set(favorites)
    liked = [set(r['ingredients']) for r in catalog if r['id'] in favorites]
    results = []
    for r in catalog:
        items = set(r['ingredients'])
        if saved and r['id'] not in favorites:
            continue
        if category and r['category'] != category:
            continue
        if (minutes and r['minutes'] > minutes) or exclude in items:
            continue
        missing = [k for k in r['ingredients'] if k not in pantry]
        found = len(items) - len(missing)
        if ready and missing:
            continue
        coverage = found / len(items)
        # Сходство Жаккара с ближайшим избранным блюдом.
        affinity = max((len(items & f) / len(items | f) for f in liked), default=0)
        speed = max(0, 1 - r['minutes'] / 60)
        score = 80 * coverage + 10 * affinity + 10 * speed
        results.append(dict(id=r['id'], missing=missing, found=found,
                            cover=round(100 * coverage), score=round(score, 2),
                            affinity=round(10 * affinity, 2), speed=round(10 * speed, 2),
                            minutes=r['minutes']))
    if order == 'time':
        results.sort(key=lambda x: (x['minutes'], -x['score']))
    elif order == 'few':
        results.sort(key=lambda x: (len(x['missing']), -x['score']))
    elif pantry or favorites:
        results.sort(key=lambda x: (bool(x['missing']), -x['score'], x['minutes']))
    return results
