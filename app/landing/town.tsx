/* Speče mesto na dnu spletne strani. Okras, zato je skrit bralnikom zaslona. */
import { Dragon, FoxHead, MoonFace, Train } from "./art";

const INK = "#1E1A4D";
const LIGHT = "#F6C96B";
/** Barva tal; ista je pod nogo strani (`.lp-ground`). */
const GROUND = "#120F33";

const WALL = ["#6B60C4", "#8578D6", "#574CA8"];
const ROOF = ["#C9694A", "#A8507A", "#D98A55"];

/** Telefon vidi sredino risbe (x od 490 do 950), računalnik celo. */
type House = {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: 0 | 1 | 2;
  /** Obraz: hiša spi. Sicer ima okni: 1 sveti, 0 je temno, 2 počasi ugaša. */
  windows?: [0 | 1 | 2, 0 | 1 | 2];
  smoke?: boolean;
};

const BACK: House[] = [
  { x: 92, y: 286, w: 60, h: 48, tone: 2, windows: [0, 2] },
  { x: 214, y: 280, w: 54, h: 54, tone: 0, windows: [1, 0] },
  { x: 446, y: 282, w: 58, h: 50, tone: 2, windows: [2, 0] },
  { x: 560, y: 276, w: 52, h: 48, tone: 0, windows: [0, 1] },
  { x: 726, y: 272, w: 56, h: 56, tone: 2, windows: [2, 0] },
  { x: 846, y: 276, w: 54, h: 46, tone: 0, windows: [0, 2] },
  { x: 962, y: 282, w: 60, h: 54, tone: 2, windows: [1, 0] },
  { x: 1176, y: 286, w: 56, h: 50, tone: 0, windows: [0, 2] },
  { x: 1300, y: 284, w: 60, h: 56, tone: 2, windows: [2, 1] },
];
const FRONT: House[] = [
  { x: 34, y: 350, w: 88, h: 68, tone: 1 },
  { x: 152, y: 346, w: 78, h: 78, tone: 0, windows: [2, 0], smoke: true },
  { x: 392, y: 346, w: 86, h: 72, tone: 1, smoke: true },
  { x: 530, y: 342, w: 82, h: 70, tone: 1 },
  { x: 672, y: 340, w: 84, h: 84, tone: 0, windows: [1, 0], smoke: true },
  { x: 790, y: 340, w: 90, h: 68, tone: 1 },
  { x: 908, y: 344, w: 78, h: 80, tone: 0, windows: [0, 2] },
  { x: 1026, y: 348, w: 88, h: 70, tone: 1, smoke: true },
  { x: 1286, y: 350, w: 92, h: 72, tone: 1 },
  { x: 1404, y: 350, w: 78, h: 80, tone: 0, windows: [2, 0] },
];

function HouseArt({ x, y, w, h, tone, windows, smoke }: House) {
  const half = w / 2;
  const size = w * 0.2;
  return (
    <g transform={`translate(${x} ${y})`}>
      {smoke ? (
        <>
          <rect
            x={half * 0.36}
            y={-h - w * 0.52}
            width={w * 0.15}
            height={w * 0.4}
            rx="3"
            fill="#4A4096"
          />
          <g className="lp-smoke" fill="#FFF4E0">
            <circle cx={half * 0.55} cy={-h - w * 0.66} r="5" opacity=".28" />
            <circle cx={half * 0.55 + 8} cy={-h - w * 0.84} r="7" opacity=".18" />
            <circle cx={half * 0.55 + 4} cy={-h - w * 1.06} r="9" opacity=".1" />
          </g>
        </>
      ) : null}
      <rect x={-half} y={-h} width={w} height={h + 44} rx="6" fill={WALL[tone]} />
      <path
        d={`M${-half - 5} ${-h + 3}L0 ${-h - w * 0.5}L${half + 5} ${-h + 3}Z`}
        fill={ROOF[tone]}
        stroke={ROOF[tone]}
        strokeWidth="9"
        strokeLinejoin="round"
      />
      {windows ? (
        windows.map((state, i) => (
          <g key={i} transform={`translate(${(i ? 1 : -1) * w * 0.22} ${-h * 0.56})`}>
            {state ? <circle r={size * 1.3} fill={LIGHT} opacity=".14" /> : null}
            <rect x={-size / 2} y={-size / 2} width={size} height={size * 1.15} rx="3" fill={INK} />
            {state ? (
              <rect
                className={state === 2 ? "lp-window" : undefined}
                style={state === 2 ? { animationDelay: `${-((x * 7) % 14)}s` } : undefined}
                x={-size / 2}
                y={-size / 2}
                width={size}
                height={size * 1.15}
                rx="3"
                fill={LIGHT}
              />
            ) : null}
            <path
              d={`M0 ${-size / 2}V${size * 0.65}M${-size / 2} 0H${size / 2}`}
              stroke={WALL[tone]}
              strokeWidth="2"
            />
          </g>
        ))
      ) : (
        <>
          <path
            d={`M${-w * 0.3} ${-h * 0.62}q${w * 0.08} 7 ${w * 0.16} 0M${w * 0.14} ${-h * 0.62}q${w * 0.08} 7 ${w * 0.16} 0`}
            stroke={INK}
            strokeWidth="3.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx={-w * 0.32} cy={-h * 0.38} r="5" fill="#FF9E8A" opacity=".75" />
          <circle cx={w * 0.32} cy={-h * 0.38} r="5" fill="#FF9E8A" opacity=".75" />
          <path
            d={`M${-w * 0.13} 24V${-h * 0.2}a${w * 0.13} ${w * 0.13} 0 0 1 ${w * 0.26} 0V24Z`}
            fill={INK}
          />
        </>
      )}
    </g>
  );
}

