export type Phrase = {
  word: string;
  meaning: string;
  example: string;
  scene: string;
};
export type Domain = "ai" | "biz" | "invest";
export type Channel = {
  id: string;
  name: string;
  domain: Domain;
  platform: string;
  feedHint: string;
  focus: string;
  cadence: string;
  url: string;
};
export type Digest = {
  id: string;
  domain: Domain;
  channelId: string;
  channelName: string;
  creator: string;
  episodeTitle: string;
  publishedAt: string;
  durationMinutes: number | null;
  url: string;
  urlVerified: boolean;
  status: "verified_episode" | "evergreen_topic";
  coreTakeaway: string;
  takeaways: [string, string, string];
  actionablePrompt: string;
  listenAnchor: { range: string; why: string; verified: boolean };
  tags: string[];
  mineablePhrases: Phrase[];
};
export type Industry = {
  id: string;
  tab: "kyh" | "auto";
  category: string;
  title: string;
  date: string;
  source: string;
  url: string;
  urlVerified: boolean;
  coreFact: string;
  mechanism: string;
  implication: string;
  tags: string[];
  mineablePhrases?: Phrase[];
};
export type Episode = {
  id: string;
  episodeNo: number;
  title: string;
  subtitle: string;
  conceptTag: string;
  durationEstMin: number;
  publishedAt: string;
  hook: string;
  summary: string;
  keyTakeaways: string[];
  cases: {
    name: string;
    period: string;
    fact: string;
    source: string;
    url: string;
  }[];
  sections: {
    id: string;
    heading: string;
    content: string;
    listenScript: string;
  }[];
  audioUrl?: string;
  reflectionQuestion: string;
  mineableTerms: Phrase[];
};
type Quote = { value: number; change: number; source: string; url: string };
export type Market = {
  schemaVersion: 1;
  asOfDate: string;
  updatedAt: string;
  dataNote: string;
  gold: {
    xauUsd: Quote & {
      unit: string;
      series: { date: string; value: number; fx: number; cny: number }[];
    };
    cnyPerGram: Omit<Quote, "change"> & { unit: string; sge?: Quote };
  };
  macro: (Quote & {
    symbol: string;
    name: string;
    asOfDate: string;
    roleNote: string;
  })[];
  framework: {
    regime: string;
    positionAssessment: string;
    drivers: string[];
    scenarios: {
      name: string;
      probabilityLabel: string;
      trigger: string;
      watchAction: string;
      riskBoundary: string;
    }[];
    disciplineChecklist: string[];
    disclaimer: string;
  };
};
export type DigestFeed = {
  schemaVersion: 1;
  channels: Channel[];
  items: Digest[];
};
export type Stories = {
  schemaVersion: 1;
  queue: {
    episodeNo: number;
    title: string;
    status: "published" | "upcoming";
  }[];
  episodes: Episode[];
};
export type RadarFeed = { schemaVersion: 1; items: Industry[] };
