import json
import re
import unittest
from pathlib import Path


class ReviewMatrix(unittest.TestCase):
    def test_local_traceability(self):
        root = Path(__file__).resolve().parents[2]
        docs = root / 'docs/engineering'
        book = json.loads((docs / 'capabilities.json').read_text())
        ids = {r['id'] for r in book['inventory']}
        tickets = {r['id']:r for r in book['proposals']}
        rows = [s.split('|')[1:-1] for s in (docs/'review-matrix.md').read_text().splitlines()
                if re.match(r'^\| [0-9]{2} ', s)]
        self.assertCountEqual([r[0].strip() for r in rows], list(tickets))
        for row in rows:
            self.assertEqual(len(row), 5)
            key, task, caps, negative, stop = (s.strip() for s in row)
            self.assertTrue(task and negative and stop)
            self.assertTrue(caps.split() and set(caps.split()) <= ids)
            self.assertIn('review-matrix.md', (root/tickets[key]['path']).read_text())
