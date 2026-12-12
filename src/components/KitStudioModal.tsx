import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClubKitDesign, ClubKitsConfig, GameState, KitCollarStyle, KitPatternId } from '../types';
import {
  KIT_COLLAR_LIST,
  KIT_PATTERN_LIST,
  calculateKitMakerContractAnnualPayout,
  getKitMakerOffers,
  hexLuminance,
  randomizeClubKit,
  resolveActiveKitMaker,
  resolveActiveShirtSponsor,
  resolveClubKits,
} from '../utils/kitSystem';
import { formatMoney, getClubHomeArena } from '../data/gameConstants';
import { isAnyModActive } from '../utils/modManager';
import { useGameStore } from '../store/useGameStore';
import { useModalDismiss } from '../utils/modalUtils';
import { KitJerseySvg, KitMakerEmblem } from './KitJerseySvg';
import { ClubLogo } from './ClubLogo';

export type KitStudioTab = 'identity' | 'kits' | 'makers';

interface KitStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: GameState;
  initialTab?: KitStudioTab;
  onOpenSponsors?: () => void;
}

const SWATCH_PALETTE = [
  '#007A3D',
  '#D92626',
  '#1D4ED8',
  '#111827',
  '#F8FAFC',
  '#EAB308',
  '#DF642A',
  '#6D28D9',
  '#0E7490',
  '#9F1239',
  '#15803D',
  '#334155',
];

