"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { Search, Plus, Disc3, Settings, ArrowUp, Sparkles } from "lucide-react";
import { Song, GameType, Difficulty, ClearStatus, GAME_LABELS } from "@/types/song";
import { loadSongs, saveSongs, STORAGE_KEY } from "@/lib/storage";
import SongCard from "@/components/SongCard";
import SongDetail from "@/components/SongDetail";
import AddSongModal from "@/components/AddSongModal";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import BackupModal from "@/components/BackupModal";
import { div } from "framer-motion/client";


const STATUS_CYCLE: ClearStatus[] = ["NONE", "CL", "FC", "AP"];

export default function HomePage() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [activeGame, setActiveGame] = useState<GameType>("pjsk");
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const [bootPhase, setBootPhase] = useState<"loading" | "logo" | "moving" | "done">("loading");
  const [bootProgress, setBootProgress] = useState(0);
  const [bootTotal, setBootTotal] = useState(0);

  const [isBackupOpen, setIsBackupOpen] = useState(false);

  const [showScrollTop, setShowScrollTop] = useState(false);

  const [hasUpdate, setHasUpdate] = useState(false);

  // 並べ替えの選択肢
type SortOption = "updated" | "levelDesc" | "levelAsc" | "title" | "bpmDesc";
const [sortBy, setSortBy] = useState<SortOption>("updated");

const listScrollRef = useRef<HTMLDivElement | null>(null); // 一覧のスクロール枠の参照
const savedScrollTopRef = useRef<number>(0); // 覚えたスクロール位置（px）

useEffect(() => {
  const savedSort = localStorage.getItem("chartstudy_sort") as SortOption | null;
  if(savedSort){
    setSortBy(savedSort);
  }
}, []);

const [updateInfo, setUpdateInfo] = useState<{
  version: string;
  notes: string[];
} | null>(null);
const [maintMessage, setMaintMessage] = useState<string | null>(null);

useEffect(() => {
  let initialVersion: string | null = null;
  const gasURL =
    "https://script.google.com/macros/s/AKfycbw0UTnlQGZB9SXmIYQyMv2WX00SeBsiQGPiPUZNKruy8JaGyy55IxpEfWd59lxFWX3RsQ/exec?type=updates";

  const checkUpdate = async () => {
    try {
      const res = await fetch(gasURL);
      if (!res.ok) return;
      const data = await res.json();

      // 1. メンテナンス状態の反映（ONなら即ロック、OFFなら即解除）
      if (data?.maintenance) {
        setMaintMessage(data.maintMessage || "現在メンテナンス中です。");
      } else {
        setMaintMessage(null);
      }

      // 2. バージョン更新の検知
      const latest = Array.isArray(data?.updates) ? data.updates[0] : null;
      if (!latest?.version) return;

      if (initialVersion === null) {
        initialVersion = latest.version;
      } else if (latest.version !== initialVersion) {
        setUpdateInfo({
          version: latest.version,
          notes: Array.isArray(latest.notes) ? latest.notes : [],
        });
        window.clearInterval(timer);
      }
    } catch {}
  };

  checkUpdate();
  const timer = window.setInterval(checkUpdate, 60 * 1000);

  const onVisible = () => {
    if (document.visibilityState === "visible") checkUpdate();
  };
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}, []);



const getMaxLevel = (song: Song) => {
  const levels = Object.values(song.charts)
    .map((c) => c?.level ?? 0)
    .filter((lv) => lv > 0);
  return levels.length > 0 ? Math.max(...levels) : 0;
};

