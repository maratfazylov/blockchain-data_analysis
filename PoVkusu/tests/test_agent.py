import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch
import app
from engine import recommend

food = ['Помидоры', 'Моцарелла', 'Базилик']


class AgentTests(unittest.TestCase):
    def pick(self, pantry=food, favorites=(), **kw):
        return recommend(app.catalog, pantry, favorites, **kw)

    def test_assets(self):
        self.assertEqual(len(app.ids), 48)
        for r in app.catalog:
            self.assertTrue((app.ROOT / 'static' / 'photos' / f"{r['id']}.webp").is_file())
            self.assertGreater(len(r['steps']), 1)

    def test_caprese(self):
        result = self.pick()
        self.assertEqual(result[0]['id'], 9)
        self.assertEqual(result[0]['score'], 88.33)
        self.assertEqual(result[1]['missing'], ['Хлеб'])
        self.assertEqual(result[1]['score'], 66.67)

    def test_shopping(self):
        self.assertEqual(len(self.pick(ready=True)), 1)
        self.assertEqual({r['id'] for r in self.pick(food + ['Хлеб'], ready=True)}, {9, 41})

    def test_no_match(self):
        self.assertEqual(self.pick(ready=True, exclude='Базилик'), [])
        self.assertEqual(self.pick([], ready=True), [])

    def test_limits(self):
        self.assertEqual([x['id'] for x in self.pick(category='Салаты', minutes=10,
                                                     exclude='Манго')], [9])

    def test_preferences(self):
        item = next(x for x in self.pick(favorites=[9]) if x['id'] == 41)
        self.assertEqual(item['affinity'], 7.5)
        self.assertEqual(len(self.pick(favorites=[9], saved=True)), 1)

    def test_storage(self):
        with TemporaryDirectory() as tmp, patch.object(app, 'DB', Path(tmp)/'test.db'):
            state = dict(favorites=[9], pantry=food, cart=['Хлеб'])
            app.database(state)
            self.assertEqual(app.database(), state)
            with self.assertRaises(ValueError):
                app.database(dict(state, favorites=[10000]))
            self.assertEqual(app.database(), state)


if __name__ == '__main__':
    unittest.main()
