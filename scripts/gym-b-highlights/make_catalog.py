"""Generate the Gym B route list (src/data/gymBRoutes.json) from public/media/gym-b/.

Run from the repository root after build.py has written the highlighted images:
    python3 scripts/gym-b-highlights/make_catalog.py
One colour in one photo is one route (IMG_<photo>_<colour>.jpg). Grades come
from GRADES below, read from the start tag beside each route in the original
photo (the tag's dot colour matches the route). Routes whose start tag is not in
the photo were removed as incomplete. Database rows come from migrations 017
and 019; applied migrations are never edited, so a change here needs a new
numbered migration too.
"""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
names = {'yellow': 'Yellow', 'blue': 'Blue', 'pink': 'Pink', 'red': 'Red', 'maroon': 'Maroon', 'green': 'Green',
         'orange': 'Orange', 'black': 'Black', 'spray-wall': 'Spray wall'}
GRADES = {
    '7759': {'blue': 'V6', 'orange': 'V3', 'pink': 'V8', 'yellow': 'V9', 'red': 'V1', 'maroon': 'V2'},
    '7760': {'blue': 'V6', 'green': 'V6', 'pink': 'V3', 'yellow': 'V9', 'red': 'V1', 'maroon': 'V2'},
    '7761': {'blue': 'V5', 'pink': 'V7'},
    '7762': {'black': 'V2', 'blue': 'V4', 'green': 'V3', 'pink': 'V0'},
    '7763': {'black': 'V2', 'green': 'V3'},
    '7764': {'black': 'V2', 'blue': 'V8', 'orange': 'V6'},
    '7765': {'green': 'V1', 'red': 'V9', 'yellow': 'V5'},
    '7766': {'blue': 'V1', 'green': 'V3', 'red': 'V2'},
    '7767': {'black': 'V3', 'green': 'V8', 'pink': 'V2'},
    '7768': {'blue': 'V6', 'green': 'V8', 'orange': 'V4', 'pink': 'V2', 'yellow': 'V1'},
    '7769': {},   # the skeleton route's tag reads "???"
    '7770': {'blue': 'V2', 'orange': 'V8', 'pink': 'V3', 'red': 'V9'},
}
# Masks next to same-colour wall features, or hand-marked holds: ask climbers to confirm.
review = {('7759', 'orange'), ('7759', 'red'), ('7759', 'maroon'), ('7760', 'red'), ('7760', 'maroon'),
          ('7762', 'black'), ('7763', 'black'), ('7764', 'black'), ('7765', 'red'), ('7767', 'black'),
          ('7769', 'red')}
records = []
photos = sorted((root / 'public/media/gym-b').glob('IMG_*.jpg'), key=lambda p: (-int(p.stem.split('_')[1]), p.stem))
for path in photos:
    number, color = path.stem.split('_')[1], path.stem.split('_', 2)[2]
    records.append({
        'id': f'gymb-{number}-{color}', 'gym': 'Gym B', 'name': f'{names[color]} · {number}',
        'grade': GRADES.get(number, {}).get(color, 'Unrated'),
        'version': 'Photo collection', 'archived': False, 'image': f'media/gym-b/{path.name}',
        'sourcePhoto': f'IMG_{number}',
        'reviewNote': 'Highlighted from colour; confirm the holds.' if (number, color) in review else '',
    })
(root / 'src/data/gymBRoutes.json').write_text(json.dumps(records, indent=2, ensure_ascii=False) + '\n')
print(f'{len(records)} Gym B routes, {sum(1 for r in records if r["grade"] != "Unrated")} graded, '
      f'{sum(1 for r in records if r["reviewNote"])} marked for review')
