"use client";

import React, { useState, useRef } from "react";
import { X, Sparkles, Loader2, ExternalLink } from "lucide-react";
import { Song, GameType, Difficulty, ChartInfo, GAME_LABELS } from "@/types/song";
import { motion } from "framer-motion";

interface AddSongModalProps {
  activeGame: GameType;
  existingTags: string[];
  onClose: () => void;
  onAdd: (newSong: Song) => void;
}

const DIFF_ORDER: Difficulty[] = ["E", "N", "H", "Ex", "Ma", "Ap"];

export default function AddSongModal({
  activeGame,
  existingTags,
  onClose,
  onAdd,
}: AddSongModalProps) {
  const [title, setTitle] = useState("");
  const [bpm, setBpm] = useState("");
  const [artist, setArtist] = useState("");
  const [levels, setLevels] = useState<Partial<Record<Difficulty, string>>>({
    E: "",
    N: "",
    H: "",
    Ex: "",
    Ma: "",
    Ap: "",
  });
  const [maxCombos, setMaxCombos] = useState<Partial<Record<Difficulty, string>>>({});
  const [tagsInput, setTagsInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

    // 6つの難易度入力欄への参照（ref）を保持する配列
    const levelInputRefs = useRef<(HTMLInputElement | null)[]>([]);

    // 難易度レベル入力（最大2桁に制限し、2桁埋まったら次の難易度欄へ自動フォーカス）
      // 難易度ごとに最大桁数を決める（EASYだけは1桁、それ以外は2桁）
  const handleLevelChange = (index: number, diff: Difficulty, rawValue: string) => {
    const maxDigits = diff === "E" ? 1 : 2;
    const digits = rawValue.replace(/[^0-9]/g, "").slice(0, maxDigits);

    setLevels((prev) => ({
      ...prev,
      [diff]: digits,
    }));

    // 最大桁数に達したら次の枠へ自動フォーカス
    if (digits.length === maxDigits) {
      const nextInput = levelInputRefs.current[index + 1];
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    }
  };

    const handleLevelKeyDown = (
        index: number,
        diff: Difficulty,
        e: React.KeyboardEvent<HTMLInputElement>
      ) => {
        if (e.key === "Backspace" && !levels[diff] && index > 0) {
          e.preventDefault(); // 前の枠の文字がいきなり消えるのを防ぐ（カーソル移動だけにする）
          const prevInput = levelInputRefs.current[index - 1];
          if (prevInput) {
            prevInput.focus();
          }
        }
      };
    

  const handleToggleExistingTag = (tag: string) => {
    const current = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (current.includes(tag)) {
      setTagsInput(current.filter((t) => t !== tag).join(", "));
    } else {
      setTagsInput(current.concat(tag).join(", "));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setIsLoading(true);
    try {
      // 入力された中で一番高い難易度を見つける（デフォルトは Ma）
      const enteredDiffs = DIFF_ORDER.filter(
        (d) => levels[d] && levels[d]!.trim() !== ""
      );
      const highestDiff = enteredDiffs.at(-1) || "Ma";

      const params = new URLSearchParams({
        title: trimmedTitle,
        artist: artist.trim(),
        game: activeGame,
        diff: highestDiff,
      });
      const gasURL = "https://script.google.com/macros/s/AKfycbw0UTnlQGZB9SXmIYQyMv2WX00SeBsiQGPiPUZNKruy8JaGyy55IxpEfWd59lxFWX3RsQ/exec?";
      const res = await fetch(gasURL + params.toString());
      const meta = res.ok
        ? await res.json()
        : { jacketUrl: null, trackViewUrl: null, youtubeId: null };

      const charts: Partial<Record<Difficulty, ChartInfo>> = {};
      DIFF_ORDER.forEach((diff) => {
        const raw = levels[diff];
        if (raw && raw.trim() !== "") {
          const num = parseInt(raw, 10);
          if (!Number.isNaN(num)) {
            
            charts[diff] = {
              level: num,
              status: "NONE",
              youtubeId: diff === highestDiff ? meta.youtubeId || null : null,
              startSec: 0,
              maxCombo: maxCombos[diff] ? Number(maxCombos[diff]) : undefined
            };
          }
        }
      });


      const parsedTags = Array.from(
        new Set(
          tagsInput
            .split(",")
            .map((t) => t.trim().replace(/^#/, ""))
            .filter(Boolean)
        )
      );

      const parsedBpm = bpm.trim() === "" ? null : parseInt(bpm, 10);

      const newSong: Song = {
        id: "song-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9),
        game: activeGame,
        title: trimmedTitle,
        artist: artist.trim() || meta.artistName || undefined,
        bpm: parsedBpm && !Number.isNaN(parsedBpm) ? parsedBpm : null,
        jacketUrl: meta.jacketUrl || null,
        trackViewUrl: meta.trackViewUrl || null,
        tags: parsedTags,
        charts,
        memo: "",
        updatedAt: Date.now(),
      };

      onAdd(newSong);
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.2, ease: "easeOut" }}>
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-white">
            新規楽曲を追加 ({GAME_LABELS[activeGame]})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* 曲名 */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-400">
              曲名（必須）
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例: 千本桜 / 群青讃歌"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-400">
              作曲者・ボカロP（任意・入力するとジャケット精度UP）
            </label>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="例: 黒うさP / ツミキ / DECO*27"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>
          {/* 難易度レベル入力（ある難易度だけでOK） */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-400">
              難易度レベル（存在する難易度のみ入力）
            </label>
            {title.trim() && (
                <a
                  href={`https://google.com/search?q=${encodeURIComponent(
                    `${activeGame === "pjsk" ? "プロセカ" : "ホロドリ"} ${title.trim()} 難易度 レベル`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                >
                  <ExternalLink className="h-3 w-3" />
                  Googleでレベル検索
                </a>
              )}
            <div className="grid grid-cols-6 gap-1.5">
              {DIFF_ORDER.map((diff, index) => (
                <div
                  key={diff}
                  className="flex flex-col items-center rounded-lg border border-slate-800 bg-slate-950 p-1.5"
                >
                  <span className="text-[10px] font-extrabold text-slate-400">
                    {diff}
                  </span>
                  <input
                    ref={(el) => {
                        levelInputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={diff === "E"? 1 : 2}
                    placeholder="-"
                    value={levels[diff] ?? ""}
                    onKeyDown={(e) => handleLevelKeyDown(index, diff, e)}
                    onChange={(e) =>
                        handleLevelChange(index, diff, e.target.value)
                    }
                    className="mt-0.5 w-full bg-transparent text-center font-mono text-xs font-bold text-white outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* BPM（任意・あとからでもOK） */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-400">
              BPM（任意・あとで検索やTAP測定も可）
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={bpm}
              onChange={(e) => setBpm(e.target.value)}
              placeholder="例: 170"
              className="w-28 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>

          {/* タグ */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-400">
              タグ（カンマ区切り・既存タグタップで追加）
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="例: ボカロ, Appendあり"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500"
            />
            {existingTags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {existingTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleExistingTag(tag)}
                    className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-cyan-300 hover:bg-slate-700"
                  >
                    +#{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || !title.trim()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-400 disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                ジャケット・動画を取得中...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                自動取得して追加する
              </>
            )}
          </button>
        </form>
      </div>
    </motion.div>
  );
}
