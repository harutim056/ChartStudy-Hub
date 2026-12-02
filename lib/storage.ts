import { Song } from "@/types/song";

export const STORAGE_KEY = "chartstudy_hub_songs_v1";

export const INITIAL_SONGS: Song[] = [
  {
    id: "sample-phony",
    game: "pjsk",
    title: "フォニイ",
    bpm: 170,
    jacketUrl: null,
    trackViewUrl: null,
    tags: ["ボカロ", "練習中"],
    charts: {
      E: { level: 5, status: "AP" },
      N: { level: 8, status: "AP" },
      H: { level: 13, status: "FC" },
      Ex: { level: 24, status: "FC" },
      Ma: { level: 29, status: "CL" },
    },
    youtubeId: null,
    startSec: 0,
    memo: "サビ前の16分トリルは右始動で意識する。",
    updatedAt: Date.now(),
  },
];

export function loadSongs(): Song[] {
  if (typeof window === "undefined") return INITIAL_SONGS;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SONGS));
    return INITIAL_SONGS;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return INITIAL_SONGS;
  }
}

export function saveSongs(songs: Song[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
}
