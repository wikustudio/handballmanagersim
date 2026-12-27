import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { formatMoney } from '../data/gameConstants';
import { getBroadcastingPackage } from '../data/broadcastingPackages';
import { isAnyModActive } from '../utils/modManager';
import { hexToRgba, resolveMatchBroadcastTheme } from '../utils/broadcastBranding';
import { ClubLogo } from './ClubLogo';
import { BroadcastLogo } from './BroadcastLogo';
import { CompetitionLogo } from './CompetitionLogo';
import { Language, Club } from '../types';
import { useModalDismiss } from '../utils/modalUtils';

interface TvCupTieModalProps {
  userClub: Club;
  opponent: {
    name: string;
    baseOvr: number;
    tier?: number;
    logo?: string;
    color?: string;
    country?: string;
  };
  cupName: string;
  jackpotAmount: number;
  lang: Language;
  onClaim: () => void;
}

export const TvCupTieModal: React.FC<TvCupTieModalProps> = ({
  userClub,
  opponent,
  cupName,
  jackpotAmount,
  lang,
  onClaim,
}) => {
  useModalDismiss(onClaim);
  const isDe = lang === 'de';
  const country = userClub.country || 'GER';
  const isModActive = useMemo(() => isAnyModActive(), []);

  const broadcastPackage = useMemo(
    () =>
      getBroadcastingPackage(country, false, {
        type: 'cup_final',
        isCupFinal: true,
        clubName: userClub.name,
        isModActive,
      }),
    [country, userClub.name, isModActive]
  );

  const brandTheme = useMemo(
    () =>
      resolveMatchBroadcastTheme({
        matchType: 'cup_final',
        country,
        cupName,
        broadcastPackage,
      }),
    [country, cupName, broadcastPackage]
  );

  return (
    <div data-broadcast-dark="true" className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-5 bg-black/90 backdrop-blur-xl animate-in fade-in duration-200">
      <motion.div
        initial={{ scale: 0.92, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        className="bg-[#10121a] rounded-3xl max-w-lg w-full max-h-[min(92dvh,92vh)] overflow-y-auto overscroll-contain custom-scrollbar p-5 sm:p-7 relative flex flex-col cursor-default"
        style={{
          border: `1px solid ${brandTheme.cardBorder}`,
          boxShadow: `0 25px 80px rgba(0,0,0,0.85), ${brandTheme.cardGlow}`,
        }}
      >
        {/* Top Competition / Broadcaster Color Bar */}
        <div
          className="absolute top-0 inset-x-0 h-1.5 pointer-events-none"
          style={{ background: brandTheme.progressGradient }}
        />
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full blur-3xl pointer-events-none opacity-20"
          style={{ backgroundColor: brandTheme.primaryHex }}
        />

        {/* Live Broadcast Header Badge */}
        <div className="flex items-center justify-between gap-2 flex-wrap mb-4 relative z-10">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
            </span>
            <BroadcastLogo packageOrKey={broadcastPackage} size="sm" isModActive={isModActive} />
          </div>

          <div
            className="px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5"
            style={{
              backgroundColor: brandTheme.badgeBg,
              border: `1px solid ${brandTheme.badgeBorder}`,
              color: brandTheme.badgeTextHex,
            }}
          >
            <CompetitionLogo
              kind="dfb"
              country={country}
              tier={1}
              className="w-4 h-4 object-contain shrink-0"
            />
            <span>{cupName}</span>
          </div>
        </div>

        {/* Headline */}
        <div className="text-center mb-5 relative z-10">
          <span
            className="text-[11px] font-bold uppercase tracking-wider block mb-1"
            style={{ color: brandTheme.badgeTextHex }}
          >
            {isDe
              ? `${broadcastPackage.networkName.toUpperCase()} · PRIME-TIME POKAL-LOS`
              : `${broadcastPackage.networkName.toUpperCase()} · PRIME-TIME CUP JACKPOT`}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
            {isDe ? 'TV-Pokalschlager Gezogen!' : 'TV Cup Tie Drawn!'}
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto leading-relaxed">
            {isDe
              ? `Dein Unterhaus-Klub trifft im Pokal auf den Erstliga-Giganten ${opponent.name}! Volle Halle, 50/50-Einnahmenteilung und TV-Livegelder retten deine Finanzen.`
              : `Your lower-league club drew Tier 1 Giant ${opponent.name}! Guaranteed sold-out arena, 50/50 gate receipts, and prime-time broadcast split.`}
          </p>
        </div>

        {/* Matchup Showcase Bento */}
        <div className="bg-[#161824] border border-white/[0.08] rounded-2xl p-4 mb-5 relative overflow-hidden z-10">
          <div className="grid grid-cols-2 gap-3 items-center text-center">
            {/* User Club */}
            <div className="flex flex-col items-center p-2 rounded-xl bg-white/[0.025] border border-white/[0.05]">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center p-1 bg-white/95 border border-black/10 mb-2 shadow-sm">
                <ClubLogo club={userClub} name={userClub.name} color={userClub.color} logo={userClub.logo} className="w-9 h-9 object-contain" />
              </div>
              <span className="text-xs font-bold text-white truncate max-w-[120px]">{userClub.name}</span>
              <span className="text-[10px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                {isDe ? `Liga-Stufe ${userClub.tier} · ${userClub.baseOvr} GES` : `Tier ${userClub.tier} · ${userClub.baseOvr} OVR`}
              </span>
            </div>

            {/* Giant Opponent */}
            <div
              className="flex flex-col items-center p-2 rounded-xl"
              style={{
                backgroundColor: hexToRgba(brandTheme.primaryHex, 0.1),
                border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.3)}`,
              }}
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center p-1 bg-white/95 mb-2 shadow-sm"
                style={{ border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.4)}` }}
              >
                <ClubLogo name={opponent.name} color={opponent.color} logo={opponent.logo} className="w-9 h-9 object-contain" />
              </div>
              <span className="text-xs font-bold text-white truncate max-w-[120px] flex items-center gap-1 justify-center">
                <span>{opponent.name}</span>
                <i className="fas fa-crown text-[10px]" style={{ color: brandTheme.accentHex }} />
              </span>
              <span
                className="text-[10px] mt-0.5 font-mono font-semibold tabular-nums"
                style={{ color: brandTheme.badgeTextHex }}
              >
                {isDe ? `Erstliga-Gigant · ${opponent.baseOvr} GES` : `Tier 1 Giant · ${opponent.baseOvr} OVR`}
              </span>
            </div>
          </div>

          {/* Sold out arena banner */}
          <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-1.5 flex-wrap text-[11px] text-zinc-300">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <i className="fas fa-ticket text-xs" />
              <span>{isDe ? 'Ausverkauft in 18 Minuten' : 'Arena Sold Out in 18 Mins'}</span>
            </span>
            <span className="text-zinc-400 text-[10px]">
              {isDe ? '50/50 Zuschauereinnahmen' : '50/50 Gate Receipts'}
            </span>
          </div>
        </div>

        {/* The Jackpot Loot Drop */}
        <div
          className="rounded-2xl p-4 mb-5 text-center relative z-10"
          style={{
            background: `linear-gradient(135deg, ${hexToRgba(brandTheme.primaryHex, 0.14)} 0%, rgba(16,185,129,0.12) 100%)`,
            border: `1px solid ${hexToRgba(brandTheme.primaryHex, 0.34)}`,
          }}
        >
          <span
            className="text-[10px] uppercase font-bold tracking-widest block mb-1"
            style={{ color: brandTheme.badgeTextHex }}
          >
            {isDe ? 'GARANTIERTE GESAMTERLÖSE (TV & TICKETS)' : 'GUARANTEED WINDFALL (BROADCAST & GATE SPLIT)'}
          </span>
          <div className="text-3xl sm:text-4xl font-black text-emerald-400 tracking-tight tabular-nums flex items-center justify-center gap-1">
            <span>+{formatMoney(jackpotAmount, userClub.country)}</span>
          </div>
          <span className="text-[11px] text-zinc-300/90 mt-1 block leading-snug">
            {isDe
              ? 'Wird unabhängig vom Spielergebnis sofort deinem Vereinskonto gutgeschrieben!'
              : 'Directly injected into your club treasury regardless of win or defeat!'}
          </span>
        </div>

        {/* Action Button */}
        <button
          onClick={onClaim}
          className="w-full py-3.5 px-6 rounded-2xl font-bold text-sm tracking-wide shadow-lg active:scale-[0.98] transition cursor-pointer flex items-center justify-center gap-2 relative z-10"
          style={{
            background: brandTheme.ctaGradient,
            color: brandTheme.ctaTextHex,
          }}
        >
          <i className="fas fa-sack-dollar text-base" />
          <span>{isDe ? 'Kassenschlager verbuchen & Weiter' : 'Claim Windfall & Resume Campaign'}</span>
        </button>
      </motion.div>
    </div>
  );
};
