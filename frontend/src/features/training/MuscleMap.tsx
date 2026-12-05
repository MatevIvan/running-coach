import { useId, useState, type KeyboardEvent } from "react";
import type { Muscle } from "./training";

// Front and back regions share keys with the exercise catalog.
const front = {
  shoulders: "M45 42Q34 38 29 51L30 62 43 57ZM75 42Q86 38 91 51L90 62 77 57Z",
  chest: "M47 43Q53 41 58 45L58 61Q49 63 43 57ZM73 43Q67 41 62 45L62 61Q71 63 77 57Z",
  biceps: "M30 63L42 59 38 79 27 78ZM90 63L78 59 82 79 93 78Z",
  abdominals: "M53 65L67 65 68 91 60 99 52 91Z",
  obliques: "M44 60L51 66 50 91 46 99 43 81ZM76 60L69 66 70 91 74 99 77 81Z",
  hip_flexors: "M44 99L51 94 58 102 52 110 43 107ZM76 99L69 94 62 102 68 110 77 107Z",
  quads: "M43 109L53 112 58 109 56 134 51 149 44 148 41 128ZM77 109L67 112 62 109 64 134 69 149 76 148 79 128Z",
  calves: "M43 161L46 169 46 194 41 195 40 174ZM77 161L74 169 74 194 79 195 80 174Z",
};

const back = {
  shoulders: front.shoulders,
  triceps: "M29 64L42 59 38 80 26 79ZM91 64L78 59 82 80 94 79Z",
  upper_back: "M47 43L55 41 60 45 65 41 73 43 78 57 68 61 60 72 52 61 42 57Z",
  lats: "M43 60L51 64 58 73 52 89 45 83ZM77 60L69 64 62 73 68 89 75 83Z",
  lower_back: "M59 75L61 75 67 91 60 98 53 91Z",
  glutes: "M45 88L53 94 58 99 58 111 52 116 42 112 41 101ZM75 88L67 94 62 99 62 111 68 116 78 112 79 101Z",
  hamstrings: "M42 115L52 118 58 114 55 137 51 149 44 148 41 129ZM78 115L68 118 62 114 65 137 69 149 76 148 79 129Z",
  calves: "M44 158L51 158Q56 169 51 184L46 196 41 195 40 174ZM76 158L69 158Q64 169 69 184L74 196 79 195 80 174Z",
};

const outline = "M55 31Q55 38 45 40L34 43Q28 44 27 53L22 78 16 94 11 105Q9 114 16 114L24 103 28 94 36 81 42 64 43 79Q44 87 40 98Q37 109 39 127L41 148Q43 157 39 171L38 194 34 200Q33 204 40 204H47L51 198 53 174Q57 164 55 153L59 123 60 112 61 123 65 153Q63 164 67 174L69 198 73 204H80Q87 204 86 200L82 194 81 171Q77 157 79 148L81 127Q83 109 80 98Q76 87 77 79L78 64 84 81 92 94 96 103 104 114Q111 114 109 105L104 94 98 78 93 53Q92 44 86 43L75 40Q65 38 65 31";

const landmarks = [
  {
    name: "Outer thigh above knee", view: "Front",
    shape: "M42 131Q48 132 49 138L47 147 42 146ZM78 131Q72 132 71 138L73 147 78 146Z",
    description: "The lower part of the outer thigh, just above the outside of the knee.",
  },
  {
    name: "Outer knee", view: "Front",
    shape: "M42 148L46 149 45 159 41 161ZM78 148L74 149 75 159 79 161Z",
    description: "The outside edge of the knee at the joint line, below the outer thigh.",
  },
  {
    name: "Kneecap", view: "Front",
    shape: "M48 150Q53 148 54 153L52 158 47 157ZM72 150Q67 148 66 153L68 158 73 157Z",
    description: "The bony point at the front of the knee. This is also called the patella.",
  },
  {
    name: "Shins", view: "Front",
    shape: "M46 161L51 160 52 174 47 193 44 192 46 174ZM74 161L69 160 68 174 73 193 76 192 74 174Z",
    description: "The front of the lower leg, from below the knee toward the ankle.",
  },
  {
    name: "Achilles tendon", view: "Back",
    shape: "M44 183L49 183 47 198 42 198ZM76 183L71 183 73 198 78 198Z",
    description: "The tendon at the back of the ankle that connects the calf muscles to the heel.",
  },
];

