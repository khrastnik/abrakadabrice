import { MoonFace, WorldCharacter } from "../landing/art";

/* Prizori spletne aplikacije: isti liki kot na spletni strani. Vse je okras. */
const STARS: [number, number][] = [
  [36, 46],
  [52, 93],
  [109, 26],
  [147, 69],
  [177, 28],
  [198, 95],
  [230, 52],
  [24, 150],
  [88, 128],
  [371, 150],
  [348, 18],
  [262, 18],
  [140, 150],
  [282, 132],
];

const HILLS: Record<string, [string, string]> = {
  "sepetajoci-gozd": ["#27435f", "#1f5358"],
  "zmajev-dol": ["#2b3f78", "#2b5f74"],
};
export const hills = (slug: string) => HILLS[slug] ?? ["#2b2569", "#453b96"];

export const Figure = ({ slug }: { slug: string }) => (
  <svg viewBox="0 0 124 124" aria-hidden="true">
    <WorldCharacter slug={slug} />
  </svg>
);

export const SleepingMoon = () => (
  <svg viewBox="-90 -90 180 180" aria-hidden="true">
    <MoonFace id="moon-web" />
  </svg>
);

export function Scene({ slug }: { slug: string }) {
  const [far, near] = hills(slug);
  return (
    <svg className="w-scene" viewBox="0 0 390 262" aria-hidden="true">
      {STARS.map(([x, y], i) =>
        i % 2 ? (
          <circle key={i} cx={x} cy={y} r="1.4" fill="#FFF4E0" opacity=".7" />
        ) : (
          <path
            key={i}
            transform={`translate(${x} ${y})`}
            d="M0 -5Q1.5 -1.5 5 0Q1.5 1.5 0 5Q-1.5 1.5 -5 0Q-1.5 -1.5 0 -5Z"
            fill="#FFF4E0"
            opacity={0.5 + (i % 4) * 0.12}
          />
        ),
      )}
      <g transform="translate(312 78) scale(.72)">
        <MoonFace id="moon-scene" />
      </g>
      <path d="M0 206C78 160 164 206 242 176S351 150 390 182V290H0Z" fill={far} />
      <path d="M0 246C98 210 195 250 281 222S370 206 390 226V290H0Z" fill={near} />
      {[
        [36, 214],
        [356, 206],
        [252, 196],
      ].map(([x, y]) => (
        <g key={x} fill="#F6C96B">
          <circle cx={x} cy={y} r="7" opacity=".18" />
          <circle cx={x} cy={y} r="2.6" />
        </g>
      ))}
      <g transform="translate(66 78) scale(1.42)">
        <WorldCharacter slug={slug} />
      </g>
    </svg>
  );
}

export const Crescent = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <path d="M19.5 3.5a12.5 12.5 0 1 0 9 21.2A10.5 10.5 0 0 1 19.5 3.5z" fill="#F6C96B" />
  </svg>
);

export const PlayIcon = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M7 4.6v14.8a1 1 0 0 0 1.5.9l12-7.4a1 1 0 0 0 0-1.8l-12-7.4A1 1 0 0 0 7 4.6z"
      fill="currentColor"
    />
  </svg>
);

const LINES = {
  back: ["M15 5l-7 7 7 7"],
  close: ["M6 6l12 12M18 6L6 18"],
  settings: [
    "M4 7h9M19 7h1M4 17h1M11 17h9",
    "M18.6 7a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 0 1 5.2 0",
    "M10.6 17a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 0 1 5.2 0",
  ],
  share: ["M12 3v12M8 7l4-4 4 4", "M7 11H5v10h14V11h-2"],
  // Znak za deljenje, kot ga pozna Android; `share` zgoraj je Applov, za napotke na iPhonu.
  send: [
    "M8.6 10.6l6.8-4M8.6 13.4l6.8 4",
    "M9 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0",
    "M21 5a3 3 0 1 1-6 0a3 3 0 0 1 6 0",
    "M21 19a3 3 0 1 1-6 0a3 3 0 0 1 6 0",
  ],
  add: ["M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z", "M12 8v8M8 12h8"],
};

export const LineIcon = ({ name }: { name: keyof typeof LINES }) => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {LINES[name].map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);
