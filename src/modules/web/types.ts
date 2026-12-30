export type WebWorld = { id: string; slug: string; name: string; description: string };

export type WebStory = {
  episodeId: string;
  title: string;
  teaser: string;
  worldName: string;
  worldSlug: string;
};

export type WebChild = {
  id: string;
  name: string | null;
  worldId: string | null;
  worldName: string;
  /** Današnja pravljica: že začeta ali naslednja na vrsti; null, ko ni objavljene epizode. */
  today: (WebStory & { status: "waiting" | "started" | "done" }) | null;
  /** Jutrišnja pravljica, ko je današnja že začeta; se zamenja z izbiro sveta. */
  next: (WebStory & { isRepeat: boolean }) | null;
  recent: (WebStory & { date: string })[];
};

/** Vse, kar potrebuje spletna aplikacija starša. */
export type WebState = {
  /** Osebni ključ za ikono na začetnem zaslonu. */
  key: string;
  children: WebChild[];
  worlds: WebWorld[];
  time: string;
  /** Datum konca premora (YYYY-MM-DD), "forever" do preklica ali null. */
  pausedUntil: string | null;
  /** Kdaj pride naslednje obvestilo. */
  nextNotice: "nocoj" | "jutri";
  /** Koliko pravljic so otroci že začeli. */
  heard: number;
  today: string;
};

/** Začetni zaslon: svetovi, ki jih lahko starš izbere, s prvo epizodo. Prvi je privzet. */
export type WebStart = { world: WebWorld; story: WebStory }[];

/** Izid vklopa: oddano, neuspelo, naročnina ne velja več; ob tihi osvežitvi nova ali znana. */
export type PushReport = "sent" | "failed" | "gone" | "new" | "known";
