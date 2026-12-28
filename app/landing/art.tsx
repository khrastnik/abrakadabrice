/* Ilustracije iz docs/design/Landing-*.dc.html. Vse so okras, zato so skrite bralnikom zaslona. */
import type { ReactNode } from "react";

const Fox = () => (
  <>
    <ellipse cx="60" cy="112" rx="40" ry="7" fill="#120F33" opacity=".35" />
    <path d="M82 96q34 6 30 -26q-2 20 -24 14z" fill="#F08A4B" />
    <path d="M108 76q4 -6 4 -6q-2 10 -8 12z" fill="#FFF4E0" />
    <path d="M34 112q-4 -40 26 -42q30 2 26 42z" fill="#F08A4B" />
    <path d="M46 112q0 -26 14 -28q14 2 14 28z" fill="#FFF4E0" />
    <path d="M28 42L38 8L56 34Z M64 34L82 8L92 42Z" fill="#F08A4B" />
    <path d="M34 34L39 16L48 31Z M72 31L81 16L86 34Z" fill="#FFD9B8" />
    <path d="M18 50Q60 20 102 50Q102 90 60 100Q18 90 18 50Z" fill="#F08A4B" />
    <path d="M22 60Q40 68 60 100Q30 94 22 60Z M98 60Q80 68 60 100Q90 94 98 60Z" fill="#FFF4E0" />
    <path
      d="M38 58q6 6 12 0 M70 58q6 6 12 0"
      stroke="#1E1A4D"
      strokeWidth="3.4"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="60" cy="78" rx="6" ry="4.5" fill="#1E1A4D" />
    <circle cx="34" cy="70" r="5" fill="#FF9E8A" opacity=".7" />
    <circle cx="86" cy="70" r="5" fill="#FF9E8A" opacity=".7" />
  </>
);

const Dragon = () => (
  <>
    <ellipse cx="60" cy="112" rx="40" ry="7" fill="#120F33" opacity=".35" />
    <path d="M90 92q26 4 22 -18q8 18 -6 28q-10 4 -20 -2z" fill="#6CC79A" />
    <path d="M92 52q26 -22 26 8q-12 -8 -24 6z" fill="#4FAF82" />
    <path d="M42 30L46 12L56 28Z M66 28L74 12L80 30Z" fill="#F6C96B" />
    <circle cx="60" cy="68" r="42" fill="#7FD1A8" />
    <ellipse cx="60" cy="88" rx="24" ry="20" fill="#DDF6E8" />
    <path
      d="M60 26q4 -6 8 0 M50 28q4 -6 8 0"
      stroke="#4FAF82"
      strokeWidth="4"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M38 60q6 6 12 0 M70 60q6 6 12 0"
      stroke="#1E1A4D"
      strokeWidth="3.4"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="55" cy="74" r="2.2" fill="#1E1A4D" />
    <circle cx="65" cy="74" r="2.2" fill="#1E1A4D" />
    <circle cx="32" cy="72" r="5" fill="#FF9E8A" opacity=".7" />
    <circle cx="88" cy="72" r="5" fill="#FF9E8A" opacity=".7" />
    <ellipse cx="44" cy="108" rx="10" ry="6" fill="#6CC79A" />
    <ellipse cx="76" cy="108" rx="10" ry="6" fill="#6CC79A" />
  </>
);

const Train = () => (
  <>
    <ellipse cx="62" cy="112" rx="52" ry="7" fill="#120F33" opacity=".35" />
    <circle cx="22" cy="22" r="8" fill="#FFF4E0" opacity=".75" />
    <circle cx="12" cy="8" r="5" fill="#FFF4E0" opacity=".55" />
    <rect x="24" y="34" width="14" height="22" rx="4" fill="#5F74C9" />
    <rect x="10" y="52" width="76" height="40" rx="12" fill="#8FA8F0" />
    <rect x="62" y="30" width="44" height="62" rx="10" fill="#7C93E6" />
    <rect x="70" y="40" width="28" height="20" rx="6" fill="#F6C96B" />
    <path d="M50 70l3 6 6 1 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -1z" fill="#F6C96B" />
    <rect x="4" y="88" width="108" height="8" rx="4" fill="#5F74C9" />
    <circle cx="30" cy="100" r="11" fill="#1E1A4D" />
    <circle cx="30" cy="100" r="4" fill="#B9B2F0" />
    <circle cx="84" cy="100" r="11" fill="#1E1A4D" />
    <circle cx="84" cy="100" r="4" fill="#B9B2F0" />
  </>
);

/** Lik sveta po slugu; svet brez svoje ilustracije dobi luno. */
const FIGURES: Record<string, () => ReactNode> = {
  "sepetajoci-gozd": Fox,
  "zmajev-dol": Dragon,
  "zvezdni-vlakec": Train,
};

