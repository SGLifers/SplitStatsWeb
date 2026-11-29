"""Publish validated race times as all-time course boards, preserving source ranks."""
import csv
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
COURSES = set('abyss academy bypass containment core drought_onslaught eden foregone_destruction fracture_onslaught frontier glacier_onslaught grit hammerhead inferno_onslaught karman_station oasis outskirts_onslaught ozone runway sanctum_onslaught simulation_anomaly simulation_charlie simulation_divide simulation_faceoff simulation_hectic simulation_moshpit stadium_v2 terra_13 trihard zenith'.split())


def course_id(value):
    value = re.sub(r'\s+', '_', value.strip().lower().replace('[','').replace(']',''))
    return {'terra13':'terra_13'}.get(value,value)


def build(path):
    boards = {}
    with path.open(encoding='utf-8-sig', newline='') as f:
        rows = list(csv.DictReader(f))
    if len(rows) != 3000:
        raise ValueError('Expected 3,000 validated source race rows')
    timestamps = {row['video_recorded_at'] for row in rows}
    if len(timestamps) != 1:
        raise ValueError('Race snapshot timestamps disagree')
    for row in rows:
        total = Decimal(row['time_seconds']) * 100
        if not total.is_finite() or total <= 0 or total != total.to_integral_value():
            raise ValueError('Race times must be positive, exact centiseconds')
        value = int(total)
        minutes, remainder = divmod(value, 6000)
        seconds, hundredths = divmod(remainder, 100)
        if row['time'] != f'{minutes:02d}:{seconds:02d}.{hundredths:02d}':
            raise ValueError('Formatted race time disagrees with source seconds')
        boards.setdefault(course_id(row['map']), []).append({'rank':int(row['rank']),
            'displayName':'@TV' if row['player']=="'@TV" else row['player'],
            'time':row['time'], 'centiseconds':value})
    if set(boards) != COURSES:
        raise ValueError('Expected all 30 validated race courses')
    courses = []
    for key, values in sorted(boards.items()):
        values.sort(key=lambda row:row['rank'])
        if [row['rank'] for row in values] != list(range(1,101)):
            raise ValueError(f'{key}: ranks must be exactly 1–100')
        if any(a['centiseconds'] > b['centiseconds'] for a,b in zip(values,values[1:])):
            raise ValueError(f'{key}: race times must be fastest first')
        label = ' '.join(part.upper() if part == 'v2' else part.capitalize() for part in key.split('_'))
        courses.append({'id':key, 'label':label, 'rows':values})
    return {'version':1, 'scope':'all_time', 'coverage':'top_100',
        'recordedAt':next(iter(timestamps)),
        'source':{'file':path.name, 'sha256':hashlib.sha256(path.read_bytes()).hexdigest(), 'rows':len(rows)},
        'courses':courses}


if __name__ == '__main__':
    value = build(ROOT/'sources/legacy/races.csv')
    (ROOT/'data/race-leaderboards.json').write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print('Imported 30 all-time race boards (3,000 rows).')
