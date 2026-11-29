"""Generate the Gym B catalog (frontend JSON + migration 017) from public/media/gym-b/.

Run from the repository root after build.py has written the highlighted images:
    python3 scripts/gym-b-highlights/make_catalog.py
One colour in one photo is one route (IMG_<photo>_<colour>.jpg). Grades are
Unrated until the team supplies them. Do not edit migration 017 after it has
been applied anywhere; add a new numbered migration for corrections.
"""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
names = {'yellow': 'Yellow', 'blue': 'Blue', 'pink': 'Pink', 'red': 'Red', 'green': 'Green',
         'orange': 'Orange', 'black': 'Black', 'spray-wall': 'Spray wall'}
# Masks next to same-colour wall features, or hand-marked holds: ask climbers to confirm.
review = {('7759', 'orange'), ('7759', 'red'), ('7760', 'red'), ('7761', 'green'), ('7761', 'black'),
          ('7762', 'black'), ('7763', 'red'), ('7763', 'black'), ('7764', 'red'), ('7764', 'black'),
          ('7765', 'red'), ('7767', 'black'), ('7769', 'red'), ('7769', 'green')}
records = []
photos = sorted((root / 'public/media/gym-b').glob('IMG_*.jpg'), key=lambda p: (-int(p.stem.split('_')[1]), p.stem))
for path in photos:
    number, color = path.stem.split('_')[1], path.stem.split('_', 2)[2]
    records.append({
        'id': f'gymb-{number}-{color}', 'gym': 'Gym B', 'name': f'{names[color]} · {number}', 'grade': 'Unrated',
        'version': 'Photo collection', 'archived': False, 'image': f'media/gym-b/{path.name}',
        'sourcePhoto': f'IMG_{number}',
        'reviewNote': 'Highlighted from colour; confirm the holds.' if (number, color) in review else '',
    })
(root / 'src/data/gymBRoutes.json').write_text(json.dumps(records, indent=2, ensure_ascii=False) + '\n')
q = lambda s: "'" + s.replace("'", "''") + "'"
sql = ['-- Gym B route photos (same style as Movement Fishtown, migration 008): one colour per photo is one route.',
       '-- Images: public/media/gym-b/. Stable IDs preserve user uploads and bookmarks.',
       "INSERT INTO gyms (id, name, location_label) VALUES ('gym-b', 'Gym B', 'West District') ON CONFLICT (id) DO NOTHING;"]
for r in records:
    sql.append('INSERT INTO routes (id,gym_id,name,grade,set_label,archived) VALUES ('
               + ','.join(map(q, [r['id'], 'gym-b', r['name'], r['grade'], r['version']])) + ',false) ON CONFLICT (id) DO NOTHING;')
    sql.append('INSERT INTO route_media (id,route_id,kind,storage_key,is_primary) VALUES ('
               + ','.join(map(q, [r['id'] + '-wall', r['id'], 'wall_image', r['image']])) + ',true) ON CONFLICT (id) DO NOTHING;')
(root / 'backend/db/migrations/017_gym_b_route_photos.sql').write_text('\n'.join(sql) + '\n')
print(f'{len(records)} Gym B routes, {sum(1 for r in records if r["reviewNote"])} marked for review')
