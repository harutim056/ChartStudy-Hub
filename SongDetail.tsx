"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  RotateCcw,
  RotateCw,
  Bookmark,
  ExternalLink,
  Play,
  Pause,
  Square,
  Plus,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { Song, Difficulty, ChartInfo } from "@/types/song";
import SongCard from "./SongCard";

interface SongDetailProps {
  song: Song;
  onBack: () => void;
  onUpdate: (updatedSong: Song) => void;
  onDelete: (songId: string) => void;
  onStatusToggle: (songId: string, diff: Difficulty) => void;
}

const DIFF_ORDER: Difficulty[] = ["E", "N", "H", "Ex", "Ma", "Ap"];


// YouTube URLまたは11文字IDから動画IDと開始秒数を自動抽出する関数
function parseYouTubeInput(input: string): { id: string | null; sec: number | null } {
  const trimmed = input.trim();
  
  if (!trimmed) return { id: null, sec: null };

  // すでに11文字のIDだけの場合
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { id: trimmed, sec: null };
  }

  try {
    const url = new URL(trimmed);
    let id: string | null = null;

    if (url.hostname.includes("youtu.be")) {
      id = url.pathname.slice(1).split("/")[0] || null;
    } else if (url.pathname.startsWith("/shorts/")) {
      id = url.pathname.split("/")[2] || null;
    } else {
      id = url.searchParams.get("v");
    }

    const tParam = url.searchParams.get("t") || url.searchParams.get("start");
    const sec = tParam ? parseInt(tParam.replace(/\D/g, ""), 10) : null;

    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return { id, sec: Number.isNaN(sec) ? null : sec };
    }
  } catch {
    // URLパース失敗時は正規表現フォールバック
    const match = trimmed.match(/(?:v=|\/|be\/)([a-zA-Z0-9_-]{11})/);
    if (match) return { id: match[1], sec: null };
  }
  return { id: null, sec: null };
}

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}
const searchedKeys = new Set<string>();
export default function SongDetail({
  song,
  onBack,
  onUpdate,
  onDelete,
  onStatusToggle,
}: SongDetailProps) {
    const availableDiffs = DIFF_ORDER.filter((d) => Boolean(song.charts[d]));
    const [selectedDiff, setSelectedDiff] = useState<Difficulty>(
      availableDiffs.at(-1) || "Ma"
    );
  
    // 選択中難易度のチャート情報（旧データ互換フォールバック付き）
    const activeChart = song.charts[selectedDiff];
    const rawYoutubeId =
    activeChart?.youtubeId !== undefined
      ? activeChart.youtubeId
      : song.youtubeId || null;

    const currentYoutubeId = rawYoutubeId === "NONE" ? null : rawYoutubeId;
    const currentStartSec =
      activeChart?.startSec !== undefined
        ? activeChart.startSec
        : song.startSec || 0;
  
  // YouTube IFrame API プレイヤー管理
  const playerRef = useRef<any>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [urlInput, setUrlInput] = useState<string>("");

  // BPMメトロノーム（Web Audio API）管理
  const [isPlayingMetro, setIsPlayingMetro] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerIdRef = useRef<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);

  // タグ追加用
  const [newTag, setNewTag] = useState("");

  const playerHostId = `yt-host-${song.id}-${selectedDiff}`;

  const [isPlayingYt, setIsPlayingYt] = useState(false);
  const [ytTime, setYtTime] = useState(currentStartSec);
  const [ytDuration, setYtDuration] = useState(0);
  const [isFetchingVideo, setIsFetchingVideo] = useState(false);

  const currentMaxCombo = activeChart?.maxCombo || 0;


  // 選択した難易度に動画がまだ無ければ、タブ切替時に自動取得する
  useEffect(() => {
    const cacheKey = `${song.id}-${selectedDiff}`;
    if (rawYoutubeId || !activeChart || searchedKeys.has(cacheKey)) return;
    searchedKeys.add(cacheKey);
    let cancelled = false;
    const autoFetch = async () => {
      setIsFetchingVideo(true);
      try {
        const params = new URLSearchParams({
          title: song.title,
          game: song.game,
          diff: selectedDiff,
        });
        const gasURL = "https://script.google.com/macros/s/AKfycbw0UTnlQGZB9SXmIYQyMv2WX00SeBsiQGPiPUZNKruy8JaGyy55IxpEfWd59lxFWX3RsQ/exec?";
        const res = await fetch(gasURL + params.toString());
        if (!res.ok || cancelled) return;
        const meta = await res.json();
        if (meta.youtubeId && !cancelled) {
          updateActiveChart({ youtubeId: meta.youtubeId, startSec: 0 });
        }
      } finally {
        if (!cancelled) setIsFetchingVideo(false);
      }
    };

    autoFetch();
    return () => {
      cancelled = true;
    };
  }, [song.id, selectedDiff, rawYoutubeId]);


  // 0.25秒ごとに現在の再生秒数と総時間をYouTubeから取得
  useEffect(() => {
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (p && typeof p.getCurrentTime === "function") {
        setYtTime(p.getCurrentTime() || 0);
        setYtDuration(p.getDuration() || 0);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const toggleYtPlay = () => {
    const p = playerRef.current;
    if (!p || !p.getPlayerState) return;
    // 1 = 再生中
    if (p.getPlayerState() === 1) {
      p.pauseVideo();
      setIsPlayingYt(false);
    } else {
      p.playVideo();
      setIsPlayingYt(true);
    }
  };

  useEffect(() => {
    if (!currentYoutubeId) return;
    let isCancelled = false;

    const createPlayer = () => {
      if (isCancelled || !window.YT || !window.YT.Player) return;
      if (!document.getElementById(playerHostId)) return;

      playerRef.current = new window.YT.Player(playerHostId, {
        videoId: currentYoutubeId,
        playerVars: {
          start: currentStartSec,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onStateChange: (e: any) => {
            setIsPlayingYt(e.data === 1);
          },
        },
      });
    };

    if (!window.YT || !window.YT.Player) {
      const scriptUrl = "https://" + "www." + "youtube" + ".com/iframe_api";
      if (!document.querySelector(`script[src="${scriptUrl}"]`)) {
        const tag = document.createElement("script");
        tag.src = scriptUrl;
        document.body.appendChild(tag);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevReady) prevReady();
        createPlayer();
      };
    } else {
      createPlayer();
    }

    return () => {
      isCancelled = true;
      playerRef.current = null;
    };
  }, [currentYoutubeId, playerHostId, currentStartSec]);

  

  const seekRelative = (delta: number) => {
    const p = playerRef.current;
    if (!p || !p.getCurrentTime) return;
    const next = Math.max(0, p.getCurrentTime() + delta);
    p.seekTo(next, true);
  };

  const changeRate = (rate: number) => {
    setPlaybackRate(rate);
    const p = playerRef.current;
    if (p && p.setPlaybackRate) {
      p.setPlaybackRate(rate);
    }
  };

  const saveCurrentSec = () => {
    const p = playerRef.current;
    if (!p || !p.getCurrentTime) return;
    const current = Math.floor(p.getCurrentTime());
    updateActiveChart({ startSec: current });
  };
  const updateActiveChart = (patch: Partial<ChartInfo>) => {
    if (!activeChart) return;
    const nextChart = Object.assign({}, activeChart, patch);
    const nextCharts = Object.assign({}, song.charts, {
      [selectedDiff]: nextChart,
    });
    onUpdate(Object.assign({}, song, { charts: nextCharts, updatedAt: Date.now() }));
  };

  const handleApplyUrl = () => {
    const { id, sec } = parseYouTubeInput(urlInput);
    if (!id) {
      alert("有効なYouTube URLまたは11文字の動画IDを入力してください");
      return;
    }
    updateActiveChart({
      youtubeId: id,
      startSec: sec !== null ? sec : currentStartSec,
    });
    setUrlInput("");
  };


  const insertMemoSnippet = (snippet: string) => {
    const p = playerRef.current;
    let textToAdd = snippet;
    if (snippet === "[現在秒数]" && p && p.getCurrentTime) {
      const sec = Math.floor(p.getCurrentTime());
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, "0");
      textToAdd = `${m}:${s} `;
    }
    const needsSpace =
      song.memo.length > 0 && !song.memo.endsWith(" ") && !song.memo.endsWith("\n");
    const prefix = needsSpace ? " " : "";
    onUpdate(
      Object.assign({}, song, {
        memo: `${song.memo}${prefix}${textToAdd}`,
        updatedAt: Date.now(),
      })
    );
  };




  // Web Audio メトロノーム制御
  useEffect(() => {
    if (!isPlayingMetro || !song.bpm || song.bpm <= 0) {
      if (timerIdRef.current) window.clearInterval(timerIdRef.current);
      return;
    }

    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext ||
        (window as any).webkitAudioContext)();
    }

    const playClick = () => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1000, ctx.currentTime);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    };

    playClick();
    const intervalMs = 60000 / song.bpm;
    timerIdRef.current = window.setInterval(playClick, intervalMs);

    return () => {
      if (timerIdRef.current) window.clearInterval(timerIdRef.current);
    };
  }, [isPlayingMetro, song.bpm]);

  // TAPでBPM測定
  const handleTapBpm = () => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    if (taps.length > 0 && now - taps[taps.length - 1] > 2000) {
      tapTimesRef.current = [now];
      return;
    }
    taps.push(now);
    if (taps.length > 6) taps.shift();

    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) {
        sum += taps[i] - taps[i - 1];
      }
      const avgMs = sum / (taps.length - 1);
      const measured = Math.round(60000 / avgMs);
      onUpdate({ ...song, bpm: measured, updatedAt: Date.now() });
    }
  };

  const updateJudge = (
    targetDiff: Difficulty,
    key: "P" | "Gr" | "Go" | "B" | "M",
    rawVal: string
  ) => {
    const targetChart = song.charts[targetDiff];
    if (!targetChart) return;

    // 先頭の「0」の直後に数字が打たれた時だけ先頭の0を消す（例: "01" → "1", "10" → "10"のまま！）
    const cleaned = rawVal.replace(/^0+(?=\d)/, "");
    const num = cleaned === "" ? 0 : Math.max(0, parseInt(cleaned, 10) || 0);

    const nextPatch: Partial<ChartInfo> = {
      [key]: cleaned === "" ? undefined : num,
    };

    const mc = targetChart.maxCombo || 0;
    if (mc > 0 && key !== "P") {
      const gr = key === "Gr" ? num : targetChart.Gr || 0;
      const go = key === "Go" ? num : targetChart.Go || 0;
      const b = key === "B" ? num : targetChart.B || 0;
      const m = key === "M" ? num : targetChart.M || 0;
      nextPatch.P = Math.max(0, mc - (gr + go + b + m));
    }

    const nextChart = Object.assign({}, targetChart, nextPatch);
    const nextCharts = Object.assign({}, song.charts, {
      [targetDiff]: nextChart,
    });
    onUpdate(
      Object.assign({}, song, {
        charts: nextCharts,
        updatedAt: Date.now(),
      })
    );
  };


 

  // タグ追加・削除
  const handleAddTag = () => {
    const cleaned = newTag.trim().replace(/^#/, "");
    if (!cleaned || song.tags.includes(cleaned)) return;
    onUpdate({
      ...song,
      tags: [...song.tags, cleaned],
      updatedAt: Date.now(),
    });
    setNewTag("");
  };

  const handleRemoveTag = (target: string) => {
    onUpdate({
      ...song,
      tags: song.tags.filter((t) => t !== target),
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="space-y-4 pb-10">
      {/* 戻るヘッダー */}
      <button
        type="button"
        onClick={() => {
          setIsPlayingMetro(false);
          onBack();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
      >
        <ArrowLeft className="h-4 w-4" />
        一覧へ戻る
      </button>

      {/* 1番上：一覧と同じカードが「ヒュッ！」と飛んでくる定位置 */}
      <SongCard song={song} onStatusToggle={onStatusToggle} />
        
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.32, ease: "easeOut" }}
            className="space-y-4">
                       {/* YouTube プレイヤー ＆ 専用コックピットUI */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-xl">
        {/* 1. 難易度切り替えタブバー */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-slate-950/90 px-3 py-2">
          <span className="mr-1 text-[11px] font-bold tracking-wider text-slate-400">
            CHART
          </span>
          {availableDiffs.map((diff) => {
            const c = song.charts[diff]!;
            const isSelected = diff === selectedDiff;
            return (
              <button
                key={diff}
                type="button"
                onClick={() => setSelectedDiff(diff)}
                className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                  isSelected
                    ? "bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30"
                    : "bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                }`}
              >
                {diff}:{c.level}
              </button>
            );
          })}
        </div>

        {/* 2. 動画モニター枠（YouTube標準UIを隠し、タップで再生/停止を完全制御） */}
                {/* 2. 動画モニター枠（YouTube標準UIを隠し、タップで再生/停止を完全制御） */}
        {currentYoutubeId ? (
          <div
            key={playerHostId + "-" + currentYoutubeId}
            className="relative aspect-video w-full overflow-hidden bg-black"
          >
            <div
              id={playerHostId}
              className="pointer-events-none h-full w-full scale-[1.01]"
            />
            {/* 画面全体をタップして再生/停止を切り替える透明オーバーレイ */}
            <button
              type="button"
              onClick={toggleYtPlay}
              aria-label="再生・一時停止"
              className="absolute inset-0 z-10 flex items-center justify-center bg-transparent transition active:bg-black/20"
            >
              {!isPlayingYt && (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-950/80 text-cyan-400 shadow-lg ring-1 ring-cyan-400/40 backdrop-blur-sm">
                  <Play className="ml-0.5 h-6 w-6 fill-current" />
                </div>
              )}
            </button>
          </div>
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center bg-slate-950 p-4 text-center text-sm text-slate-400">
            {isFetchingVideo ? (
              <p className="animate-pulse font-bold text-cyan-400">
                {selectedDiff} の譜面確認動画を自動取得中...
              </p>
            ) : (
              <>
                <p className="font-semibold text-slate-300">
                  {selectedDiff} の動画が見つかりませんでした
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  下の「YouTube動画を変更」欄からURLを貼って手動設定できます
                </p>
                <button
                  type="button"
                  onClick={() => {
                    searchedKeys.delete(`${song.id}-${selectedDiff}`);
                    updateActiveChart({ youtubeId: null });
                  }}
                  className="mt-2 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:bg-slate-700"
                >
                  もう一度自動検索する
                </button>
              </>
            )}
          </div>
        )}


        {/* 3. 自作シークバー（上段） */}
        {currentYoutubeId && (
          <div className="flex items-center gap-2.5 border-t border-slate-800/80 bg-slate-950/70 px-3.5 pt-2.5 pb-1">
            <span className="w-9 font-mono text-[11px] font-semibold tabular-nums text-cyan-300">
              {Math.floor(ytTime / 60)}:
              {String(Math.floor(ytTime) % 60).padStart(2, "0")}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(ytDuration))}
              value={Math.floor(ytTime)}
              onChange={(e) => {
                const sec = Number(e.target.value);
                setYtTime(sec);
                playerRef.current?.seekTo(sec, true);
              }}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-slate-800 accent-cyan-400"
            />
            <span className="w-9 text-right font-mono text-[11px] tabular-nums text-slate-500">
              {Math.floor(ytDuration / 60)}:
              {String(Math.floor(ytDuration) % 60).padStart(2, "0")}
            </span>
          </div>
        )}

        {/* 4. 統合操作パネル（下段：再生・スキップ / 速度セグメント / 難所記憶） */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 px-3 py-2.5">
          {/* 左：再生・停止 ＋ -3s / +3s */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleYtPlay}
              className="inline-flex h-8 w-9 items-center justify-center rounded-lg bg-cyan-500 text-slate-950 shadow-sm transition active:scale-95"
            >
              {isPlayingYt ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => seekRelative(-3)}
                className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800 active:scale-95"
              >
                <RotateCcw className="h-3 w-3 text-slate-400" />
                3s
              </button>
              <div className="h-3.5 w-[1px] bg-slate-800" />
              <button
                type="button"
                onClick={() => seekRelative(3)}
                className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800 active:scale-95"
              >
                3s
                <RotateCw className="h-3 w-3 text-slate-400" />
              </button>
            </div>
          </div>

          {/* 中央：速度セグメントバー */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
            {[0.5, 0.75, 1].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => changeRate(rate)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] font-bold transition ${
                  playbackRate === rate
                    ? "bg-slate-700 text-cyan-300 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          {/* 右：難所記憶ボタン */}
          <button
            type="button"
            onClick={saveCurrentSec}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-300 transition hover:bg-amber-500/25 active:scale-95"
          >
            <Bookmark className="h-3.5 w-3.5" />
            難所 ({currentStartSec}s)
          </button>
        </div>
      </section>

                {/* 5判定 (P / Gr / Go / B / M) 詳細記録 */}
                      {/* 5判定 (P / Gr / Go / B / M) 詳細記録 */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
        <span className="mb-2 block text-xs font-extrabold tracking-wider text-slate-400">
          SCORE & JUDGES
        </span>

        <div className="space-y-2.5">
          {DIFF_ORDER.map((diff) => {
            const chart = song.charts[diff];
            if (!chart) return null;

            return (
              <div
                key={diff}
                className="space-y-2 rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5"
              >
                {/* 上段：難易度レベル ＋ クリア状況切替 ＋ その難易度の総ノーツ数 */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-12 text-xs font-extrabold text-slate-200">
                      {diff}:{chart.level}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStatusToggle(song.id, diff)}
                      className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-extrabold text-cyan-300 hover:bg-slate-700 active:scale-95"
                    >
                      {chart.status === "NONE" ? "未クリア" : chart.status}
                    </button>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <span>総ノーツ:</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={chart.maxCombo ?? ""}
                      placeholder="未設定"
                      onChange={(e) => {
                        const mc = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                        const nextPatch: Partial<ChartInfo> = {
                          maxCombo: mc > 0 ? mc : undefined,
                        };
                        if (mc > 0) {
                          const nonP =
                            (chart.Gr || 0) +
                            (chart.Go || 0) +
                            (chart.B || 0) +
                            (chart.M || 0);
                          nextPatch.P = Math.max(0, mc - nonP);
                        }
                        const nextChart = Object.assign({}, chart, nextPatch);
                        onUpdate(
                          Object.assign({}, song, {
                            charts: Object.assign({}, song.charts, {
                              [diff]: nextChart,
                            }),
                            updatedAt: Date.now(),
                          })
                        );
                      }}
                      className="w-16 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right font-mono text-xs font-bold text-cyan-300 outline-none focus:border-cyan-500"
                    />
                  </label>
                </div>

                {/* 下段：5判定入力ボックス */}
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {(
                    [
                      { key: "P", label: "P", color: "text-cyan-300" },
                      { key: "Gr", label: "Gr", color: "text-pink-300" },
                      { key: "Go", label: "Go", color: "text-emerald-300" },
                      { key: "B", label: "B", color: "text-amber-300" },
                      { key: "M", label: "M", color: "text-slate-400" },
                    ] as const
                  ).map(({ key, label, color }) => (
                    <label
                      key={key}
                      className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-1"
                    >
                      <span className={`text-[10px] font-bold ${color}`}>
                        {label}
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="-"
                        value={chart[key] ?? ""}
                        onChange={(e) => updateJudge(diff, key, e.target.value)}
                        className="w-11 bg-transparent text-right font-mono text-xs text-slate-100 outline-none"
                      />
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>


                {/* BPM ＆ Web Audio メトロノーム */}
                <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-400">BPM</span>
                        <input
                        type="number"
                        inputMode="numeric"
                        value={song.bpm ?? ""}
                        placeholder="170"
                        onChange={(e) => {
                            const v = e.target.value === "" ? null : parseInt(e.target.value, 10);
                            onUpdate({
                            ...song,
                            bpm: Number.isNaN(v as number) ? null : v,
                            updatedAt: Date.now(),
                            });
                        }}
                        className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-slate-100 outline-none focus:border-cyan-500"
                        />

                        <button
                        type="button"
                        onClick={() => setIsPlayingMetro(!isPlayingMetro)}
                        disabled={!song.bpm}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            isPlayingMetro
                            ? "bg-rose-500 text-white"
                            : "bg-cyan-500 text-slate-950 disabled:opacity-40"
                        }`}
                        >
                        {isPlayingMetro ? (
                            <>
                            <Square className="h-3.5 w-3.5" /> 停止
                            </>
                        ) : (
                            <>
                            <Play className="h-3.5 w-3.5" /> メトロノーム
                            </>
                        )}
                        </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                        type="button"
                        onClick={handleTapBpm}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 active:bg-cyan-500 active:text-slate-950"
                        >
                        TAP測定
                        </button>

                        <a
                        href={"https://google.com/search?q=" + encodeURIComponent(song.title + " BPM")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-slate-700"
                        >

                        BPM検索
                        <ExternalLink className="h-3 w-3" />
                        </a>
                    </div>
                    </div>
                </section>

                {/* 角丸カード型 攻略メモUI（上段テキスト ＋ 下段定型ボタン） */}
                <section className="overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-lg">
                    <div className="p-3">
                    <span className="mb-1.5 block text-xs font-bold text-slate-400">
                        攻略メモ・運指ノート
                    </span>
                    <textarea
                        rows={4}
                        value={song.memo}
                        placeholder="難所の運指や意識することをメモ..."
                        onChange={(e) =>
                        onUpdate({ ...song, memo: e.target.value, updatedAt: Date.now() })
                        }
                        className="w-full resize-none bg-transparent text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none"
                    />
                    </div>
                    <div className="flex flex-wrap gap-1.5 border-t border-slate-800 bg-slate-950/70 px-3 py-2">
                    {[
                        "[現在秒数]",
                        "右始動",
                        "左始動",
                        "全押し",
                        "縦連注意",
                        "ソフラン",
                    ].map((snippet) => (
                        <button
                        key={snippet}
                        type="button"
                        onClick={() => insertMemoSnippet(snippet)}
                        className="rounded-md bg-slate-800 px-2 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700 active:scale-95"
                        >
                        +{snippet}
                        </button>
                    ))}
                    </div>
                </section>

                {/* タグ編集 ＆ YouTube動画URL差し替え */}
                <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                    <div>
                    <span className="mb-1.5 block text-xs font-bold text-slate-400">
                        タグ管理
                    </span>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                        {song.tags.map((tag) => (
                        <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-cyan-300"
                        >
                            #{tag}
                            <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="text-slate-400 hover:text-rose-400"
                            >
                            <X className="h-3 w-3" />
                            </button>
                        </span>
                        ))}
                    </div>
                    <div className="flex gap-2">
                        <input
                        type="text"
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAddTag()}
                        placeholder="新しいタグを追加..."
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none"
                        />
                        <button
                        type="button"
                        onClick={handleAddTag}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200"
                        >
                        <Plus className="h-3.5 w-3.5" />
                        追加
                        </button>
                    </div>
                    </div>

                    <div className="border-t border-slate-800 pt-3">
                    <span className="mb-1.5 block text-xs font-bold text-slate-400">
                        YouTube動画を変更（URL貼り付けでID自動抽出）
                    </span>
                    <div className="flex gap-2">
                        <input
                        type="text"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://youtu.be... を貼り付け"
                        className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none"
                        />
                        <button
                        type="button"
                        onClick={handleApplyUrl}
                        className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                        >
                        反映
                        </button>
                    </div>
                    </div>
                            {/* ジャケット画像URL手動変更（iTunesに原曲がない曲用） */}
                        <div className="border-t border-slate-800 pt-3">
                        <span className="mb-1.5 block text-xs font-bold text-slate-400">
                            ジャケット画像URLを変更（直接貼り付け）
                        </span>
                        <div className="flex gap-2">
                            <input
                            type="text"
                            defaultValue={song.jacketUrl || ""}
                            onBlur={(e) => {
                                const val = e.target.value.trim();
                                onUpdate(
                                Object.assign({}, song, {
                                    jacketUrl: val || null,
                                    trackViewUrl: val ? null : song.trackViewUrl,
                                    updatedAt: Date.now(),
                                })
                                );
                            }}
                            placeholder="https://... 画像URLを貼り付け"
                            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none"
                            />
                        </div>
                        </div>

                        {/* 曲の削除ボタン */}
                        <div className="border-t border-slate-800 pt-3 flex justify-end">
                        <button
                            type="button"
                            onClick={() => {
                            if (window.confirm(`「${song.title}」を削除しますか？`)) {
                                onDelete(song.id);
                            }
                            }}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/25"
                        >
                            この曲を削除する
                        </button>
                        </div>

                </section>
        </motion.div>
      
    </div>
  );
}
