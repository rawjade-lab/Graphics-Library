"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ARTWORK_ITEMS, ArtworkItem } from "@/data/artworks";

interface ArtworkModalProps {
  open?: boolean;
  isOpen?: boolean;
  onClose: () => void;
  items?: ArtworkItem[];
}

export default function ArtworkModal({
  open,
  isOpen,
  onClose,
  items,
}: ArtworkModalProps) {
  const [index, setIndex] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 860,
  });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const visible = open !== undefined ? open : isOpen !== undefined ? isOpen : true;

  const list: ArtworkItem[] = React.useMemo(() => {
    if (items && items.length > 0) return items;
    return ARTWORK_ITEMS;
  }, [items]);

  const maxIndex = Math.max(0, list.length - 1);
  const safeIndex = Math.max(0, Math.min(index, maxIndex));
  const current = list[safeIndex];

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    setIsLoading(true);
    setImgFailed(false);
  }, [safeIndex, current?.src]);

  const goPrev = useCallback(() => {
    setIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setIndex((prev) => Math.min(maxIndex, prev + 1));
  }, [maxIndex]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, onClose, goPrev, goNext]);

  if (!visible || !current) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const end = e.changedTouches[0];
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!end) return;
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) < 50) return;
    if (dx < 0) goNext();
    else goPrev();
  };

  // 다른 모달들(max-w-6xl / h-[88vh] max-h-[820px])과 동일한 최대 상한선
  const maxBoxW = Math.min(1152, Math.floor(viewport.w * 0.94));
  const maxBoxH = Math.min(820, Math.floor(viewport.h * 0.88));

  let boxW = Math.min(720, maxBoxW);
  let boxH = Math.min(540, maxBoxH);

  if (naturalSize && naturalSize.w > 0 && naturalSize.h > 0) {
    const scale = Math.min(1, maxBoxW / naturalSize.w, maxBoxH / naturalSize.h);
    boxW = Math.max(240, Math.round(naturalSize.w * scale));
    boxH = Math.max(200, Math.round(naturalSize.h * scale));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 select-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Artwork Viewer"
    >
      <div
        style={{ width: `${boxW}px`, height: `${boxH}px` }}
        className={`relative max-w-6xl rounded-2xl bg-[#121214] border border-white/10 shadow-2xl overflow-hidden flex items-center justify-center transition-[width,height] duration-200 ease-out`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-30 w-8 h-8 rounded-full bg-black/65 hover:bg-[#ef233c] text-white flex items-center justify-center text-xs font-bold transition cursor-pointer"
        >
          ✕
        </button>

        {isLoading && !imgFailed && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#121214] text-xs font-mono tracking-[0.22em] text-white/75 uppercase">
            LOADING...
          </div>
        )}

        {!imgFailed ? (
          <img
            key={current.src}
            src={current.src}
            alt=""
            draggable={false}
            decoding="async"
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el.naturalWidth && el.naturalHeight) {
                setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
              }
              setIsLoading(false);
            }}
            onError={() => {
              setIsLoading(false);
              setImgFailed(true);
            }}
            className="w-full h-full object-contain block select-none"
          />
        ) : (
          <div className="p-6 text-center text-xs font-mono text-white/70">
            {current.src}
          </div>
        )}

        {safeIndex > 0 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous"
            className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-[#ef233c] text-white items-center justify-center text-lg transition cursor-pointer"
          >
            ‹
          </button>
        )}

        {safeIndex < maxIndex && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next"
            className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-[#ef233c] text-white items-center justify-center text-lg transition cursor-pointer"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}