export function MoonFace({ id }: { id: string }) {
  return (
    <>
      <mask id={id}>
        <rect x="-80" y="-80" width="160" height="160" fill="#fff" />
        <circle cx="30" cy="-20" r="52" fill="#000" />
      </mask>
      <circle r="86" fill="#F6C96B" opacity=".08" />
      <circle r="70" fill="#F6C96B" opacity=".08" />
      <circle r="60" fill="#F6C96B" mask={`url(#${id})`} />
      <path
        d="M-49 -6q6 6 12 0"
        stroke="#1E1A4D"
        strokeWidth="3.4"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="-45" cy="10" r="6" fill="#FF9E8A" opacity=".75" />
      <path
        d="M-38 20q4 4 9 1"
        stroke="#1E1A4D"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </>
  );
}

/** Lik sveta brez ozadja (124 × 124), za risanje v drug SVG. */
export function WorldCharacter({ slug }: { slug: string }) {
  const Figure = FIGURES[slug];
  return Figure ? (
    <Figure />
  ) : (
    <g transform="translate(70 62) scale(.6)">
      <MoonFace id={`moon-c-${slug}`} />
    </g>
  );
}

export const Moon = ({ id }: { id: string }) => (
  <svg className="lp-moon" viewBox="-100 -100 200 200" aria-hidden="true">
    <MoonFace id={id} />
  </svg>
);

export function WorldFigure({ slug }: { slug: string }) {
  const Figure = FIGURES[slug];
  return (
    <svg className="lp-figure" viewBox="0 0 130 124" aria-hidden="true">
      <circle cx="65" cy="64" r="58" fill="#FFF4E0" opacity=".9" />
      {Figure ? (
        <g transform="translate(5 4)">
          <Figure />
        </g>
      ) : (
        <g transform="translate(74 62) scale(.6)">
          <MoonFace id={`moon-${slug}`} />
        </g>
      )}
    </svg>
  );
}

export const STEP_ART: ReactNode[] = [
  <svg key="0" viewBox="0 0 96 96" aria-hidden="true">
    <rect x="10" y="26" width="76" height="34" rx="17" fill="#F6C96B" />
    <path d="M30 43h36" stroke="#1E1A4D" strokeWidth="5" strokeLinecap="round" />
    <path
      d="M58 52v-6a5 5 0 0 1 10 0v4a5 5 0 0 1 10 0v12q0 18 -16 18h-6q-10 0 -16 -10l-8 -12a5 5 0 0 1 8 -6l8 8v-14"
      fill="#FFF4E0"
      stroke="#1E1A4D"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  </svg>,
  <svg key="1" viewBox="0 0 96 96" aria-hidden="true">
    <rect x="24" y="8" width="48" height="80" rx="10" fill="#B9B2F0" />
    <rect x="29" y="16" width="38" height="62" rx="5" fill="#1E1A4D" />
    <rect x="33" y="24" width="28" height="18" rx="6" fill="#FFF4E0" />
    <rect x="33" y="46" width="28" height="9" rx="4.5" fill="#F6C96B" />
    <path d="M66 60l3 6 6 1 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -1z" fill="#F6C96B" />
  </svg>,
  <svg key="2" viewBox="0 0 96 96" aria-hidden="true">
    <circle cx="46" cy="52" r="32" fill="#FFF4E0" />
    <circle cx="46" cy="52" r="26" fill="none" stroke="#B9B2F0" strokeWidth="3" />
    <path d="M46 52V34M46 52l12 10" stroke="#1E1A4D" strokeWidth="5" strokeLinecap="round" />
    <circle cx="46" cy="52" r="4" fill="#1E1A4D" />
    <path
      d="M80.0 9.0Q82.9 15.1 89.0 18.0Q82.9 20.9 80.0 27.0Q77.1 20.9 71.0 18.0Q77.1 15.1 80.0 9.0Z"
      fill="#FFF4E0"
      opacity="1.00"
    />
    <path
      d="M14.0 16.0Q15.9 20.1 20.0 22.0Q15.9 23.9 14.0 28.0Q12.1 23.9 8.0 22.0Q12.1 20.1 14.0 16.0Z"
      fill="#FFF4E0"
      opacity="0.80"
    />
  </svg>,
];
type Star = [x: number, y: number, big: 0 | 1];
const DESK_STARS: Star[] = [
  [801, 552, 1],
  [908, 333, 1],
  [748, 267, 0],
  [930, 171, 1],
  [974, 334, 1],
  [887, 350, 1],
  [932, 187, 1],
  [1044, 504, 1],
  [871, 226, 0],
  [724, 554, 1],
  [836, 432, 1],
  [1113, 359, 0],
  [769, 281, 1],
  [1056, 101, 1],
  [880, 531, 0],
  [1099, 406, 0],
  [812, 359, 0],
  [1042, 432, 1],
  [932, 576, 1],
  [883, 555, 0],
  [1146, 489, 0],
  [1158, 457, 1],
  [920, 273, 0],
  [1027, 93, 1],
  [1235, 380, 0],
  [1110, 481, 0],
  [943, 522, 1],
  [1168, 295, 1],
  [1111, 452, 0],
  [969, 530, 1],
  [774, 123, 1],
  [892, 507, 1],
  [1070, 88, 1],
  [856, 253, 0],
  [1142, 96, 0],
  [1124, 561, 0],
  [1060, 101, 1],
  [897, 228, 0],
  [1004, 564, 0],
  [1153, 114, 1],
];
const PHONE_STARS: Star[] = [
  [177, 108, 1],
  [198, 115, 1],
  [238, 42, 0],
  [311, 136, 1],
  [253, 120, 0],
  [32, 13, 1],
  [299, 67, 0],
  [248, 101, 1],
  [160, 106, 1],
  [103, 146, 0],
  [295, 83, 1],
  [14, 133, 0],
  [375, 80, 0],
  [109, 26, 1],
  [52, 53, 0],
  [190, 133, 1],
  [282, 32, 0],
  [378, 6, 1],
  [230, 190, 0],
  [328, 125, 0],
  [105, 149, 0],
  [36, 46, 0],
  [147, 89, 1],
  [223, 166, 0],
];

