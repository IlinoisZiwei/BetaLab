-- Gym B grades read from each route's start tag; incomplete routes retired (B).
-- One colour per photo is one route; a route whose start tag is not in its photo is
-- incomplete and removed. Any still referenced by a user's video or log stays, archived.
-- IMG_7759/7760 red split into bright red (V1) and maroon (V2).
UPDATE routes SET grade = 'Unrated' WHERE id = 'gymb-7771-spray-wall';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7770-blue';
UPDATE routes SET grade = 'V8' WHERE id = 'gymb-7770-orange';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7770-pink';
UPDATE routes SET grade = 'V9' WHERE id = 'gymb-7770-red';
UPDATE routes SET grade = 'Unrated' WHERE id = 'gymb-7769-red';
UPDATE routes SET grade = 'V6' WHERE id = 'gymb-7768-blue';
UPDATE routes SET grade = 'V8' WHERE id = 'gymb-7768-green';
UPDATE routes SET grade = 'V4' WHERE id = 'gymb-7768-orange';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7768-pink';
UPDATE routes SET grade = 'V1' WHERE id = 'gymb-7768-yellow';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7767-black';
UPDATE routes SET grade = 'V8' WHERE id = 'gymb-7767-green';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7767-pink';
UPDATE routes SET grade = 'V1' WHERE id = 'gymb-7766-blue';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7766-green';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7766-red';
UPDATE routes SET grade = 'V1' WHERE id = 'gymb-7765-green';
UPDATE routes SET grade = 'V9' WHERE id = 'gymb-7765-red';
UPDATE routes SET grade = 'V5' WHERE id = 'gymb-7765-yellow';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7764-black';
UPDATE routes SET grade = 'V8' WHERE id = 'gymb-7764-blue';
UPDATE routes SET grade = 'V6' WHERE id = 'gymb-7764-orange';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7763-black';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7763-green';
UPDATE routes SET grade = 'V2' WHERE id = 'gymb-7762-black';
UPDATE routes SET grade = 'V4' WHERE id = 'gymb-7762-blue';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7762-green';
UPDATE routes SET grade = 'V0' WHERE id = 'gymb-7762-pink';
UPDATE routes SET grade = 'V5' WHERE id = 'gymb-7761-blue';
UPDATE routes SET grade = 'V7' WHERE id = 'gymb-7761-pink';
UPDATE routes SET grade = 'V6' WHERE id = 'gymb-7760-blue';
UPDATE routes SET grade = 'V6' WHERE id = 'gymb-7760-green';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7760-pink';
UPDATE routes SET grade = 'V1' WHERE id = 'gymb-7760-red';
UPDATE routes SET grade = 'V9' WHERE id = 'gymb-7760-yellow';
UPDATE routes SET grade = 'V6' WHERE id = 'gymb-7759-blue';
UPDATE routes SET grade = 'V3' WHERE id = 'gymb-7759-orange';
UPDATE routes SET grade = 'V8' WHERE id = 'gymb-7759-pink';
UPDATE routes SET grade = 'V1' WHERE id = 'gymb-7759-red';
UPDATE routes SET grade = 'V9' WHERE id = 'gymb-7759-yellow';
INSERT INTO routes (id,gym_id,name,grade,set_label,archived) VALUES ('gymb-7760-maroon','gym-b','Maroon · 7760','V2','Photo collection',false) ON CONFLICT (id) DO NOTHING;
INSERT INTO route_media (id,route_id,kind,storage_key,is_primary) VALUES ('gymb-7760-maroon-wall','gymb-7760-maroon','wall_image','media/gym-b/IMG_7760_maroon.jpg',true) ON CONFLICT (id) DO NOTHING;
INSERT INTO routes (id,gym_id,name,grade,set_label,archived) VALUES ('gymb-7759-maroon','gym-b','Maroon · 7759','V2','Photo collection',false) ON CONFLICT (id) DO NOTHING;
INSERT INTO route_media (id,route_id,kind,storage_key,is_primary) VALUES ('gymb-7759-maroon-wall','gymb-7759-maroon','wall_image','media/gym-b/IMG_7759_maroon.jpg',true) ON CONFLICT (id) DO NOTHING;
CREATE TEMP TABLE gym_b_retired(id text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO gym_b_retired(id) SELECT unnest(ARRAY['gymb-7759-green', 'gymb-7761-black', 'gymb-7761-green', 'gymb-7763-red', 'gymb-7764-red', 'gymb-7764-yellow', 'gymb-7765-blue', 'gymb-7766-pink', 'gymb-7766-yellow', 'gymb-7767-blue', 'gymb-7767-red', 'gymb-7768-red', 'gymb-7769-green', 'gymb-7770-green', 'gymb-7770-yellow']);
UPDATE routes r SET archived = true FROM gym_b_retired x WHERE r.id = x.id;
DELETE FROM route_media m USING gym_b_retired x WHERE m.route_id = x.id
  AND NOT EXISTS (SELECT 1 FROM user_videos v WHERE v.route_id = x.id)
  AND NOT EXISTS (SELECT 1 FROM climbing_log l WHERE l.route_id = x.id);
DELETE FROM routes r USING gym_b_retired x WHERE r.id = x.id
  AND NOT EXISTS (SELECT 1 FROM user_videos v WHERE v.route_id = x.id)
  AND NOT EXISTS (SELECT 1 FROM climbing_log l WHERE l.route_id = x.id)
  AND NOT EXISTS (SELECT 1 FROM route_media m WHERE m.route_id = x.id);
