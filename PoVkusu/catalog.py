"""Импорт интернет-данных и локальной русской редакции."""
import json
import re
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'
URL = 'https://dummyjson.com/recipes?limit=0'
SOURCE = DATA / 'source.json'


def recipes(raw=None):
    rows = json.loads(raw if raw else SOURCE.read_bytes())['recipes']
    source = {r['id']: r for r in rows}
    for line in (DATA / 'recipes.txt').read_text(encoding='utf-8').splitlines():
        key, title, group, items, *steps = line.split('|')
        item = source[int(key)]
        parts = [re.split(r' (?=[0-9½])', s, maxsplit=1) for s in items.split(',')]
        yield dict(id=item['id'], title=title, category=group,
                   minutes=item['prepTimeMinutes'] + item['cookTimeMinutes'],
                   cuisine=item['cuisine'], original=item['name'],
                   ingredients=dict(parts), steps=steps)


if __name__ == '__main__':
    # Обновление выполняется только по явной команде. Данные проверяются до замены.
    with urlopen(URL, timeout=25) as response:
        payload = response.read()
    rows = list(recipes(payload))
    old = {r['id']: r['original'] for r in recipes()}
    if old != {r['id']: r['original'] for r in rows}:
        raise ValueError('Изменились идентификаторы блюд. Старый файл сохранён.')
    tmp = SOURCE.with_suffix('.tmp')
    tmp.write_bytes(payload)
    tmp.replace(SOURCE)
    print('Данные обновлены. Перезапустите приложение.')