const Stars = ({ list }: { list: Star[] }) =>
  list.map(([x, y, big], i) =>
    big ? (
      <path
        key={i}
        transform={`translate(${x} ${y})`}
        d="M0 -5Q1.5 -1.5 5 0Q1.5 1.5 0 5Q-1.5 1.5 -5 0Q-1.5 -1.5 0 -5Z"
        fill="#FFF4E0"
        opacity={0.45 + (i % 4) * 0.13}
      />
    ) : (
      <circle key={i} cx={x} cy={y} r="1.3" fill="#FFF4E0" opacity={0.45 + (i % 4) * 0.13} />
    ),
  );

const Fireflies = ({ at }: { at: [number, number][] }) =>
  at.map(([x, y]) => (
    <g key={x}>
      <circle cx={x} cy={y} r="7" fill="#F6C96B" opacity=".18" />
      <circle cx={x} cy={y} r="2.6" fill="#F6C96B" />
    </g>
  ));

/** Nočno nebo, speča luna in liki treh svetov na griču. */
export function DeskScene() {
  return (
    <>
      <svg
        className="lp-hills"
        viewBox="0 0 1280 800"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 640 C256 590 538 630 794 606 S1152 576 1280 610 V800 H0Z" fill="#2B2569" />
        <path d="M0 690 C320 650 640 696 922 662 S1216 640 1280 670 V800 H0Z" fill="#352E7E" />
      </svg>
      <svg
        className="lp-scene lp-desk"
        viewBox="0 0 1280 800"
        preserveAspectRatio="xMaxYMax meet"
        aria-hidden="true"
      >
        <Stars list={DESK_STARS} />
        <g transform="translate(1030 300) scale(1.15)">
          <MoonFace id="moon-desk" />
        </g>
        <Fireflies
          at={[
            [660, 640],
            [960, 560],
            [1230, 650],
            [820, 730],
          ]}
        />
        <g transform="translate(730 566) scale(1.05)">
          <Fox />
        </g>
        <g transform="translate(880 544) scale(1.2)">
          <Dragon />
        </g>
        <g transform="translate(1050 556) scale(1.15)">
          <Train />
        </g>
      </svg>
    </>
  );
}

export function PhoneScene() {
  return (
    <svg className="lp-scene lp-phone" viewBox="0 0 390 300" aria-hidden="true">
      <Stars list={PHONE_STARS} />
      <g transform="translate(320 70) scale(.667)">
        <MoonFace id="moon-phone" />
      </g>
      <path d="M0 210 C78 160 164 200 242 176 S351 146 390 180 V300 H0Z" fill="#2B2569" />
      <path d="M0 260 C98 220 195 266 281 232 S370 210 390 240 V300 H0Z" fill="#352E7E" />
      <Fireflies
        at={[
          [30, 220],
          [360, 236],
          [196, 196],
        ]}
      />
      <g transform="translate(22 172) scale(.82)">
        <Fox />
      </g>
      <g transform="translate(132 160) scale(.95)">
        <Dragon />
      </g>
      <g transform="translate(262 170) scale(.9)">
        <Train />
      </g>
    </svg>
  );
}