type Props = {
  muscles: Muscle[];
  emphasized: string[];
  selected: string | null;
  onHover: (key: string | null) => void;
  onFocus: (key: string | null) => void;
  onSelect: (key: string) => void;
};

export default function MuscleMap({ muscles, emphasized, selected, onHover, onFocus, onSelect }: Props) {
  const id = useId();
  const [landmark, setLandmark] = useState<string | null>(null);
  const selectedLandmark = landmarks.find((area) => area.name === landmark);
  const names = new Map(muscles.map((muscle) => [muscle.key, muscle.name]));
  const toggleLandmark = (name: string) => setLandmark((previous) => previous === name ? null : name);
  const activate = (event: KeyboardEvent, action: () => void) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {([{ label: "Front", regions: front }, { label: "Back", regions: back }]).map(({ label, regions }) => (
          <figure key={label} className="flex min-w-0 flex-col items-center rounded-xl bg-canvas py-2">
            <svg viewBox="0 0 120 210" aria-labelledby={`${id}-${label}`} className="h-48 w-full sm:h-56">
              <title id={`${id}-${label}`}>{label} muscle map</title>
              <path d={outline} fill="#edf1ed" stroke="#82988b" strokeWidth="1.4" strokeLinejoin="round" />
              <ellipse cx="60" cy="20" rx="11" ry="14" fill="#edf1ed" stroke="#82988b" strokeWidth="1.4" />
              {Object.entries(regions).map(([key, shape]) => {
                const name = names.get(key);
                const active = emphasized.includes(key);
                return (
                  <g
                    key={key}
                    role={name ? "button" : undefined}
                    tabIndex={name ? 0 : undefined}
                    aria-label={name ? `${name} (${label.toLowerCase()})` : undefined}
                    aria-pressed={name ? selected === key : undefined}
                    data-highlighted={name ? active : undefined}
                    className={name ? "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-leaf" : undefined}
                    onPointerEnter={name ? () => onHover(key) : undefined}
                    onPointerLeave={name ? () => onHover(null) : undefined}
                    onFocus={name ? () => onFocus(key) : undefined}
                    onBlur={name ? () => onFocus(null) : undefined}
                    onClick={name ? () => onSelect(key) : undefined}
                    onKeyDown={name ? (event) => activate(event, () => onSelect(key)) : undefined}
                  >
                    <path
                      d={shape}
                      fill={active ? "#99c966" : name ? "#d8eac8" : "#e2e9e3"}
                      stroke={active ? "#376241" : "#a9b9ad"}
                      strokeWidth={active ? 1.4 : 0.8}
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}
              {landmarks.filter((area) => area.view === label).map(({ name, shape }) => {
                const active = landmark === name;
                return (
                  <g key={name} role="button" tabIndex={0} aria-label={`${name} (${label.toLowerCase()})`}
                    aria-pressed={active} className="group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-700"
                    onClick={() => toggleLandmark(name)} onKeyDown={(event) => activate(event, () => toggleLandmark(name))}>
                    <title>{name}</title>
                    <path d={shape} pointerEvents="all" strokeWidth={1.3}
                      className={active ? "fill-sky-300 stroke-sky-800" : "fill-sky-100/65 stroke-sky-700 group-hover:fill-sky-300 group-focus-visible:fill-sky-300"} />
                  </g>
                );
              })}
            </svg>
            <figcaption className="mt-1 text-xs font-semibold text-muted">{label}</figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <p className="mb-2 text-xs font-semibold text-muted">Body landmarks <span className="font-normal">· blue on the map</span></p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Body landmarks">
          {landmarks.map(({ name }) => (
            <button key={name} type="button" aria-pressed={landmark === name} onClick={() => toggleLandmark(name)}
              className={`rounded-full border px-2.5 py-1 text-xs ${landmark === name ? "border-sky-700 bg-sky-100 text-sky-950" : "border-line text-muted hover:bg-sky-50"}`}>
              {name}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {selectedLandmark && (
            <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-950">
              <strong>{selectedLandmark.name}</strong> · {selectedLandmark.description}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Target muscle groups">
        {muscles.map(({ key, name }) => (
          <button
            key={key}
            type="button"
            className={`rounded-full border px-2.5 py-1 text-xs ${emphasized.includes(key) ? "border-leaf bg-soft" : "border-line"}`}
            aria-pressed={selected === key}
            onPointerEnter={() => onHover(key)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onFocus(key)}
            onBlur={() => onFocus(null)}
            onClick={() => onSelect(key)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
