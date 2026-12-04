CREATE TABLE IF NOT EXISTS climbing_challenges (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    route_id text NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
    completed_at timestamptz,
    UNIQUE (owner_id, route_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS climbing_challenges_one_active_per_owner
    ON climbing_challenges (owner_id) WHERE completed_at IS NULL;