const Church = () => (
  <g transform="translate(616 300)">
    <rect x="-2" y="-62" width="74" height="80" rx="4" fill="#8578D6" />
    <path
      d="M-2 -60L10 -92H60L76 -60Z"
      fill="#A8507A"
      stroke="#A8507A"
      strokeWidth="6"
      strokeLinejoin="round"
    />
    <rect x="-24" y="-118" width="34" height="136" rx="4" fill="#A79CEB" />
    <path
      d="M-28 -118Q-30 -136 -14 -142Q-9 -146 -7 -164Q-5 -146 0 -142Q16 -136 14 -118Z"
      fill="#C9694A"
      stroke="#C9694A"
      strokeWidth="3"
      strokeLinejoin="round"
    />
    <circle cx="-7" cy="-168" r="4" fill={LIGHT} />
    <circle cx="-7" cy="-96" r="11" fill="#FFF4E0" />
    <path d="M-7 -96V-104M-7 -96L-12 -99" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    <path d="M-12 -58v-8a5 5 0 0 1 10 0v8Z" fill={INK} />
    <path d="M26 -26v-14a6 6 0 0 1 12 0v14ZM50 -26v-14a6 6 0 0 1 12 0v14Z" fill={INK} />
  </g>
);

/** Kozolec, kot stoji ob vsaki slovenski vasi. */
const Hayrack = () => (
  <g transform="translate(272 352)">
    <path d="M-46 -52H46M-46 -36H46M-46 -20H46" stroke="#8A6A8F" strokeWidth="4" />
    <path d="M-42 -50H-6V-22H-42ZM8 -34H42V-6H8Z" fill="#E0B25C" opacity=".8" />
    <path
      d="M-46 10V-66M0 10V-66M46 10V-66"
      stroke="#6E4F78"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <path
      d="M-56 -64L-40 -86H40L56 -64Z"
      fill="#A8507A"
      stroke="#A8507A"
      strokeWidth="6"
      strokeLinejoin="round"
    />
  </g>
);

const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-4" y="-16" width="8" height="24" fill="#3A2F5E" />
    <path
      d="M-22 -12L0 -46L22 -12ZM-17 -36L0 -66L17 -36ZM-11 -58L0 -80L11 -58Z"
      fill="#2B6470"
      stroke="#2B6470"
      strokeWidth="6"
      strokeLinejoin="round"
    />
  </g>
);

const Lamp = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle cy="-62" r="26" fill={LIGHT} opacity=".1" />
    <circle cy="-62" r="15" fill={LIGHT} opacity=".18" />
    <path d="M0 6V-52" stroke="#4A4096" strokeWidth="5" strokeLinecap="round" />
    <rect x="-6" y="-70" width="12" height="16" rx="4" fill={LIGHT} />
    <path
      d="M-9 -70L0 -78L9 -70Z"
      fill="#4A4096"
      stroke="#4A4096"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  </g>
);

