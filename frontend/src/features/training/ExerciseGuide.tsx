import type { Exercise } from "./training";

type PhotoGuide = {
  folder: string;
  labels?: [string, string];
  hold?: true;
  note?: string;
};

const source = "https://github.com/hitmanrepo/open-exercise-illustrations/tree/2786aefa4b36a08faeca8114e0d1eb0af3ef6732/images";
const photos: Record<string, PhotoGuide> = {
  "chair-sit-to-stand": { folder: "box-squat", labels: ["Standing", "At chair height"], note: "Bench version shown. Sit briefly on a stable chair before standing." },
  "goblet-box-squat": { folder: "goblet-squat", labels: ["Standing", "Lowered"], note: "The image shows a free squat. Use a box or bench and the comfortable depth in the exercise cues." },
  "dumbbell-rdl": { folder: "dumbbell-romanian-deadlift", labels: ["Standing", "Hinged"] },
  "counter-push-up": { folder: "incline-push-up", labels: ["Arms extended", "Lowered"], note: "The image uses a bench. Use a stable counter for the higher incline." },
  "dumbbell-chest-press": { folder: "dumbbell-chest-press", labels: ["Arms extended", "Lowered"] },
  "dumbbell-row": { folder: "dumbbell-row", labels: ["Arm down", "Elbow back"] },
  "backpack-row": { folder: "backpack-row", labels: ["Bag lowered", "Bag raised"], note: "Use a stable surface for your free hand, as described in the form cues." },
  "cable-row": { folder: "seated-cable-row", labels: ["Arms extended", "Handle near ribs"] },
  "standing-calf-raise": { folder: "calf-raises", labels: ["Heels down", "Heels raised"], note: "The image uses a step. Begin on the floor with a hand on a stable support." },
  "dead-bug": { folder: "dead-bug", labels: ["Arms and knees up", "Opposite arm and leg reach"] },
  "low-step-up": { folder: "step-ups", labels: ["Foot on step", "Standing on step"], note: "Use a low, stable step and hold a rail for balance." },
  "glute-bridge": { folder: "glute-bridge", labels: ["Hips down", "Hips lifted"] },
  "loaded-glute-bridge": { folder: "glute-bridge", labels: ["Hips down", "Hips lifted"], note: "The bodyweight version shows the movement. In the loaded version, hold the light weight securely across your hips." },
  "incline-push-up": { folder: "incline-push-up", labels: ["Arms extended", "Lowered"] },
  "seated-shoulder-press": { folder: "dumbbell-shoulder-press", labels: ["Weights at shoulders", "Weights overhead"] },
  "lat-pulldown": { folder: "lat-pulldown", labels: ["Arms up", "Bar near upper chest"] },
  "seated-calf-raise": { folder: "seated-calf-raise", labels: ["Heels down", "Heels raised"], note: "Weights and a block are shown in the reference. The planned version uses a stable chair and bodyweight." },
  "bird-dog": { folder: "bird-dog", labels: ["Hands and knees", "Opposite arm and leg reach"] },
  "knee-side-plank": { folder: "knee-side-plank", hold: true },
  "ankle-rock": { folder: "ankle-rocks", labels: ["Knee back", "Knee forward"] },
  "hip-flexor-stretch": { folder: "kneeling-hip-flexor-stretch", hold: true, note: "Kneeling split stance shown." },
  "calf-stretch": { folder: "wall-calf-stretch", hold: true },
  "cat-cow": { folder: "cat-cow", labels: ["Cow", "Cat"] },
};

