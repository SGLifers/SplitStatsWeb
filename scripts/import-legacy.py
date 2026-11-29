"""Build the public pre-P2P archive without merging names with Discord profiles."""
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def build(source):
    boards = {}
    sources = []
    for category, expected in [('stats', 2100), ('ranked', 200)]:
        path = source / (category + '.csv')
        with path.open(encoding='utf-8-sig', newline='') as stream:
            rows = list(csv.DictReader(stream))
        if len(rows) != expected:
            raise ValueError(f'{category}: expected {expected} source rows')
        sources.append({'file':path.name, 'sha256':hashlib.sha256(path.read_bytes()).hexdigest(), 'rows':len(rows)})
        for row in rows:
            if row['category'] != category or row['season'] not in {'all','season_1','season_2'}:
                raise ValueError('Unexpected archive category or period')
            key = '/'.join((category,row['season'],row['leaderboard']))
            board = boards.setdefault(key, {'category':category,'period':row['season'],
                'stat':row['leaderboard'],'recordedAt':row['video_recorded_at'],'rows':[]})
            if board['recordedAt'] != row['video_recorded_at']:
                raise ValueError('A board contains mixed snapshots')
            board['rows'].append({'rank':int(row['rank']), 'displayName':row['player_name'],
                'platform':row['platform'], 'value':int(row['value'])})
    for key, board in boards.items():
        board['rows'].sort(key=lambda row:row['rank'])
        if [row['rank'] for row in board['rows']] != list(range(1,101)):
            raise ValueError(f'{key}: ranks must be exactly 1–100')
        if any(a['value'] < b['value'] for a,b in zip(board['rows'],board['rows'][1:])):
            raise ValueError(f'{key}: values increase within the source ranking')
    expected_boards = {
        f'stats/{period}/{metric}'
        for period in ['all','season_1','season_2']
        for metric in ['royale_wins','mvps','kills','portal_flank_kills','portal_kills','through_portal_kills','teabags']
    } | {f'ranked/{period}/arena_ranked_points' for period in ['season_1','season_2']}
    if set(boards) != expected_boards:
        raise ValueError('Expected the 21 statistics boards and two seasonal ranked boards')
    return {'version':1,'scope':'before_p2p','coverage':'top_100','sources':sources,'boards':list(boards.values())}


if __name__ == '__main__':
    target = ROOT/'data/legacy-leaderboards.json'
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(build(ROOT/'sources/legacy'),ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print('Imported 23 pre-P2P top-100 boards (2,300 rows).')
