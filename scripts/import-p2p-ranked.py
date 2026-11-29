"""Prepare the supplied one-time ranked snapshot; no cloud writes or identity matching."""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'sources/ranked/p2p-2026-11-29.txt'
BOARD_IDS = {'Points':'points', 'Teams':'teams', 'Duels':'duels', 'FFA':'ffa'}


def prepare():
    raw = SOURCE.read_bytes()
    boards = []
    current = None
    for line in raw.decode('utf-8').splitlines():
        if not line.strip():
            continue
        if line.startswith('# '):
            label = line[2:]
            current = {'id':BOARD_IDS[label], 'rows':[]}
            boards.append(current)
            continue
        match = re.fullmatch(r'(\d+)\. (.+) — (-?[\d,]+)(?: pts)?', line)
        if current is None or not match:
            raise ValueError('Invalid snapshot row: ' + line)
        rank, display, value = match.groups()
        annotation = re.fullmatch(r'(.+) \(([^()]+)\)', display)
        row = {'rank':int(rank), 'displayName':annotation[1] if annotation else display,
               'value':int(value.replace(',', ''))}
        if annotation:
            row['annotation'] = annotation[2]
        current['rows'].append(row)
    assert [b['id'] for b in boards] == list(BOARD_IDS.values())
    assert [len(b['rows']) for b in boards] == [43,11,24,1]
    for board in boards:
        assert [r['rank'] for r in board['rows']] == list(range(1,len(board['rows'])+1))
        assert [r['value'] for r in board['rows']] == sorted((r['value'] for r in board['rows']), reverse=True)
    manifest_path = ROOT / 'sources/ranked/p2p-identities.json'
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
        assert manifest['schemaVersion'] == 1 and manifest['sourceSha256'] == hashlib.sha256(raw).hexdigest()
        rows = {(board['id'],row['rank']):row for board in boards for row in board['rows']}
        seen = set()
        for link in manifest['links']:
            slot = (link['board'],link['rank'])
            assert slot not in seen and slot in rows
            seen.add(slot)
            row = rows[slot]
            assert (row['displayName'],row['value']) == (link['displayName'],link['value'])
            assert re.fullmatch(r'[a-f0-9]{32}',link['playerId'])
            row['playerId'] = link['playerId']
    return {'schemaVersion':1, 'source':{'kind':'manual', 'providedOn':'2026-11-29',
            'file':SOURCE.name, 'sha256':hashlib.sha256(raw).hexdigest()}, 'boards':boards}


if __name__ == '__main__':
    output = ROOT / 'data/p2p-ranked.json'
    output.write_text(json.dumps(prepare(),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Prepared 79 supplied ranked rows; names, source ranks and signed values retained.')