const Zzz = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y}) scale(.78)`}>
    <path
      className="lp-zzz"
      d="M0 0h9l-9 11h9M15 -18h12l-12 14h12M34 -42h15l-15 18h15"
      stroke="#D6D1F7"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </g>
);

/** Lisička Zvezdana, zvita v klobčič. */
const SleepingFox = () => (
  <>
    <g className="lp-breath">
      <path d="M22 84Q12 26 74 22Q136 24 134 84Z" fill="#DE7A3D" />
    </g>
    <path d="M128 52Q152 92 104 94H52Q46 80 66 78Q104 82 110 56Q118 44 128 52Z" fill="#C96730" />
    <path d="M70 94H52Q34 90 66 78Q74 78 78 79Q68 86 70 94Z" fill="#FFF4E0" />
    <g transform="translate(-10 26) rotate(-7 42 40) scale(.7)">
      <FoxHead />
    </g>
  </>
);

const Nightcap = () => (
  <>
    <path d="M30 40Q34 2 74 0Q104 2 112 34Q94 18 84 26Q88 34 88 40Z" fill="#7C93E6" />
    <path
      d="M52 8Q48 24 50 38M72 2Q68 20 70 38"
      stroke="#FFF4E0"
      strokeWidth="5"
      opacity=".6"
      fill="none"
    />
    <rect x="24" y="34" width="72" height="13" rx="6.5" fill="#FFF4E0" />
    <circle cx="112" cy="38" r="8" fill="#FFF4E0" />
  </>
);

const STARS: [number, number][] = [
  [40, 60],
  [120, -40],
  [170, 110],
  [250, 30],
  [300, -120],
  [345, 90],
  [410, 10],
  [70, -170],
  [470, 120],
  [505, 40],
  [548, 92],
  [590, 14],
  [660, 60],
  [712, 24],
  [742, 110],
  [770, 50],
  [936, 20],
  [926, 140],
  [1000, 70],
  [1060, -30],
  [1090, 130],
  [1150, 40],
  [1210, -130],
  [1240, 100],
  [1310, 10],
  [1370, 80],
  [1400, -70],
  [1010, -190],
  [440, -210],
  [1330, -200],
  [200, -230],
  [500, -20],
  [945, -40],
  [510, -330],
  [930, -300],
];

const Stars = ({ at }: { at: [number, number][] }) =>
  at.map(([x, y], i) => (
    <path
      key={i}
      transform={`translate(${x} ${y}) scale(${i % 2 ? 0.55 : 1})`}
      d="M0 -5Q1.5 -1.5 5 0Q1.5 1.5 0 5Q-1.5 1.5 -5 0Q-1.5 -1.5 0 -5Z"
      fill="#FFF4E0"
      opacity={0.5 + (i % 4) * 0.13}
    />
  ));

export function SleepingTown() {
  return (
    <svg
      className="lp-town"
      viewBox="0 0 1440 430"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <Stars at={STARS.filter((_, i) => i % 3)} />
      {/* Utripajo v treh skupinah namesto vsaka posebej: manj animacij, manj dela za telefon. */}
      {[0, 1, 2].map((phase) => (
        <g key={phase} className="lp-twinkle" style={{ animationDelay: `${-phase * 1.7}s` }}>
          <Stars at={STARS.filter((_, i) => i % 3 === 0 && (i / 3) % 3 === phase)} />
        </g>
      ))}
      <g transform="translate(850 84) scale(.8)">
        <MoonFace id="moon-town" />
      </g>

      {/* Triglav v ozadju */}
      <path
        d="M-20 270L90 190L170 226L270 150L350 212L430 168L492 186L540 134L566 148L596 96L632 142L656 130L730 206L800 176L900 226L1000 164L1080 214L1190 140L1280 208L1360 170L1460 230V430H-20Z"
        fill="#2E2870"
        stroke="#2E2870"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      <path
        d="M596 96L632 142L618 150L604 138L592 154L578 142L566 148Z"
        fill="#B9B2F0"
        opacity=".4"
      />

      <path
        d="M0 268C200 232 380 280 600 256S1000 246 1160 268S1360 262 1440 256V430H0Z"
        fill="#3A3385"
      />
      <Tree x={24} y={282} s={0.7} />
      <Tree x={320} y={278} s={0.8} />
      <Tree x={348} y={284} s={0.6} />
      <Tree x={508} y={272} s={0.6} />
      <Tree x={786} y={272} s={0.7} />
      <Tree x={1080} y={280} s={0.8} />
      <Tree x={1112} y={284} s={0.6} />
      <Tree x={1240} y={282} s={0.7} />
      {BACK.map((h) => (
        <HouseArt key={h.x} {...h} />
      ))}
      <Church />

      <path
        d="M0 312C180 290 360 322 560 304S900 296 1080 314S1340 304 1440 312V430H0Z"
        fill="#2A2466"
      />
      <Hayrack />
      <Tree x={214} y={342} />
      <Tree x={464} y={340} />
      <Tree x={1220} y={344} s={1.1} />
      <Tree x={1346} y={346} s={0.8} />
      {FRONT.map((h) => (
        <HouseArt key={h.x} {...h} />
      ))}
      <Lamp x={334} y={346} />
      <Lamp x={1096} y={346} />

      <path
        d="M0 356C160 328 340 352 520 340S820 330 980 344S1300 356 1440 338V431H0Z"
        fill={GROUND}
      />
      <g transform="translate(540 322)">
        <SleepingFox />
      </g>
      <Zzz x={588} y={324} />
      <g transform="translate(776 312) scale(.92)">
        <Dragon />
        <g transform="translate(0 -4)">
          <Nightcap />
        </g>
      </g>
      <Zzz x={882} y={346} />
      <g transform="translate(1126 316) scale(.92)">
        <Train />
      </g>
    </svg>
  );
}
