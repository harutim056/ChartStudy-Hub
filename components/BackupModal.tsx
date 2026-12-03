"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import { Download, Upload, X } from "lucide-react";
import { Song } from "@/types/song";

interface BackupModalProps {
  songs: Song[];
  onClose: () => void;
  onRestore: (restoredSongs: Song[]) => void;
}

export default function BackupModal({
  songs,
  onClose,
  onRestore,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 1. .json ファイルとしてダウンロード書き出し
  const handleExportFile = () => {
    const json = JSON.stringify(songs, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    // 日付入りのファイル名を生成 (例: chartstudy-backup-2026-12-02.json)
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chartstudy-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 2. .json ファイルを選択して読み込み復元
    // 2. .json ファイルを選択して「未登録の曲だけ」を差分インポート
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
    
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const text = String(reader.result || "");
            const parsed = JSON.parse(text);
    
            if (!Array.isArray(parsed)) {
              alert("正しいバックアップファイル（配列形式のJSON）ではありません");
              return;
            }
            const valid = parsed.every(
              (item) => item && typeof item.id === "string" && typeof item.title === "string"
            );
            if (!valid) {
              alert("ファイル内の曲データ形式が壊れています");
              return;
            }
    
            // すでに持っている曲の「ID」と「ゲーム＋曲名（小文字正規化）」をセット化
            const existingIds = new Set(songs.map((s) => s.id));
            const existingTitleKeys = new Set(
              songs.map((s) => `${s.game}:${s.title.trim().toLowerCase()}`)
            );
    
            // 一致しない（未登録の）曲だけを抽出
            const newSongs = (parsed as Song[]).filter((item) => {
              const titleKey = `${item.game}:${item.title.trim().toLowerCase()}`;
              return !existingIds.has(item.id) && !existingTitleKeys.has(titleKey);
            });
    
            if (newSongs.length === 0) {
              alert("新しい曲はありませんでした（すべて登録済みの曲と一致しています）");
              return;
            }
    
            if (
              window.confirm(
                `ファイル内の ${parsed.length} 曲のうち、未登録の ${newSongs.length} 曲を追加インポートしますか？（既存の曲データは消えません）`
              )
            ) {
              // 未登録の曲だけを先頭に追加して保存！
              onRestore([...newSongs, ...songs]);
              onClose();
            }
          } catch {
            alert("JSONファイルの読み込みに失敗しました。正しい .json ファイルを選んでください。");
          } finally {
            if (fileInputRef.current) fileInputRef.current.value = "";
          }
        };
        reader.readAsText(file);
      };
    

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9}}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl">
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <h2 className="text-sm font-extrabold text-white">
            データのバックアップ・復元
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. ダウンロード（書き出し） */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-300">
            1. バックアップファイルを保存（全 {songs.length} 曲）
          </p>
          <p className="text-[11px] text-slate-400">
            現在の全曲データ・メモ・判定スコアを <code className="text-cyan-300">.json</code> ファイルとして端末にダウンロードします。
          </p>
          <button
            type="button"
            onClick={handleExportFile}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 py-2.5 text-xs font-extrabold text-slate-950 shadow transition active:scale-95"
          >
            <Download className="h-4 w-4" />
            JSONファイルをダウンロードする
          </button>
        </div>

        {/* 2. ファイル選択で復元（読み込み） */}
        <div className="space-y-2 border-t border-slate-800 pt-3">
          <p className="text-xs font-bold text-slate-300">
            2. バックアップファイルから復元
          </p>
          <p className="text-[11px] text-slate-400">
            保存しておいた <code className="text-cyan-300">.json</code> ファイルを選択してデータを復元します。
          </p>

          {/* 隠しfile input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-extrabold text-slate-200 transition hover:bg-slate-700 active:scale-95"
          >
            <Upload className="h-4 w-4 text-cyan-400" />
            JSONファイルを選択して復元する
          </button>
        </div>
      </div>
    </motion.div>
  );
}
