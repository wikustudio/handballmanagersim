export type ShareCardFormat = 'feed' | 'story' | 'square';
export type ShareCardTheme = 'club' | 'gold' | 'editorial';

export const SHARE_CARD_DIMENSIONS: Record<
  ShareCardFormat,
  { width: number; height: number; label: string; ratioHint: string }
> = {
  feed: { width: 1080, height: 1350, label: 'Feed 4:5', ratioHint: 'IG · Threads · Reddit' },
  story: { width: 1080, height: 1920, label: 'Story 9:16', ratioHint: 'Stories · Reels · Status' },
  square: { width: 1080, height: 1080, label: 'Square 1:1', ratioHint: 'X · Discord · Chat' },
};

export interface ShareCardTrophy {
  id: string;
  label: string;
  tier: 'gold' | 'continental' | 'silver';
}

export interface ShareCardKpi {
  label: string;
  value: string;
  accent?: boolean;
}

export interface ShareCardInput {
  year: number;
  clubName: string;
  clubCode?: string;
  clubColor?: string;
  clubColor2?: string;
  clubLogo?: string;
  leagueName: string;
  leagueTag?: string;
  country?: string;
  pos: number;
  totalTeams?: number;
  pts: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  ovr: number;
  ovrDelta?: number;
  gateFillPct?: number;
  budgetFormatted: string;
  coachName?: string;
  tactic?: string;
  consecutiveTitles?: number;
  careerTrophiesTotal?: number;
  promoted?: boolean;
  relegated?: boolean;
  survived?: boolean;
  targetPos?: number;
  trophies: ShareCardTrophy[];
  rivalryNote?: string;
  broadcasterName?: string;
  lang?: 'en' | 'de';
}

export interface ShareCardData {
  archetype: string;
  archetypeTier: 'mythic' | 'gold' | 'emerald' | 'crimson' | 'neutral';
  headline: string;
  subline: string;
  clubName: string;
  clubMonogram: string;
  primaryHex: string;
  secondaryHex: string;
  seasonLabel: string;
  finishBadge: string;
  leagueLabel: string;
  trophies: ShareCardTrophy[];
  careerTrophiesTotal: number;
  kpis: ShareCardKpi[];
  momentLine: string;
  broadcasterCredit?: string;
  shareCaption: string;
  slug: string;
}

