import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useModalDismiss } from '../utils/modalUtils';
import {
  computeShareCardData,
  renderShareCardToCanvas,
  SHARE_CARD_DIMENSIONS,
  ShareCardFormat,
  ShareCardInput,
  ShareCardTheme,
} from '../utils/shareCardBuilder';

interface ShareCardModalProps {
  input: ShareCardInput;
  onClose: () => void;
}

const THEME_OPTIONS: { id: ShareCardTheme; label: string; dotClass: string }[] = [
  { id: 'club', label: 'Club Night', dotClass: 'bg-[#18191F] border-[#334155]' },
  { id: 'gold', label: 'Championship Gold', dotClass: 'bg-amber-500 border-amber-600' },
  { id: 'editorial', label: 'Daylight Print', dotClass: 'bg-[#F5F2EB] border-slate-400' },
];

export const ShareCardModal: React.FC<ShareCardModalProps> = ({ input, onClose }) => {
  useModalDismiss(onClose, true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [format, setFormat] = useState<ShareCardFormat>('feed');
  const [theme, setTheme] = useState<ShareCardTheme>(
    input.trophies.length >= 2 ? 'gold' : 'club'
  );
  const [crestImg, setCrestImg] = useState<HTMLImageElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isDe = input.lang === 'de';
  const cardData = useMemo(() => computeShareCardData(input), [input]);

  // Preload club crest safely for crisp canvas export
  useEffect(() => {
    let active = true;
    const logo = input.clubLogo;
    if (!logo) {
      setCrestImg(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (active) setCrestImg(img);
    };
    img.onerror = () => {
      if (active) setCrestImg(null);
    };
    img.src = logo;
    return () => {
      active = false;
    };
  }, [input.clubLogo]);

  // Re-render poster immediately whenever data, format, theme, or crest changes
  useEffect(() => {
    if (!canvasRef.current) return;
    renderShareCardToCanvas(canvasRef.current, cardData, format, theme, crestImg);
  }, [cardData, format, theme, crestImg]);

  const exportBlob = (): Promise<Blob> =>
    new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Could not generate PNG'));
        },
        'image/png',
        1.0
      );
    });

  const handleDownload = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const blob = await exportBlob();
      const filename = `hms-${cardData.slug}-${input.year}-${format}.png`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 500);
      setFeedback(isDe ? 'PNG gespeichert!' : 'PNG saved — ready to post.');
    } catch {
      setFeedback(isDe ? 'Download fehlgeschlagen.' : 'Could not export image.');
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const blob = await exportBlob();
      const filename = `hms-${cardData.slug}-${input.year}-${format}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${cardData.clubName} ${cardData.seasonLabel}`,
          text: cardData.shareCaption,
          files: [file],
        });
        setFeedback(isDe ? 'Geteilt!' : 'Shared.');
      } else {
        await handleDownload();
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        await handleDownload();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(cardData.shareCaption);
      setCopied(true);
      setFeedback(isDe ? 'Text kopiert!' : 'Caption copied to clipboard.');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setFeedback(isDe ? 'Kopieren nicht möglich.' : 'Clipboard access unavailable.');
    }
  };

  const dims = SHARE_CARD_DIMENSIONS[format];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isDe ? 'Saison-Poster teilen' : 'Share season poster'}
      className="fixed inset-0 z-[10060] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
    >
      <motion.div
        initial={{ scale: 0.96, y: 14, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.96, y: 10, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[min(94dvh,94vh)] bg-white text-slate-900 rounded-3xl border border-slate-200 shadow-[0_32px_90px_rgba(15,23,42,0.35)] flex flex-col overflow-hidden"
      >
        {/* Clean Light Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              {isDe ? 'Saison-Poster Studio' : 'Season Share Card'}
            </h2>
            <p className="text-xs text-slate-500 truncate tabular-nums">
              {cardData.clubName} · {cardData.seasonLabel} · {dims.width}×{dims.height} PNG
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isDe ? 'Schließen' : 'Close'}
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 hover:text-slate-950 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <i className="fas fa-xmark text-sm" />
          </button>
        </div>

        {/* Scrollable Body: Stacked cleanly on mobile, side-by-side on desktop */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-6 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_316px] gap-4 sm:gap-5 items-stretch">
          {/* Live Poster Preview */}
          <div className="w-full flex items-center justify-center bg-slate-100 border border-slate-200 rounded-2xl p-2.5 sm:p-5 overflow-hidden shrink-0">
            <canvas
              ref={canvasRef}
              className="block max-h-[34vh] sm:max-h-[50vh] lg:max-h-[56vh] w-auto max-w-full rounded-xl shadow-[0_18px_48px_rgba(15,23,42,0.28)]"
            />
          </div>

          {/* Studio Controls */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* Format Selector */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                {isDe ? 'Format' : 'Format'}
              </div>
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                {(['feed', 'story', 'square'] as ShareCardFormat[]).map((f) => {
                  const active = format === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#18191F] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-[#FFFFFF]/80'
                      }`}
                    >
                      {SHARE_CARD_DIMENSIONS[f].label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">{dims.ratioHint}</p>
            </div>

            {/* Edition / Theme Selector */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                {isDe ? 'Design-Edition' : 'Edition'}
              </div>
              <div className="flex flex-col gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                        active
                          ? 'bg-[#18191F] border-[#18191F] text-white shadow-xs'
                          : 'bg-[#FFFFFF] border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-xs font-semibold">
                        <span className={`w-4 h-4 rounded-full border shrink-0 ${opt.dotClass}`} />
                        <span>{opt.label}</span>
                      </span>
                      {active && <i className="fas fa-check text-[11px] text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Viral Caption Preview */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isDe ? 'Vorschlag für Post' : 'Post Caption'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition cursor-pointer whitespace-nowrap"
                >
                  {copied
                    ? isDe ? 'Kopiert!' : 'Copied!'
                    : isDe ? 'Text kopieren' : 'Copy text'}
                </button>
              </div>
              <div className="text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-[96px] overflow-y-auto">
                {cardData.shareCaption}
              </div>
            </div>

            {/* Desktop Primary Actions */}
            <div className="hidden lg:flex flex-col gap-2 pt-1 mt-auto">
              <button
                type="button"
                onClick={handleNativeShare}
                disabled={busy}
                className="min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <i className={`fas ${busy ? 'fa-spinner fa-spin' : 'fa-arrow-up-from-bracket'} text-xs`} />
                <span>Share Poster</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={busy}
                className="min-h-[44px] px-4 rounded-xl bg-[#18191F] hover:bg-[#2A2D37] text-white font-semibold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <i className="fas fa-download text-xs" />
                <span>Download HD PNG</span>
              </button>
              {feedback && (
                <p className="text-xs text-center text-emerald-700 font-medium pt-0.5">
                  {feedback}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Mobile Action Bar (always visible above the fold on small phones) */}
        <div className="lg:hidden shrink-0 border-t border-slate-200 bg-white px-3.5 py-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleNativeShare}
              disabled={busy}
              className="min-h-[44px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <i className={`fas ${busy ? 'fa-spinner fa-spin' : 'fa-arrow-up-from-bracket'} text-[11px]`} />
              <span>Share Poster</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={busy}
              className="min-h-[44px] px-3 rounded-xl bg-[#18191F] hover:bg-[#2A2D37] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <i className="fas fa-download text-[11px]" />
              <span>Download HD</span>
            </button>
          </div>
          {feedback && (
            <p className="text-[11px] text-center text-emerald-700 font-medium pt-1.5">
              {feedback}
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
