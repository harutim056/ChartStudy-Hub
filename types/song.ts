export type GameType = "pjsk" | "hldm";

export type Difficulty = "E" | "N" | "H" | "Ex" | "Ma" | "Ap";

export type ClearStatus = "NONE" | "CL" | "FC" | "AP";

export const GAME_LABELS: Record<GameType, string> = {
  pjsk: "プロセカ",
  hldm: "ホロドリ",
};

export interface ChartInfo {
    level: number;
    status: ClearStatus;
    P?: number; // P  (PERFECT)
    Gr?: number;   // Gr (GREAT)
    Go?: number;    // Go (GOOD)
    B?: number;     // B  (BAD)
    M?: number; 
    youtubeId?: string | null; // 難易度ごとの動画ID
    startSec?: number;
    maxCombo?: number;
  }
  

export interface Song {
  id: string;
  game: GameType;
  title: string;
  artist?: string;
  bpm: number | null;
  jacketUrl: string | null;
  trackViewUrl?: string | null;
  tags: string[];
  charts: Partial<Record<Difficulty, ChartInfo>>;
  youtubeId?: string | null; // 旧データ互換用
  startSec?: number;  
  memo: string;
  updatedAt: number;
}