export function normalizeCardHex(hex?: string | null, fallback = '#2563EB'): string {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean}`.toUpperCase();
  }
  return fallback;
}

function getRelativeLuminance(hex: string): number {
  const c = normalizeCardHex(hex, '#2563EB').slice(1);
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function buildMonogram(clubName: string, code?: string): string {
  if (code && code.trim().length >= 2 && code.trim().length <= 4) {
    return code.trim().toUpperCase();
  }
  const words = clubName
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0] + (words[2]?.[0] || '')).toUpperCase().slice(0, 3);
  }
  return clubName.slice(0, 3).toUpperCase() || 'CLB';
}

export function computeShareCardData(input: ShareCardInput): ShareCardData {
  const isDe = input.lang === 'de';
  const totalGames = Math.max(1, input.wins + input.draws + input.losses);
  const ptsRatePct = ((input.pts / (totalGames * 2)) * 100).toFixed(1);
  const gd = input.gf - input.ga;
  const gdStr = gd > 0 ? `+${gd}` : `${gd}`;
  const isInvincible = input.losses === 0 && input.wins >= 10;

  const trophyIds = new Set(input.trophies.map((t) => t.id));
  const hasLeague = trophyIds.has('bl') || trophyIds.has('lower');
  const hasCup = trophyIds.has('dfb');
  const hasCl = trophyIds.has('cl');
  const hasEl = trophyIds.has('el');
  const hasEcl = trophyIds.has('ecl');
  const hasCwc = trophyIds.has('cwc');
  const hasSc = trophyIds.has('sc');
  const hasEuro = hasCl || hasEl || hasEcl;

  let archetype = isDe ? 'SAISON-ABSCHLUSS' : 'CAMPAIGN COMPLETE';
  let archetypeTier: ShareCardData['archetypeTier'] = 'neutral';
  let headline = isDe
    ? `Platz #${input.pos} in der ${input.leagueName}`
    : `Finished #${input.pos} in ${input.leagueName}`;

  if (hasLeague && hasCup && hasCl) {
    archetype = isDe ? 'HISTORISCHES TRIPLE' : 'TREBLE IMMORTALS';
    archetypeTier = 'mythic';
    headline = isDe
      ? `Meisterschaft, Pokal & Champions League!`
      : `League, Cup & Champions League swept.`;
  } else if (isInvincible && hasLeague) {
    archetype = isDe ? 'UNBESIEGBARE MEISTER' : 'INVINCIBLE CHAMPIONS';
    archetypeTier = 'mythic';
    headline = isDe
      ? `Null Niederlagen. Eine Saison für die Ewigkeit.`
      : `Zero league defeats. Pure immortality.`;
  } else if (hasCwc && (hasCl || hasLeague)) {
    archetype = isDe ? 'WELTKLASSE-DYNASTIE' : 'WORLD CHAMPIONS';
    archetypeTier = 'mythic';
    headline = isDe
      ? `Die Krone der Handball-Welt gehört uns.`
      : `On top of the handball world.`;
  } else if (hasCl) {
    archetype = isDe ? 'EUROPAS KÖNIGE' : 'EUROPEAN KINGS';
    archetypeTier = 'mythic';
    headline = isDe
      ? `EHF Champions League Sieger ${input.year}!`
      : `EHF Champions League winners ${input.year}.`;
  } else if (hasLeague && hasCup) {
    archetype = isDe ? 'NATIONALES DOUBLE' : 'DOMESTIC DOUBLE';
    archetypeTier = 'gold';
    headline = isDe
      ? `Liga und Pokal in einer Saison erobert.`
      : `Domestic dominance: League & Cup double.`;
  } else if ((input.consecutiveTitles || 0) >= 3 && hasLeague) {
    archetype = isDe ? 'SERIENMEISTER' : 'DYNASTY CONTINUES';
    archetypeTier = 'gold';
    headline = isDe
      ? `${input.consecutiveTitles} Meistertitel in Serie.`
      : `${input.consecutiveTitles} straight league crowns.`;
  } else if (hasEuro) {
    archetype = isDe ? 'EUROPAPOKAL-TRIUMPH' : 'CONTINENTAL GLORY';
    archetypeTier = 'gold';
    headline = isDe
      ? `Europäischer Titel für ${input.clubName}!`
      : `European silverware heads to ${input.clubName}.`;
  } else if (hasLeague) {
    archetype = isDe ? 'MEISTER' : 'LEAGUE CHAMPIONS';
    archetypeTier = 'gold';
    headline = isDe
      ? `${input.leagueName} Champion mit ${input.pts} Punkten.`
      : `${input.leagueName} title clinched on ${input.pts} pts.`;
  } else if (input.promoted) {
    archetype = isDe ? 'AUFSTIEG PERFEKT' : 'PROMOTION MARCH';
    archetypeTier = 'emerald';
    headline = isDe
      ? `Aufstieg in die nächste Spielklasse geschafft.`
      : `Up to the next tier — mission accomplished.`;
  } else if (hasCup) {
    archetype = isDe ? 'POKALSIEGER' : 'CUP WINNERS';
    archetypeTier = 'gold';
    headline = isDe
      ? `Pokaltriumph krönt die Saison ${input.year}.`
      : `Knockout drama ends with the cup trophy.`;
  } else if (input.survived) {
    archetype = isDe ? 'KLASSENERHALT' : 'GREAT ESCAPE';
    archetypeTier = 'emerald';
    headline = isDe
      ? `Relegation überstanden — erstklassig geblieben.`
      : `Survived the drop on Decision Day.`;
  } else if (input.relegated) {
    archetype = isDe ? 'ABSTIEG' : 'RELEGATED';
    archetypeTier = 'crimson';
    headline = isDe
      ? `Bitterer Gang nach unten. Neuaufbau startet jetzt.`
      : `Painful drop — time to rebuild stronger.`;
  } else if (input.targetPos && input.pos - input.targetPos >= 5) {
    archetype = isDe ? 'KRISE AN DER SPITZE' : 'FALL SHORT OF MANDATE';
    archetypeTier = 'crimson';
    headline = isDe
      ? `${input.pos - input.targetPos} Plätze unter dem Saisonziel.`
      : `${input.pos - input.targetPos} places behind board mandate.`;
  } else if (hasSc) {
    archetype = isDe ? 'SUPERCUP-SIEGER' : 'SILVERWARE SECURED';
    archetypeTier = 'gold';
    headline = isDe
      ? `Platz #${input.pos} und den Supercup geholt.`
      : `Supercup lifted · Finished #${input.pos} overall.`;
  } else if (input.pos <= 3) {
    archetype = isDe ? 'TOP-3 FINISH' : 'PODIUM FINISH';
    archetypeTier = 'emerald';
    headline = isDe
      ? `Starkes Podium mit ${input.pts} Punkten.`
      : `Finished #${input.pos} on ${input.pts} points.`;
  }

  const coachPart = input.coachName?.trim()
    ? `${isDe ? 'Trainer' : 'Head Coach'} ${input.coachName.trim()}`
    : isDe
    ? 'Vereinsführung'
    : 'Director of Handball';
  const tacticPart = input.tactic?.trim() ? ` · ${input.tactic.trim()}` : '';
  const subline = `${coachPart}${tacticPart} · ${input.leagueName}`;

  const ovrDeltaStr =
    typeof input.ovrDelta === 'number' && input.ovrDelta !== 0
      ? ` (${input.ovrDelta > 0 ? '+' : ''}${input.ovrDelta})`
      : '';

  const kpis: ShareCardKpi[] = [
    { label: isDe ? 'PUNKTE' : 'PTS', value: `${input.pts}`, accent: true },
    { label: isDe ? 'BILANZ' : 'W–D–L', value: `${input.wins}–${input.draws}–${input.losses}` },
    { label: isDe ? 'TORDIFF' : 'GD', value: gdStr },
    { label: 'OVR', value: `${input.ovr}${ovrDeltaStr}` },
    { label: isDe ? 'PUNKTRATE' : 'PTS RATE', value: `${ptsRatePct}%` },
    {
      label: input.gateFillPct !== undefined && input.gateFillPct > 0
        ? isDe ? 'AUSLASTUNG' : 'GATE FILL'
        : isDe ? 'BUDGET' : 'TREASURY',
      value: input.gateFillPct !== undefined && input.gateFillPct > 0
        ? `${Math.round(input.gateFillPct)}%`
        : input.budgetFormatted,
    },
  ];

  let momentLine = '';
  if (input.rivalryNote?.trim()) {
    momentLine = input.rivalryNote.trim();
  } else if (input.trophies.length >= 2) {
    momentLine = isDe
      ? `${input.trophies.length} Titel in einer Saison · ${input.budgetFormatted} Kasse`
      : `${input.trophies.length} trophies this campaign · ${input.budgetFormatted} treasury`;
  } else if ((input.consecutiveTitles || 0) >= 2) {
    momentLine = isDe
      ? `Dynastie-Serie: ${input.consecutiveTitles} Meistertitel in Folge`
      : `Dynasty streak: ${input.consecutiveTitles} consecutive titles`;
  } else {
    momentLine = isDe
      ? `Tore: ${input.gf}:${input.ga} · Kasse: ${input.budgetFormatted}`
      : `Goals: ${input.gf}–${input.ga} · Treasury: ${input.budgetFormatted}`;
  }

  const trophySummary =
    input.trophies.length > 0
      ? ` | ${input.trophies.map((t) => t.label).join(' · ')}`
      : '';
  const slug = input.clubName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'club';
  const hashtag = `#${input.clubName.replace(/[^a-zA-Z0-9]/g, '') || 'Handball'}`;

  const shareCaption = isDe
    ? `Saison ${input.year}/${String(input.year + 1).slice(-2)} mit ${input.clubName}: ${archetype} — Platz #${input.pos} (${input.wins}-${input.draws}-${input.losses}, ${input.pts} Pkt.)${trophySummary}. Kasse: ${input.budgetFormatted}. ${hashtag} #HandballManagerSim`
    : `${input.year}/${String(input.year + 1).slice(-2)} with ${input.clubName}: ${archetype} — #${input.pos} in ${input.leagueName} (${input.wins}-${input.draws}-${input.losses}, ${input.pts} pts, ${ptsRatePct}% rate)${trophySummary}. Treasury: ${input.budgetFormatted}. Can you top this? ${hashtag} #HandballManagerSim`;

  const primaryHex = normalizeCardHex(input.clubColor, '#1D4ED8');
  const secondaryHex = normalizeCardHex(input.clubColor2, '#F8FAFC');

  return {
    archetype,
    archetypeTier,
    headline,
    subline,
    clubName: input.clubName,
    clubMonogram: buildMonogram(input.clubName, input.clubCode),
    primaryHex,
    secondaryHex,
    seasonLabel: `${input.year}–${String(input.year + 1).slice(-2)}`,
    finishBadge: input.totalTeams ? `#${input.pos} / ${input.totalTeams}` : `#${input.pos}`,
    leagueLabel: input.leagueTag || input.leagueName,
    trophies: input.trophies,
    careerTrophiesTotal: input.careerTrophiesTotal ?? input.trophies.length,
    kpis,
    momentLine,
    broadcasterCredit: input.broadcasterName,
    shareCaption,
    slug,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    let finalLine = current;
    if (ctx.measureText(finalLine).width > maxWidth) {
      while (finalLine.length > 3 && ctx.measureText(`${finalLine}…`).width > maxWidth) {
        finalLine = finalLine.slice(0, -1);
      }
      finalLine = `${finalLine}…`;
    }
    lines.push(finalLine);
  }
  return lines;
}

function drawTrophyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  ctx.lineWidth = Math.max(1.5, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Cup bowl
  ctx.beginPath();
  ctx.moveTo(-size * 0.34, -size * 0.36);
  ctx.lineTo(size * 0.34, -size * 0.36);
  ctx.quadraticCurveTo(size * 0.32, size * 0.08, 0, size * 0.12);
  ctx.quadraticCurveTo(-size * 0.32, size * 0.08, -size * 0.34, -size * 0.36);
  ctx.closePath();
  ctx.fill();

  // Handles
  ctx.beginPath();
  ctx.arc(-size * 0.34, -size * 0.16, size * 0.15, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size * 0.34, -size * 0.16, size * 0.15, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();

  // Stem & base
  ctx.fillRect(-size * 0.07, size * 0.1, size * 0.14, size * 0.18);
  ctx.fillRect(-size * 0.24, size * 0.28, size * 0.48, size * 0.1);
  ctx.restore();
}

function drawCourtGeometry(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokeColor: string
) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;

  // Center line & circle
  const midY = height * 0.5;
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(width, midY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(width / 2, midY, width * 0.16, 0, Math.PI * 2);
  ctx.stroke();

  // Top & bottom 6m goal area arcs
  ctx.beginPath();
  ctx.arc(width / 2, 0, width * 0.28, 0, Math.PI);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(width / 2, height, width * 0.28, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Dashed 9m arcs
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.arc(width / 2, 0, width * 0.42, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width / 2, height, width * 0.42, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  data: ShareCardData,
  format: ShareCardFormat,
  theme: ShareCardTheme,
  crestImage?: HTMLImageElement | null
): void {
  const { width, height } = SHARE_CARD_DIMENSIONS[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = format === 'story';
  const isSquare = format === 'square';
  const padX = isSquare ? 68 : 76;
  const contentW = width - padX * 2;
  const fontStack = '"Plus Jakarta Sans", "Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Theme palettes
  const clubLum = getRelativeLuminance(data.primaryHex);
  const clubAccent = clubLum < 0.08 ? '#E2E8F0' : data.primaryHex;

  const palette =
    theme === 'gold'
      ? {
          bgTop: '#16130E',
          bgBottom: '#0B0A08',
          glowA: 'rgba(217, 164, 65, 0.30)',
          glowB: 'rgba(180, 130, 42, 0.14)',
          courtLine: 'rgba(245, 208, 122, 0.08)',
          surface: 'rgba(255, 248, 231, 0.055)',
          hairline: 'rgba(245, 208, 122, 0.22)',
          textPrimary: '#FDFBF7',
          textSecondary: 'rgba(240, 229, 204, 0.72)',
          textMuted: 'rgba(240, 229, 204, 0.50)',
          accent: '#E8BC5A',
          badgeBg: 'rgba(232, 188, 90, 0.14)',
          badgeText: '#F4CE74',
          crestBg: 'rgba(255, 248, 231, 0.08)',
        }
      : theme === 'editorial'
      ? {
          bgTop: '#FAF9F6',
          bgBottom: '#EFECE6',
          glowA: `${clubAccent}18`,
          glowB: 'rgba(15, 23, 42, 0.04)',
          courtLine: 'rgba(15, 23, 42, 0.055)',
          surface: 'rgba(255, 255, 255, 0.78)',
          hairline: 'rgba(15, 23, 42, 0.12)',
          textPrimary: '#11141B',
          textSecondary: 'rgba(17, 20, 27, 0.68)',
          textMuted: 'rgba(17, 20, 27, 0.48)',
          accent: clubLum > 0.72 ? '#11141B' : data.primaryHex,
          badgeBg: 'rgba(17, 20, 27, 0.07)',
          badgeText: clubLum > 0.72 ? '#11141B' : data.primaryHex,
          crestBg: '#FFFFFF',
        }
      : {
          bgTop: '#111520',
          bgBottom: '#080B12',
          glowA: `${clubAccent}44`,
          glowB: 'rgba(255, 255, 255, 0.05)',
          courtLine: 'rgba(255, 255, 255, 0.055)',
          surface: 'rgba(255, 255, 255, 0.055)',
          hairline: 'rgba(255, 255, 255, 0.12)',
          textPrimary: '#F8FAFC',
          textSecondary: 'rgba(226, 232, 240, 0.72)',
          textMuted: 'rgba(226, 232, 240, 0.48)',
          accent: clubAccent,
          badgeBg: 'rgba(255, 255, 255, 0.08)',
          badgeText: data.archetypeTier === 'gold' || data.archetypeTier === 'mythic' ? '#F5C451' : data.archetypeTier === 'crimson' ? '#FB7185' : clubLum < 0.15 ? '#7DD3FC' : data.primaryHex,
          crestBg: 'rgba(255, 255, 255, 0.09)',
        };

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width * 0.4, height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Directional ambient wash (club/gold color)
  const radTop = ctx.createRadialGradient(width * 0.82, height * 0.12, 40, width * 0.82, height * 0.12, width * 0.95);
  radTop.addColorStop(0, palette.glowA);
  radTop.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radTop;
  ctx.fillRect(0, 0, width, height);

  const radBot = ctx.createRadialGradient(width * 0.18, height * 0.9, 20, width * 0.18, height * 0.9, width * 0.75);
  radBot.addColorStop(0, palette.glowB);
  radBot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radBot;
  ctx.fillRect(0, 0, width, height);

  // Subtle handball court architectural lines
  drawCourtGeometry(ctx, width, height, palette.courtLine);

  // Outer editorial hairline frame
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 2;
  roundRect(ctx, 32, 32, width - 64, height - 64, 34);
  ctx.stroke();

  // Top accent strip
  ctx.fillStyle = palette.accent;
  ctx.fillRect(padX, 32, 168, 6);

  // ---- TOP METADATA BAR ----
  let y = isStory ? 116 : isSquare ? 82 : 94;
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`SEASON ${data.seasonLabel}  ·  ${data.leagueLabel.toUpperCase()}`, padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `800 26px ${fontStack}`;
  ctx.fillText(`FINISH ${data.finishBadge}`, width - padX, y);

  // Hairline rule
  y += isStory ? 44 : 34;
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // ---- HERO: CREST + ARCHETYPE + CLUB + HEADLINE ----
  y += isStory ? 96 : isSquare ? 62 : 76;
  const crestSize = isStory ? 176 : isSquare ? 132 : 156;

  // Crest frame
  ctx.save();
  roundRect(ctx, padX, y, crestSize, crestSize, 32);
  ctx.fillStyle = palette.crestBg;
  ctx.fill();
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (crestImage && crestImage.complete && crestImage.naturalWidth > 0) {
    const innerPad = 18;
    const avail = crestSize - innerPad * 2;
    const ratio = Math.min(avail / crestImage.naturalWidth, avail / crestImage.naturalHeight);
    const dw = crestImage.naturalWidth * ratio;
    const dh = crestImage.naturalHeight * ratio;
    ctx.drawImage(
      crestImage,
      padX + (crestSize - dw) / 2,
      y + (crestSize - dh) / 2,
      dw,
      dh
    );
  } else {
    // Crisp monogram crest fallback
    ctx.fillStyle = data.primaryHex;
    roundRect(ctx, padX + 18, y + 18, crestSize - 36, crestSize - 36, 22);
    ctx.fill();
    ctx.fillStyle = getRelativeLuminance(data.primaryHex) > 0.65 ? '#111827' : '#FFFFFF';
    ctx.font = `800 ${Math.round(crestSize * 0.28)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.clubMonogram, padX + crestSize / 2, y + crestSize / 2 + 2);
  }
  ctx.restore();

  // Archetype kicker + Club Name beside crest
  const textX = padX + crestSize + 36;
  const textMaxW = width - padX - textX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = `800 ${isStory ? 24 : 21}px ${fontStack}`;
  ctx.fillStyle = palette.badgeText;
  ctx.fillText(data.archetype, textX, y + 10);

  // Club name (auto-scale to fit cleanly)
  let clubFontSize = isStory ? 66 : isSquare ? 50 : 58;
  ctx.font = `800 ${clubFontSize}px ${fontStack}`;
  while (clubFontSize > 34 && ctx.measureText(data.clubName).width > textMaxW) {
    clubFontSize -= 3;
    ctx.font = `800 ${clubFontSize}px ${fontStack}`;
  }
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(data.clubName, textX, y + (isStory ? 50 : 42));

  // Subline (coach + tactic)
  ctx.font = `500 ${isStory ? 24 : 20}px ${fontStack}`;
  ctx.fillStyle = palette.textSecondary;
  const subLines = wrapText(ctx, data.subline, textMaxW, 2);
  subLines.forEach((line, idx) => {
    ctx.fillText(line, textX, y + (isStory ? 124 : 104) + idx * (isStory ? 31 : 26));
  });

  // Dramatic headline verdict below hero lockup (auto-fit to avoid single-word orphans)
  y += crestSize + (isStory ? 76 : isSquare ? 44 : 56);
  let hlSize = isStory ? 48 : isSquare ? 34 : 40;
  ctx.font = `700 ${hlSize}px ${fontStack}`;
  while (hlSize > (isStory ? 34 : 26) && ctx.measureText(data.headline).width > contentW) {
    hlSize -= 2;
    ctx.font = `700 ${hlSize}px ${fontStack}`;
  }
  ctx.fillStyle = palette.textPrimary;
  const hlLines = wrapText(ctx, data.headline, contentW, 2);
  const hlLineH = Math.round(hlSize * 1.24);
  hlLines.forEach((line, idx) => {
    ctx.fillText(line, padX, y + idx * hlLineH);
  });
  y += hlLines.length * hlLineH + (isStory ? 52 : isSquare ? 28 : 38);

  // ---- TROPHY CABINET ROW (when silverware won) ----
  const trophyRowH = isStory ? 154 : isSquare ? 104 : 124;
  if (data.trophies.length > 0) {
    roundRect(ctx, padX, y, contentW, trophyRowH, 24);
    ctx.fillStyle = palette.badgeBg;
    ctx.fill();
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const maxShown = Math.min(data.trophies.length, 4);
    const colW = contentW / maxShown;
    data.trophies.slice(0, maxShown).forEach((tr, i) => {
      const cx = padX + colW * i + colW / 2;
      const iconFill =
        theme === 'editorial'
          ? '#B47B14'
          : tr.tier === 'continental'
          ? '#FACC15'
          : tr.tier === 'gold'
          ? '#F5C451'
          : '#CBD5E1';
      drawTrophyIcon(ctx, cx, y + trophyRowH * 0.36, isStory ? 44 : isSquare ? 34 : 38, iconFill);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `700 ${isStory ? 20 : isSquare ? 16 : 18}px ${fontStack}`;
      const shortLabel = tr.label.length > 18 ? `${tr.label.slice(0, 17)}…` : tr.label;
      ctx.fillText(shortLabel, cx, y + trophyRowH * 0.65);

      if (i < maxShown - 1) {
        ctx.strokeStyle = palette.hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX + colW * (i + 1), y + 24);
        ctx.lineTo(padX + colW * (i + 1), y + trophyRowH - 24);
        ctx.stroke();
      }
    });
    y += trophyRowH + (isStory ? 52 : isSquare ? 28 : 38);
  } else if (isStory) {
    // Story vertical rhythm spacer when trophyless
    roundRect(ctx, padX, y, contentW, 118, 24);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 26px ${fontStack}`;
    ctx.fillStyle = palette.textSecondary;
    ctx.fillText(`Career silverware tally: ${data.careerTrophiesTotal}`, padX + 36, y + 59);
    y += 170;
  }

  // ---- TABULAR KPI GRID (3 × 2) ----
  const kpiCols = 3;
  const kpiRows = 2;
  const kpiGap = isStory ? 22 : 16;
  const cellW = (contentW - kpiGap * (kpiCols - 1)) / kpiCols;
  const cellH = isStory ? 196 : isSquare ? 128 : 158;

  data.kpis.forEach((kpi, idx) => {
    const col = idx % kpiCols;
    const row = Math.floor(idx / kpiCols);
    const x = padX + col * (cellW + kpiGap);
    const cy = y + row * (cellH + kpiGap);

    roundRect(ctx, x, cy, cellW, cellH, 22);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = kpi.accent ? palette.accent : palette.hairline;
    ctx.lineWidth = kpi.accent ? 2 : 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${isStory ? 20 : 17}px ${fontStack}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(kpi.label, x + 28, cy + (isStory ? 34 : 24));

    let vSize = isStory ? 54 : isSquare ? 38 : 46;
    ctx.font = `800 ${vSize}px ${fontStack}`;
    while (vSize > 24 && ctx.measureText(kpi.value).width > cellW - 52) {
      vSize -= 2;
      ctx.font = `800 ${vSize}px ${fontStack}`;
    }
    ctx.fillStyle = kpi.accent ? palette.accent : palette.textPrimary;
    ctx.textBaseline = 'bottom';
    ctx.fillText(kpi.value, x + 28, cy + cellH - (isStory ? 36 : 26));
  });

  y += kpiRows * cellH + (kpiRows - 1) * kpiGap + (isStory ? 54 : isSquare ? 30 : 40);

  // ---- MOMENT / DYNASTY HIGHLIGHT BAR ----
  const momentH = isStory ? 104 : isSquare ? 72 : 84;
  roundRect(ctx, padX, y, contentW, momentH, 20);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${isStory ? 26 : isSquare ? 20 : 23}px ${fontStack}`;
  ctx.fillStyle = palette.textSecondary;
  const mlLines = wrapText(ctx, data.momentLine, contentW - 56, 1);
  ctx.fillText(mlLines[0] || '', width / 2, y + momentH / 2);

  // ---- FOOTER ATTRIBUTION ----
  const footerY = height - (isStory ? 104 : isSquare ? 78 : 88);
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 34);
  ctx.lineTo(width - padX, footerY - 34);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${isStory ? 24 : 21}px ${fontStack}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText('HANDBALL MANAGER SIM', padX, footerY);

  ctx.font = `500 ${isStory ? 21 : 18}px ${fontStack}`;
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'right';
  const credit = data.broadcasterCredit
    ? `${data.broadcasterCredit}  ·  ${data.careerTrophiesTotal} Career Trophies`
    : `${data.careerTrophiesTotal} Career Trophies`;
  ctx.fillText(credit, width - padX, footerY);
}
