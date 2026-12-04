"""Private climbing calendar, with recorded gym visits, sends and photos."""
from datetime import date, datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from ..auth import current_session
from ..database import database

router = APIRouter(prefix='/api/me/climbing-log')
MAX_PHOTO_BYTES = 5 * 1024 * 1024


@router.get('')
def calendar(year: int = Query(ge=2000, le=9998), session=Depends(current_session)):
    owner = session['id']
    start, end = date(year, 1, 1), date(year + 1, 1, 1)
    with database() as db:
        entries = db.execute("""
            SELECT l.id, l.day, l.gym_id, g.name AS gym, l.route_id,
                   r.name AS route, r.grade, (l.photo_type IS NOT NULL) AS has_photo
            FROM climbing_log l JOIN gyms g ON g.id=l.gym_id
            LEFT JOIN routes r ON r.id=l.route_id
            WHERE l.owner_id=%s AND l.day >= %s AND l.day < %s
            ORDER BY l.day DESC, l.id
        """, (owner, start, end)).fetchall()
        # These are upload dates. A video does not establish when the climb happened.
        uploads = db.execute("""
            SELECT (v.created_at AT TIME ZONE 'UTC')::date AS day, g.name AS gym,
                   count(*) AS count, count(DISTINCT v.route_id) AS routes
            FROM user_videos v JOIN routes r ON r.id=v.route_id JOIN gyms g ON g.id=r.gym_id
            WHERE v.owner_id=%s AND v.created_at >= %s AND v.created_at < %s
            GROUP BY day, g.name ORDER BY day DESC, g.name
        """, (owner, datetime(year, 1, 1, tzinfo=timezone.utc),
              datetime(year + 1, 1, 1, tzinfo=timezone.utc))).fetchall()
        first_visits = db.execute("""
            SELECT gym_id, min(day) AS day FROM climbing_log
            WHERE owner_id=%s GROUP BY gym_id
        """, (owner,)).fetchall()
        years = db.execute("""
            SELECT extract(year FROM day)::int AS year FROM climbing_log WHERE owner_id=%s
            UNION
            SELECT extract(year FROM created_at AT TIME ZONE 'UTC')::int FROM user_videos WHERE owner_id=%s
            ORDER BY year DESC
        """, (owner, owner)).fetchall()
    return {'entries': entries, 'uploads': uploads, 'first_visits': first_visits,
            'years': [row['year'] for row in years]}



class ChallengeRequest(BaseModel):
    gym_id: str = Field(min_length=1, max_length=150)
    grade: str | None = Field(default=None, max_length=100)


def active_challenge(db, owner):
    return db.execute("""
        SELECT c.id, c.route_id, r.gym_id, r.name AS route, r.grade, g.name AS gym
        FROM climbing_challenges c
        JOIN routes r ON r.id=c.route_id JOIN gyms g ON g.id=r.gym_id
        WHERE c.owner_id=%s AND c.completed_at IS NULL
    """, (owner,)).fetchone()


def lock_challenge(db, owner):
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
               (f'climbing-challenge:{owner}',))


@router.get('/challenge')
def get_challenge(session=Depends(current_session)):
    with database() as db:
        return {'challenge': active_challenge(db, session['id'])}


@router.post('/challenge')
def start_challenge(request: ChallengeRequest, session=Depends(current_session)):
    owner = session['id']
    with database() as db:
        lock_challenge(db, owner)
        current = active_challenge(db, owner)
        if current:
            return {'challenge': current}
        route = db.execute("""
            SELECT r.id FROM routes r
            WHERE r.gym_id=%s AND NOT r.archived AND r.id<>'r2'
              AND (%s::text IS NULL OR r.grade=%s)
              AND NOT EXISTS (
                  SELECT 1 FROM climbing_challenges c WHERE c.owner_id=%s AND c.route_id=r.id
              )
            ORDER BY random()
            LIMIT 1
        """, (request.gym_id, request.grade, request.grade, owner)).fetchone()
        if not route:
            raise HTTPException(409, 'No new challenges match this gym and grade. Try another grade or gym.')
        db.execute('INSERT INTO climbing_challenges (id,owner_id,route_id) VALUES (%s,%s,%s)',
                   (uuid4(), owner, route['id']))
        return {'challenge': active_challenge(db, owner)}