type SketchFrame = { label: string; head: [number, number]; limbs: string; support?: string };
const sketches: Record<string, [SketchFrame, SketchFrame]> = {
  "wall-hip-hinge": [
    { label: "Stand just in front of the wall", head: [82, 20], limbs: "M81 32L76 61 78 83 78 104 91 104M78 40L85 61 92 69", support: "M45 16V105H151" },
    { label: "Send hips back to the wall", head: [99, 40], limbs: "M92 49L53 70 69 83 74 104 88 104M87 52L90 73 99 82", support: "M45 16V105H151" },
  ],
  "supported-split-squat": [
    { label: "Start in a split stance", head: [78, 22], limbs: "M77 34L76 63 97 83 103 104 116 104M76 63L61 80 43 101 51 104M76 40L91 58 125 58", support: "M125 55H150V104M136 56V104M22 106H157" },
    { label: "Bend both knees in place", head: [79, 38], limbs: "M78 49L75 77 101 80 103 104 116 104M75 77L64 99 43 101 51 104M77 54L91 62 125 58", support: "M125 55H150V104M136 56V104M22 106H157" },
  ],
  "bent-knee-calf-raise": [
    { label: "Hold a slight knee bend", head: [75, 22], limbs: "M75 34L72 65 87 79 77 103 92 103M76 41L93 55 123 55", support: "M121 56H147M127 56V104M22 105H158" },
    { label: "Lift the heels, keeping the bend", head: [75, 16], limbs: "M75 28L72 59 87 73 79 92 92 103M76 35L93 51 123 55", support: "M121 56H147M127 56V104M22 105H158" },
  ],
  "open-book": [
    { label: "Stack knees and reach forward", head: [44, 67], limbs: "M56 68L94 73 120 93 97 100M61 68L84 57 99 52", support: "M23 103H155" },
    { label: "Rotate the top arm open", head: [43, 66], limbs: "M55 67L94 73 120 93 97 100M62 67L66 45 48 27M62 68L84 57 99 52", support: "M23 103H155" },
  ],
};

function Sketch({ frame, name }: { frame: SketchFrame; name: string }) {
  return (
    <svg viewBox="0 0 180 115" role="img" aria-label={`${name}: ${frame.label}`}
      className="h-auto w-full rounded-lg bg-soft">
      <path d={frame.support} fill="none" stroke="#789188" strokeWidth="2.5" strokeLinecap="round" />
      <path d={frame.limbs} fill="none" stroke="#24573e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={frame.head[0]} cy={frame.head[1]} r="9" fill="#f5f8f4" stroke="#24573e" strokeWidth="3" />
    </svg>
  );
}

export default function ExerciseGuide({ exercise }: { exercise: Exercise }) {
  const photo = photos[exercise.key];
  const sketch = sketches[exercise.key];
  if (!photo && !sketch) return null;
  return (
    <figure className="mt-3 rounded-xl border border-line bg-canvas p-2.5">
      <figcaption className="mb-2 text-xs font-bold text-forest">Form illustration</figcaption>
      {photo ? (
        <>
          <div className={photo.hold ? "max-w-68" : "grid grid-cols-2 gap-2"}>
            {(photo.hold ? ["hold"] : ["start", "end"]).map((frame, index) => {
              const label = photo.hold ? "Hold position" : photo.labels?.[index] ?? (index === 0 ? "Start" : "Finish");
              return (
                <div key={frame} className="min-w-0">
                  <img src={`/exercise-guides/${photo.folder}/${frame}.webp`}
                    alt={`${exercise.name} reference: ${label}`} loading="lazy" decoding="async"
                    className={`w-full rounded-lg bg-[#16171a] object-contain ${photo.hold ? "aspect-[4/3]" : "aspect-square"}`} />
                  <p className="mt-1 text-xs font-semibold text-muted">{label}</p>
                </div>
              );
            })}
          </div>
          {photo.note && <p className="mt-2 text-xs text-muted">{photo.note}</p>}
          <a href={`${source}/${photo.folder}`} target="_blank" rel="noreferrer"
            className="mt-2 inline-block text-[11px] text-muted underline">Open Exercise Illustrations · CC0</a>
        </>
      ) : sketch && (
        <div className="grid grid-cols-2 gap-2">
          {sketch.map((frame) => (
            <div key={frame.label}>
              <Sketch frame={frame} name={exercise.name} />
              <p className="mt-1 text-xs font-semibold text-muted">{frame.label}</p>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
