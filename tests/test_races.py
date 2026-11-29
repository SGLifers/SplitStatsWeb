"""Reconcile all published race times to the completed, validated CSV export."""
import csv
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class RaceTests(unittest.TestCase):
    def test_every_race_row_preserves_source_rank_name_and_exact_time(self):
        data=json.loads((ROOT/'data/race-leaderboards.json').read_text(encoding='utf-8'))
        source=ROOT/'sources/legacy'/data['source']['file']
        self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(),data['source']['sha256'])
        self.assertEqual(data['scope'],'all_time')
        self.assertEqual(data['source']['rows'],3000)
        self.assertEqual(len(data['courses']),30)
        actual={}
        for course in data['courses']:
            self.assertEqual([r['rank'] for r in course['rows']],list(range(1,101)))
            self.assertNotIn('season',course)
            for row in course['rows']:
                self.assertEqual(set(row),{'rank','displayName','time','centiseconds'})
                key=(course['id'],row['rank'])
                self.assertNotIn(key,actual)
                actual[key]=(row['displayName'],row['time'],row['centiseconds'])
            times=[r['centiseconds'] for r in course['rows']]
            self.assertEqual(times,sorted(times))
        with source.open(encoding='utf-8-sig',newline='') as stream:
            rows=list(csv.DictReader(stream))
        source_ids={c['label'].upper().replace(' ONSLAUGHT',' [ONSLAUGHT]').replace('TERRA 13','TERRA13'):c['id'] for c in data['courses']}
        expected={(source_ids[r['map']],int(r['rank'])):('@TV' if r['player']=="'@TV" else r['player'],r['time'],int(Decimal(r['time_seconds'])*100)) for r in rows}
        self.assertEqual(len(actual),3000)
        self.assertEqual(actual,expected)
        self.assertEqual({r['video_recorded_at'] for r in rows},{data['recordedAt']})

    def test_confirmed_spreadsheet_escape_is_removed_from_display_text(self):
        data=json.loads((ROOT/'data/race-leaderboards.json').read_text(encoding='utf-8'))
        names=[r['displayName'] for c in data['courses'] for r in c['rows']]
        self.assertEqual(names.count('@TV'),12)
        self.assertNotIn("'@TV",names)