function normalizeHexColor(raw: string | undefined | null, fallback: string): string {
  const cleaned = (raw || '').trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  if (/^[0-9A-Fa-f]{3}$/.test(cleaned)) {
    return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`.toUpperCase();
  }
  return fallback;
}

export const KitStudioModal: React.FC<KitStudioModalProps> = ({
  isOpen,
  onClose,
  state,
  initialTab = 'kits',
  onOpenSponsors,
}) => {
  useModalDismiss(onClose, isOpen);

  const isMod = isAnyModActive();
  const country = state.club?.country || 'GER';
  const tier = state.club?.tier || 1;

  const initialKits = useMemo(() => resolveClubKits(state.club), [state.club]);
  const defaultArenaName = useMemo(
    () => state.club?.customArenaName || getClubHomeArena(state.club || { name: '' }),
    [state.club]
  );

  const [activeTab, setActiveTab] = useState<KitStudioTab>(initialTab);
  const [editingSlot, setEditingSlot] = useState<'home' | 'away'>('home');
  const [draftKits, setDraftKits] = useState<ClubKitsConfig>(initialKits);
  const [draftClubName, setDraftClubName] = useState<string>(state.club?.name || '');
  const [draftArenaName, setDraftArenaName] = useState<string>(defaultArenaName);
  const [draftPrimaryColor, setDraftPrimaryColor] = useState<string>(() =>
    normalizeHexColor(state.club?.color, '#DF642A')
  );
  const [draftSecondaryColor, setDraftSecondaryColor] = useState<string>(() =>
    normalizeHexColor(state.club?.color2, '#FFFFFF')
  );
  const [selectedYears, setSelectedYears] = useState<2 | 3 | 4>(3);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      const latestClub = useGameStore.getState().club;
      setActiveTab(initialTab);
      setDraftKits(resolveClubKits(latestClub));
      setDraftClubName(latestClub?.name || '');
      setDraftArenaName(
        latestClub?.customArenaName ||
          getClubHomeArena(latestClub || { name: '' })
      );
      setDraftPrimaryColor(normalizeHexColor(latestClub?.color, '#DF642A'));
      setDraftSecondaryColor(normalizeHexColor(latestClub?.color2, '#FFFFFF'));
      setFeedback(null);
    }
  }, [isOpen, initialTab]);

  const activeKitMaker = useMemo(() => resolveActiveKitMaker(state, isMod), [state, isMod]);
  const activeSponsor = useMemo(() => resolveActiveShirtSponsor(state), [state]);
  const makerOffers = useMemo(() => getKitMakerOffers(state, isMod), [state, isMod]);

  if (!isOpen) return null;

  const currentKit = draftKits[editingSlot];

  const updateSlotKit = (patch: Partial<ClubKitDesign>) => {
    setDraftKits((prev) => {
      const updated = { ...prev[editingSlot], ...patch };
      if (patch.primary) {
        updated.accent = hexLuminance(patch.primary) > 0.62 ? '#14161D' : '#F8FAFC';
      }
      return {
        ...prev,
        [editingSlot]: updated,
      };
    });
  };

  const handleRandomizeCurrentKit = () => {
    const nextKit = randomizeClubKit(editingSlot, Date.now() + Math.floor(Math.random() * 9999));
    setDraftKits((prev) => ({
      ...prev,
      [editingSlot]: nextKit,
    }));
    setFeedback(null);
  };

  const handleResetOriginal = () => {
    const baseClub = {
      ...state.club,
      color: draftPrimaryColor,
      color2: draftSecondaryColor,
      kits: undefined,
    };
    setDraftKits(resolveClubKits(baseClub));
    setFeedback(null);
  };

  const handleSaveAll = () => {
    const res = useGameStore.getState().updateClubIdentity({
      name: draftClubName.trim() || state.club?.name,
      customArenaName: draftArenaName.trim(),
      color: draftPrimaryColor,
      color2: draftSecondaryColor,
      kits: draftKits,
    });
    if (res?.success) {
      setFeedback({ type: 'success', text: res.message });
    }
  };

  const handleSignMaker = (makerId: string, basePayout: number, merchBoostPct: number) => {
    const res = useGameStore.getState().signKitMaker({
      makerId,
      contractYears: selectedYears,
      baseAnnualPayout: basePayout,
      merchBoostPct,
      isModActive: isMod,
    });
    setFeedback({
      type: res.success ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleTerminateMaker = () => {
    const res = useGameStore.getState().terminateKitMaker();
    setFeedback({
      type: res.success ? 'success' : 'error',
      text: res.message,
    });
  };

  const activeDeal = activeKitMaker.deal;
  const buyoutPreview =
    activeDeal && activeDeal.yearsRemaining > 0
      ? Math.round(activeDeal.annualPayout * 0.35 * activeDeal.yearsRemaining)
      : 0;

  const previewClubObj = {
    ...state.club,
    name: draftClubName || state.club?.name,
    color: draftPrimaryColor,
    color2: draftSecondaryColor,
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[10060] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-2xl cursor-pointer animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="kit-studio-modal"
        className="relative w-full max-w-4xl bg-[#14151e] text-zinc-100 rounded-[28px] border border-white/10 shadow-[0_28px_80px_rgba(0,0,0,0.85)] flex flex-col max-h-[90vh] overflow-hidden cursor-default"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[#14151e]">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Club Identity &amp; Kit Studio
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {draftClubName || state.club?.name} · {activeKitMaker.displayName}
              {activeKitMaker.isSigned ? ` (${activeDeal?.yearsRemaining}y contract)` : ' (Club Supplier)'}
              {activeSponsor ? ` · Sponsor: ${activeSponsor.brandName}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/10">
              {(
                [
                  { id: 'identity', label: 'Club Identity' },
                  { id: 'kits', label: 'Kit Designer' },
                  { id: 'makers', label: 'Kit Makers' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`studio-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white text-[#14161D] shadow-xs'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Kit Studio"
              className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <i className="fas fa-xmark text-sm" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-5 sm:mx-6 mt-4 px-4 py-2.5 rounded-xl border text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/30 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1">
          {activeTab === 'identity' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Franchise Crest & Home/Away Live Preview */}
              <div className="lg:col-span-5 bg-[#161822] border border-white/10 rounded-2xl p-5 flex flex-col items-center gap-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Club Crest Preview
                </span>

                <div className="flex flex-col items-center gap-2 text-center">
                  <div
                    className="w-20 h-20 rounded-2xl flex items-center justify-center border border-white/15 shadow-sm p-2"
                    style={{
                      background: `linear-gradient(135deg, ${draftPrimaryColor}30, ${draftSecondaryColor}25)`,
                    }}
                  >
                    <ClubLogo
                      club={previewClubObj}
                      name={draftClubName || state.club?.name || ''}
                      clubId={state.club?.id}
                      color={draftPrimaryColor}
                      color2={draftSecondaryColor}
                      logo={state.club?.logo}
                      fallbackLogo={state.club?.fallbackLogo}
                      className="w-14 h-14 object-contain"
                    />
                  </div>
                  <div className="text-base font-extrabold text-white tracking-tight">
                    {draftClubName || state.club?.name}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {draftArenaName || defaultArenaName}
                  </div>
                </div>

                {/* Live Home & Away Mini Strips */}
                <div className="w-full pt-3 border-t border-white/10 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 flex flex-col items-center gap-1.5">
                    <KitJerseySvg
                      kit={draftKits.home}
                      clubShortName={draftClubName || state.club?.name}
                      clubLogo={state.club?.logo}
                      kitMakerName={activeKitMaker.displayName}
                      kitMakerMark={activeKitMaker.maker.markStyle}
                      sponsorName={activeSponsor?.brandName}
                      jerseyNumber={10}
                      size="sm"
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Home
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 flex flex-col items-center gap-1.5">
                    <KitJerseySvg
                      kit={draftKits.away}
                      clubShortName={draftClubName || state.club?.name}
                      clubLogo={state.club?.logo}
                      kitMakerName={activeKitMaker.displayName}
                      kitMakerMark={activeKitMaker.maker.markStyle}
                      sponsorName={activeSponsor?.brandName}
                      jerseyNumber={7}
                      size="sm"
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Away
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Club Name, Arena Name & Brand Colors */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <div className="bg-[#161822] border border-white/10 rounded-2xl p-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="studio-club-name"
                      className="text-xs font-bold text-zinc-300 block mb-1.5"
                    >
                      Club Name
                    </label>
                    <input
                      id="studio-club-name"
                      data-testid="studio-club-name-input"
                      type="text"
                      value={draftClubName}
                      onChange={(e) => setDraftClubName(e.target.value)}
                      maxLength={42}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-sm font-semibold text-white outline-none focus:border-white/40"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="studio-arena-name"
                      className="text-xs font-bold text-zinc-300 block mb-1.5"
                    >
                      Home Arena Name
                    </label>
                    <input
                      id="studio-arena-name"
                      data-testid="studio-arena-name-input"
                      type="text"
                      value={draftArenaName}
                      onChange={(e) => setDraftArenaName(e.target.value)}
                      maxLength={48}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-sm font-semibold text-white outline-none focus:border-white/40"
                    />
                  </div>
                </div>

                {/* Primary & Secondary Brand Colors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        id: 'primary',
                        label: 'Primary Brand Color',
                        value: draftPrimaryColor,
                        onChange: (hex: string) => setDraftPrimaryColor(hex),
                      },
                      {
                        id: 'secondary',
                        label: 'Secondary Brand Color',
                        value: draftSecondaryColor,
                        onChange: (hex: string) => setDraftSecondaryColor(hex),
                      },
                    ] as const
                  ).map((field) => (
                    <div
                      key={field.id}
                      className="bg-[#161822] border border-white/10 rounded-2xl p-4 space-y-3"
                    >
                      <span className="text-xs font-bold text-white block">{field.label}</span>
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          aria-label={field.label}
                          value={normalizeHexColor(field.value, '#DF642A')}
                          onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                          className="w-10 h-9 rounded-lg cursor-pointer bg-transparent border-0 shrink-0"
                        />
                        <input
                          type="text"
                          aria-label={`${field.label} Hex`}
                          value={field.value.toUpperCase()}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            if (/^#?[0-9A-Fa-f]{0,6}$/.test(val)) {
                              field.onChange(val.startsWith('#') ? val.toUpperCase() : `#${val.toUpperCase()}`);
                            }
                          }}
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/15 text-xs font-mono font-bold text-white uppercase outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {SWATCH_PALETTE.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => field.onChange(hex)}
                            className={`w-5 h-5 rounded-full border transition cursor-pointer ${
                              field.value.toUpperCase() === hex.toUpperCase()
                                ? 'ring-2 ring-white scale-110 border-white'
                                : 'border-white/30 hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'kits' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Live Home & Away Kit Showcase */}
              <div className="lg:col-span-5 bg-[#161822] border border-white/10 rounded-2xl p-5 flex flex-col items-center gap-4">
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-bold text-white">
                    {editingSlot === 'home' ? 'Home Strip' : 'Away Strip'}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.06] border border-white/10">
                    <button
                      type="button"
                      onClick={() => setEditingSlot('home')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                        editingSlot === 'home'
                          ? 'bg-white text-[#14161D]'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      Home
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSlot('away')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                        editingSlot === 'away'
                          ? 'bg-white text-[#14161D]'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      Away
                    </button>
                  </div>
                </div>

                <div className="py-2 flex items-center justify-center">
                  <KitJerseySvg
                    kit={currentKit}
                    clubShortName={draftClubName || state.club?.name}
                    clubLogo={state.club?.logo}
                    kitMakerName={activeKitMaker.displayName}
                    kitMakerMark={activeKitMaker.maker.markStyle}
                    sponsorName={activeSponsor?.brandName}
                    jerseyNumber={editingSlot === 'home' ? 10 : 7}
                    size="lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    data-testid="kit-randomize-btn"
                    onClick={handleRandomizeCurrentKit}
                    className="py-2 px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <i className="fas fa-shuffle text-[10px]" />
                    <span>Randomize</span>
                  </button>
                  <button
                    type="button"
                    data-testid="kit-reset-btn"
                    onClick={handleResetOriginal}
                    className="py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
                  >
                    Reset Default
                  </button>
                </div>

                <div className="w-full pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Maker: {activeKitMaker.displayName}</span>
                  <span>
                    Sponsor: {activeSponsor ? activeSponsor.brandName : 'Available'}
                  </span>
                </div>

                {onOpenSponsors && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSponsors();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    {activeSponsor ? 'Manage Shirt Sponsors' : 'Sign Front-of-Shirt Sponsor'}
                  </button>
                )}
              </div>

              {/* Right: Kit Customization Controls */}
              <div className="lg:col-span-7 flex flex-col gap-5">
                {/* Pattern Grid (7 patterns including Side Panels) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">Jersey Pattern</span>
                    <span className="text-[11px] text-zinc-400">
                      Synced with 3D Matchday Players
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {KIT_PATTERN_LIST.map((pat) => {
                      const active = currentKit.pattern === pat.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          data-testid={`kit-pattern-${pat.id}`}
                          onClick={() => updateSlotKit({ pattern: pat.id as KitPatternId })}
                          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-white text-[#14161D] border-white'
                              : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border-white/10'
                          }`}
                        >
                          <div className="text-xs font-bold">{pat.label}</div>
                          <div
                            className={`text-[10px] mt-0.5 leading-snug ${
                              active ? 'opacity-80' : 'text-zinc-400'
                            }`}
                          >
                            {pat.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Collar Style */}
                <div>
                  <span className="text-xs font-bold text-white block mb-2">Collar Cut</span>
                  <div className="grid grid-cols-3 gap-2">
                    {KIT_COLLAR_LIST.map((col) => {
                      const active = currentKit.collar === col.id;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => updateSlotKit({ collar: col.id as KitCollarStyle })}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-white text-[#14161D] border-white'
                              : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border-white/10'
                          }`}
                        >
                          {col.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Pickers */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { key: 'primary', label: 'Primary Jersey' },
                      { key: 'secondary', label: 'Pattern & Trim' },
                      { key: 'shorts', label: 'Match Shorts' },
                    ] as const
                  ).map((field) => (
                    <div
                      key={field.key}
                      className="bg-white/[0.03] border border-white/10 rounded-xl p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`kit-color-${field.key}`}
                          className="text-[11px] font-semibold text-zinc-300"
                        >
                          {field.label}
                        </label>
                        <input
                          id={`kit-color-${field.key}`}
                          type="color"
                          value={currentKit[field.key]}
                          onChange={(e) => updateSlotKit({ [field.key]: e.target.value })}
                          className="w-6 h-6 rounded-md cursor-pointer bg-transparent border-0"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {SWATCH_PALETTE.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`${field.label} ${hex}`}
                            onClick={() => updateSlotKit({ [field.key]: hex })}
                            className={`w-5 h-5 rounded-full border transition cursor-pointer ${
                              currentKit[field.key].toUpperCase() === hex.toUpperCase()
                                ? 'ring-2 ring-white scale-110 border-white'
                                : 'border-white/30 hover:scale-105'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'makers' && (
            <div className="flex flex-col gap-5">
              {/* Active Contract Summary & Term Selector */}
              <div className="bg-[#161822] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-xl border border-black/10 flex items-center justify-center shrink-0"
                    style={{ backgroundColor: activeKitMaker.maker.accentHex }}
                  >
                    <KitMakerEmblem
                      markStyle={activeKitMaker.maker.markStyle}
                      color="#FFFFFF"
                      className="w-6 h-6"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {activeKitMaker.isSigned
                        ? `Active Partner: ${activeKitMaker.displayName}`
                        : 'No Exclusive Technical Kit Maker Signed'}
                    </div>
                    <div className="text-xs text-zinc-400 tabular-nums mt-0.5">
                      {activeKitMaker.isSigned && activeDeal
                        ? `+${formatMoney(activeDeal.annualPayout, country)}/yr · +${activeDeal.merchBoostPct}% Merch · ${activeDeal.yearsRemaining} season${activeDeal.yearsRemaining === 1 ? '' : 's'} left`
                        : 'Sign a technical apparel partner below for guaranteed annual kit supply income & branded jerseys.'}
                    </div>
                  </div>
                </div>

                {activeKitMaker.isSigned && activeDeal ? (
                  <button
                    type="button"
                    onClick={handleTerminateMaker}
                    className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-semibold transition cursor-pointer tabular-nums"
                  >
                    Buy Out Contract (-{formatMoney(buyoutPreview, country)})
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-400">Contract Term</span>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/10">
                      {([2, 3, 4] as const).map((yrs) => (
                        <button
                          key={yrs}
                          type="button"
                          onClick={() => setSelectedYears(yrs)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer tabular-nums ${
                            selectedYears === yrs
                              ? 'bg-white text-[#14161D]'
                              : 'text-zinc-300 hover:text-white'
                          }`}
                        >
                          {yrs}y
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Technical Apparel Partner Offers Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {makerOffers.map((offer) => {
                  const termAnnual = calculateKitMakerContractAnnualPayout(
                    offer.annualPayout,
                    selectedYears,
                    tier
                  );
                  const isCurrent = activeKitMaker.isSigned && activeDeal?.makerId === offer.maker.id;
                  const canSign = offer.eligible && !activeKitMaker.isSigned;

                  return (
                    <div
                      key={offer.maker.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                        isCurrent
                          ? 'bg-emerald-500/10 border-emerald-400/35'
                          : 'bg-white/[0.03] border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl border border-black/10 flex items-center justify-center shrink-0"
                            style={{ backgroundColor: offer.maker.accentHex }}
                          >
                            <KitMakerEmblem
                              markStyle={offer.maker.markStyle}
                              color="#FFFFFF"
                              className="w-5 h-5"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">
                              {offer.displayName}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              {offer.maker.origin} · +{offer.merchBoostPct}% Merch Boost
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-sm font-extrabold text-emerald-300">
                            +{formatMoney(termAnnual, country)}/yr
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {formatMoney(termAnnual * selectedYears, country)} ({selectedYears}y)
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {offer.maker.tagline}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-zinc-400">
                          {offer.eligible
                            ? `Signature: ${KIT_PATTERN_LIST.find((p) => p.id === offer.maker.signaturePattern)?.label || 'Classic'}`
                            : offer.lockedReason}
                        </span>
                        {isCurrent ? (
                          <span className="text-xs font-bold text-emerald-300">
                            Active Partner
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canSign}
                            onClick={() =>
                              handleSignMaker(
                                offer.maker.id,
                                offer.annualPayout,
                                offer.merchBoostPct
                              )
                            }
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                              canSign
                                ? 'bg-white hover:bg-zinc-200 text-[#14161D] cursor-pointer'
                                : 'bg-white/[0.06] text-zinc-500 cursor-not-allowed'
                            }`}
                          >
                            {activeKitMaker.isSigned
                              ? 'Contract Active'
                              : offer.eligible
                              ? `Sign ${selectedYears}y Deal`
                              : 'Locked'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Unified Studio Footer for Club Identity & Kit Designer */}
        {activeTab !== 'makers' && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-white/10 bg-[#14151e] flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-zinc-400 hidden sm:inline">
              Applies to Club Crest, Boardroom Showcase &amp; 3D Matchday Kits
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="studio-save-all-btn"
                onClick={handleSaveAll}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
              >
                Save Club &amp; Kits
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