const scrollToTop = () => {
  savedScrollTopRef.current = 0;
  listScrollRef.current?.scrollTo({
    top: 0,
    behavior: "smooth"
  })
}


  useEffect(() => {
    const val = localStorage.getItem(STORAGE_KEY) || "[]";
    const count = JSON.parse(val).length;

    setBootTotal(count);
    

    let rafId = 0;
    let moveTimer: number;
    let doneTimer: number;

    const startLogoSequence = () => {
      setBootPhase("logo");
      moveTimer = window.setTimeout(() => {
        setBootPhase("moving");
        doneTimer = window.setTimeout(() => {
          setBootPhase("done");
        }, 700);
      }, 800);
    };

    // 1. 0曲のときはゲージを飛ばして初っ端からロゴ表示！
    if (count === 0) {
      setBootProgress(100);
      startLogoSequence();
      return () => {
        clearTimeout(moveTimer);
        clearTimeout(doneTimer);
      };
    }

    const duration = Math.min(1800, Math.max(400, 350 + count * 12));
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = count === 0 ? 1 : Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - ratio, 3);
      setBootProgress(Math.round(eased * 100));

      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
       startLogoSequence();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(moveTimer);
      clearTimeout(doneTimer);
    };
  }, []);


  useEffect(() => {
    setSongs(loadSongs());
  }, []);

  const updateAndSave = (nextSongs: Song[]) => {
    setSongs(nextSongs);
    saveSongs(nextSongs);
  };

  // 二重バッジタップでステータスをループ切替 (NONE → CL → FC → AP → NONE)
  const handleStatusToggle = (songId: string, diff: Difficulty) => {
    const nextSongs = songs.map((song) => {
      if (song.id !== songId) return song;
      const targetChart = song.charts[diff];
      if (!targetChart) return song;

      const currentIdx = STATUS_CYCLE.indexOf(targetChart.status);
      const nextStatus = STATUS_CYCLE.at((currentIdx + 1) % STATUS_CYCLE.length)!;
      const nextChart = Object.assign({}, targetChart, { status: nextStatus });
      const nextCharts = Object.assign({}, song.charts, { [diff]: nextChart });

      return Object.assign({}, song, {
        charts: nextCharts,
        updatedAt: Date.now(),
      });
    });
    updateAndSave(nextSongs);
  };

  // 詳細画面での曲データ更新
  const handleSongUpdate = (updatedSong: Song) => {
    const nextSongs = songs.map((s) => (s.id === updatedSong.id ? updatedSong : s));
    updateAndSave(nextSongs);
  };

  // 選択中ゲームの曲リスト
  const gameSongs = useMemo(
    () => songs.filter((s) => s.game === activeGame),
    [songs, activeGame]
  );

  // 現存する全タグを自動抽出
  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    gameSongs.forEach((s) => s.tags.forEach((t) => tagSet.add(t)));
    return Array.from(tagSet);
  }, [gameSongs]);

  // 検索ワード ＆ タグ絞り込み
  const filteredSongs = useMemo(() => {
    return gameSongs.filter((song) => {
      const matchesQuery = song.title
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
      const matchesTags = selectedTags.every((t) => song.tags.includes(t));
      return matchesQuery && matchesTags;
    });
  }, [gameSongs, searchQuery, selectedTags]);

  const sortedSongs = [...filteredSongs].sort((a, b) => {
    if (sortBy === "levelDesc") return getMaxLevel(b) - getMaxLevel(a);
    if (sortBy === "levelAsc") return getMaxLevel(a) - getMaxLevel(b);
    if (sortBy === "title") return a.title.localeCompare(b.title, "ja");
    if (sortBy === "bpmDesc") return (b.bpm ?? 0) - (a.bpm ?? 0);
    return (a.updatedAt ?? 0) - (b.updatedAt ?? 0); // デフォルト：更新新しい順
  });
  

  const toggleTagFilter = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.concat(tag)
    );
  };

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) || null,
    [songs, selectedSongId]
  );
  

  return (
      <LayoutGroup>
        <main className="flex h-full flex-col overflow-hidden">
        <div>
          {/* 背景ぼかしオーバーレイ（doneになるまでぼかしを維持） */}
          <AnimatePresence>
            {bootPhase !== "done" && (
              <motion.div
                key="boot-splash"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/60 px-6 backdrop-blur-md"
              >
                {bootPhase === "loading" && (
                  <motion.div
                    key="boot-gauge"
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.2 }}
                    className="w-full max-w-xs rounded-2xl border border-slate-800/80 bg-slate-900/80 p-5 text-center shadow-2xl backdrop-blur-lg"
                  >
                    <p className="font-mono text-xs font-bold tracking-wider text-cyan-300">
                      {bootTotal}曲の譜面を読み込み中... {bootProgress}%
                    </p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-sky-400 transition-all duration-75"
                        style={{ width: `${bootProgress}%` }}
                      />
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
  
          {/* 中央ロゴ（logoフェーズ中のみ画面中央に表示、movingでヘッダーへ飛ぶ） */}
          {bootPhase === "logo" && (
            <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center">
            <motion.div
              layoutId="app-logo"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="flex items-center gap-2.5 drop-shadow-[0_0_20px_rgba(34,211,238,0.4)]"
            >
              <Disc3 className="h-9 w-9 text-cyan-400" />
              <h1 className="text-3xl font-black tracking-tight text-white">
                ChartStudy<span className="text-cyan-400">-hub</span>
              </h1>
            </motion.div>
          </div>
          )}
          </div>
  
          {/* ヘッダー */}
          <header className="mt-4 mb-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
            {bootPhase === "moving" || bootPhase === "done" ? (
              <motion.div
                layoutId="app-logo"
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-[60] flex items-center gap-2"
              >
                <Disc3 className="h-6 w-6 text-cyan-400" />
                <h1 className="text-lg font-black tracking-tight text-white">
                  ChartStudy<span className="text-cyan-400">-hub</span>
                </h1>
              </motion.div>
            ) : (
              <div className="h-7 w-44" />
            )}
            </div>
  


        {/* ゲーム切り替えタブ (pjsk / hldm) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex rounded-xl bg-slate-900 p-1 border border-slate-800">
            {(["pjsk"] as GameType[]).map((game) => (
              <button
                key={game}
                type="button"
                onClick={() => {
                  setActiveGame(game);
                  setSelectedSongId(null);
                  setSelectedTags([]);
                  if(listScrollRef.current){listScrollRef.current.scrollTop = 0;}
                }}
                className={`rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                  activeGame === game
                    ? "bg-cyan-500 text-slate-950 shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {GAME_LABELS[game]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsBackupOpen(true)}
            aria-label="データのバックアップ・復元"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 transition hover:border-slate-700 hover:text-cyan-400 active:scale-95"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {selectedSong ? (
          <div key="detail" className="flex-1 overflow-y-auto">
          <SongDetail
            song={selectedSong}
            onBack={() => setSelectedSongId(null)}
            onUpdate={handleSongUpdate}
            onDelete={(id) => {
              updateAndSave(songs.filter((s) => s.id !== id));
              setSelectedSongId(null);
            }}
            onStatusToggle={handleStatusToggle}
          />
          </div>
        ) : (
          <div key="list" className="flex flex-1 flex-col min-h-0 overflow-hidden space-y-3">
            {/* 検索バー ＆ 曲追加ボタン（次はここにモーダルを繋ぐ！） */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="曲名で検索..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => {
                  if(listScrollRef.current){
                    listScrollRef.current.scrollTop = 0;
                  }
                  setSortBy(e.target.value as SortOption);
                  localStorage.setItem("chartstudy_sort", e.target.value as SortOption);
                }}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-cyan-500"
              >
                <option value="updated">追加順</option>
                <option value="levelDesc">レベルが高い順</option>
                <option value="levelAsc">レベルが低い順</option>
                <option value="title">曲名順</option>
                <option value="bpmDesc">BPMが速い順</option>
              </select>

              <button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm active:scale-95"
              >
                <Plus className="h-4 w-4" />
                曲追加
              </button>
            </div>

            {/* 現存タグ自動絞り込みチップ */}
            {availableTags.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {availableTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTagFilter(tag)}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? "bg-cyan-500 text-slate-950"
                          : "bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 曲カード一覧 */}
            <div 
              className="flex-1 overflow-y-auto min-h-0 pb-5 space-y-2.5"
              ref={(el) => {
                listScrollRef.current = el;
                if (el && savedScrollTopRef.current > 0) {
                  el.scrollTop = savedScrollTopRef.current;
                  savedScrollTopRef.current = 0;
                }
              }}
              onScroll={(e) => {
                const top = e.currentTarget.scrollTop;
                if (!showScrollTop && top > 200) {
                  setShowScrollTop(true);
                } else if (showScrollTop && top < 150) {
                  setShowScrollTop(false);
                }
              }}>
              {sortedSongs.length > 0 ? (
                sortedSongs.map((song) => (
                  <SongCard
                    key={song.id}
                    song={song}
                    onCardClick={(s) => {
                      if(listScrollRef.current){
                        savedScrollTopRef.current = listScrollRef.current.scrollTop;
                      }
                      setSelectedSongId(s.id);}}
                    onStatusToggle={handleStatusToggle}
                  />
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-800 py-12 text-center text-sm text-slate-500">
                  まだ曲データがありません。「+ 曲追加」から追加しよう！
                </div>
              )}
              
              <AnimatePresence>
              {showScrollTop && (
                <motion.button
                  type="button"
                  onClick={scrollToTop}
                  aria-label="一番上へ戻る"
                  initial={{ opacity: 0, scale: 0.8, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8, y: 10 }}
                  transition={{ duration: 0.18 }}
                  className="fixed bottom-9 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-cyan-500/40 bg-slate-900/90 text-cyan-400 shadow-lg shadow-black/50 backdrop-blur-md transition hover:bg-cyan-500 hover:text-slate-950 active:scale-90"
                >
                  <ArrowUp className="h-5 w-5" />
                </motion.button>
              )}
            </AnimatePresence>
            </div>
          </div>
        )}
        </AnimatePresence>
        <AnimatePresence>
        {isAddOpen && (
          <AddSongModal
            key="add-song-modal"
            activeGame={activeGame}
            existingTags={availableTags}
            onClose={() => setIsAddOpen(false)}
            onAdd={(newSong) => updateAndSave([newSong].concat(songs))}
          />
        )}
        {isBackupOpen && (
          <BackupModal
            key="backup-modal"
            songs={songs}
            onClose={() => setIsBackupOpen(false)}
            onRestore={(restored) => updateAndSave(restored)}
          />
        )}
      </AnimatePresence>
              {/* アップデート通知モーダル（画面中央） */}
            {/* アップデート通知モーダル */}
            <AnimatePresence>
        {updateInfo && (
          <motion.div
            key="update-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="w-full max-w-xs rounded-2xl border border-cyan-500/40 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="text-center">
                <span className="inline-block rounded-full bg-cyan-500/20 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-cyan-300">
                  v{updateInfo.version.replace(/^v/i, "")}
                </span>
                <h3 className="mt-1.5 text-base font-extrabold text-white">
                  アップデートがあります
                </h3>
              </div>
              {updateInfo.notes.length > 0 && (
                <ul className="mt-3 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-left text-xs text-slate-300">
                  {updateInfo.notes.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="mt-0.5 text-cyan-400">•</span>
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setUpdateInfo(null)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-slate-700"
                >
                  あとで
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="flex-1 rounded-xl bg-cyan-500 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-400 active:scale-95"
                >
                  今すぐ更新
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 緊急メンテナンス画面 */}
      {maintMessage && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center backdrop-blur-md">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/10 text-2xl">
            🛠️
          </div>
          <h2 className="text-lg font-black text-white">メンテナンス中</h2>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-300">
            {maintMessage}
          </p>
        </div>
      )}
      </main>
    </LayoutGroup>
  );
}
