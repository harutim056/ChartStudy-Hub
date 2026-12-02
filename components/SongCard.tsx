"use client";

import React from "react";
import { motion } from "framer-motion";
import { Music } from "lucide-react";
import { Song, Difficulty, ClearStatus } from "@/types/song";

interface SongCardProps {
  song: Song;
  onCardClick?: (song: Song) => void;
  onStatusToggle?: (songId: string, diff: Difficulty) => void;
}

const DIFF_ORDER: Difficulty[] = ["E", "N", "H", "Ex", "Ma", "Ap"];

// 本家準拠の難易度カラー（外側の背景色）
const DIFF_COLORS: Record<Difficulty, string> = {
  E: "bg-emerald-500 text-white",
  N: "bg-sky-500 text-white",
  H: "bg-amber-500 text-white",
  Ex: "bg-rose-500 text-white",
  Ma: "bg-purple-600 text-white",
  Ap: "bg-gradient-to-r from-fuchsia-500 via-purple-500 to-cyan-400 text-white",
};

// 二重バッジ内側のクリア状況チップ
function StatusInnerBadge({ status }: { status: ClearStatus }) {
  if (status === "NONE") return null;

  if (status === "CL") {
    return (
      <span className="ml-1 text-[10px] font-extrabold tracking-tighter text-white drop-shadow">
        CL
      </span>
    );
  }

  if (status === "FC") {
    return (
      <span className="ml-1 rounded px-1 py-[1px] text-[10px] font-extrabold leading-none bg-pink-200 text-pink-900 shadow-sm">
        FC
      </span>
    );
  }

  // AP（虹色チップ）
  return (
    <span className="ml-1 rounded px-1 py-[1px] text-[10px] font-extrabold leading-none bg-gradient-to-r from-pink-200 via-yellow-200 to-cyan-200 text-slate-900 shadow-sm">
      AP
    </span>
  );
}

export default function SongCard({
  song,
  onCardClick,
  onStatusToggle,
}: SongCardProps) {
  return (
    <motion.div
     layoutId={`song-card-${song.id}`}
     transition={{ type: "spring", stiffness: 260, damping: 28 }}
     onClick={() => onCardClick?.(song)}
      className={`flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3 shadow-md ${
        onCardClick ? "cursor-pointer hover:border-slate-700 active:scale-[0.99]" : ""
      }`}
    >
      {/* 左側：1:1 正方形ジャケット ＋ ↑提供: iTunes */}
      <div className="flex w-16 shrink-0 flex-col items-center">
        <div className="relative aspect-square w-16 overflow-hidden rounded-lg bg-slate-800 border border-slate-700/60 flex items-center justify-center">
          {song.jacketUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={song.jacketUrl}
              alt={song.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <Music className="h-7 w-7 text-slate-500" />
          )}
        </div>

        {/* Apple規約クリア用リンク（誤爆防止のためiTunes文字のみリンク） */}
        {song.trackViewUrl && (
          <p
            onClick={(e) => e.stopPropagation()}
            className="mt-1 text-center text-[10px] leading-tight text-slate-400"
          >
            ↑提供:{" "}
            <a
              href={song.trackViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-200"
            >
              iTunes
            </a>
          </p>
        )}
      </div>

      {/* 右側：上段（タイトル＋タグ） / 下段（二重難易度バッジ） */}
      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch">
        {/* 上段 */}
        <div>
          <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
              <h3 className="truncate text-base font-extrabold text-white">
                {song.title}
              </h3>
              {song.artist && (
                <p className="mt-0.5 truncate text-xs font-medium text-slate-400">
                  {song.artist}
                </p>
              )}
            </div>
            {song.bpm && (
              <span className="shrink-0 text-[11px] font-mono text-slate-400">
                BPM {song.bpm}
              </span>
            )}
          </div>

          {song.tags.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {song.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 下段：二重難易度バッジ（タップで NONE → CL → FC → AP 切替） */}
                {/* 下段：二重難易度バッジ（表示専用） */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
          {DIFF_ORDER.map((diff) => {
            const chart = song.charts[diff];
            if (!chart) return null;

            return (
              <span
                key={diff}
                className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-bold shadow-sm ${DIFF_COLORS[diff]}`}
              >
                <span>
                  {diff}:{chart.level}
                </span>
                <StatusInnerBadge status={chart.status} />
              </span>
            );
          })}
        </div>

      </div>
    </motion.div>
  );
}