@router.post('/challenge/{challenge_id}/complete')
def complete_challenge(challenge_id: UUID, session=Depends(current_session)):
    owner = session['id']
    with database() as db:
        lock_challenge(db, owner)
        challenge = db.execute("""
            SELECT c.route_id, c.completed_at, r.gym_id FROM climbing_challenges c
            JOIN routes r ON r.id=c.route_id WHERE c.id=%s AND c.owner_id=%s
        """, (challenge_id, owner)).fetchone()
        if not challenge:
            raise HTTPException(404, 'Challenge not found.')
        if challenge['completed_at'] is None:
            now = datetime.now(timezone.utc)
            db.execute('INSERT INTO climbing_log (id,owner_id,day,gym_id,route_id) VALUES (%s,%s,%s,%s,%s)',
                       (uuid4(), owner, now.date(), challenge['gym_id'], challenge['route_id']))
            db.execute('UPDATE climbing_challenges SET completed_at=%s WHERE id=%s', (now, challenge_id))
        return {'challenge': active_challenge(db, owner)}


def photo_content_type(data: bytes) -> str:
    if data.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'image/webp'
    raise HTTPException(415, 'Choose a JPEG, PNG, or WebP photo.')


@router.post('', status_code=201)
def add_entry(
    entry_id: UUID = Form(),
    day: date = Form(),
    gym_id: str = Form(max_length=150),
    route_id: str | None = Form(default=None, max_length=150),
    photo: UploadFile | None = None,
    session=Depends(current_session),
):
    if day.year < 2000 or day > datetime.now(timezone.utc).date():
        raise HTTPException(422, 'Choose a climbing date from 2000 through today (UTC).')
    photo_data = photo_type = None
    if photo is not None:
        photo_data = photo.file.read(MAX_PHOTO_BYTES + 1)
        if len(photo_data) > MAX_PHOTO_BYTES:
            raise HTTPException(413, 'Climbing photos must be 5 MB or smaller.')
        photo_type = photo_content_type(photo_data)
    with database() as db:
        if not db.execute('SELECT 1 FROM gyms WHERE id=%s', (gym_id,)).fetchone():
            raise HTTPException(422, 'Choose an existing gym.')
        if route_id and not db.execute(
            'SELECT 1 FROM routes WHERE id=%s AND gym_id=%s', (route_id, gym_id),
        ).fetchone():
            raise HTTPException(422, 'Choose a route at the selected gym.')
        row = db.execute("""
            INSERT INTO climbing_log(id, owner_id, day, gym_id, route_id, photo_type, photo_data)
            VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING RETURNING id
        """, (entry_id, session['id'], day, gym_id, route_id or None, photo_type, photo_data)).fetchone()
        if row is None and not db.execute(
            'SELECT 1 FROM climbing_log WHERE id=%s AND owner_id=%s', (entry_id, session['id']),
        ).fetchone():
            raise HTTPException(409, 'Could not save this entry. Start a new entry and try again.')
    return {'id': entry_id}


@router.get('/{entry_id}/photo')
def show_photo(entry_id: UUID, session=Depends(current_session)):
    with database() as db:
        photo = db.execute("""
            SELECT photo_type, photo_data FROM climbing_log
            WHERE id=%s AND owner_id=%s AND photo_type IS NOT NULL
        """, (entry_id, session['id'])).fetchone()
    if photo is None:
        raise HTTPException(404, 'Photo not found.')
    return Response(photo['photo_data'], media_type=photo['photo_type'],
                    headers={'X-Content-Type-Options': 'nosniff'})


@router.delete('/{entry_id}', status_code=204)
def delete_entry(entry_id: UUID, session=Depends(current_session)):
    with database() as db:
        db.execute('DELETE FROM climbing_log WHERE id=%s AND owner_id=%s', (entry_id, session['id']))
