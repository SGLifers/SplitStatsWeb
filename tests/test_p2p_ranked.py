"""Reconcile every prepared ranked row against the supplied manual snapshot."""
import hashlib
import json
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]


class RankedSnapshotTests(unittest.TestCase):
    def test_all_supplied_ranks_names_annotations_and_signed_scores_are_retained(self):
        source=(ROOT/'sources/ranked/p2p-2026-11-29.txt').read_bytes()
        prepared=json.loads((ROOT/'data/p2p-ranked.json').read_text(encoding='utf-8'))
        self.assertEqual(prepared['source']['sha256'],hashlib.sha256(source).hexdigest())
        expected={};rows=None
        for line in source.decode('utf-8').splitlines():
            if not line: continue
            if line.startswith('# '): rows=expected.setdefault(line[2:].lower(),[]);continue
            left,right=line.rsplit(' — ',1)
            rank,name=left.split('. ',1)
            row={'rank':int(rank),'displayName':name,'value':int(right.removesuffix(' pts').replace(',',''))}
            if name.endswith(')'):
                row['displayName'],annotation=name.rsplit(' (',1);row['annotation']=annotation[:-1]
            rows.append(row)
        self.assertEqual({b['id']:b['rows'] for b in prepared['boards']},expected)
        self.assertEqual([len(b['rows']) for b in prepared['boards']],[43,11,24,1])
