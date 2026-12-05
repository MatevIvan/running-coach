CREATE TABLE IF NOT EXISTS exercises (
    exercise_key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    form_cues TEXT NOT NULL,
    exercise_type TEXT NOT NULL CHECK (exercise_type IN ('bodyweight', 'free_weight', 'machine', 'stretch', 'mobility')),
    equipment TEXT,
    measurement TEXT NOT NULL CHECK (measurement IN ('reps', 'load', 'duration'))
);

CREATE TABLE IF NOT EXISTS muscle_groups (
    muscle_key TEXT PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercise_muscles (
    exercise_key TEXT NOT NULL REFERENCES exercises(exercise_key),
    muscle_key TEXT NOT NULL REFERENCES muscle_groups(muscle_key),
    PRIMARY KEY (exercise_key, muscle_key)
);

CREATE TABLE IF NOT EXISTS plan_item_exercises (
    plan_item_id INTEGER NOT NULL REFERENCES plan_items(item_id) ON DELETE CASCADE,
    exercise_key TEXT NOT NULL REFERENCES exercises(exercise_key),
    option_order INTEGER NOT NULL CHECK (option_order > 0),
    PRIMARY KEY (plan_item_id, option_order),
    UNIQUE (plan_item_id, exercise_key)
);

CREATE TABLE IF NOT EXISTS gym_workouts (
    workout_id TEXT PRIMARY KEY,
    plan_session_id INTEGER UNIQUE REFERENCES plan_sessions(session_id) ON DELETE RESTRICT,
    performed_on TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gym_workout_date ON gym_workouts(performed_on);

CREATE TABLE IF NOT EXISTS gym_workout_items (
    workout_item_id INTEGER PRIMARY KEY,
    workout_id TEXT NOT NULL REFERENCES gym_workouts(workout_id) ON DELETE CASCADE,
    plan_item_id INTEGER REFERENCES plan_items(item_id) ON DELETE SET NULL,
    exercise_key TEXT NOT NULL REFERENCES exercises(exercise_key),
    sequence_no INTEGER NOT NULL CHECK (sequence_no > 0),
    UNIQUE (workout_id, sequence_no),
    UNIQUE (workout_id, plan_item_id)
);

CREATE INDEX IF NOT EXISTS idx_gym_workout_exercise ON gym_workout_items(exercise_key);

CREATE TABLE IF NOT EXISTS gym_workout_sets (
    workout_item_id INTEGER NOT NULL REFERENCES gym_workout_items(workout_item_id) ON DELETE CASCADE,
    set_no INTEGER NOT NULL CHECK (set_no > 0),
    reps INTEGER CHECK (reps > 0),
    weight REAL CHECK (weight > 0),
    weight_unit TEXT CHECK (weight_unit IN ('lb', 'kg')),
    duration_s INTEGER CHECK (duration_s > 0),
    PRIMARY KEY (workout_item_id, set_no),
    CHECK ((reps IS NOT NULL AND duration_s IS NULL) OR
           (reps IS NULL AND duration_s IS NOT NULL AND weight IS NULL)),
    CHECK ((weight IS NULL) = (weight_unit IS NULL))
);

INSERT OR IGNORE INTO muscle_groups VALUES
    ('chest', 'Chest'), ('shoulders', 'Shoulders'), ('biceps', 'Biceps'),
    ('triceps', 'Triceps'), ('upper_back', 'Upper back'), ('lats', 'Lats'),
    ('lower_back', 'Lower back'), ('abdominals', 'Abdominals'), ('obliques', 'Obliques'),
    ('glutes', 'Glutes'), ('hip_flexors', 'Hip flexors'), ('quads', 'Quadriceps'),
    ('hamstrings', 'Hamstrings'), ('calves', 'Calves');

INSERT OR IGNORE INTO exercises VALUES
    ('chair-sit-to-stand', 'Chair sit-to-stand', 'Stand up from a chair and sit back with control.', 'Plant both feet. Keep knees in line with toes and touch down gently.', 'bodyweight', 'Stable chair', 'reps'),
    ('goblet-box-squat', 'Goblet box squat', 'Hold a weight at your chest and squat to a box or bench.', 'Stay balanced over both feet. Touch the box lightly and stand tall.', 'free_weight', 'Dumbbell or kettlebell and box', 'load'),
    ('wall-hip-hinge', 'Wall hip hinge', 'Send your hips back until they lightly touch a wall.', 'Soften your knees, keep your ribs over your hips and move at the hips.', 'bodyweight', 'Wall', 'reps'),
    ('dumbbell-rdl', 'Dumbbell Romanian deadlift', 'Lower dumbbells by hinging at the hips, then stand tall.', 'Keep weights close and stop at a comfortable hamstring stretch. Log the load per dumbbell.', 'free_weight', 'Dumbbells', 'load'),
    ('counter-push-up', 'Counter push-up', 'Do a push-up with hands on a stable counter.', 'Brace lightly, move as one line and keep elbows angled back.', 'bodyweight', 'Stable counter', 'reps'),
    ('dumbbell-chest-press', 'Dumbbell chest press', 'Press dumbbells up from a bench.', 'Settle your shoulder blades and keep wrists over elbows. Log the load per dumbbell.', 'free_weight', 'Dumbbells and bench', 'load'),
    ('dumbbell-row', 'Supported dumbbell row', 'Pull a dumbbell toward your ribs with one hand supported.', 'Keep your trunk steady and drive the elbow back. Log reps per side.', 'free_weight', 'Dumbbell and bench or chair', 'load'),
    ('backpack-row', 'Supported backpack row', 'Pull a lightly loaded backpack toward your ribs.', 'Brace on a stable surface and avoid twisting. Log reps per side.', 'free_weight', 'Backpack and stable support', 'load'),
    ('cable-row', 'Cable row', 'Pull a cable handle toward your lower ribs.', 'Stay tall and avoid rocking. Return the handle slowly.', 'machine', 'Cable row machine', 'load'),
    ('standing-calf-raise', 'Supported standing calf raise', 'Rise onto the balls of your feet with straight knees.', 'Use a hand for balance. Lift and lower your heels slowly.', 'bodyweight', 'Wall or rail', 'reps'),
    ('dead-bug', 'Dead bug', 'Lie on your back and slowly reach opposite arm and leg.', 'Exhale and keep the trunk quiet. Shorten the reach if your back arches. Log reps per side.', 'bodyweight', NULL, 'reps'),
    ('low-step-up', 'Supported low step-up', 'Step onto a low platform and lower with control.', 'Place your whole foot on the step and use a rail for balance. Log reps per side.', 'bodyweight', 'Low step and rail', 'reps'),
    ('supported-split-squat', 'Supported split squat', 'Bend both knees in a staggered stance and stand back up.', 'Hold support, keep the front foot planted and use a comfortable range. Log reps per side.', 'bodyweight', 'Stable support', 'reps'),
    ('glute-bridge', 'Glute bridge', 'Lie on your back with knees bent and lift your hips.', 'Press through your feet and finish with the glutes. Keep the ribs relaxed.', 'bodyweight', NULL, 'reps'),
    ('loaded-glute-bridge', 'Loaded glute bridge', 'Do a bridge with a light weight across your hips.', 'Hold the weight in place and finish by squeezing the glutes.', 'free_weight', 'Dumbbell or plate', 'load'),
    ('incline-push-up', 'Incline push-up', 'Do a push-up with hands elevated on a bench or wall.', 'Keep your hips in line with your shoulders and lower with control.', 'bodyweight', 'Stable bench or wall', 'reps'),
    ('seated-shoulder-press', 'Seated dumbbell shoulder press', 'Press dumbbells overhead from a seated position.', 'Keep your ribs over your pelvis. Log the load per dumbbell.', 'free_weight', 'Dumbbells and bench', 'load'),
    ('lat-pulldown', 'Lat pulldown', 'Pull the bar down toward your upper chest.', 'Guide elbows down. Keep the chest tall and return slowly.', 'machine', 'Lat pulldown machine', 'load'),
    ('bent-knee-calf-raise', 'Supported bent-knee calf raise', 'Raise both heels while holding a slight knee bend.', 'Keep the knee bend steady and control the lowering.', 'bodyweight', 'Wall or rail', 'reps'),
    ('seated-calf-raise', 'Seated calf raise', 'Raise your heels from a seated position.', 'Keep the balls of your feet planted and pause briefly at the top.', 'bodyweight', 'Stable chair', 'reps'),
    ('bird-dog', 'Bird dog', 'From hands and knees, reach opposite arm and leg.', 'Reach long and keep hips level. Log reps per side.', 'bodyweight', NULL, 'reps'),
    ('knee-side-plank', 'Side plank from knees', 'Support yourself on one forearm and bent knees.', 'Place elbow under shoulder and lift hips without rolling. Log seconds per side.', 'bodyweight', NULL, 'duration'),
    ('ankle-rock', 'Ankle rock', 'Move one knee forward over the toes while the heel stays down.', 'Keep the heel planted and move within a comfortable range. Log reps per side.', 'mobility', NULL, 'reps'),
    ('hip-flexor-stretch', 'Hip flexor stretch', 'Gently stretch the front of the hip from a split stance.', 'Tuck your pelvis slightly, then shift forward gently. Log seconds per side.', 'stretch', NULL, 'duration'),
    ('calf-stretch', 'Calf stretch', 'Lean into a wall with the back heel on the floor.', 'Point the back toes forward and keep the stretch gentle. Log seconds per side.', 'stretch', 'Wall', 'duration'),
    ('cat-cow', 'Cat-cow', 'Gently round and extend the spine from hands and knees.', 'Move slowly in both directions and stay within a comfortable range.', 'mobility', NULL, 'reps'),
    ('open-book', 'Open-book rotation', 'Rotate your upper body while lying on your side with knees bent.', 'Keep your knees together and follow your moving hand. Log reps per side.', 'mobility', NULL, 'reps');

WITH targets(exercise_key, muscles) AS (VALUES
    ('chair-sit-to-stand', '["quads","glutes"]'),
    ('goblet-box-squat', '["quads","glutes","abdominals"]'),
    ('wall-hip-hinge', '["hamstrings","glutes"]'),
    ('dumbbell-rdl', '["hamstrings","glutes","lower_back"]'),
    ('counter-push-up', '["chest","shoulders","triceps"]'),
    ('dumbbell-chest-press', '["chest","shoulders","triceps"]'),
    ('dumbbell-row', '["lats","upper_back","biceps"]'),
    ('backpack-row', '["lats","upper_back","biceps"]'),
    ('cable-row', '["lats","upper_back","biceps"]'),
    ('standing-calf-raise', '["calves"]'),
    ('dead-bug', '["abdominals","obliques"]'),
    ('low-step-up', '["quads","glutes"]'),
    ('supported-split-squat', '["quads","glutes"]'),
    ('glute-bridge', '["glutes","hamstrings"]'),
    ('loaded-glute-bridge', '["glutes","hamstrings"]'),
    ('incline-push-up', '["chest","shoulders","triceps"]'),
    ('seated-shoulder-press', '["shoulders","triceps"]'),
    ('lat-pulldown', '["lats","upper_back","biceps"]'),
    ('bent-knee-calf-raise', '["calves"]'),
    ('seated-calf-raise', '["calves"]'),
    ('bird-dog', '["lower_back","abdominals","glutes"]'),
    ('knee-side-plank', '["obliques","glutes","shoulders"]'),
    ('ankle-rock', '["calves"]'),
    ('hip-flexor-stretch', '["hip_flexors"]'),
    ('calf-stretch', '["calves"]'),
    ('cat-cow', '["upper_back","lower_back"]'),
    ('open-book', '["upper_back","chest","obliques"]')
)
INSERT OR IGNORE INTO exercise_muscles
SELECT targets.exercise_key, muscle.value FROM targets, json_each(targets.muscles) AS muscle;
