"""Independent source reconciliation, including names, ranks and original values."""
import csv
import hashlib
import json
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]


class LegacyTests(unittest.TestCase):
    def test_every_public_row_matches_the_supplied_csv_without_identity_linkage(self):
        data=json.loads((ROOT/'data/legacy-leaderboards.json').read_text(encoding='utf-8'))
        actual={}
        for board in data['boards']:
            self.assertEqual([r['rank'] for r in board['rows']],list(range(1,101)))
            for row in board['rows']:
                self.assertEqual(set(row),{'rank','displayName','platform','value'})
                key=(board['category'],board['period'],board['stat'],row['rank'])
                self.assertNotIn(key,actual)
                actual[key]=(row['displayName'],row['platform'],row['value'],board['recordedAt'])
        expected={}
        for source in data['sources']:
            path=ROOT/'sources/legacy'/source['file']
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),source['sha256'])
            with path.open(encoding='utf-8-sig',newline='') as f:
                rows=list(csv.DictReader(f))
            self.assertEqual(len(rows),source['rows'])
            for row in rows:
                expected[(row['category'],row['season'],row['leaderboard'],int(row['rank']))]=(row['player_name'],row['platform'],int(row['value']),row['video_recorded_at'])
        self.assertEqual(len(actual),2300)
        self.assertEqual(len(data['boards']),23)
        self.assertEqual(actual,expected)
