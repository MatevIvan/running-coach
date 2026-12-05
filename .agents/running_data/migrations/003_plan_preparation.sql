CREATE TABLE IF NOT EXISTS plan_session_preparation (
    session_id INTEGER NOT NULL REFERENCES plan_sessions(session_id) ON DELETE CASCADE,
    phase TEXT NOT NULL CHECK (phase IN ('warmup', 'cooldown')),
    sequence_no INTEGER NOT NULL CHECK (sequence_no > 0),
    instructions TEXT NOT NULL CHECK (length(trim(instructions)) > 0),
    exercise_key TEXT REFERENCES exercises(exercise_key),
    PRIMARY KEY (session_id, phase, sequence_no)
);
