CREATE TABLE climbing_log (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day date NOT NULL,
    gym_id text NOT NULL REFERENCES gyms(id) ON DELETE RESTRICT,
    route_id text REFERENCES routes(id) ON DELETE RESTRICT,
    photo_type text,
    photo_data bytea,
    CHECK (
        (photo_type IS NULL AND photo_data IS NULL)
        OR (photo_type IS NOT NULL AND photo_type IN ('image/jpeg', 'image/png', 'image/webp')
            AND photo_data IS NOT NULL AND octet_length(photo_data) BETWEEN 1 AND 5242880)
    )
);
CREATE INDEX climbing_log_owner_day_idx ON climbing_log(owner_id, day);
CREATE INDEX climbing_log_owner_gym_day_idx ON climbing_log(owner_id, gym_id, day);
