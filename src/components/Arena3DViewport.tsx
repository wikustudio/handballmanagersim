import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ClubKitDesign, MatchdayRitualsConfig, RetiredJerseyLegend } from '../types';
import {
  ArenaArchitectureModel,
  ArenaLightingPresetId,
  buildOvalCourtsideSeatingLayout,
  resolveAwayFanPalette,
  resolveHostFanPalette,
  resolveSymmetricalArenaDimensions,
} from '../utils/arenaArchitecture';
import { evaluateMatchdayRituals, resolveClubRetiredLegends } from '../utils/handballCulture';
import {
  populateArenaSeatsRanked,
  RankableArenaSeat,
  SeatTier,
  SeatZone,
} from '../utils/attendanceEngine';
import { computeRichHandballFrame, LiveArenaEventCue } from '../utils/courtPlayScenes';
import type { RafterBannerEntry } from '../engine/clubLegacyEngine';
import { ActiveSponsorBrand } from '../utils/sponsorBranding';
import {
  ArenaLifeAgent,
  ArenaSponsorPanel,
  buildArenaLifeLayout,
  evaluateArenaLifeAgent,
  resolveArenaSponsorSignage,
  resolveOrbitInteractiveState,
  resolveStableOrthoFrustumHeight,
  shouldApplyCameraTargetUpdate,
} from '../utils/arenaLifeSimulation';
import {
  computeUniformOrthogonalCols,
  sampleUniformEllipseSeats,
  sampleUniformOctagonSeats,
} from '../utils/arenaSeatLayout';
import {
  assignMiniUltraFanProp,
  resolveRegionalUltraProfile,
  selectMiniUltraSeatIds,
} from '../utils/ultraSectionCulture';
import {
  computeResponsiveOrthoFrustumHeight,
  readBrowserDioramaViewportProfile,
} from '../utils/mobilePerfProfile';
import {
  buildArenaGeometryCacheKey,
  computeVisibleCrowdCounts,
  detectSoftwareWebGL,
  orderFansForDynamicFill,
} from '../utils/celDioramaHelpers';

export type ArenaCameraMode = 'isometric' | 'broadcast' | 'court' | 'sky' | 'topdown' | 'endzone';

export interface Arena3DViewportProps {
  arenaModel: ArenaArchitectureModel;
  venueName: string;
  hostClubName: string;
  hostClubCode: string;
  visitorClubName: string;
  visitorClubCode: string;
  hostCountry?: string;
  visitorCountry?: string;
  hostKit: ClubKitDesign;
  visitorKit: ClubKitDesign;
  hostPrimaryHex: string;
  hostSecondaryHex: string;
  visitorPrimaryHex: string;
  visitorSecondaryHex?: string;
  isHomeGame: boolean;
  venueMode?: 'home' | 'away' | 'neutral';
  cameraAzimuthOffsetRad: number;
  cameraMode: ArenaCameraMode;
  orbitEnabled: boolean;
  autoOrbit: boolean;
  tactic: string;
  isEmptyInfrastructure: boolean;
  showCrowd?: boolean;
  isSimulatingLive: boolean;
  sponsors: ActiveSponsorBrand[];
  kitMakerLabel?: string;
  scoreHome: number;
  scoreVisitor: number;
  clubLogoUrl?: string;
  stakesBoost?: number;
  paused?: boolean;
  broadcastAccentHex?: string;
  rafterBanners?: RafterBannerEntry[];
  matchdayCall?: 'balanced' | 'powerplay_7v6' | 'press_321' | 'rally_crowd';
  isDerby?: boolean;
  opponentPlaystyleId?: string;
  liveEventCue?: LiveArenaEventCue | null;
  confettiActive?: boolean;
  retiredLegends?: RetiredJerseyLegend[];
  matchdayRituals?: MatchdayRitualsConfig;
  isFinal4Weekend?: boolean;
  final4ClubColors?: [string, string, string, string];
}

const COURT_LENGTH = 40;
const COURT_WIDTH = 20;
const APRON_LENGTH = 47;
const APRON_WIDTH = 27;

const SKIN_TONES = ['#F2C9A8', '#E0AC82', '#C68B59', '#9A633C', '#E8BA96'];

function isOrthoCameraMode(mode: ArenaCameraMode): boolean {
  return mode === 'isometric' || mode === 'broadcast' || mode === 'topdown';
}

function getArenaCameraScaleFactor(capacity: number): number {
  const safeCap = Math.max(500, capacity || 2500);
  if (safeCap <= 2500) {
    const t = (safeCap - 500) / 2000;
    return 0.78 + t * 0.09; // 0.78 .. 0.87 (intimate small hall where the court dominates)
  }
  if (safeCap <= 20000) {
    const t = (safeCap - 2500) / 17500;
    return 0.87 + t * 1.01; // 0.87 .. 1.88 (sweeping 15k-20k arena framed with generous breathing room on all sides)
  }
  const tTop = Math.min(1, (safeCap - 20000) / 10000);
  return 1.88 + tTop * 0.24; // 1.88 .. 2.12 (30k world cathedral)
}

function getOrthoFrustumHeight(mode: ArenaCameraMode, capacity: number): number {
  const scaleBoost = getArenaCameraScaleFactor(capacity);
  if (mode === 'topdown') return 64 * scaleBoost;
  if (mode === 'broadcast') return 48 * scaleBoost;
  return 53 * scaleBoost; // isometric 2.5D architectural diorama
}

function normalizeHexColor(hex?: string | null, fallback = '#2563EB'): string {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return fallback;
}

const CROWD_SKIN_TONES = [
  '#F6D1AE',
  '#E7B68C',
  '#CC8D5E',
  '#9A633C',
  '#6E4326',
  '#EFC49B',
];

/**
 * 4-band bright cel-shading ramp for crisp stylized architectural diorama lighting.
 */
function createToonGradientTexture(): THREE.DataTexture {
  const data = new Uint8Array([132, 184, 232, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural CanvasTexture for real Championship / EHF Rafter Banners.
 */
function createRafterBannerTexture(entry: RafterBannerEntry): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = entry.bgHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical sheen stripe
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.22)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gilded double border
  ctx.strokeStyle = entry.trimHex;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Crest emblem diamond / star at upper center
  ctx.fillStyle = entry.trimHex;
  ctx.beginPath();
  ctx.moveTo(w / 2, 34);
  ctx.lineTo(w / 2 + 16, 56);
  ctx.lineTo(w / 2, 78);
  ctx.lineTo(w / 2 - 16, 56);
  ctx.closePath();
  ctx.fill();

  // Competition Title
  ctx.fillStyle = entry.textHex;
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(entry.title.slice(0, 9), w / 2, 118);

  // Subtitle
  ctx.fillStyle = entry.trimHex;
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(entry.subtitle.slice(0, 10), w / 2, 146);

  // Divider line
  ctx.fillStyle = entry.trimHex;
  ctx.fillRect(28, 166, w - 56, 3);

  // Winning Year / Trophy Count
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 28px monospace';
  ctx.fillText(entry.yearLabel.slice(0, 8), w / 2, 204);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Painted court apron texture with bold white broadcast typography along baselines & sidelines.
 */
function drawApronCanvas(
  canvas: HTMLCanvasElement,
  params: {
    apronHex: string;
    accentHex: string;
    venueName: string;
    hostClubName: string;
    primarySponsor?: string;
    kitMakerLabel?: string;
    isNeutralVenue?: boolean;
  }
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = params.apronHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural band around outer perimeter
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Accent court border framing the 40x20m inner playing area
  ctx.strokeStyle = params.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 48, w - 112, h - 96);

  const venueLabel = (params.venueName || 'HANDBALL ARENA').toUpperCase().slice(0, 28);
  const clubLabel = params.isNeutralVenue
    ? 'CHAMPIONSHIP FINAL'
    : (params.hostClubName || 'HANDBALL CLUB').toUpperCase().slice(0, 24);
  const sponsorText = params.isNeutralVenue
    ? ''
    : (params.primarySponsor || '').trim().toUpperCase().slice(0, 18);
  const kitText = params.isNeutralVenue
    ? ''
    : (params.kitMakerLabel || '').trim().toUpperCase().slice(0, 16);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = '900 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top & Bottom Sideline Apron Text (cleanly in outer apron margin)
  ctx.fillText(venueLabel, w * 0.5, 27);
  if (sponsorText) {
    ctx.fillStyle = '#FDE68A';
    ctx.font = '900 15px Inter, system-ui, sans-serif';
    ctx.fillText(sponsorText, w * 0.17, 27);
    ctx.fillText(kitText || sponsorText, w * 0.83, 27);
  } else if (kitText) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.font = '900 15px Inter, system-ui, sans-serif';
    ctx.fillText(kitText, w * 0.17, 27);
    ctx.fillText(kitText, w * 0.83, 27);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = '900 18px Inter, system-ui, sans-serif';
  ctx.save();
  ctx.translate(w * 0.5, h - 27);
  ctx.rotate(Math.PI);
  ctx.fillText(clubLabel, 0, 0);
  ctx.restore();

  if (sponsorText || kitText) {
    ctx.fillStyle = '#FDE68A';
    ctx.font = '900 15px Inter, system-ui, sans-serif';
    ctx.save();
    ctx.translate(w * 0.18, h - 27);
    ctx.rotate(Math.PI);
    ctx.fillText(kitText || sponsorText, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(w * 0.82, h - 27);
    ctx.rotate(Math.PI);
    ctx.fillText(sponsorText || kitText, 0, 0);
    ctx.restore();
  }

  // Left & Right Baseline Apron Text (cleanly behind goals with zero overlap)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = '900 18px Inter, system-ui, sans-serif';
  ctx.save();
  ctx.translate(25, h * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(params.isNeutralVenue ? 'EUROPEAN HANDBALL' : sponsorText || clubLabel, 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(w - 25, h * 0.5);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(params.isNeutralVenue ? 'EUROPEAN HANDBALL' : sponsorText || clubLabel, 0, 0);
  ctx.restore();
}

function createApronTexture(params: {
  apronHex: string;
  accentHex: string;
  venueName: string;
  hostClubName: string;
  primarySponsor?: string;
  kitMakerLabel?: string;
  isNeutralVenue?: boolean;
}): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  drawApronCanvas(canvas, params);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return { tex, canvas };
}

/**
 * Procedural front LED fascia for the courtside National TV Broadcast desk.
 */
function createBroadcastFasciaTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 10);

  // Red "ON AIR" pill badge
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(18, 28, 92, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ON AIR', 64, 49);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NATIONAL TV BROADCAST', 128, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural live broadcast monitor screen texture for commentary desk monitors.
 */
function createBroadcastMonitorTexture(hostHex: string, visitorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B1120';
  ctx.fillRect(0, 0, 128, 96);

  // Live red/home court box on left + telemetry bars on right
  ctx.fillStyle = hostHex;
  ctx.fillRect(8, 10, 52, 46);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(12, 14, 44, 4);

  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(68, 12, 50, 10);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(68, 28, 42, 10);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(68, 44, 34, 10);

  // Bottom ticker bar
  ctx.fillStyle = visitorHex;
  ctx.fillRect(8, 66, 112, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(16, 72, 26, 6);
  ctx.fillRect(54, 72, 20, 6);
  ctx.fillRect(86, 72, 24, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural warm brick masonry texture for the Historic Fieldhouse walls.
 */
function createBrickWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#573329';
  ctx.fillRect(0, 0, 256, 128);

  const brickPalette = ['#9E4B3B', '#B05644', '#8E3E30', '#A7503E'];
  const rows = 8;
  const cols = 8;
  const bh = 128 / rows;
  const bw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      ctx.fillStyle = brickPalette[Math.abs(r * 5 + c * 3) % brickPalette.length];
      ctx.fillRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedurally paints all 8 authentic 40x20m handball court styles onto a crisp canvas texture.
 */
const baseCourtFloorCache = new Map<string, HTMLCanvasElement>();

function drawCourtSurfaceCanvas(
  canvas: HTMLCanvasElement,
  params: {
    arenaModel: ArenaArchitectureModel;
    hostClubCode: string;
    hostClubName: string;
    logoImage?: HTMLImageElement | null;
    sponsorLabels?: string[];
    centerBadgeText?: string;
  }
): void {
  const { arenaModel, hostClubCode, hostClubName, logoImage, sponsorLabels = [], centerBadgeText } = params;
  const { design, resolvedCreaseHex, resolvedCenterCircleHex } = arenaModel;
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  let baseCanvas = baseCourtFloorCache.get(design.id);
  if (!baseCanvas) {
    baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const bCtx = baseCanvas.getContext('2d')!;
    const grad = bCtx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, design.floorStops[0]);
    grad.addColorStop(0.5, design.floorStops[1]);
    grad.addColorStop(1, design.floorStops[2]);
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, w, h);
    baseCourtFloorCache.set(design.id, baseCanvas);
    // Draw parquet/taraflex pattern once into cached baseCanvas
    drawCourtBasePattern(bCtx, w, h, design);
  }
  ctx.drawImage(baseCanvas, 0, 0);

  // Court base wood/taraflex pattern is cached once per design.id in drawCourtBasePattern()
  // so mid-simulation arena switches only blit the cached canvas in <0.1ms!

  // Scale helper: 40m -> w, 20m -> h
  const sx = w / COURT_LENGTH;
  const sy = h / COURT_WIDTH;
  const cx = w / 2;
  const cy = h / 2;

  const drawGoalCrease = (side: -1 | 1) => {
    const goalX = side < 0 ? 0 : w;
    const postHalf = 1.5 * sy;
    const r6 = 6 * sx;
    const r9 = 9 * sx;

    // 6m solid goal area
    ctx.save();
    ctx.beginPath();
    if (side < 0) {
      ctx.moveTo(goalX, cy - postHalf - r6);
      ctx.arc(goalX, cy - postHalf, r6, -Math.PI / 2, 0, false);
      ctx.lineTo(goalX + r6, cy + postHalf);
      ctx.arc(goalX, cy + postHalf, r6, 0, Math.PI / 2, false);
      ctx.lineTo(goalX, cy + postHalf + r6);
    } else {
      ctx.moveTo(goalX, cy - postHalf - r6);
      ctx.arc(goalX, cy - postHalf, r6, -Math.PI / 2, Math.PI, true);
      ctx.lineTo(goalX - r6, cy + postHalf);
      ctx.arc(goalX, cy + postHalf, r6, Math.PI, Math.PI / 2, true);
      ctx.lineTo(goalX, cy + postHalf + r6);
    }
    ctx.closePath();
    ctx.fillStyle = resolvedCreaseHex;
    ctx.fill();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = design.lineColor;
    ctx.stroke();
    ctx.restore();

    // 9m dashed free-throw arc
    ctx.save();
    ctx.setLineDash([16, 12]);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = design.lineColor;
    ctx.beginPath();
    if (side < 0) {
      ctx.arc(goalX, cy - postHalf, r9, -Math.PI / 2 + 0.14, 0, false);
      ctx.lineTo(goalX + r9, cy + postHalf);
      ctx.arc(goalX, cy + postHalf, r9, 0, Math.PI / 2 - 0.14, false);
    } else {
      ctx.arc(goalX, cy - postHalf, r9, -Math.PI / 2 - 0.14, Math.PI, true);
      ctx.lineTo(goalX - r9, cy + postHalf);
      ctx.arc(goalX, cy + postHalf, r9, Math.PI, Math.PI / 2 + 0.14, true);
    }
    ctx.stroke();
    ctx.restore();

    // 7m penalty mark & 4m goalkeeper restraining line
    ctx.strokeStyle = design.lineColor;
    ctx.lineWidth = 5;
    const x7 = side < 0 ? 7 * sx : w - 7 * sx;
    ctx.beginPath();
    ctx.moveTo(x7, cy - 0.65 * sy);
    ctx.lineTo(x7, cy + 0.65 * sy);
    ctx.stroke();

    const x4 = side < 0 ? 4 * sx : w - 4 * sx;
    ctx.beginPath();
    ctx.moveTo(x4, cy - 0.25 * sy);
    ctx.lineTo(x4, cy + 0.25 * sy);
    ctx.stroke();
  };

  drawGoalCrease(-1);
  drawGoalCrease(1);

  // Outer court border (ink backing + crisp regulation line)
  ctx.strokeStyle = 'rgba(9, 13, 22, 0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.strokeStyle = design.lineColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Center line
  ctx.beginPath();
  ctx.moveTo(cx, 3);
  ctx.lineTo(cx, h - 3);
  ctx.stroke();

  // Substitution zone hashes (4.5m from center line on bench sideline)
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx - 4.5 * sx, 3);
  ctx.lineTo(cx - 4.5 * sx, 20);
  ctx.moveTo(cx + 4.5 * sx, 3);
  ctx.lineTo(cx + 4.5 * sx, 20);
  ctx.stroke();

  // Center circle
  const centerR = 2.9 * sx;
  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.fillStyle = resolvedCenterCircleHex;
  ctx.globalAlpha = 0.28;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = design.lineColor;
  ctx.stroke();

  // Club crest or clean neutral/monogram mark at center court
  if (centerBadgeText) {
    ctx.save();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 32px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centerBadgeText.toUpperCase().slice(0, 6), cx, cy);
    ctx.restore();
  } else if (logoImage && logoImage.complete && logoImage.naturalWidth > 0) {
    const logoSize = centerR * 1.48;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(logoImage, cx - logoSize / 2, cy - logoSize / 2, logoSize, logoSize);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = design.wordmarkColor;
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((hostClubCode || hostClubName.slice(0, 3)).toUpperCase(), cx, cy);
    ctx.restore();
  }

  // Authentic European Broadcast Court-Floor Sponsor Decals (outside 9m arcs, inspired by HBL/EHF broadcasts)
  {
    const decalTexts = sponsorLabels.filter((s) => s && s.trim().length > 0).slice(0, 4);
    if (decalTexts.length > 0) {
      const decalSlots: { x: number; y: number; rw: number; rh: number; bg: string; fg: string }[] = [
        { x: cx - 10.6 * sx, y: cy - 6.6 * sy, rw: 122, rh: 24, bg: 'rgba(255, 255, 255, 0.86)', fg: '#111827' },
        { x: cx + 10.6 * sx, y: cy - 6.6 * sy, rw: 122, rh: 24, bg: 'rgba(254, 240, 138, 0.88)', fg: '#111827' },
        { x: cx - 10.6 * sx, y: cy + 6.6 * sy, rw: 122, rh: 24, bg: 'rgba(17, 24, 39, 0.80)', fg: '#F8FAFC' },
        { x: cx + 10.6 * sx, y: cy + 6.6 * sy, rw: 122, rh: 24, bg: 'rgba(255, 255, 255, 0.86)', fg: '#111827' },
      ];
      decalSlots.forEach((slot, idx) => {
        const text = decalTexts[idx % decalTexts.length].toUpperCase().slice(0, 15);
        ctx.save();
        ctx.fillStyle = slot.bg;
        ctx.fillRect(slot.x - slot.rw / 2, slot.y - slot.rh / 2, slot.rw, slot.rh);
        ctx.fillStyle = slot.fg;
        ctx.font = '900 12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, slot.x, slot.y + 0.5);
        ctx.restore();
      });
    }
  }

  // Subtle sideline typography
  ctx.save();
  ctx.fillStyle = design.wordmarkColor;
  ctx.globalAlpha = 0.28;
  ctx.font = '800 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hostClubName.toUpperCase(), cx, 26);
  ctx.fillText(hostClubName.toUpperCase(), cx, h - 18);
  ctx.restore();
}

function drawCourtBasePattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  design: ArenaArchitectureModel['design']
): void {
  if (design.id === 'chevron_parquet' || design.id === 'championship_gold') {
    const isGold = design.id === 'championship_gold';
    const colW = 32;
    const plankH = 14;
    const chevSlope = 18;
    const tonePalette = isGold
      ? [
          'rgba(255, 244, 200, 0.18)',
          'rgba(196, 138, 34, 0.14)',
          'rgba(255, 250, 224, 0.10)',
          'rgba(156, 102, 22, 0.14)',
        ]
      : [
          'rgba(255, 240, 214, 0.14)',
          'rgba(180, 122, 64, 0.10)',
          'rgba(255, 250, 240, 0.08)',
          'rgba(148, 96, 44, 0.12)',
        ];
    for (let col = -1; col < Math.ceil(w / colW) + 2; col++) {
      const x0 = col * colW;
      const dir = col % 2 === 0 ? 1 : -1;
      for (let row = -2; row < Math.ceil(h / plankH) + 3; row++) {
        const y0 = row * plankH;
        ctx.beginPath();
        if (dir > 0) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + colW, y0 + chevSlope);
          ctx.lineTo(x0 + colW, y0 + chevSlope + plankH);
          ctx.lineTo(x0, y0 + plankH);
        } else {
          ctx.moveTo(x0, y0 + chevSlope);
          ctx.lineTo(x0 + colW, y0);
          ctx.lineTo(x0 + colW, y0 + plankH);
          ctx.lineTo(x0, y0 + chevSlope + plankH);
        }
        ctx.closePath();
        ctx.fillStyle = tonePalette[Math.abs(col * 7 + row * 13) % tonePalette.length];
        ctx.fill();
        ctx.strokeStyle = design.plankStroke;
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
    }
    if (isGold) {
      ctx.strokeStyle = '#D99B26';
      ctx.lineWidth = 14;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    }
  } else if (design.id === 'terracotta_courtside') {
    const tile = 32;
    for (let ty = 0; ty < h; ty += tile) {
      for (let tx = 0; tx < w; tx += tile) {
        const horiz = (tx / tile + ty / tile) % 2 === 0;
        ctx.fillStyle = horiz ? 'rgba(255, 244, 224, 0.08)' : 'rgba(120, 68, 22, 0.08)';
        ctx.fillRect(tx, ty, tile, tile);
        ctx.strokeStyle = design.plankStroke;
        ctx.lineWidth = 0.85;
        for (let s = 1; s < 4; s++) {
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(tx, ty + s * (tile / 4));
            ctx.lineTo(tx + tile, ty + s * (tile / 4));
          } else {
            ctx.moveTo(tx + s * (tile / 4), ty);
            ctx.lineTo(tx + s * (tile / 4), ty + tile);
          }
          ctx.stroke();
        }
        ctx.strokeRect(tx, ty, tile, tile);
      }
    }
  } else if (
    design.id === 'club_heritage' ||
    design.id === 'nordic_birch' ||
    design.id === 'classic_walnut' ||
    design.id === 'obsidian_pro'
  ) {
    const rows = 36;
    const rowH = h / rows;
    ctx.strokeStyle = design.plankStroke;
    ctx.lineWidth = 1;
    for (let i = 0; i < rows; i++) {
      const y = i * rowH;
      const darkBoost = design.id === 'obsidian_pro' || design.id === 'classic_walnut';
      ctx.fillStyle =
        i % 2 === 0
          ? darkBoost
            ? 'rgba(255,255,255,0.03)'
            : 'rgba(255,255,255,0.045)'
          : darkBoost
          ? 'rgba(0,0,0,0.06)'
          : 'rgba(0,0,0,0.035)';
      ctx.fillRect(0, y, w, rowH);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const jointX = ((i * 197 + 83) % (w - 120)) + 60;
      ctx.beginPath();
      ctx.moveTo(jointX, y);
      ctx.lineTo(jointX, y + rowH);
      ctx.stroke();
    }
  } else {
    const panelW = 56;
    for (let x = 0; x < w; x += panelW) {
      ctx.fillStyle = (x / panelW) % 2 === 0 ? 'rgba(255,255,255,0.036)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, 0, panelW, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    const sheen = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.55);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.085)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.05)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
  }
}

function createCourtSurfaceTexture(params: {
  arenaModel: ArenaArchitectureModel;
  hostClubCode: string;
  hostClubName: string;
  logoImage?: HTMLImageElement | null;
  sponsorLabels?: string[];
  centerBadgeText?: string;
}): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  drawCourtSurfaceCanvas(canvas, params);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return { tex, canvas };
}

function createLedRibbonTexture(params: {
  panels: ArenaSponsorPanel[];
  accentHex: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B101C';
  ctx.fillRect(0, 0, 1024, 96);

  ctx.fillStyle = params.accentHex;
  ctx.fillRect(0, 0, 1024, 9);
  ctx.fillRect(0, 87, 1024, 9);

  const slotCount = 4;
  const slotW = 1024 / slotCount;
  const sourcePanels =
    params.panels.length > 0
      ? params.panels
      : [{ label: 'HANDBALL ARENA', subtitle: 'MATCHDAY LIVE', accentHex: params.accentHex, bgHex: '#151E32' }];

  for (let i = 0; i < slotCount; i++) {
    const panel = sourcePanels[i % sourcePanels.length];
    const x0 = i * slotW;
    ctx.fillStyle = panel.bgHex;
    ctx.fillRect(x0 + 3, 10, slotW - 6, 76);

    // Crisp left/right color accent tab
    ctx.fillStyle = panel.accentHex;
    ctx.fillRect(x0 + 3, 10, 8, 76);

    const fontPx = panel.label.length > 14 ? 22 : panel.label.length > 10 ? 26 : 30;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${fontPx}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(panel.label.slice(0, 18), x0 + slotW / 2 + 4, 42);

    ctx.fillStyle = panel.accentHex;
    ctx.font = '800 11px Inter, system-ui, sans-serif';
    ctx.fillText(panel.subtitle.slice(0, 20), x0 + slotW / 2 + 4, 70);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createConcourseSponsorTexture(panel: ArenaSponsorPanel): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = panel.bgHex;
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = panel.accentHex;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 86, 512, 10);
  ctx.fillRect(0, 0, 14, 96);
  ctx.fillRect(498, 0, 14, 96);

  const fontPx = panel.label.length > 15 ? 30 : panel.label.length > 11 ? 36 : 42;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${fontPx}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(panel.label.slice(0, 20), 256, 44);

  ctx.fillStyle = panel.accentHex;
  ctx.font = '800 13px Inter, system-ui, sans-serif';
  ctx.fillText(panel.subtitle.slice(0, 24), 256, 74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createConcessionSignTexture(title: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 64);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 58);

  ctx.fillStyle = '#FEF9C3';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase().slice(0, 18), 128, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createEntranceGateSignTexture(
  gateCode: string,
  label: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 384, 72);

  // Glowing club-accent gate badge on the left
  ctx.fillStyle = accentHex;
  ctx.fillRect(6, 6, 110, 60);

  // Subtle top & bottom architectural accent rules
  ctx.fillStyle = accentHex;
  ctx.fillRect(116, 6, 262, 5);
  ctx.fillRect(116, 61, 262, 5);

  // Gate code inside badge (auto-contrast dark/light ink)
  const hexClean = accentHex.replace('#', '');
  const r = parseInt(hexClean.slice(0, 2), 16) || 30;
  const g = parseInt(hexClean.slice(2, 4), 16) || 41;
  const b = parseInt(hexClean.slice(4, 6), 16) || 59;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  ctx.fillStyle = lum > 0.62 ? '#0F172A' : '#FFFFFF';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(gateCode.toUpperCase().slice(0, 8), 61, 37);

  // Crisp illuminated gate title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase().slice(0, 16), 248, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSafetyCatchNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
  ctx.lineWidth = 1.6;
  const step = 12;
  for (let x = 0; x <= 256; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Top & bottom weighted border rope
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(0, 0, 256, 6);
  ctx.fillRect(0, 122, 256, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRetiredJerseyBannerTexture(
  legend: RetiredJerseyLegend,
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const pri = normalizeHexColor(primaryHex, '#1D4ED8');
  const sec = normalizeHexColor(secondaryHex, '#FACC15');

  // Rich navy pennant backing with gold frame
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 364);

  // Subtle top header "RETIRED"
  ctx.fillStyle = '#FACC15';
  ctx.font = '800 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CLUB LEGEND', 128, 42);

  // Stylized Handball Jersey Silhouette in center
  ctx.fillStyle = pri;
  ctx.beginPath();
  ctx.moveTo(64, 72);
  ctx.lineTo(96, 62);
  ctx.quadraticCurveTo(128, 80, 160, 62);
  ctx.lineTo(192, 72);
  ctx.lineTo(222, 122);
  ctx.lineTo(192, 144);
  ctx.lineTo(182, 124);
  ctx.lineTo(182, 266);
  ctx.lineTo(74, 266);
  ctx.lineTo(74, 124);
  ctx.lineTo(64, 144);
  ctx.lineTo(34, 122);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = sec;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Auto-contrast jersey number
  const hexClean = pri.replace('#', '');
  const r = parseInt(hexClean.slice(0, 2), 16) || 30;
  const g = parseInt(hexClean.slice(2, 4), 16) || 41;
  const b = parseInt(hexClean.slice(4, 6), 16) || 59;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  ctx.fillStyle = lum > 0.62 ? '#0F172A' : '#FFFFFF';
  ctx.font = '900 84px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(legend.number), 128, 178);

  // Legend surname & era below jersey
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px Inter, system-ui, sans-serif';
  ctx.fillText(legend.name.toUpperCase().slice(0, 12), 128, 304);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  ctx.fillText(`${legend.role} · ${legend.era}`, 128, 338);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTimeoutCardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#16A34A';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#DCFCE7';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 84px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('T', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface JumbotronDrawParams {
  venueName: string;
  hostCode: string;
  visitorCode: string;
  scoreHome: number;
  scoreVisitor: number;
  hostColor: string;
  visitorColor: string;
  accentHex?: string;
}

function drawJumbotronCanvas(canvas: HTMLCanvasElement, params: JumbotronDrawParams): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#162035';
  ctx.fillRect(0, 0, 512, 56);
  if (params.accentHex) {
    ctx.fillStyle = params.accentHex;
    ctx.fillRect(0, 0, 512, 6);
    ctx.fillRect(0, 52, 512, 4);
  }
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(params.venueName.toUpperCase().slice(0, 26), 256, 29);

  ctx.fillStyle = params.hostColor;
  ctx.fillRect(26, 78, 16, 134);
  ctx.fillStyle = params.visitorColor;
  ctx.fillRect(470, 78, 16, 134);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 50px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(params.hostCode.toUpperCase().slice(0, 3), 58, 126);
  ctx.textAlign = 'right';
  ctx.fillText(params.visitorCode.toUpperCase().slice(0, 3), 454, 126);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 76px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${params.scoreHome} : ${params.scoreVisitor}`, 256, 178);

  // Crisp ink bezel border
  ctx.strokeStyle = params.accentHex || '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 250);
}

function createGoalpostStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const stripeH = 32;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#DC2626';
    ctx.fillRect(0, i * stripeH, 64, stripeH);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createHandballNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(241, 245, 249, 0.14)';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = 0; i <= 128; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function pickContrastingGkHex(outfieldA: string, outfieldB: string, slot: 0 | 1): string {
  const candidates =
    slot === 0
      ? ['#FACC15', '#22C55E', '#F97316', '#E879F9', '#38BDF8']
      : ['#38BDF8', '#EC4899', '#A3E635', '#FACC15', '#F97316'];
  const cA = new THREE.Color(normalizeHexColor(outfieldA, '#2563EB'));
  const cB = new THREE.Color(normalizeHexColor(outfieldB, '#DC2626'));
  let best = candidates[0];
  let bestMinDist = -1;
  for (const hex of candidates) {
    const c = new THREE.Color(hex);
    const dA = Math.hypot(c.r - cA.r, c.g - cA.g, c.b - cA.b);
    const dB = Math.hypot(c.r - cB.r, c.g - cB.g, c.b - cB.b);
    const minD = Math.min(dA, dB);
    if (minD > bestMinDist) {
      bestMinDist = minD;
      best = hex;
    }
  }
  return best;
}

function drawKitTorsoCanvas(canvas: HTMLCanvasElement, kit: ClubKitDesign): void {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = normalizeHexColor(kit.primary, '#2563EB');
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = normalizeHexColor(kit.secondary, '#FFFFFF');
  if (kit.pattern === 'vertical_stripes') {
    for (let x = 8; x < 128; x += 26) {
      ctx.fillRect(x, 0, 12, 128);
    }
  } else if (kit.pattern === 'diagonal_sash') {
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.lineTo(128, 96);
    ctx.lineTo(128, 126);
    ctx.lineTo(0, 48);
    ctx.closePath();
    ctx.fill();
  } else if (kit.pattern === 'hoops') {
    ctx.fillRect(0, 34, 128, 22);
    ctx.fillRect(0, 74, 128, 16);
  } else if (kit.pattern === 'nordic_chevrons') {
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(64, 68);
    ctx.lineTo(128, 26);
    ctx.lineTo(128, 48);
    ctx.lineTo(64, 90);
    ctx.lineTo(0, 48);
    ctx.closePath();
    ctx.fill();
  } else if (kit.pattern === 'split_halves') {
    ctx.fillRect(64, 0, 64, 128);
  } else if (kit.pattern === 'side_panels') {
    ctx.fillRect(0, 0, 22, 128);
    ctx.fillRect(106, 0, 22, 128);
    ctx.fillStyle = normalizeHexColor(kit.accent, '#FACC15');
    ctx.fillRect(22, 0, 5, 128);
    ctx.fillRect(101, 0, 5, 128);
  }

  ctx.fillStyle = normalizeHexColor(kit.accent, '#FACC15');
  ctx.fillRect(0, 0, 128, 12);
  ctx.fillRect(0, 118, 128, 10);
}

function createKitTorsoTexture(kit: ClubKitDesign): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  drawKitTorsoCanvas(canvas, kit);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { tex, canvas };
}

function createOvalRingGeometry(
  outerRx: number,
  outerRz: number,
  innerRx: number,
  innerRz: number,
  height: number,
  curveSegments = 52
): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  outer.absellipse(0, 0, outerRx, outerRz, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, innerRx, innerRz, 0, Math.PI * 2, true, 0);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: height,
    bevelEnabled: false,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createOctagonRingGeometry(
  outerRx: number,
  outerRz: number,
  innerRx: number,
  innerRz: number,
  height: number,
  chamfer = 0.28
): THREE.ExtrudeGeometry {
  const makeOctPoints = (rx: number, rz: number): THREE.Vector2[] => {
    const cx = rx * (1 - chamfer);
    const cz = rz * (1 - chamfer);
    return [
      new THREE.Vector2(-cx, -rz),
      new THREE.Vector2(cx, -rz),
      new THREE.Vector2(rx, -cz),
      new THREE.Vector2(rx, cz),
      new THREE.Vector2(cx, rz),
      new THREE.Vector2(-cx, rz),
      new THREE.Vector2(-rx, cz),
      new THREE.Vector2(-rx, -cz),
    ];
  };

  const outer = new THREE.Shape(makeOctPoints(outerRx, outerRz));
  const hole = new THREE.Path(makeOctPoints(innerRx, innerRz).reverse());
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: height,
    bevelEnabled: false,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  shadow: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  neonBibMesh?: THREE.Mesh;
}

function buildCompositePlayer(
  torsoMat: THREE.MeshToonMaterial,
  shortsMat: THREE.MeshToonMaterial,
  sockMat: THREE.MeshToonMaterial,
  skinHex: string,
  shoeHex: string,
  toonGradient: THREE.DataTexture,
  isGoalkeeper = false
): PlayerRig {
  const root = new THREE.Group();

  // Crisp grounded contact shadow disc (scales dynamically with jump height!)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 12),
    new THREE.MeshBasicMaterial({
      color: 0x070a12,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshToonMaterial({ color: skinHex, gradientMap: toonGradient });
  const shoeMat = new THREE.MeshToonMaterial({ color: shoeHex, gradientMap: toonGradient });
  const gkPantsMat = isGoalkeeper
    ? new THREE.MeshToonMaterial({ color: '#111827', gradientMap: toonGradient })
    : skinMat;

  // Articulated hip-pivoted legs so running strides & airborne tuck poses look alive!
  const upperLegGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.34, 8);
  const sockGeo = new THREE.CylinderGeometry(0.105, 0.095, 0.32, 8);
  const shoeGeo = new THREE.BoxGeometry(0.18, 0.12, 0.3);

  const makeLeg = (xOff: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.72, 0);
    const uLeg = new THREE.Mesh(upperLegGeo, gkPantsMat);
    uLeg.position.set(0, -0.22, 0);
    legPivot.add(uLeg);

    const sock = new THREE.Mesh(sockGeo, isGoalkeeper ? gkPantsMat : sockMat);
    sock.position.set(0, -0.48, 0);
    legPivot.add(sock);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.65, 0.04);
    legPivot.add(shoe);

    body.add(legPivot);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);

  const shorts = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.31, 0.38, 10),
    isGoalkeeper ? gkPantsMat : shortsMat
  );
  shorts.position.y = 0.8;
  body.add(shorts);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.7, 12), torsoMat);
  torso.position.y = 1.3;
  body.add(torso);

  // High-visibility fluorescent 7v6 Leibchen bib (toggled on when goalkeeper is pulled for 7th attacker!)
  let neonBibMesh: THREE.Mesh | undefined;
  if (isGoalkeeper) {
    neonBibMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.365, 0.295, 0.56, 12),
      new THREE.MeshBasicMaterial({ color: '#A3E635' })
    );
    neonBibMesh.position.y = 1.32;
    neonBibMesh.visible = false;
    body.add(neonBibMesh);
  }

  const armGeo = new THREE.CylinderGeometry(0.092, 0.078, 0.56, 8);
  armGeo.translate(0, -0.25, 0);
  const leftArm = new THREE.Mesh(armGeo, torsoMat);
  leftArm.position.set(-0.38, 1.56, 0);
  body.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, torsoMat);
  rightArm.position.set(0.38, 1.56, 0);
  body.add(rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 10), skinMat);
  head.position.y = 1.85;
  body.add(head);

  return { root, body, leftLeg, rightLeg, leftArm, rightArm, shadow, torsoMesh: torso, neonBibMesh };
}

function drawStripedFlagCanvas(c: HTMLCanvasElement, primaryHex: string, secondaryHex: string): void {
  const ctx = c.getContext('2d')!;
  const pri = normalizeHexColor(primaryHex, '#C8102E');
  const sec = normalizeHexColor(secondaryHex, '#F8FAFC');
  ctx.fillStyle = pri;
  ctx.fillRect(0, 0, 128, 84);
  ctx.fillStyle = sec;
  ctx.fillRect(0, 26, 128, 32);
  const waveGrad = ctx.createLinearGradient(0, 0, 128, 0);
  waveGrad.addColorStop(0, 'rgba(0,0,0,0.16)');
  waveGrad.addColorStop(0.28, 'rgba(255,255,255,0.14)');
  waveGrad.addColorStop(0.58, 'rgba(0,0,0,0.12)');
  waveGrad.addColorStop(0.84, 'rgba(255,255,255,0.12)');
  waveGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = waveGrad;
  ctx.fillRect(0, 0, 128, 84);
  ctx.strokeStyle = 'rgba(10,14,24,0.82)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 80);
}

function createStripedFlagTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 84;
  drawStripedFlagCanvas(c, primaryHex, secondaryHex);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawStripedScarfCanvas(c: HTMLCanvasElement, primaryHex: string, secondaryHex: string): void {
  const ctx = c.getContext('2d')!;
  const pri = normalizeHexColor(primaryHex, '#C8102E');
  const sec = normalizeHexColor(secondaryHex, '#F8FAFC');
  ctx.fillStyle = pri;
  ctx.fillRect(0, 0, 160, 40);
  const stripeW = 16;
  for (let x = 12; x < 148; x += stripeW * 2) {
    ctx.fillStyle = sec;
    ctx.fillRect(x, 0, stripeW, 40);
  }
  ctx.fillStyle = sec;
  ctx.fillRect(10, 3, 140, 3);
  ctx.fillRect(10, 34, 140, 3);
  ctx.fillStyle = '#F8FAFC';
  for (let y = 2; y < 38; y += 6) {
    ctx.fillRect(0, y, 10, 3);
    ctx.fillRect(150, y, 10, 3);
  }
  ctx.strokeStyle = 'rgba(10,14,24,0.78)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 157, 37);
}

function createStripedScarfTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 40;
  drawStripedScarfCanvas(c, primaryHex, secondaryHex);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function disposeObjectTree(
  obj: THREE.Object3D,
  protectedTextures?: Set<THREE.Texture>,
  protectedMaterials?: Set<THREE.Material>
) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    const disposeSingle = (m: THREE.Material) => {
      if (protectedMaterials?.has(m)) return;
      const anyM = m as unknown as {
        map?: THREE.Texture | null;
        emissiveMap?: THREE.Texture | null;
        gradientMap?: THREE.Texture | null;
      };
      if (anyM.map && !protectedTextures?.has(anyM.map)) {
        anyM.map.dispose();
      }
      if (anyM.emissiveMap && anyM.emissiveMap !== anyM.map && !protectedTextures?.has(anyM.emissiveMap)) {
        anyM.emissiveMap.dispose();
      }
      m.dispose();
    };
    if (Array.isArray(mat)) {
      mat.forEach(disposeSingle);
    } else if (mat) {
      disposeSingle(mat);
    }
  });
}

function getCameraSphericalTarget(mode: ArenaCameraMode, azimuthOffset: number, capacity = 8000) {
  const scale = getArenaCameraScaleFactor(capacity);
  const wideRadiusMult = Math.max(0.84, Math.min(1.52, scale));
  const closeRadiusMult = 0.94 + Math.max(0, scale - 0.85) * 0.28;
  switch (mode) {
    case 'broadcast':
      return { radius: 64 * wideRadiusMult, polar: 0.88, azimuth: 0.0 + azimuthOffset };
    case 'court':
      return { radius: 29 * closeRadiusMult, polar: 1.2, azimuth: 0.44 + azimuthOffset };
    case 'sky':
      return { radius: 62 * wideRadiusMult, polar: 0.6, azimuth: 0.72 + azimuthOffset };
    case 'topdown':
      return { radius: 74 * wideRadiusMult, polar: 0.14, azimuth: 0.0 + azimuthOffset };
    case 'endzone':
      return { radius: 31 * closeRadiusMult, polar: 1.12, azimuth: Math.PI * 0.5 + azimuthOffset };
    case 'isometric':
    default:
      return { radius: 68 * wideRadiusMult, polar: 0.82, azimuth: 0.68 + azimuthOffset };
  }
}

function applyLightingPreset(
  preset: ArenaLightingPresetId,
  interiorId: string,
  hostPrimaryHex: string,
  lights: {
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    spot: THREE.PointLight;
  }
) {
  let effective = preset;
  if (effective === 'auto') {
    if (interiorId === 'cyber_obsidian_arena') effective = 'cyber_ice';
    else if (interiorId === 'mediterranean_palau' || interiorId === 'nordic_timber_hall')
      effective = 'warm_amber';
    else if (interiorId === 'hexenkessel_cauldron') effective = 'club_spotlight';
    else effective = 'broadcast_white';
  }

  switch (effective) {
    case 'club_spotlight':
      lights.hemi.color.set('#B4CCF0');
      lights.hemi.groundColor.set('#1B2234');
      lights.hemi.intensity = 0.85;
      lights.key.color.set('#FFF6E8');
      lights.key.intensity = 1.9;
      lights.rim.color.set('#60A5FA');
      lights.rim.intensity = 0.75;
      lights.spot.color.set('#FFFDF5');
      lights.spot.intensity = 1.4;
      break;
    case 'warm_amber':
      lights.hemi.color.set('#FFE9C9');
      lights.hemi.groundColor.set('#2E251B');
      lights.hemi.intensity = 1.05;
      lights.key.color.set('#FFE5BC');
      lights.key.intensity = 1.85;
      lights.rim.color.set('#F59E0B');
      lights.rim.intensity = 0.65;
      lights.spot.color.set('#FFF2DC');
      lights.spot.intensity = 1.15;
      break;
    case 'cyber_ice':
      lights.hemi.color.set('#A5D0FE');
      lights.hemi.groundColor.set('#11182B');
      lights.hemi.intensity = 0.82;
      lights.key.color.set('#E6F5FF');
      lights.key.intensity = 1.65;
      lights.rim.color.set(normalizeHexColor(hostPrimaryHex, '#38BDF8'));
      lights.rim.intensity = 1.15;
      lights.spot.color.set('#E0F2FE');
      lights.spot.intensity = 1.35;
      break;
    case 'broadcast_white':
    default:
      lights.hemi.color.set('#EDF4FF');
      lights.hemi.groundColor.set('#283142');
      lights.hemi.intensity = 1.12;
      lights.key.color.set('#FFF9F0');
      lights.key.intensity = 1.75;
      lights.rim.color.set('#93C5FD');
      lights.rim.intensity = 0.7;
      lights.spot.color.set('#FFFBF2');
      lights.spot.intensity = 1.1;
      break;
  }
}

interface SeatTransformRecord {
  seat: RankableArenaSeat;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export const Arena3DViewport: React.FC<Arena3DViewportProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const rebuildStadiumRef = useRef<(() => void) | null>(null);
  const rebuildPlayersRef = useRef<(() => void) | null>(null);
  const updateJumbotronScoreRef = useRef<(() => void) | null>(null);
  const applyLiveArenaSkinRef = useRef<(() => void) | null>(null);
  const applyLiveCrowdFillRef = useRef<(() => void) | null>(null);
  const repaintCourtLogoRef = useRef<(() => void) | null>(null);
  const syncPausedStateRef = useRef<((paused: boolean) => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const setCameraTargetRef = useRef<
    ((mode: ArenaCameraMode, azimuthOffset: number, immediate?: boolean, forceFrustum?: boolean) => void) | null
  >(null);
  const setOrbitControlRef = useRef<
    ((orbitEnabled: boolean, autoOrbit: boolean, isSimulatingLive?: boolean) => void) | null
  >(null);
  const hasUserCustomOrbitRef = useRef(false);
  const prevCameraSyncRef = useRef({
    cameraMode: props.cameraMode,
    azimuthOffset: props.cameraAzimuthOffsetRad,
    isSimulatingLive: props.isSimulatingLive,
  });
  const logoImageRef = useRef<HTMLImageElement | null>(null);
  const logoCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const didMountStadiumRef = useRef(false);
  const didMountPlayersRef = useRef(false);
  const didMountSkinRef = useRef(false);
  const pendingStadiumRebuildAfterSimRef = useRef(false);
  const pendingPlayersRebuildAfterSimRef = useRef(false);

  useEffect(() => {
    const url = props.clubLogoUrl;
    if (!url || typeof Image === 'undefined') {
      const hadLogo = logoImageRef.current !== null;
      logoImageRef.current = null;
      const p = propsRef.current;
      const isNeutral = (p.venueMode ?? (p.isHomeGame ? 'home' : 'away')) === 'neutral';
      if (hadLogo && !isNeutral) {
        if (p.isSimulatingLive) {
          repaintCourtLogoRef.current?.();
        } else {
          rebuildStadiumRef.current?.();
        }
      }
      return;
    }
    const cached = logoCacheRef.current.get(url);
    if (cached) {
      logoImageRef.current = cached;
      const p = propsRef.current;
      const isNeutral = (p.venueMode ?? (p.isHomeGame ? 'home' : 'away')) === 'neutral';
      if (!isNeutral) {
        if (p.isSimulatingLive) {
          repaintCourtLogoRef.current?.();
        } else {
          rebuildStadiumRef.current?.();
        }
      }
      return;
    }
    const hadLogo = logoImageRef.current !== null;
    logoImageRef.current = null;
    if (propsRef.current.isSimulatingLive) {
      repaintCourtLogoRef.current?.();
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      logoCacheRef.current.set(url, img);
      if (!cancelled) {
        logoImageRef.current = img;
        const p = propsRef.current;
        const isNeutral = (p.venueMode ?? (p.isHomeGame ? 'home' : 'away')) === 'neutral';
        if (!isNeutral) {
          if (p.isSimulatingLive) {
            repaintCourtLogoRef.current?.();
          } else {
            rebuildStadiumRef.current?.();
          }
        }
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        logoImageRef.current = null;
        const p = propsRef.current;
        const isNeutral = (p.venueMode ?? (p.isHomeGame ? 'home' : 'away')) === 'neutral';
        if (hadLogo && !isNeutral) {
          if (p.isSimulatingLive) {
            repaintCourtLogoRef.current?.();
          } else {
            rebuildStadiumRef.current?.();
          }
        }
      }
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [props.clubLogoUrl]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let perfProfile = readBrowserDioramaViewportProfile(isSoftwareGl);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: perfProfile.antialias,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    let viewportW = Math.max(240, container.clientWidth || 720);
    let viewportH = Math.max(200, container.clientHeight || 430);
    renderer.setPixelRatio(perfProfile.pixelRatio);
    renderer.setSize(viewportW, viewportH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Flat-vector / cel-shaded diorama stays crisper with NoToneMapping so toon color steps stay vibrant
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false;

    const initialMode = propsRef.current.cameraMode;
    const initialIsOrtho = isOrthoCameraMode(initialMode);

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.dataset.camera = initialMode;
    renderer.domElement.dataset.projection = initialIsOrtho ? 'orthographic' : 'perspective';
    renderer.domElement.dataset.style = 'cel-diorama';
    const initialCanOrbit = resolveOrbitInteractiveState(
      propsRef.current.orbitEnabled,
      propsRef.current.isSimulatingLive
    );
    renderer.domElement.dataset.orbit = initialCanOrbit ? 'active' : 'locked';
    renderer.domElement.dataset.testid = 'arena-3d-canvas';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B101C');

    // Shared cel-shading ramp & persistent jumbotron textures (protected from per-rebuild disposal)
    const toonGradient = createToonGradientTexture();
    const jumbotronCanvas = document.createElement('canvas');
    jumbotronCanvas.width = 512;
    jumbotronCanvas.height = 256;
    const jumbotronTexture = new THREE.CanvasTexture(jumbotronCanvas);
    jumbotronTexture.colorSpace = THREE.SRGBColorSpace;
    const protectedTextures = new Set<THREE.Texture>([toonGradient, jumbotronTexture]);

    const makeToonMat = (
      color: string | number,
      opts?: {
        emissive?: string | number;
        emissiveIntensity?: number;
        transparent?: boolean;
        opacity?: number;
        side?: THREE.Side;
        map?: THREE.Texture;
      }
    ): THREE.MeshToonMaterial =>
      new THREE.MeshToonMaterial({
        color,
        gradientMap: toonGradient,
        ...(opts?.emissive !== undefined ? { emissive: new THREE.Color(opts.emissive) } : {}),
        ...(opts?.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
        ...(opts?.transparent !== undefined ? { transparent: opts.transparent } : {}),
        ...(opts?.opacity !== undefined ? { opacity: opts.opacity } : {}),
        ...(opts?.side !== undefined ? { side: opts.side } : {}),
        ...(opts?.map ? { map: opts.map } : {}),
      });

    const sharedInkMatCache = new Map<string, THREE.LineBasicMaterial>();
    const protectedMaterials = new Set<THREE.Material>();
    const addInkEdges = (
      mesh: THREE.Mesh,
      thresholdAngle = 24,
      color = '#090D16',
      opacity = 0.78
    ) => {
      const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
      const matKey = `${color}|${opacity}`;
      let lineMat = sharedInkMatCache.get(matKey);
      if (!lineMat) {
        lineMat = new THREE.LineBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
        });
        sharedInkMatCache.set(matKey, lineMat);
        protectedMaterials.add(lineMat);
      }
      const outline = new THREE.LineSegments(edges, lineMat);
      outline.renderOrder = 1;
      mesh.add(outline);
    };

    // Hybrid Orthographic + Perspective Camera Pair
    const aspect = viewportW / viewportH;
    const perspCamera = new THREE.PerspectiveCamera(38, aspect, 0.5, 420);
    const orthoCamera = new THREE.OrthographicCamera(-30, 30, 20, -20, -260, 420);
    let currentOrthoFrustumH = getOrthoFrustumHeight(initialMode, propsRef.current.arenaModel.capacity);
    let lockedSimFrustumH: number | null = propsRef.current.isSimulatingLive ? currentOrthoFrustumH : null;
    let lastAppliedAzimuthOffset = propsRef.current.cameraAzimuthOffsetRad;
    let lockedSimAzimuthOffset = lastAppliedAzimuthOffset;

    const syncOrthoFrustum = (mode: ArenaCameraMode, forceRecalc = false) => {
      const curAspect = viewportW / Math.max(1, viewportH);
      const computedFrustumH = getOrthoFrustumHeight(mode, propsRef.current.arenaModel.capacity);
      const frustumH = resolveStableOrthoFrustumHeight({
        computedFrustumH,
        lockedFrustumH: lockedSimFrustumH,
        isSimulatingLive: propsRef.current.isSimulatingLive,
        cameraModeChanged: forceRecalc,
      });
      currentOrthoFrustumH = frustumH;
      if (propsRef.current.isSimulatingLive && (forceRecalc || lockedSimFrustumH === null)) {
        lockedSimFrustumH = frustumH;
      }
      const responsiveFrustumH = computeResponsiveOrthoFrustumHeight(frustumH, curAspect, 1.38);
      const frustumW = responsiveFrustumH * curAspect;
      orthoCamera.left = -frustumW / 2;
      orthoCamera.right = frustumW / 2;
      orthoCamera.top = responsiveFrustumH / 2;
      orthoCamera.bottom = -responsiveFrustumH / 2;
      orthoCamera.updateProjectionMatrix();
      renderer.domElement.dataset.frustumH = frustumH.toFixed(1);
    };
    syncOrthoFrustum(initialMode, true);

    let activeCamera: THREE.OrthographicCamera | THREE.PerspectiveCamera = initialIsOrtho
      ? orthoCamera
      : perspCamera;

    const initialSph = getCameraSphericalTarget(
      initialMode,
      propsRef.current.cameraAzimuthOffsetRad,
      propsRef.current.arenaModel.capacity
    );
    const initSphObj = new THREE.Spherical(initialSph.radius, initialSph.polar, initialSph.azimuth);
    orthoCamera.position.setFromSpherical(initSphObj);
    orthoCamera.lookAt(0, 1.2, 0);
    perspCamera.position.setFromSpherical(initSphObj);
    perspCamera.lookAt(0, 1.2, 0);

    const controls = new OrbitControls(activeCamera, renderer.domElement);
    controls.target.set(0, 1.2, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 22;
    controls.maxDistance = 96;
    controls.minZoom = 0.65;
    controls.maxZoom = 2.2;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.enabled = initialCanOrbit;
    controls.enableRotate = initialCanOrbit;
    controls.enableZoom = initialCanOrbit;
    controls.enableDamping = !isSoftwareGl && initialCanOrbit;
    renderer.domElement.style.touchAction = initialCanOrbit ? 'none' : 'pan-y';
    renderer.domElement.dataset.orbit = initialCanOrbit ? 'active' : 'locked';
    renderer.domElement.dataset.simCameraLocked = propsRef.current.isSimulatingLive ? 'true' : 'false';
    renderer.domElement.dataset.camPos = `${activeCamera.position.x.toFixed(2)},${activeCamera.position.y.toFixed(2)},${activeCamera.position.z.toFixed(2)}`;
    controls.autoRotate = !isSoftwareGl && initialCanOrbit && propsRef.current.autoOrbit;
    controls.autoRotateSpeed = 0.85;
    controls.update();

    const hemiLight = new THREE.HemisphereLight('#EDF4FF', '#283142', 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF9F0', 1.75);
    keyLight.position.set(26, 48, 22);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#93C5FD', 0.72);
    rimLight.position.set(-28, 26, -24);
    scene.add(rimLight);

    const courtSpot = new THREE.PointLight('#FFFBF2', 1.1, 78, 1.15);
    courtSpot.position.set(0, 24, 0);
    scene.add(courtSpot);

    let stadiumGroup = new THREE.Group();
    scene.add(stadiumGroup);

    const playersGroup = new THREE.Group();
    scene.add(playersGroup);

    let hostRigs: PlayerRig[] = [];
    let visitorRigs: PlayerRig[] = [];
    let refereeRigs: PlayerRig[] = [];
    let sprintingKeeperRig: PlayerRig | null = null;
    interface MopperRig {
      root: THREE.Group;
      body: THREE.Group;
      mopPivot: THREE.Group;
    }
    let mopperRigs: MopperRig[] = [];
    let hostOutfieldMatRef: THREE.MeshToonMaterial | null = null;
    let hostGkMatRef: THREE.MeshToonMaterial | null = null;
    let timeoutCardMeshRef: THREE.Mesh | null = null;
    let timeoutBuzzerMatRef: THREE.MeshBasicMaterial | null = null;
    let twoMinHomeLedMatRef: THREE.MeshBasicMaterial | null = null;
    let twoMinAwayLedMatRef: THREE.MeshBasicMaterial | null = null;
    let tunnelPyroMatRef: THREE.MeshBasicMaterial | null = null;
    let ballMesh: THREE.Mesh | null = null;
    let ballTrailMeshes: THREE.Mesh[] = [];
    const ballHistory: [number, number, number][] = Array.from({ length: 6 }, () => [0, 1.2, 0]);
    interface FanAnimState {
      baseY: number;
      headBaseY: number;
      phase: number;
      waveDelay: number;
      freq: number;
      ampScale: number;
      isAway: boolean;
      burstSeed: number;
    }
    let fanTorsoInst: THREE.InstancedMesh | null = null;
    let fanHeadInst: THREE.InstancedMesh | null = null;
    let ultrasTorsoInst: THREE.InstancedMesh | null = null;
    let ultrasHeadInst: THREE.InstancedMesh | null = null;
    let seatInstRef: THREE.InstancedMesh | null = null;
    let seatIsVipRef = new Uint8Array(0);
    // Compact role tags for instant live arena skinning:
    // 0=casual/vip/white/untouched, 1=hostPri, 2=hostDeep, 3=hostLight, 4=hostSec, 5=visPri, 6=visDeep, 7=visSec
    let fanTorsoRoles = new Uint8Array(0);
    let ultrasTorsoRoles = new Uint8Array(0);
    let apronCanvasRef: HTMLCanvasElement | null = null;
    let apronTextureRef: THREE.CanvasTexture | null = null;
    let apronSideMatRef: THREE.MeshToonMaterial | null = null;
    let jumbotronAccentMatRef: THREE.MeshBasicMaterial | null = null;
    let lastAppliedSkinSig = '';
    let lastSharedKitSig = '';
    let needsImmediateSkinRender = false;
    let courtCanvasRef: HTMLCanvasElement | null = null;
    let courtTextureRef: THREE.CanvasTexture | null = null;
    let miniBannerCanvasRef: HTMLCanvasElement | null = null;
    let miniBannerTexRef: THREE.CanvasTexture | null = null;
    let hostFlagCanvasRef: HTMLCanvasElement | null = null;
    let hostFlagTexRef: THREE.CanvasTexture | null = null;
    let awayFlagCanvasRef: HTMLCanvasElement | null = null;
    let awayFlagTexRef: THREE.CanvasTexture | null = null;
    let hostScarfCanvasRef: HTMLCanvasElement | null = null;
    let hostScarfTexRef: THREE.CanvasTexture | null = null;
    let awayScarfCanvasRef: HTMLCanvasElement | null = null;
    let awayScarfTexRef: THREE.CanvasTexture | null = null;
    let hostTorsoCanvasRef: HTMLCanvasElement | null = null;
    let hostTorsoTexRef: THREE.CanvasTexture | null = null;
    let hostShortsMatRef: THREE.MeshToonMaterial | null = null;
    let hostSockMatRef: THREE.MeshToonMaterial | null = null;
    let visTorsoCanvasRef: HTMLCanvasElement | null = null;
    let visTorsoTexRef: THREE.CanvasTexture | null = null;
    let visShortsMatRef: THREE.MeshToonMaterial | null = null;
    let visSockMatRef: THREE.MeshToonMaterial | null = null;
    let visGkMatRef: THREE.MeshToonMaterial | null = null;
    let regularFanAnim: FanAnimState[] = [];
    let ultrasFanAnim: FanAnimState[] = [];
    let regYOffsets = new Float32Array(0);
    let ultraYOffsets = new Float32Array(0);
    let flagInst: THREE.InstancedMesh | null = null;
    let flagPoleInst: THREE.InstancedMesh | null = null;
    let flagAnchors: { x: number; y: number; z: number; rotY: number; tilt: number; phase: number; isUltra: boolean; fanIdx: number; isAway: boolean }[] = [];
    let awayFlagInst: THREE.InstancedMesh | null = null;
    let awayFlagPoleInst: THREE.InstancedMesh | null = null;
    let awayFlagAnchors: { x: number; y: number; z: number; rotY: number; tilt: number; phase: number; isUltra: boolean; fanIdx: number; isAway: boolean }[] = [];
    let scarfInst: THREE.InstancedMesh | null = null;
    let scarfAnchors: { x: number; y: number; z: number; rotY: number; phase: number; isUltra: boolean; fanIdx: number; isAway: boolean }[] = [];
    let awayScarfInst: THREE.InstancedMesh | null = null;
    let awayScarfAnchors: { x: number; y: number; z: number; rotY: number; phase: number; isUltra: boolean; fanIdx: number; isAway: boolean }[] = [];
    let hostUltraEnergyMult = 1.0;
    let clapperInst: THREE.InstancedMesh | null = null;
    let clapperAnchors: { x: number; y: number; z: number; rotY: number; phase: number; fanIdx: number; isAway: boolean }[] = [];
    let flashInstancedMesh: THREE.InstancedMesh | null = null;
    let flashAnchors: { x: number; y: number; z: number; phase: number; period: number }[] = [];
    let ribbonGlowMatRef: THREE.MeshBasicMaterial | null = null;
    interface ShowSpotlightRig {
      group: THREE.Group;
      mat: THREE.MeshBasicMaterial;
      baseX: number;
      baseZ: number;
      phaseOffset: number;
    }
    let showSpotlightRigs: ShowSpotlightRig[] = [];
    interface ConfettiParticle {
      baseX: number;
      baseZ: number;
      speedY: number;
      driftX: number;
      driftZ: number;
      phase: number;
      spinSpeed: number;
    }
    let confettiInst: THREE.InstancedMesh | null = null;
    let confettiParticles: ConfettiParticle[] = [];
    const confettiDummy = new THREE.Object3D();
    const ribbonBaseColor = new THREE.Color('#DF642A');
    const ribbonFlashColor = new THREE.Color('#FEF08A');
    const scratchColor = new THREE.Color();
    interface GoalDynamicRig {
      side: -1 | 1;
      group: THREE.Group;
      backNetGeo: THREE.PlaneGeometry;
      backNetBasePos: Float32Array;
      goalLedMat: THREE.MeshBasicMaterial;
      baseLedColor: THREE.Color;
    }
    let goalRigs: GoalDynamicRig[] = [];
    interface CoachDynamicRig {
      side: -1 | 1;
      group: THREE.Group;
      clipPivot: THREE.Group;
      baseX: number;
      baseZ: number;
    }
    let coachRigs: CoachDynamicRig[] = [];
    let lifeTorsoInst: THREE.InstancedMesh | null = null;
    let lifeHeadInst: THREE.InstancedMesh | null = null;
    let lifeCupInst: THREE.InstancedMesh | null = null;
    let lifeAgents: ArenaLifeAgent[] = [];
    let lifeCupIndices: number[] = [];
    const lifeDummy = new THREE.Object3D();
    const flashDummy = new THREE.Object3D();
    const flagPoleDummy = new THREE.Object3D();
    const flagClothLocalDummy = new THREE.Object3D();
    const flagClothWorldMat = new THREE.Matrix4();
    const scarfDummy = new THREE.Object3D();
    const clapperDummy = new THREE.Object3D();
    flagPoleDummy.rotation.order = 'YXZ';
    flagClothLocalDummy.rotation.order = 'YXZ';
    scarfDummy.rotation.order = 'YXZ';

    let transitionActive = false;
    let userDragging = false;
    const desiredSph = new THREE.Spherical(initialSph.radius, initialSph.polar, initialSph.azimuth);
    const currentSph = new THREE.Spherical();
    const offsetVec = new THREE.Vector3();

    controls.addEventListener('start', () => {
      userDragging = true;
      transitionActive = false;
      hasUserCustomOrbitRef.current = true;
    });
    controls.addEventListener('end', () => {
      userDragging = false;
      renderer.domElement.dataset.camPos = `${activeCamera.position.x.toFixed(2)},${activeCamera.position.y.toFixed(2)},${activeCamera.position.z.toFixed(2)}`;
    });

    const stepOr = (v: number) => Math.max(0.2, v);

    const MAX_CACHED_ARENAS = isSoftwareGl ? 10 : 20;
    interface CachedStadiumEntry {
      key: string;
      group: THREE.Group;
      fanTorsoInst: THREE.InstancedMesh | null;
      fanHeadInst: THREE.InstancedMesh | null;
      ultrasTorsoInst: THREE.InstancedMesh | null;
      ultrasHeadInst: THREE.InstancedMesh | null;
      seatInstRef: THREE.InstancedMesh | null;
      seatIsVipRef: Uint8Array;
      fanTorsoRoles: Uint8Array;
      ultrasTorsoRoles: Uint8Array;
      apronCanvasRef: HTMLCanvasElement | null;
      apronTextureRef: THREE.CanvasTexture | null;
      apronSideMatRef: THREE.MeshToonMaterial | null;
      jumbotronAccentMatRef: THREE.MeshBasicMaterial | null;
      courtCanvasRef: HTMLCanvasElement | null;
      courtTextureRef: THREE.CanvasTexture | null;
      miniBannerCanvasRef: HTMLCanvasElement | null;
      miniBannerTexRef: THREE.CanvasTexture | null;
      hostFlagCanvasRef: HTMLCanvasElement | null;
      hostFlagTexRef: THREE.CanvasTexture | null;
      awayFlagCanvasRef: HTMLCanvasElement | null;
      awayFlagTexRef: THREE.CanvasTexture | null;
      hostScarfCanvasRef: HTMLCanvasElement | null;
      hostScarfTexRef: THREE.CanvasTexture | null;
      awayScarfCanvasRef: HTMLCanvasElement | null;
      awayScarfTexRef: THREE.CanvasTexture | null;
      regularFanAnim: FanAnimState[];
      ultrasFanAnim: FanAnimState[];
      regYOffsets: Float32Array;
      ultraYOffsets: Float32Array;
      flagInst: THREE.InstancedMesh | null;
      flagPoleInst: THREE.InstancedMesh | null;
      flagAnchors: typeof flagAnchors;
      awayFlagInst: THREE.InstancedMesh | null;
      awayFlagPoleInst: THREE.InstancedMesh | null;
      awayFlagAnchors: typeof awayFlagAnchors;
      scarfInst: THREE.InstancedMesh | null;
      scarfAnchors: typeof scarfAnchors;
      awayScarfInst: THREE.InstancedMesh | null;
      awayScarfAnchors: typeof awayScarfAnchors;
      hostUltraEnergyMult: number;
      clapperInst: THREE.InstancedMesh | null;
      clapperAnchors: typeof clapperAnchors;
      flashInstancedMesh: THREE.InstancedMesh | null;
      flashAnchors: typeof flashAnchors;
      ribbonGlowMatRef: THREE.MeshBasicMaterial | null;
      ribbonBaseHex: string;
      showSpotlightRigs: ShowSpotlightRig[];
      confettiInst: THREE.InstancedMesh | null;
      confettiParticles: ConfettiParticle[];
      goalRigs: GoalDynamicRig[];
      coachRigs: CoachDynamicRig[];
      timeoutCardMeshRef: THREE.Mesh | null;
      timeoutBuzzerMatRef: THREE.MeshBasicMaterial | null;
      twoMinHomeLedMatRef: THREE.MeshBasicMaterial | null;
      twoMinAwayLedMatRef: THREE.MeshBasicMaterial | null;
      tunnelPyroMatRef: THREE.MeshBasicMaterial | null;
      lifeTorsoInst: THREE.InstancedMesh | null;
      lifeHeadInst: THREE.InstancedMesh | null;
      lifeCupInst: THREE.InstancedMesh | null;
      lifeAgents: ArenaLifeAgent[];
      lifeCupIndices: number[];
      stageBgHex: string;
      lightingPreset: ArenaLightingPresetId;
      interiorId: string;
      hostPrimaryHex: string;
      lastAppliedSkinSig: string;
      builtOccupancyRatio: number;
      datasetRafterCount: string;
      datasetRetiredLegendsCount: string;
      datasetVenueName: string;
    }
    const stadiumCache = new Map<string, CachedStadiumEntry>();
    let activeStadiumCacheKey = '';
    let builtOccupancyRatio = 1;
    let visibleRegularCount = 0;
    let visibleUltrasCount = 0;

    const getCurrentStadiumCacheKey = () => {
      const p = propsRef.current;
      const model = p.arenaModel;
      const effectiveVenueMode: 'home' | 'away' | 'neutral' =
        p.venueMode ?? (p.isHomeGame ? 'home' : 'away');
      const liveShowCrowd = p.showCrowd !== undefined ? p.showCrowd : !p.isEmptyInfrastructure;
      const hasZeroCrowd = !liveShowCrowd || model.occupancyRatio <= 0.001;
      return buildArenaGeometryCacheKey({
        designId: model.design.id,
        interiorId: model.interior.id,
        filledCorners: Boolean(model.features.filledCorners),
        vipSuites: Boolean(model.features.vipSuites),
        pressSeats: Boolean(model.features.pressSeats),
        centerJumbotron: Boolean(model.features.centerJumbotron),
        standingTerrace: Boolean(model.features.standingTerrace),
        showBroadcastCrew: Boolean(model.showBroadcastCrew),
        showRafterBanners: Boolean(model.showRafterBanners),
        showCrowdFlags: Boolean(model.showCrowdFlags),
        showTierRibbons: Boolean(model.showTierRibbons),
        effectiveRoofStyle: model.effectiveRoofStyle,
        effectiveLightingPreset: model.effectiveLightingPreset,
        effectiveBoardStyle: model.effectiveBoardStyle,
        capacity: model.capacity,
        tierId: model.tier.id,
        lowerRows: model.tier.lowerRows,
        upperRows: model.tier.upperRows,
        fanStrategy: model.fanStrategy,
        isEmptyInfrastructure: Boolean(p.isEmptyInfrastructure),
        showCrowd: liveShowCrowd,
        isFinal4Weekend: Boolean(p.isFinal4Weekend),
        final4ColorsSig: Array.isArray(p.final4ClubColors) ? p.final4ClubColors.join('|') : '',
        effectiveVenueMode,
        venueName: p.venueName || '',
        hostClubName: p.hostClubName,
        sponsorSig: p.sponsors.map((s) => s.name).join('|'),
        rafterBannerSig: Array.isArray(p.rafterBanners)
          ? p.rafterBanners.map((b) => `${b.tier}:${b.yearLabel}`).join('|')
          : 'default',
        retiredLegendSig: Array.isArray(p.retiredLegends)
          ? p.retiredLegends.map((l) => `${l.number}:${l.name}`).join('|')
          : 'default',
        hasZeroCrowd,
      });
    };

    const applyLiveCrowdFill = () => {
      const p = propsRef.current;
      const showCrowd = p.showCrowd !== undefined ? p.showCrowd : !p.isEmptyInfrastructure;
      const targetRatio = showCrowd ? p.arenaModel.occupancyRatio : 0;
      const counts = computeVisibleCrowdCounts({
        maxRegular: regularFanAnim.length,
        maxUltras: ultrasFanAnim.length,
        builtOccupancyRatio,
        targetOccupancyRatio: targetRatio,
        showCrowd,
      });
      visibleRegularCount = counts.regularCount;
      visibleUltrasCount = counts.ultrasCount;
      if (fanTorsoInst) fanTorsoInst.count = visibleRegularCount;
      if (fanHeadInst) fanHeadInst.count = visibleRegularCount;
      if (ultrasTorsoInst) ultrasTorsoInst.count = visibleUltrasCount;
      if (ultrasHeadInst) ultrasHeadInst.count = visibleUltrasCount;
      renderer.domElement.dataset.visibleFans = String(visibleRegularCount + visibleUltrasCount);
    };

    const clearCurrentStadiumRefs = () => {
      fanTorsoInst = null;
      fanHeadInst = null;
      ultrasTorsoInst = null;
      ultrasHeadInst = null;
      seatInstRef = null;
      seatIsVipRef = new Uint8Array(0);
      fanTorsoRoles = new Uint8Array(0);
      ultrasTorsoRoles = new Uint8Array(0);
      apronCanvasRef = null;
      apronTextureRef = null;
      apronSideMatRef = null;
      jumbotronAccentMatRef = null;
      lastAppliedSkinSig = '';
      courtCanvasRef = null;
      courtTextureRef = null;
      miniBannerCanvasRef = null;
      miniBannerTexRef = null;
      hostFlagCanvasRef = null;
      hostFlagTexRef = null;
      awayFlagCanvasRef = null;
      awayFlagTexRef = null;
      hostScarfCanvasRef = null;
      hostScarfTexRef = null;
      awayScarfCanvasRef = null;
      awayScarfTexRef = null;
      regularFanAnim = [];
      ultrasFanAnim = [];
      regYOffsets = new Float32Array(0);
      ultraYOffsets = new Float32Array(0);
      flagInst = null;
      flagPoleInst = null;
      flagAnchors = [];
      awayFlagInst = null;
      awayFlagPoleInst = null;
      awayFlagAnchors = [];
      scarfInst = null;
      scarfAnchors = [];
      awayScarfInst = null;
      awayScarfAnchors = [];
      hostUltraEnergyMult = 1.0;
      clapperInst = null;
      clapperAnchors = [];
      flashInstancedMesh = null;
      flashAnchors = [];
      ribbonGlowMatRef = null;
      showSpotlightRigs = [];
      confettiInst = null;
      confettiParticles = [];
      goalRigs = [];
      coachRigs = [];
      timeoutCardMeshRef = null;
      timeoutBuzzerMatRef = null;
      twoMinHomeLedMatRef = null;
      twoMinAwayLedMatRef = null;
      tunnelPyroMatRef = null;
      lifeTorsoInst = null;
      lifeHeadInst = null;
      lifeCupInst = null;
      lifeAgents = [];
      lifeCupIndices = [];
      builtOccupancyRatio = 1;
      visibleRegularCount = 0;
      visibleUltrasCount = 0;
    };

    const restoreCachedStadium = (entry: CachedStadiumEntry) => {
      stadiumGroup.visible = false;
      stadiumGroup = entry.group;
      stadiumGroup.visible = true;
      fanTorsoInst = entry.fanTorsoInst;
      fanHeadInst = entry.fanHeadInst;
      ultrasTorsoInst = entry.ultrasTorsoInst;
      ultrasHeadInst = entry.ultrasHeadInst;
      seatInstRef = entry.seatInstRef;
      seatIsVipRef = entry.seatIsVipRef;
      fanTorsoRoles = entry.fanTorsoRoles;
      ultrasTorsoRoles = entry.ultrasTorsoRoles;
      apronCanvasRef = entry.apronCanvasRef;
      apronTextureRef = entry.apronTextureRef;
      apronSideMatRef = entry.apronSideMatRef;
      jumbotronAccentMatRef = entry.jumbotronAccentMatRef;
      courtCanvasRef = entry.courtCanvasRef;
      courtTextureRef = entry.courtTextureRef;
      miniBannerCanvasRef = entry.miniBannerCanvasRef;
      miniBannerTexRef = entry.miniBannerTexRef;
      hostFlagCanvasRef = entry.hostFlagCanvasRef;
      hostFlagTexRef = entry.hostFlagTexRef;
      awayFlagCanvasRef = entry.awayFlagCanvasRef;
      awayFlagTexRef = entry.awayFlagTexRef;
      hostScarfCanvasRef = entry.hostScarfCanvasRef;
      hostScarfTexRef = entry.hostScarfTexRef;
      awayScarfCanvasRef = entry.awayScarfCanvasRef;
      awayScarfTexRef = entry.awayScarfTexRef;
      regularFanAnim = entry.regularFanAnim;
      ultrasFanAnim = entry.ultrasFanAnim;
      regYOffsets = entry.regYOffsets;
      ultraYOffsets = entry.ultraYOffsets;
      flagInst = entry.flagInst;
      flagPoleInst = entry.flagPoleInst;
      flagAnchors = entry.flagAnchors;
      awayFlagInst = entry.awayFlagInst;
      awayFlagPoleInst = entry.awayFlagPoleInst;
      awayFlagAnchors = entry.awayFlagAnchors;
      scarfInst = entry.scarfInst;
      scarfAnchors = entry.scarfAnchors;
      awayScarfInst = entry.awayScarfInst;
      awayScarfAnchors = entry.awayScarfAnchors;
      hostUltraEnergyMult = entry.hostUltraEnergyMult;
      clapperInst = entry.clapperInst;
      clapperAnchors = entry.clapperAnchors;
      flashInstancedMesh = entry.flashInstancedMesh;
      flashAnchors = entry.flashAnchors;
      ribbonGlowMatRef = entry.ribbonGlowMatRef;
      ribbonBaseColor.set(entry.ribbonBaseHex);
      showSpotlightRigs = entry.showSpotlightRigs;
      confettiInst = entry.confettiInst;
      confettiParticles = entry.confettiParticles;
      goalRigs = entry.goalRigs;
      coachRigs = entry.coachRigs;
      timeoutCardMeshRef = entry.timeoutCardMeshRef;
      timeoutBuzzerMatRef = entry.timeoutBuzzerMatRef;
      twoMinHomeLedMatRef = entry.twoMinHomeLedMatRef;
      twoMinAwayLedMatRef = entry.twoMinAwayLedMatRef;
      tunnelPyroMatRef = entry.tunnelPyroMatRef;
      lifeTorsoInst = entry.lifeTorsoInst;
      lifeHeadInst = entry.lifeHeadInst;
      lifeCupInst = entry.lifeCupInst;
      lifeAgents = entry.lifeAgents;
      lifeCupIndices = entry.lifeCupIndices;
      lastAppliedSkinSig = entry.lastAppliedSkinSig;
      builtOccupancyRatio = entry.builtOccupancyRatio;
      scene.background = new THREE.Color(entry.stageBgHex);
      applyLightingPreset(entry.lightingPreset, entry.interiorId, entry.hostPrimaryHex, {
        hemi: hemiLight,
        key: keyLight,
        rim: rimLight,
        spot: courtSpot,
      });
      renderer.domElement.dataset.rafterCount = entry.datasetRafterCount;
      renderer.domElement.dataset.retiredLegendsCount = entry.datasetRetiredLegendsCount;
      renderer.domElement.dataset.venueName = entry.datasetVenueName;
      renderer.domElement.dataset.arenaCacheHit = 'true';
      renderer.domElement.dataset.arenaCacheSize = String(stadiumCache.size);
      activeStadiumCacheKey = entry.key;
      applyLiveCrowdFill();
      applyLiveArenaSkinRef.current?.();
      entry.lastAppliedSkinSig = lastAppliedSkinSig;
      needsImmediateSkinRender = true;
    };

    const snapshotActiveStadiumToCache = (cacheKey: string, stageBgHex: string) => {
      const p = propsRef.current;
      const model = p.arenaModel;
      const entry: CachedStadiumEntry = {
        key: cacheKey,
        group: stadiumGroup,
        fanTorsoInst,
        fanHeadInst,
        ultrasTorsoInst,
        ultrasHeadInst,
        seatInstRef,
        seatIsVipRef,
        fanTorsoRoles,
        ultrasTorsoRoles,
        apronCanvasRef,
        apronTextureRef,
        apronSideMatRef,
        jumbotronAccentMatRef,
        courtCanvasRef,
        courtTextureRef,
        miniBannerCanvasRef,
        miniBannerTexRef,
        hostFlagCanvasRef,
        hostFlagTexRef,
        awayFlagCanvasRef,
        awayFlagTexRef,
        hostScarfCanvasRef,
        hostScarfTexRef,
        awayScarfCanvasRef,
        awayScarfTexRef,
        regularFanAnim,
        ultrasFanAnim,
        regYOffsets,
        ultraYOffsets,
        flagInst,
        flagPoleInst,
        flagAnchors,
        awayFlagInst,
        awayFlagPoleInst,
        awayFlagAnchors,
        scarfInst,
        scarfAnchors,
        awayScarfInst,
        awayScarfAnchors,
        hostUltraEnergyMult,
        clapperInst,
        clapperAnchors,
        flashInstancedMesh,
        flashAnchors,
        ribbonGlowMatRef,
        ribbonBaseHex: `#${ribbonBaseColor.getHexString()}`,
        showSpotlightRigs,
        confettiInst,
        confettiParticles,
        goalRigs,
        coachRigs,
        timeoutCardMeshRef,
        timeoutBuzzerMatRef,
        twoMinHomeLedMatRef,
        twoMinAwayLedMatRef,
        tunnelPyroMatRef,
        lifeTorsoInst,
        lifeHeadInst,
        lifeCupInst,
        lifeAgents,
        lifeCupIndices,
        stageBgHex,
        lightingPreset: model.effectiveLightingPreset,
        interiorId: model.interior.id,
        hostPrimaryHex: normalizeHexColor(p.hostPrimaryHex, '#DF642A'),
        lastAppliedSkinSig,
        builtOccupancyRatio,
        datasetRafterCount: renderer.domElement.dataset.rafterCount || '0',
        datasetRetiredLegendsCount: renderer.domElement.dataset.retiredLegendsCount || '0',
        datasetVenueName: p.venueName || '',
      };
      stadiumCache.set(cacheKey, entry);
      activeStadiumCacheKey = cacheKey;
      // LRU eviction only when cache exceeds cap
      while (stadiumCache.size > MAX_CACHED_ARENAS) {
        const oldestKey = stadiumCache.keys().next().value;
        if (!oldestKey || oldestKey === activeStadiumCacheKey) break;
        const oldest = stadiumCache.get(oldestKey);
        stadiumCache.delete(oldestKey);
        if (oldest) {
          scene.remove(oldest.group);
          disposeObjectTree(oldest.group, protectedTextures, protectedMaterials);
        }
      }
      renderer.domElement.dataset.arenaCacheHit = 'false';
      renderer.domElement.dataset.arenaCacheSize = String(stadiumCache.size);
    };

    const buildStadiumGeometry = () => {
      const cacheKey = getCurrentStadiumCacheKey();
      const cached = stadiumCache.get(cacheKey);
      if (cached) {
        // Refresh LRU position (move to end)
        stadiumCache.delete(cacheKey);
        stadiumCache.set(cacheKey, cached);
        restoreCachedStadium(cached);
        return;
      }

      // Cache miss: hide previous cached arena group and build the authentic new arena into a fresh Group
      if (activeStadiumCacheKey && stadiumCache.has(activeStadiumCacheKey)) {
        stadiumGroup.visible = false;
      } else {
        scene.remove(stadiumGroup);
        disposeObjectTree(stadiumGroup, protectedTextures, protectedMaterials);
      }
      stadiumGroup = new THREE.Group();
      scene.add(stadiumGroup);
      clearCurrentStadiumRefs();
      needsImmediateSkinRender = true;

      const p = propsRef.current;
      const model = p.arenaModel;
      renderer.domElement.dataset.venueName = p.venueName || '';
      const {
        interior,
        tier,
        features,
        effectiveRoofStyle,
        effectiveLightingPreset,
        effectiveBoardStyle,
      } = model;

      const hostPrimary = normalizeHexColor(p.hostPrimaryHex, '#DF642A');
      const hostSecondary = normalizeHexColor(p.hostSecondaryHex, '#F8FAFC');
      const visitorPrimary = normalizeHexColor(p.visitorPrimaryHex, '#2563EB');

      const stageBg =
        interior.bowlGeometry === 'halo_dome'
          ? '#0E1526'
          : interior.bowlGeometry === 'historic_fieldhouse' || interior.bowlGeometry === 'civic_coliseum'
          ? '#181412'
          : '#111827';
      scene.background = new THREE.Color(stageBg);

      if (p.isEmptyInfrastructure && !p.isSimulatingLive && isOrthoCameraMode(p.cameraMode)) {
        syncOrthoFrustum(p.cameraMode, true);
      }

      applyLightingPreset(effectiveLightingPreset, interior.id, hostPrimary, {
        hemi: hemiLight,
        key: keyLight,
        rim: rimLight,
        spot: courtSpot,
      });

      const effectiveVenueMode: 'home' | 'away' | 'neutral' =
        p.venueMode ?? (p.isHomeGame ? 'home' : 'away');
      const isNeutralVenue = effectiveVenueMode === 'neutral';
      const isHomeBranding = effectiveVenueMode === 'home';

      const hostUltraProfile = resolveRegionalUltraProfile({
        country: p.hostCountry,
        fanStrategy: isNeutralVenue ? 'balanced' : model.fanStrategy,
        stakesBoost: p.stakesBoost,
      });
      const visitorUltraProfile = resolveRegionalUltraProfile({
        country: p.visitorCountry ?? p.hostCountry,
        fanStrategy: 'balanced',
        stakesBoost: p.stakesBoost,
      });
      hostUltraEnergyMult = hostUltraProfile.chantEnergyMultiplier;

      const sponsorPanels = resolveArenaSponsorSignage({
        sponsors: isHomeBranding ? p.sponsors : [],
        kitMakerLabel: isHomeBranding ? p.kitMakerLabel : undefined,
        hostClubName: p.hostClubName,
        accentHex: isNeutralVenue ? '#F59E0B' : hostPrimary,
        isHomeGame: isHomeBranding,
        venueMode: effectiveVenueMode,
      });

      // 1. Painted Court Apron (with bold broadcast baseline/sideline typography & sponsor decals) & 40x20m Handball Court
      const apronHex = normalizeHexColor(model.resolvedApronHex, '#1E293B');
      const { tex: apronTex, canvas: apronCanvas } = createApronTexture({
        apronHex,
        accentHex: isNeutralVenue ? '#F59E0B' : hostPrimary,
        venueName: p.venueName,
        hostClubName: p.hostClubName,
        primarySponsor: isHomeBranding ? p.sponsors[0]?.name : undefined,
        kitMakerLabel: isHomeBranding ? p.kitMakerLabel : undefined,
        isNeutralVenue,
      });
      const apronSideMat = makeToonMat(apronHex);
      apronCanvasRef = apronCanvas;
      apronTextureRef = apronTex;
      apronSideMatRef = apronSideMat;
      const apronTopMat = new THREE.MeshBasicMaterial({ map: apronTex });
      const apronMesh = new THREE.Mesh(
        new THREE.BoxGeometry(APRON_LENGTH, 0.24, APRON_WIDTH),
        [apronSideMat, apronSideMat, apronTopMat, apronSideMat, apronSideMat, apronSideMat]
      );
      apronMesh.position.y = -0.12;
      addInkEdges(apronMesh, 30, '#090D16', 0.85);
      stadiumGroup.add(apronMesh);

      const { tex: courtTex, canvas: courtCanvas } = createCourtSurfaceTexture({
        arenaModel: model,
        hostClubCode: p.hostClubCode,
        hostClubName: p.hostClubName,
        logoImage: isNeutralVenue ? null : logoImageRef.current,
        sponsorLabels: sponsorPanels.map((sp) => sp.label),
        centerBadgeText: p.isFinal4Weekend && isNeutralVenue ? 'FINAL4' : isNeutralVenue ? 'FINAL' : undefined,
      });
      courtCanvasRef = courtCanvas;
      courtTextureRef = courtTex;
      // Use MeshBasicMaterial on the court texture so crisp court lines & hardwood colors stay 100% legible at all dashboard sizes
      const courtMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(COURT_LENGTH, COURT_WIDTH),
        new THREE.MeshBasicMaterial({ map: courtTex })
      );
      courtMesh.rotation.x = -Math.PI / 2;
      courtMesh.position.y = 0.022;
      stadiumGroup.add(courtMesh);

      // 2. Authentic 3D Handball Goals (3m wide x 2m tall, red-white striped posts, woven dynamic mesh net + goal-line LED strip)
      const postTex = createGoalpostStripeTexture();
      const postMat = makeToonMat('#FFFFFF', { map: postTex });
      const netTex = createHandballNetTexture();
      const netMat = new THREE.MeshBasicMaterial({
        color: '#F8FAFC',
        map: netTex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const stanchionMat = makeToonMat('#94A3B8');

      const buildGoal = (side: -1 | 1) => {
        const g = new THREE.Group();
        const xLine = side * (COURT_LENGTH / 2);
        const depth = 1.2 * side;

        const postGeo = new THREE.BoxGeometry(0.13, 2.04, 0.13);
        const pLeft = new THREE.Mesh(postGeo, postMat);
        pLeft.position.set(xLine, 1.02, -1.52);
        addInkEdges(pLeft, 30, '#090D16', 0.75);
        g.add(pLeft);

        const pRight = new THREE.Mesh(postGeo, postMat);
        pRight.position.set(xLine, 1.02, 1.52);
        addInkEdges(pRight, 30, '#090D16', 0.75);
        g.add(pRight);

        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 3.16), postMat);
        bar.position.set(xLine, 2.02, 0);
        addInkEdges(bar, 30, '#090D16', 0.75);
        g.add(bar);

        // Subdivided back net geometry so goalImpactIntensity physically ripples & billows the mesh!
        const backNetGeo = new THREE.PlaneGeometry(3.04, 2.0, 8, 5);
        const backNetBasePos = new Float32Array(
          (backNetGeo.attributes.position.array as Float32Array).length
        );
        backNetBasePos.set(backNetGeo.attributes.position.array as Float32Array);
        const backNet = new THREE.Mesh(backNetGeo, netMat);
        backNet.rotation.y = Math.PI / 2;
        backNet.position.set(xLine + depth, 1.0, 0);
        g.add(backNet);

        const topNet = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3.04), netMat);
        topNet.rotation.x = Math.PI / 2;
        topNet.position.set(xLine + depth * 0.5, 2.0, 0);
        g.add(topNet);

        const sideNetGeo = new THREE.PlaneGeometry(1.2, 2.0);
        const leftNet = new THREE.Mesh(sideNetGeo, netMat);
        leftNet.position.set(xLine + depth * 0.5, 1.0, -1.52);
        g.add(leftNet);
        const rightNet = new THREE.Mesh(sideNetGeo, netMat);
        rightNet.position.set(xLine + depth * 0.5, 1.0, 1.52);
        g.add(rightNet);

        const topRailGeo = new THREE.BoxGeometry(1.2, 0.06, 0.06);
        const trL = new THREE.Mesh(topRailGeo, stanchionMat);
        trL.position.set(xLine + depth * 0.5, 2.0, -1.52);
        g.add(trL);
        const trR = new THREE.Mesh(topRailGeo, stanchionMat);
        trR.position.set(xLine + depth * 0.5, 2.0, 1.52);
        g.add(trR);

        // Goal-line LED flash strip mounted behind the goal base (flashes on goal impact!)
        const baseLedHex = side === 1 ? hostPrimary : visitorPrimary;
        const baseLedColor = new THREE.Color(baseLedHex);
        const goalLedMat = new THREE.MeshBasicMaterial({ color: baseLedColor.clone().multiplyScalar(0.32) });
        const goalLedStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 3.65), goalLedMat);
        goalLedStrip.position.set(xLine + depth + side * 0.25, 0.08, 0);
        g.add(goalLedStrip);

        goalRigs.push({
          side,
          group: g,
          backNetGeo,
          backNetBasePos,
          goalLedMat,
          baseLedColor,
        });

        stadiumGroup.add(g);
      };
      buildGoal(-1);
      buildGoal(1);

      // 2a. Authentic Handball Safety Ball-Catch Nets & Rolling Ball Racks behind both goals!
      const catchNetTex = createSafetyCatchNetTexture();
      const catchNetMat = new THREE.MeshBasicMaterial({
        map: catchNetTex,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const catchPoleMat = makeToonMat('#1E293B');
      const rackBallMat = makeToonMat('#F59E0B');
      for (const side of [-1, 1] as const) {
        const netX = side * (COURT_LENGTH / 2 + 2.38);
        const catchW = 9.4;
        const catchH = 4.5;
        const catchGroup = new THREE.Group();

        // Two tall slender tension poles + top cable bar
        const poleGeo = new THREE.CylinderGeometry(0.06, 0.075, catchH, 8);
        for (const pz of [-catchW / 2, catchW / 2]) {
          const pole = new THREE.Mesh(poleGeo, catchPoleMat);
          pole.position.set(netX, catchH / 2, pz);
          catchGroup.add(pole);
        }
        const topWire = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, catchW + 0.16), catchPoleMat);
        topWire.position.set(netX, catchH, 0);
        catchGroup.add(topWire);

        // Translucent dark mesh catch curtain protecting front-row spectators from 120 km/h shots
        const curtain = new THREE.Mesh(new THREE.PlaneGeometry(catchW, catchH - 0.15), catchNetMat);
        curtain.rotation.y = Math.PI / 2;
        curtain.position.set(netX, catchH / 2, 0);
        catchGroup.add(curtain);

        // Rolling Handball Ball-Rack trolley parked beside the catch net post (4 orange handballs)
        const rackX = side * (COURT_LENGTH / 2 + 1.68);
        const rackZ = side * 3.25;
        const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 1.15), catchPoleMat);
        rackFrame.position.set(rackX, 0.36, rackZ);
        addInkEdges(rackFrame, 28, '#090D16', 0.6);
        catchGroup.add(rackFrame);
        for (let bi = 0; bi < 4; bi++) {
          const bOrb = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 7), rackBallMat);
          bOrb.position.set(rackX, 0.82, rackZ - 0.36 + bi * 0.24);
          catchGroup.add(bOrb);
        }

        stadiumGroup.add(catchGroup);
      }

      // 2b. Sideline Technical Area: Scorer's Table (with Timekeepers, Timeout Buzzer, Green T-Card & 2:00 LEDs) + Living Team Benches + Harz Resin Caddies!
      const tableMat = makeToonMat('#1E293B');
      const scorerTable = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.86, 0.98), tableMat);
      scorerTable.position.set(0, 0.43, -(COURT_WIDTH / 2 + 1.55));
      addInkEdges(scorerTable, 25, '#090D16', 0.85);
      stadiumGroup.add(scorerTable);

      const clockScreen = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.38, 0.14),
        new THREE.MeshBasicMaterial({ color: '#38BDF8' })
      );
      clockScreen.position.set(0, 1.02, -(COURT_WIDTH / 2 + 1.55));
      addInkEdges(clockScreen, 25, '#090D16', 0.8);
      stadiumGroup.add(clockScreen);

      // Dual 2-Minute Suspension Penalty LED strips on left (Home) and right (Away) of scorer's table
      const twoMinHomeLedMat = new THREE.MeshBasicMaterial({ color: '#334155' });
      const twoMinAwayLedMat = new THREE.MeshBasicMaterial({ color: '#334155' });
      twoMinHomeLedMatRef = twoMinHomeLedMat;
      twoMinAwayLedMatRef = twoMinAwayLedMat;
      const homePenLed = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.12), twoMinHomeLedMat);
      homePenLed.position.set(-1.72, 0.68, -(COURT_WIDTH / 2 + 1.05));
      stadiumGroup.add(homePenLed);
      const awayPenLed = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.12), twoMinAwayLedMat);
      awayPenLed.position.set(1.72, 0.68, -(COURT_WIDTH / 2 + 1.05));
      stadiumGroup.add(awayPenLed);

      // Glowing Team Timeout Buzzer Tower + Pop-Up Green "T" Card on center table
      const buzzerMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
      timeoutBuzzerMatRef = buzzerMat;
      const buzzerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 10), makeToonMat('#0F172A'));
      buzzerBase.position.set(-1.35, 0.94, -(COURT_WIDTH / 2 + 1.35));
      stadiumGroup.add(buzzerBase);
      const buzzerDome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), buzzerMat);
      buzzerDome.position.set(-1.35, 1.06, -(COURT_WIDTH / 2 + 1.35));
      stadiumGroup.add(buzzerDome);

      const tCardTex = createTimeoutCardTexture();
      const timeoutCardMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.56, 0.06),
        new THREE.MeshBasicMaterial({ map: tCardTex })
      );
      timeoutCardMesh.position.set(1.38, 1.18, -(COURT_WIDTH / 2 + 1.35));
      timeoutCardMesh.visible = false;
      addInkEdges(timeoutCardMesh, 25, '#052E16', 0.8);
      stadiumGroup.add(timeoutCardMesh);
      timeoutCardMeshRef = timeoutCardMesh;

      // Two Official Timekeepers / EHF Delegates seated behind the scorer's table
      if (!p.isEmptyInfrastructure) {
        const officialCoatMat = makeToonMat('#0F172A');
        for (const ox of [-0.95, 0.95]) {
          const oTorso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.3), officialCoatMat);
          oTorso.position.set(ox, 0.72, -(COURT_WIDTH / 2 + 2.08));
          stadiumGroup.add(oTorso);
          const oHead = new THREE.Mesh(
            new THREE.SphereGeometry(0.165, 8, 7),
            makeToonMat(ox < 0 ? '#E8BA96' : '#D9A67E')
          );
          oHead.position.set(ox, 1.12, -(COURT_WIDTH / 2 + 2.08));
          stadiumGroup.add(oHead);
        }
      }

      // Authentic Harz (Resin) Pot & Towel Caddies at both benches + Player Entrance Tunnel Portal
      const resinStandMat = makeToonMat('#334155');
      const resinPotMat = makeToonMat('#F8FAFC');
      const resinPasteMat = makeToonMat('#D97706');
      const towelMat = makeToonMat('#E2E8F0');
      for (const side of [-1, 1] as const) {
        const caddyX = side * 3.95;
        const caddyZ = -(COURT_WIDTH / 2 + 1.72);
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 8), resinStandMat);
        stand.position.set(caddyX, 0.31, caddyZ);
        stadiumGroup.add(stand);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10), resinPotMat);
        pot.position.set(caddyX, 0.68, caddyZ);
        stadiumGroup.add(pot);
        const resinTop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), resinPasteMat);
        resinTop.position.set(caddyX, 0.77, caddyZ);
        stadiumGroup.add(resinTop);
        const towel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), towelMat);
        towel.position.set(caddyX + side * 0.28, 0.62, caddyZ);
        stadiumGroup.add(towel);
      }

      // Illuminated Player Entrance Tunnel Portal at the bench-side corner with warm smoke/pyro glow
      const tunnelX = -(COURT_LENGTH / 2 - 2.2);
      const tunnelZ = -(COURT_WIDTH / 2 + 2.75);
      const tunnelGroup = new THREE.Group();
      const tunnelArchMat = makeToonMat('#0F172A');
      const tunnelTrimMat = new THREE.MeshBasicMaterial({ color: hostPrimary });
      const tLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.35, 1.9), tunnelArchMat);
      tLeftWall.position.set(-1.35, 1.18, 0);
      tunnelGroup.add(tLeftWall);
      const tRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.35, 1.9), tunnelArchMat);
      tRightWall.position.set(1.35, 1.18, 0);
      tunnelGroup.add(tRightWall);
      const tTopBeam = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.38, 1.96), tunnelArchMat);
      tTopBeam.position.set(0, 2.42, 0);
      addInkEdges(tTopBeam, 25, '#090D16', 0.8);
      tunnelGroup.add(tTopBeam);
      const tGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 0.14), tunnelTrimMat);
      tGlowStrip.position.set(0, 2.28, 0.96);
      tunnelGroup.add(tGlowStrip);
      const tVoid = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 2.2), new THREE.MeshBasicMaterial({ color: '#020617' }));
      tVoid.position.set(0, 1.12, -0.42);
      tunnelGroup.add(tVoid);
      const pyroMat = new THREE.MeshBasicMaterial({
        color: '#FDE68A',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      tunnelPyroMatRef = pyroMat;
      for (const px of [-1.12, 1.12]) {
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.85, 8, 1, true), pyroMat);
        jet.position.set(px, 1.05, 1.08);
        tunnelGroup.add(jet);
      }
      tunnelGroup.position.set(tunnelX, 0, tunnelZ);
      stadiumGroup.add(tunnelGroup);

      renderer.domElement.dataset.hasSafetyCatchNets = 'true';
      renderer.domElement.dataset.hasTimeoutBuzzer = 'true';
      renderer.domElement.dataset.hasResinCaddies = 'true';

      const benchSeatMatHome = makeToonMat(hostPrimary);
      const benchSeatMatVis = makeToonMat(visitorPrimary);
      const subTorsoMatHome = makeToonMat(normalizeHexColor(p.hostKit?.primary, hostPrimary));
      const subTorsoMatVis = makeToonMat(normalizeHexColor(p.visitorKit?.primary, visitorPrimary));
      const coachSuitMat = makeToonMat('#1E293B');
      const clipboardMat = makeToonMat('#F8FAFC');
      const subTorsoGeo = new THREE.BoxGeometry(0.42, 0.5, 0.3);
      const subHeadGeo = new THREE.SphereGeometry(0.165, 8, 7);

      for (const side of [-1, 1] as const) {
        const bMat = side < 0 ? benchSeatMatHome : benchSeatMatVis;
        const subMat = side < 0 ? subTorsoMatHome : subTorsoMatVis;
        for (let b = 0; b < 6; b++) {
          const bx = side * (4.6 + b * 1.15);
          const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.52), bMat);
          seat.position.set(bx, 0.24, -(COURT_WIDTH / 2 + 1.82));
          addInkEdges(seat, 30, '#090D16', 0.65);
          stadiumGroup.add(seat);

          // Seated substitute players in matchday mode wear their active matchday kit
          if (!p.isEmptyInfrastructure && b < 5) {
            const subTorso = new THREE.Mesh(subTorsoGeo, subMat);
            subTorso.position.set(bx, 0.64, -(COURT_WIDTH / 2 + 1.82));
            stadiumGroup.add(subTorso);
            const subHead = new THREE.Mesh(
              subHeadGeo,
              makeToonMat(CROWD_SKIN_TONES[(b + (side < 0 ? 0 : 3)) % CROWD_SKIN_TONES.length])
            );
            subHead.position.set(bx, 1.03, -(COURT_WIDTH / 2 + 1.82));
            stadiumGroup.add(subHead);
          }
        }

        // Standing Head Coach with animated tactics clipboard in technical zone!
        if (!p.isEmptyInfrastructure) {
          const coachGroup = new THREE.Group();
          const cLegs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.28), coachSuitMat);
          cLegs.position.y = 0.31;
          coachGroup.add(cLegs);
          const cTorso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.32), coachSuitMat);
          cTorso.position.y = 0.92;
          coachGroup.add(cTorso);
          const cHead = new THREE.Mesh(
            new THREE.SphereGeometry(0.185, 8, 7),
            makeToonMat(side < 0 ? '#F2C9A8' : '#D9A67E')
          );
          cHead.position.y = 1.42;
          coachGroup.add(cHead);

          const clipPivot = new THREE.Group();
          clipPivot.position.set(0.24 * side, 1.06, 0.14);
          const cArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), coachSuitMat);
          cArm.position.set(0, -0.14, 0.1);
          clipPivot.add(cArm);
          const clip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.05), clipboardMat);
          clip.position.set(0, -0.12, 0.24);
          clip.rotation.x = -0.35;
          addInkEdges(clip, 30, '#090D16', 0.8);
          clipPivot.add(clip);
          coachGroup.add(clipPivot);

          const baseX = side * 3.4;
          const baseZ = -(COURT_WIDTH / 2 + 1.15);
          coachGroup.position.set(baseX, 0.02, baseZ);
          coachRigs.push({ side, group: coachGroup, clipPivot, baseX, baseZ });
          stadiumGroup.add(coachGroup);
        }
      }

      // 2c. Courtside National TV Broadcast Desk (Commentators + Glowing Monitors), Tripod TV Cameras & Boom Jib!
      if (model.showBroadcastCrew) {
        const bDeskGroup = new THREE.Group();
        const bDeskFasciaTex = createBroadcastFasciaTexture(hostPrimary);
        const bDeskMonTex = createBroadcastMonitorTexture(hostPrimary, visitorPrimary);
        const deskBodyMat = makeToonMat('#1E293B');
        const deskFrontMat = new THREE.MeshBasicMaterial({ map: bDeskFasciaTex });
        const deskTopMat = makeToonMat('#334155');

        const deskBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.02, 1.15), [
          deskBodyMat,
          deskBodyMat,
          deskTopMat,
          deskBodyMat,
          deskFrontMat,
          deskFrontMat,
        ]);
        deskBase.position.y = 0.51;
        addInkEdges(deskBase, 25, '#090D16', 0.85);
        bDeskGroup.add(deskBase);

        // 3 Angled Glowing Broadcast Monitors
        const monScreenMat = new THREE.MeshBasicMaterial({ map: bDeskMonTex });
        for (const mx of [-1.55, 0, 1.55]) {
          const mon = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.1), [
            deskBodyMat,
            deskBodyMat,
            deskBodyMat,
            deskBodyMat,
            monScreenMat,
            deskBodyMat,
          ]);
          mon.position.set(mx, 1.24, -0.18);
          mon.rotation.x = -0.25;
          addInkEdges(mon, 25, '#090D16', 0.85);
          bDeskGroup.add(mon);
        }

        // 2 Stylized Commentators wearing Broadcast Headsets
        const headsetMat = makeToonMat('#0F172A');
        for (let ci = 0; ci < 2; ci++) {
          const cx = ci === 0 ? -0.82 : 0.82;
          const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.36), coachSuitMat);
          torso.position.set(cx, 1.16, 0.25);
          bDeskGroup.add(torso);
          const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.21, 10, 8),
            makeToonMat(ci === 0 ? '#E8BA96' : '#C68B59')
          );
          head.position.set(cx, 1.62, 0.25);
          bDeskGroup.add(head);
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 12, Math.PI), headsetMat);
          band.position.set(cx, 1.65, 0.25);
          bDeskGroup.add(band);
        }

        // Place broadcast desk along the near sideline (+Z) facing court
        bDeskGroup.position.set(0, 0.02, APRON_WIDTH / 2 - 1.35);
        bDeskGroup.rotation.y = Math.PI;
        stadiumGroup.add(bDeskGroup);

        // Baseline Tripod Broadcast TV Cameras + Cameramen behind each goal corner
        const camBodyMat = makeToonMat('#1E293B');
        const camLensMat = makeToonMat('#0F172A');
        const tallyMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
        const camPositions: [number, number, number][] = [
          [-(COURT_LENGTH / 2 + 1.85), -5.6, Math.PI * 0.35],
          [COURT_LENGTH / 2 + 1.85, 5.6, -Math.PI * 0.65],
        ];
        for (const [cx, cz, rotY] of camPositions) {
          const cg = new THREE.Group();
          const tripod = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.08, 3), camLensMat);
          tripod.position.y = 0.54;
          cg.add(tripod);
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.72), camBodyMat);
          body.position.set(0, 1.24, 0);
          addInkEdges(body, 28, '#090D16', 0.8);
          cg.add(body);
          const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.38, 8), camLensMat);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(0, 1.24, 0.48);
          cg.add(lens);
          const tally = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.08), tallyMat);
          tally.position.set(0, 1.44, 0.18);
          cg.add(tally);
          // Cameraman standing behind camera
          const opBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.32), camBodyMat);
          opBody.position.set(0, 0.96, -0.58);
          cg.add(opBody);
          const opHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 7), makeToonMat('#DFB089'));
          opHead.position.set(0, 1.42, -0.58);
          cg.add(opHead);

          cg.position.set(cx, 0.02, cz);
          cg.rotation.y = rotY;
          stadiumGroup.add(cg);
        }

        // Sideline Broadcast Boom Crane / Jib Arm (just like the reference screenshot!)
        const jibGroup = new THREE.Group();
        const jibBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.25, 0.9), camBodyMat);
        jibBase.position.y = 0.62;
        addInkEdges(jibBase, 25, '#090D16', 0.85);
        jibGroup.add(jibBase);
        const jibArm = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 0.24), makeToonMat('#475569'));
        jibArm.position.set(-1.6, 1.68, 0);
        jibArm.rotation.z = -0.14;
        addInkEdges(jibArm, 25, '#090D16', 0.8);
        jibGroup.add(jibArm);
        const jibCam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.34), camLensMat);
        jibCam.position.set(-4.8, 2.08, 0);
        jibGroup.add(jibCam);
        jibGroup.position.set(COURT_LENGTH / 2 + 1.4, 0.02, -(COURT_WIDTH / 2 + 1.35));
        stadiumGroup.add(jibGroup);
      }

      // 3. Perimeter 3D LED Sponsor Boards
      const ledTex = createLedRibbonTexture({
        panels: sponsorPanels,
        accentHex: hostPrimary,
      });
      const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
      const boardBackMat = makeToonMat('#111622');

      const addLedBoard = (len: number, x: number, z: number, rotY: number) => {
        const board = new THREE.Mesh(new THREE.BoxGeometry(len, 0.92, 0.26), [
          boardBackMat,
          boardBackMat,
          boardBackMat,
          boardBackMat,
          ledMat,
          ledMat,
        ]);
        board.position.set(x, 0.46, z);
        board.rotation.y = rotY;
        addInkEdges(board, 30, '#090D16', 0.8);
        stadiumGroup.add(board);
      };
      addLedBoard(COURT_LENGTH + 2, 0, -APRON_WIDTH / 2 + 0.35, 0);
      addLedBoard(COURT_LENGTH + 2, 0, APRON_WIDTH / 2 - 0.35, Math.PI);
      addLedBoard(COURT_WIDTH + 1, -APRON_LENGTH / 2 + 0.35, 0, Math.PI / 2);
      addLedBoard(COURT_WIDTH + 1, APRON_LENGTH / 2 - 0.35, 0, -Math.PI / 2);

      // Shared Cel-Shaded Stadium Materials
      const riserMat = makeToonMat(interior.riserBaseHex);
      const upperRiserMat = makeToonMat(interior.riserUpperHex);
      const fasciaMat = makeToonMat(interior.fasciaHex);
      const wallMat = makeToonMat(interior.wallPrimaryHex);
      const wallAccentMat = makeToonMat(interior.wallAccentHex, {
        emissive:
          interior.bowlGeometry === 'halo_dome' ? interior.wallAccentHex : '#000000',
        emissiveIntensity: interior.bowlGeometry === 'halo_dome' ? 0.45 : 0,
      });
      const ribbonGlowMat = new THREE.MeshBasicMaterial({ color: hostPrimary });
      ribbonGlowMatRef = ribbonGlowMat;
      ribbonBaseColor.set(hostPrimary);
      ribbonFlashColor.set(hostSecondary).lerp(new THREE.Color('#FEF08A'), 0.45);

      const sizeRatio = Math.max(0, Math.min(1, (model.capacity - 1500) / 18500));
      const hasOrthoVipBand =
        features.vipSuites ||
        (interior.bowlGeometry === 'collegiate_pavilion' && model.capacity >= 5000);
      const symDims = resolveSymmetricalArenaDimensions({
        tier,
        rakeMultiplier: interior.rakeMultiplier,
        hasVipBand: hasOrthoVipBand,
        isFieldhouse: interior.bowlGeometry === 'historic_fieldhouse',
      });
      const lowerRows = symDims.lowerRows;
      const upperRows = symDims.upperRows;
      const endLowerRows = symDims.westLowerRows;
      const endUpperRows = symDims.westUpperRows;
      const rowStepD = symDims.rowStepD;
      const rowStepH = symDims.rowStepH;
      const upperRowStepH = symDims.upperRowStepH;
      const innerZ = APRON_WIDTH / 2 + 0.85;
      const innerX = APRON_LENGTH / 2 + 0.85;

      // Collect every seat in the bowl for Stage B ranked population
      const allSeats: SeatTransformRecord[] = [];
      let nextSeatId = 1;
      const registerSeat = (
        x: number,
        y: number,
        z: number,
        rotY: number,
        meta: Omit<RankableArenaSeat, 'id'>
      ) => {
        allSeats.push({
          seat: { id: nextSeatId++, ...meta },
          x,
          y,
          z,
          rotY,
        });
      };

      // Add front-row courtside VIP seats on the near sideline (+Z), clear of broadcast desk
      const courtsideCols = 16;
      for (let c = 0; c < courtsideCols; c++) {
        const frac = (c + 0.5) / courtsideCols;
        const cx = (frac - 0.5) * (COURT_LENGTH - 6);
        if (model.showBroadcastCrew && Math.abs(cx) <= 3.6) continue;
        const edgeFrac = Math.abs(frac - 0.5) * 2;
        // Near sideline courtside seats (+Z)
        registerSeat(cx, 0.2, APRON_WIDTH / 2 - 1.15, Math.PI, {
          zone: 'courtside',
          tier: 'courtside',
          rowFrac: 0,
          edgeFrac,
          isAwayBenchPocket: false,
          isHomeUltrasEnd: false,
          sectionIndex: 90,
          colIndex: c,
          rowIndex: 0,
        });
      }

      let roofY = 11.5;
      let ringW = 64;
      let ringD = 44;
      let lifeBaseRx: number | undefined;
      let lifeBaseRz: number | undefined;
      let lifeConcRx: number | undefined;
      let lifeConcRz: number | undefined;
      let lifeUpperStartRx: number | undefined;
      let lifeUpperStartRz: number | undefined;
      let lifeUpperStartY: number | undefined;
      let lifeCrownRx: number | undefined;
      let lifeCrownRz: number | undefined;
      let lifeCrownY: number | undefined;
      let lifeRimTopY: number | undefined;
      let lifeNorthCrownDist: number | undefined;
      let lifeNorthWallTopY: number | undefined;
      let lifeSouthCrownDist: number | undefined;
      let lifeWestCrownDist: number | undefined;
      let lifeWestWallTopY: number | undefined;
      let lifeEastCrownDist: number | undefined;
      let lifeEastWallTopY: number | undefined;
      let lifeStepDr = 1.06;
      let lifePitElevOffset = 0;
      const geomStyle = interior.bowlGeometry;
      const isCurvedBowl =
        geomStyle === 'multi_purpose_bowl' || geomStyle === 'civic_coliseum';

      if (geomStyle === 'multi_purpose_bowl' || geomStyle === 'civic_coliseum') {
        // =========================================================================
        // ARCHETYPE 1: MULTI-PURPOSE BOWL (3-Tier Oval + Club + Jumbotron)
        // ARCHETYPE 3: CIVIC COLISEUM (360° Concrete Bowl + Recessed Court Pit + Arches)
        // =========================================================================
        const isColiseum = geomStyle === 'civic_coliseum';
        // Spacious elliptical pit radii fully enclose the rectangular 40x20m court + apron with zero corner clipping
        const baseRx = APRON_LENGTH / 2 + 7.2;
        const baseRz = APRON_WIDTH / 2 + 7.2;
        const stepDr = rowStepD;
        // Elliptical bowls already include 2 courtside rows inside the pit at <4,500 seats,
        // so keep the outer lower deck compact on intimate <3,500 venues.
        const totalLower = model.capacity < 3500 ? Math.max(2, lowerRows - 1) : lowerRows;
        const totalUpper = upperRows;

        const pitFloorShape = new THREE.Shape();
        pitFloorShape.absellipse(0, 0, baseRx + 0.4, baseRz + 0.4, 0, Math.PI * 2, false, 0);
        const pitFloorGeo = new THREE.ShapeGeometry(pitFloorShape, 52);
        pitFloorGeo.rotateX(-Math.PI / 2);
        const pitFloor = new THREE.Mesh(
          pitFloorGeo,
          new THREE.MeshBasicMaterial({ color: '#0E1525' })
        );
        pitFloor.position.y = -0.25;
        stadiumGroup.add(pitFloor);

        // Civic Coliseum signature: Recessed court pit retaining ring
        if (isColiseum) {
          const pitWall = new THREE.Mesh(
            createOvalRingGeometry(baseRx + 0.12, baseRz + 0.12, baseRx - 0.55, baseRz - 0.55, 1.05, 52),
            makeToonMat('#C7B9A5')
          );
          pitWall.position.y = -0.22;
          addInkEdges(pitWall, 26, '#1E1B18', 0.8);
          stadiumGroup.add(pitWall);
        }

        const pitElevOffset = isColiseum ? 0.55 : 0;

        // Stepped 4-sided Courtside VIP Seating filling the elliptical pit around the court apron
        const courtsideLayout = buildOvalCourtsideSeatingLayout({
          apronLength: APRON_LENGTH,
          apronWidth: APRON_WIDTH,
          innerPitRx: isColiseum ? baseRx - 0.55 : baseRx,
          innerPitRz: isColiseum ? baseRz - 0.55 : baseRz,
          capacity: model.capacity,
          isColiseum,
        });
        const courtsideDeckMat = makeToonMat(isColiseum ? '#2C2621' : '#1E2738');
        const courtsideTrimMat = makeToonMat(isColiseum ? '#B9A489' : hostPrimary);

        for (const deck of courtsideLayout.decks) {
          const deckMesh = new THREE.Mesh(
            new THREE.BoxGeometry(deck.width, deck.height, deck.depth),
            courtsideDeckMat
          );
          deckMesh.position.set(deck.x, deck.y, deck.z);
          addInkEdges(deckMesh, 26, '#090D16', 0.72);
          stadiumGroup.add(deckMesh);

          // Crisp courtside fascia safety rail along the front lip of Row 0
          if (deck.rowIndex === 0) {
            const isHoriz = deck.side === 'north' || deck.side === 'south';
            const railGeo = isHoriz
              ? new THREE.BoxGeometry(deck.width, 0.12, 0.1)
              : new THREE.BoxGeometry(0.1, 0.12, deck.depth);
            const railOffset = deck.side === 'north' || deck.side === 'west' ? 1 : -1;
            const railMesh = new THREE.Mesh(railGeo, courtsideTrimMat);
            railMesh.position.set(
              isHoriz ? deck.x : deck.x + railOffset * (deck.width * 0.5 - 0.06),
              deck.y + deck.height * 0.5 + 0.06,
              isHoriz ? deck.z + railOffset * (deck.depth * 0.5 - 0.06) : deck.z
            );
            addInkEdges(railMesh, 25, '#090D16', 0.65);
            stadiumGroup.add(railMesh);
          }
        }

        for (const cs of courtsideLayout.seats) {
          registerSeat(cs.x, cs.y, cs.z, cs.rotY, {
            zone: 'courtside',
            tier: 'courtside',
            rowFrac: courtsideLayout.rowCount > 1 ? cs.rowIndex / (courtsideLayout.rowCount - 1) : 0,
            edgeFrac: cs.edgeFrac,
            isAwayBenchPocket: false,
            isHomeUltrasEnd: cs.isHomeUltrasEnd,
            sectionIndex: cs.sectionIndex,
            colIndex: cs.colIndex,
            rowIndex: cs.rowIndex,
          });
        }

        // Lower Bowl Continuous Elliptical Tiers
        for (let r = 0; r < totalLower; r++) {
          const rxIn = baseRx + r * stepDr;
          const rzIn = baseRz + r * stepDr;
          const rxOut = rxIn + stepDr + 0.14;
          const rzOut = rzIn + stepDr + 0.14;
          const elev = pitElevOffset + (r + 1) * rowStepH;
          const tierGeo = createOvalRingGeometry(rxOut, rzOut, rxIn, rzIn, rowStepH, 48);
          const tierMesh = new THREE.Mesh(tierGeo, riserMat);
          tierMesh.position.y = elev - rowStepH;
          addInkEdges(tierMesh, 32, '#090D16', 0.24);
          stadiumGroup.add(tierMesh);

          const midRx = (rxIn + rxOut) * 0.5;
          const midRz = (rzIn + rzOut) * 0.5;
          const rowFrac = totalLower > 1 ? r / (totalLower - 1) : 0;
          const rowSeats = sampleUniformEllipseSeats({
            rx: midRx,
            rz: midRz,
            targetPitch: 0.68,
            sectionCount: 8,
            aisleGapSeats: 2,
          });

          for (let si = 0; si < rowSeats.length; si++) {
            const pt = rowSeats[si];
            const ang = pt.angle;
            const sxPos = pt.x;
            const szPos = pt.z;
            const rotY = pt.rotY;

            const absCos = Math.abs(Math.cos(ang));
            const absSin = Math.abs(Math.sin(ang));
            let zone: SeatZone;
            let edgeFrac = 0;
            if (absSin >= 0.80) {
              zone = absCos < 0.30 ? 'sideline_center' : 'sideline_wing';
              edgeFrac = Math.min(1, absCos / 0.58);
            } else if (absCos >= 0.84) {
              zone = 'baseline';
              edgeFrac = Math.min(1, absSin / 0.52);
            } else {
              zone = 'corner';
              edgeFrac = 0.9;
            }

            // Away supporters tucked cleanly into the far-right (northeast) corner wedge!
            const cornerAngle = Math.atan2(szPos, sxPos);
            const isAwayBenchPocket = cornerAngle > -1.08 && cornerAngle < -0.40 && r <= 5;
            const isHomeUltrasEnd = zone === 'baseline' && sxPos < 0;

            registerSeat(sxPos, elev + 0.16, szPos, rotY, {
              zone,
              tier: 'lower',
              rowFrac,
              edgeFrac,
              isAwayBenchPocket,
              isHomeUltrasEnd,
              sectionIndex: pt.sideIdx,
              colIndex: pt.colIndex,
              rowIndex: r,
            });
          }
        }

        const lowerTopY = pitElevOffset + totalLower * rowStepH;
        const concRx = baseRx + totalLower * stepDr;
        const concRz = baseRz + totalLower * stepDr;
        lifeBaseRx = baseRx;
        lifeBaseRz = baseRz;
        lifeConcRx = concRx;
        lifeConcRz = concRz;
        lifeStepDr = stepDr;
        lifePitElevOffset = pitElevOffset;

        // 360° Curved Concourse Fascia, Glowing LED Ribbon & Dark Vomitory Tunnel Portals
        const hasOvalUpperBand = totalUpper > 0 || features.vipSuites;
        const fasciaH = hasOvalUpperBand ? 0.56 : 0.34;
        const fasciaBand = new THREE.Mesh(
          createOvalRingGeometry(concRx + 0.55, concRz + 0.55, concRx - 0.05, concRz - 0.05, fasciaH, 52),
          fasciaMat
        );
        fasciaBand.position.y = lowerTopY + 0.02;
        addInkEdges(fasciaBand, 32, '#090D16', 0.45);
        stadiumGroup.add(fasciaBand);

        if (model.showTierRibbons && (hasOvalUpperBand || model.capacity >= 3500)) {
          const ledRing = new THREE.Mesh(
            createOvalRingGeometry(concRx + 0.12, concRz + 0.12, concRx - 0.12, concRz - 0.12, 0.24, 52),
            isColiseum ? wallAccentMat : ribbonGlowMat
          );
          ledRing.position.y = lowerTopY + (hasOvalUpperBand ? 0.3 : 0.16);
          stadiumGroup.add(ledRing);
        }

        // Architectural dark vomitory entry portals around the concourse (twin-tier & mid+ bowls)
        if (hasOvalUpperBand || totalLower >= 5) {
          const vomMat = new THREE.MeshBasicMaterial({ color: '#090D16' });
          for (let v = 0; v < 8; v++) {
            const ang = ((v + 0.5) / 8) * Math.PI * 2;
            const vx = Math.cos(ang) * (concRx + 0.12);
            const vz = Math.sin(ang) * (concRz + 0.12);
            const portal = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 0.52), vomMat);
            portal.position.set(vx, lowerTopY + 0.48, vz);
            portal.rotation.y = Math.atan2(-vx, -vz);
            stadiumGroup.add(portal);
          }
        }

        let upperStartRx = hasOvalUpperBand ? concRx + 1.05 : concRx + 0.15;
        let upperStartRz = hasOvalUpperBand ? concRz + 1.05 : concRz + 0.15;
        let upperStartY = hasOvalUpperBand ? lowerTopY + 0.58 : lowerTopY;

        // Club / VIP Suites Gallery Band (sleek panoramic skybox ring)
        if (features.vipSuites) {
          const vipH = 1.2 + sizeRatio * 0.28;
          const vipRing = new THREE.Mesh(
            createOvalRingGeometry(concRx + 2.3, concRz + 2.3, concRx + 0.45, concRz + 0.45, vipH, 48),
            makeToonMat(isColiseum ? '#3A3229' : '#162033')
          );
          vipRing.position.y = lowerTopY + 0.48;
          addInkEdges(vipRing, 28, '#090D16', 0.5);
          stadiumGroup.add(vipRing);

          const glassMat = new THREE.MeshBasicMaterial({ color: interior.vipTrimHex });
          const winCount = 24;
          for (let wi = 0; wi < winCount; wi++) {
            const ang = (wi / winCount) * Math.PI * 2;
            const wx = Math.cos(ang) * (concRx + 0.44);
            const wz = Math.sin(ang) * (concRz + 0.44);
            const pane = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.84, 0.14), glassMat);
            pane.position.set(wx, lowerTopY + 0.48 + vipH * 0.58, wz);
            pane.rotation.y = Math.atan2(-wx, -wz);
            addInkEdges(pane, 30, '#090D16', 0.55);
            stadiumGroup.add(pane);

            // Register VIP Club terrace seats in front of suites
            const seatX = Math.cos(ang) * (concRx + 0.92);
            const seatZ = Math.sin(ang) * (concRz + 0.92);
            registerSeat(seatX, lowerTopY + 0.64, seatZ, Math.atan2(-seatX, -seatZ), {
              zone: 'club_vip',
              tier: 'club',
              rowFrac: 0.2,
              edgeFrac: Math.abs(Math.cos(ang)),
              sectionIndex: 40 + (wi % 8),
              colIndex: wi,
              rowIndex: 0,
            });
          }

          upperStartRx = concRx + 2.35;
          upperStartRz = concRz + 2.35;
          upperStartY = lowerTopY + vipH + 0.44;
        }
        lifeUpperStartRx = upperStartRx;
        lifeUpperStartRz = upperStartRz;
        lifeUpperStartY = upperStartY;

        // Press Tribune
        if (features.pressSeats) {
          const pressDeck = new THREE.Mesh(
            new THREE.BoxGeometry(11.0, 0.74, 1.55),
            makeToonMat('#1E293B')
          );
          pressDeck.position.set(0, lowerTopY + 0.44, -(concRz + 0.55));
          addInkEdges(pressDeck, 25, '#090D16', 0.85);
          stadiumGroup.add(pressDeck);
          const monMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
          for (let m = -4; m <= 4; m += 2) {
            const mon = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.1), monMat);
            mon.position.set(m, lowerTopY + 0.98, -(concRz + 0.2));
            addInkEdges(mon, 25, '#090D16', 0.7);
            stadiumGroup.add(mon);
          }
        }

        // Home Standing Terrace rail (plus tifo banner only for ultra-culture nations or explicit ultras strategy)
        if (features.standingTerrace) {
          const railMat = makeToonMat('#E2E8F0');
          for (let s = -4; s <= 4; s++) {
            const ang = Math.PI + s * 0.085;
            const rxBar = baseRx + 1.1;
            const rzBar = baseRz + 1.1;
            const bx = Math.cos(ang) * rxBar;
            const bz = Math.sin(ang) * rzBar;
            const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.12), railMat);
            rail.position.set(bx, pitElevOffset + rowStepH + 0.78, bz);
            rail.rotation.y = Math.atan2(-bx, -bz);
            stadiumGroup.add(rail);
          }
          if (hostUltraProfile.hasMiniUltraSection) {
            const bannerMat = makeToonMat(hostPrimary);
            const tifoBand = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, 0.72, Math.max(4.4, hostUltraProfile.bannerWidthMeters)),
              bannerMat
            );
            tifoBand.position.set(-(concRx + 0.22), lowerTopY + 0.5, 0);
            addInkEdges(tifoBand, 25, '#090D16', 0.8);
            stadiumGroup.add(tifoBand);
          }
        }

        // Upper Bowl Continuous Elliptical Tiers
        for (let r = 0; r < totalUpper; r++) {
          const rxIn = upperStartRx + r * stepDr;
          const rzIn = upperStartRz + r * stepDr;
          const rxOut = rxIn + stepDr + 0.14;
          const rzOut = rzIn + stepDr + 0.14;
          const elev = upperStartY + (r + 1) * upperRowStepH;
          const tierMesh = new THREE.Mesh(
            createOvalRingGeometry(rxOut, rzOut, rxIn, rzIn, upperRowStepH, 48),
            upperRiserMat
          );
          tierMesh.position.y = elev - upperRowStepH;
          addInkEdges(tierMesh, 32, '#090D16', 0.24);
          stadiumGroup.add(tierMesh);

          const midRx = (rxIn + rxOut) * 0.5;
          const midRz = (rzIn + rzOut) * 0.5;
          const rowFrac = totalUpper > 1 ? r / (totalUpper - 1) : 0.5;
          const rowSeats = sampleUniformEllipseSeats({
            rx: midRx,
            rz: midRz,
            targetPitch: 0.74,
            sectionCount: 8,
            aisleGapSeats: 2,
          });

          for (let si = 0; si < rowSeats.length; si++) {
            const pt = rowSeats[si];
            const ang = pt.angle;
            const sxPos = pt.x;
            const szPos = pt.z;
            const rotY = pt.rotY;

            const absCos = Math.abs(Math.cos(ang));
            const absSin = Math.abs(Math.sin(ang));
            let zone: SeatZone;
            let edgeFrac = 0;
            if (absSin >= 0.80) {
              zone = absCos < 0.30 ? 'sideline_center' : 'sideline_wing';
              edgeFrac = Math.min(1, absCos / 0.58);
            } else if (absCos >= 0.84) {
              zone = 'baseline';
              edgeFrac = Math.min(1, absSin / 0.52);
            } else {
              zone = 'corner';
              edgeFrac = 0.92;
            }

            const upperCornerAngle = Math.atan2(szPos, sxPos);
            const isUpperAwayCorner = upperCornerAngle > -1.05 && upperCornerAngle < -0.42 && r <= 2;

            registerSeat(sxPos, elev + 0.16, szPos, rotY, {
              zone,
              tier: 'upper',
              rowFrac,
              edgeFrac,
              isAwayBenchPocket: isUpperAwayCorner,
              isHomeUltrasEnd: false,
              sectionIndex: 20 + pt.sideIdx,
              colIndex: pt.colIndex,
              rowIndex: r,
            });
          }
        }

        const crownRx = upperStartRx + totalUpper * stepDr;
        const crownRz = upperStartRz + totalUpper * stepDr;
        const crownY = upperStartY + totalUpper * upperRowStepH;

        // Architectural diorama plinth sized cleanly around the actual bowl crown + exterior concessions & entrance plazas
        const ovalPlinthPad = 6.8 + sizeRatio * 1.4;
        const plinthShape = new THREE.Shape();
        plinthShape.absellipse(
          0,
          0,
          crownRx + ovalPlinthPad,
          crownRz + ovalPlinthPad,
          0,
          Math.PI * 2,
          false,
          0
        );
        const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
          depth: 1.45,
          bevelEnabled: false,
          curveSegments: 52,
        });
        plinthGeo.rotateX(-Math.PI / 2);
        const plinthMesh = new THREE.Mesh(plinthGeo, upperRiserMat);
        plinthMesh.position.y = -1.62;
        addInkEdges(plinthMesh, 28, '#090D16', 0.8);
        stadiumGroup.add(plinthMesh);

        // Outer Stadium Shell Rim (sleek architectural parapet so bowl feels open & sweeping)
        const shellH = isColiseum ? 1.15 + sizeRatio * 1.35 : 0.85 + sizeRatio * 1.05;
        const colPillarH = 1.15 + sizeRatio * 1.35;
        lifeCrownRx = crownRx;
        lifeCrownRz = crownRz;
        lifeCrownY = crownY;
        lifeRimTopY = isColiseum
          ? crownY + shellH + colPillarH + 0.3
          : crownY - 0.2 + shellH + 0.04;
        const shellMesh = new THREE.Mesh(
          createOvalRingGeometry(crownRx + 1.35, crownRz + 1.35, crownRx - 0.1, crownRz - 0.1, shellH, 52),
          wallMat
        );
        shellMesh.position.y = crownY - 0.2;
        addInkEdges(shellMesh, 26, '#090D16', 0.55);
        stadiumGroup.add(shellMesh);

        // Civic Coliseum signature colonnade arches crowning the concrete bowl
        if (isColiseum) {
          const pillarMat = makeToonMat('#D7C4A8');
          const archCount = 24;
          const pillarCenterY = crownY - 0.2 + shellH + colPillarH * 0.45;
          for (let a = 0; a < archCount; a++) {
            const ang = (a / archCount) * Math.PI * 2;
            const px = Math.cos(ang) * (crownRx + 0.62);
            const pz = Math.sin(ang) * (crownRz + 0.62);
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, colPillarH, 0.68), pillarMat);
            pillar.position.set(px, pillarCenterY, pz);
            pillar.rotation.y = Math.atan2(-px, -pz);
            addInkEdges(pillar, 25, '#1E1B18', 0.62);
            stadiumGroup.add(pillar);
          }

          // Continuous stone entablature cornice crowning the colonnade arcade
          const entablature = new THREE.Mesh(
            createOvalRingGeometry(
              crownRx + 1.2,
              crownRz + 1.2,
              crownRx + 0.05,
              crownRz + 0.05,
              0.38 + sizeRatio * 0.18,
              52
            ),
            pillarMat
          );
          entablature.position.y = pillarCenterY + colPillarH * 0.5 - 0.05;
          addInkEdges(entablature, 26, '#1E1B18', 0.62);
          stadiumGroup.add(entablature);
        }

        roofY = isColiseum
          ? crownY + shellH + colPillarH + 0.35
          : crownY + shellH + (totalUpper > 0 ? 0.85 + sizeRatio * 0.55 : 0.4);
        ringW = crownRx * 2;
        ringD = crownRz * 2;
      } else if (geomStyle === 'halo_dome') {
        // =========================================================================
        // ARCHETYPE 6: HALO DOME (Dark-Metal Octagonal Shell + Glass Atrium Light-Blades + 360° LED Halo)
        // =========================================================================
        const baseRx = APRON_LENGTH / 2 + symDims.octApronClearanceX;
        const baseRz = APRON_WIDTH / 2 + symDims.octApronClearanceZ;
        const stepDr = rowStepD;
        const totalLower = lowerRows;
        const totalUpper = upperRows;

        const sampleOctPerimeter = (rx: number, rz: number, t: number) => {
          const ch = 0.28;
          const cx = rx * (1 - ch);
          const cz = rz * (1 - ch);
          const verts: [number, number][] = [
            [-cx, -rz],
            [cx, -rz],
            [rx, -cz],
            [rx, cz],
            [cx, rz],
            [-cx, rz],
            [-rx, cz],
            [-rx, -cz],
          ];
          const segFloat = (((t % 1) + 1) % 1) * 8;
          const idx = Math.floor(segFloat);
          const frac = segFloat - idx;
          const a = verts[idx];
          const b = verts[(idx + 1) % 8];
          return {
            x: a[0] + (b[0] - a[0]) * frac,
            z: a[1] + (b[1] - a[1]) * frac,
            sideIdx: idx,
            frac,
          };
        };

        const mapOctZone = (sideIdx: number, frac: number): { zone: SeatZone; edgeFrac: number } => {
          if (sideIdx === 0 || sideIdx === 4) {
            const ef = Math.abs(frac - 0.5) * 2;
            return { zone: ef < 0.45 ? 'sideline_center' : 'sideline_wing', edgeFrac: ef };
          }
          if (sideIdx === 2 || sideIdx === 6) {
            return { zone: 'baseline', edgeFrac: Math.abs(frac - 0.5) * 2 };
          }
          return { zone: 'corner', edgeFrac: 0.88 };
        };

        for (let r = 0; r < totalLower; r++) {
          const rxIn = baseRx + r * stepDr;
          const rzIn = baseRz + r * stepDr;
          const rxOut = rxIn + stepDr + 0.14;
          const rzOut = rzIn + stepDr + 0.14;
          const elev = (r + 1) * rowStepH;
          const tierMesh = new THREE.Mesh(
            createOctagonRingGeometry(rxOut, rzOut, rxIn, rzIn, rowStepH, 0.28),
            riserMat
          );
          tierMesh.position.y = elev - rowStepH;
          addInkEdges(tierMesh, 24, '#050810', 0.26);
          stadiumGroup.add(tierMesh);

          const midRx = (rxIn + rxOut) * 0.5;
          const midRz = (rzIn + rzOut) * 0.5;
          const rowFrac = totalLower > 1 ? r / (totalLower - 1) : 0;
          const octSeats = sampleUniformOctagonSeats({
            rx: midRx,
            rz: midRz,
            chamfer: 0.28,
            targetPitch: 0.68,
          });

          for (let si = 0; si < octSeats.length; si++) {
            const pt = octSeats[si];
            const { zone, edgeFrac } = mapOctZone(pt.sideIdx, pt.frac);
            // Away supporters tucked cleanly into the NE octagon corner facet (sideIdx 1)
            const isAwayBenchPocket =
              (pt.sideIdx === 1 && r <= 5) || (pt.sideIdx === 0 && pt.frac > 0.86 && r <= 4);
            const isHomeUltrasEnd = pt.sideIdx === 6;

            registerSeat(pt.x, elev + 0.16, pt.z, pt.rotY, {
              zone,
              tier: 'lower',
              rowFrac,
              edgeFrac,
              isAwayBenchPocket,
              isHomeUltrasEnd,
              sectionIndex: pt.sideIdx,
              colIndex: pt.colIndex,
              rowIndex: r,
            });
          }
        }

        const lowerTopY = totalLower * rowStepH;
        const concRx = baseRx + totalLower * stepDr;
        const concRz = baseRz + totalLower * stepDr;
        lifeBaseRx = baseRx;
        lifeBaseRz = baseRz;
        lifeConcRx = concRx;
        lifeConcRz = concRz;
        lifeStepDr = stepDr;
        lifePitElevOffset = 0;

        // Dual Neon Cyan + Club Primary Halo Fascia (compact low trim for single-tier halls)
        const hasOctUpperBand = totalUpper > 0 || features.vipSuites;
        const neonRing1 = new THREE.Mesh(
          createOctagonRingGeometry(
            concRx + 0.42,
            concRz + 0.42,
            concRx - 0.05,
            concRz - 0.05,
            hasOctUpperBand ? 0.44 : 0.26,
            0.28
          ),
          ribbonGlowMat
        );
        neonRing1.position.y = lowerTopY + 0.06;
        addInkEdges(neonRing1, 24, '#050810', 0.7);
        stadiumGroup.add(neonRing1);

        if (hasOctUpperBand || model.capacity >= 3500) {
          const neonRing2 = new THREE.Mesh(
            createOctagonRingGeometry(concRx + 0.48, concRz + 0.48, concRx + 0.02, concRz + 0.02, 0.2, 0.28),
            new THREE.MeshBasicMaterial({ color: '#38BDF8' })
          );
          neonRing2.position.y = lowerTopY + (hasOctUpperBand ? 0.58 : 0.36);
          stadiumGroup.add(neonRing2);
        }

        let upperStartRx = hasOctUpperBand ? concRx + 1.05 : concRx + 0.15;
        let upperStartRz = hasOctUpperBand ? concRz + 1.05 : concRz + 0.15;
        let upperStartY = hasOctUpperBand ? lowerTopY + 0.62 : lowerTopY;

        if (features.vipSuites) {
          const vipH = 1.2 + sizeRatio * 0.28;
          const vipRing = new THREE.Mesh(
            createOctagonRingGeometry(concRx + 2.3, concRz + 2.3, concRx + 0.45, concRz + 0.45, vipH, 0.28),
            makeToonMat('#0E1629')
          );
          vipRing.position.y = lowerTopY + 0.54;
          addInkEdges(vipRing, 24, '#050810', 0.55);
          stadiumGroup.add(vipRing);

          const suiteGlass = new THREE.MeshBasicMaterial({ color: '#7DD3FC' });
          for (let wi = 0; wi < 24; wi++) {
            const pt = sampleOctPerimeter(concRx + 0.44, concRz + 0.44, (wi + 0.5) / 24);
            const pane = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 0.12), suiteGlass);
            pane.position.set(pt.x, lowerTopY + 0.54 + vipH * 0.58, pt.z);
            pane.rotation.y = Math.atan2(-pt.x, -pt.z);
            addInkEdges(pane, 25, '#050810', 0.55);
            stadiumGroup.add(pane);

            const seatPt = sampleOctPerimeter(concRx + 0.92, concRz + 0.92, (wi + 0.5) / 24);
            registerSeat(seatPt.x, lowerTopY + 0.72, seatPt.z, Math.atan2(-seatPt.x, -seatPt.z), {
              zone: 'club_vip',
              tier: 'club',
              rowFrac: 0.2,
              edgeFrac: Math.abs(seatPt.frac - 0.5) * 2,
              sectionIndex: 50 + seatPt.sideIdx,
              colIndex: wi,
              rowIndex: 0,
            });
          }
          upperStartRx = concRx + 2.35;
          upperStartRz = concRz + 2.35;
          upperStartY = lowerTopY + vipH + 0.52;
        }
        lifeUpperStartRx = upperStartRx;
        lifeUpperStartRz = upperStartRz;
        lifeUpperStartY = upperStartY;

        // Press Tribune along North sideline (-Z) on Halo Dome
        if (features.pressSeats) {
          const pressDeck = new THREE.Mesh(
            new THREE.BoxGeometry(11.0, 0.74, 1.55),
            makeToonMat('#1E293B')
          );
          pressDeck.position.set(0, lowerTopY + 0.56, -(concRz + 0.58));
          addInkEdges(pressDeck, 25, '#050810', 0.85);
          stadiumGroup.add(pressDeck);
          const monMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
          for (let m = -4; m <= 4; m += 2) {
            const mon = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.1), monMat);
            mon.position.set(m, lowerTopY + 1.1, -(concRz + 0.22));
            addInkEdges(mon, 25, '#050810', 0.7);
            stadiumGroup.add(mon);
          }
        }

        // Home Standing Terrace rail (plus compact banner only for ultra-culture nations)
        if (features.standingTerrace) {
          const railMat = makeToonMat('#E2E8F0');
          if (hostUltraProfile.hasMiniUltraSection) {
            const tifoBand = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, 0.74, Math.max(4.4, hostUltraProfile.bannerWidthMeters)),
              makeToonMat(hostPrimary)
            );
            tifoBand.position.set(-(concRx + 0.24), lowerTopY + 0.58, 0);
            addInkEdges(tifoBand, 25, '#050810', 0.8);
            stadiumGroup.add(tifoBand);
          }

          const frontRail = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.16, 12.2),
            railMat
          );
          frontRail.position.set(-(baseRx + 0.65), rowStepH + 0.84, 0);
          stadiumGroup.add(frontRail);
        }

        for (let r = 0; r < totalUpper; r++) {
          const rxIn = upperStartRx + r * stepDr;
          const rzIn = upperStartRz + r * stepDr;
          const rxOut = rxIn + stepDr + 0.14;
          const rzOut = rzIn + stepDr + 0.14;
          const elev = upperStartY + (r + 1) * upperRowStepH;
          const tierMesh = new THREE.Mesh(
            createOctagonRingGeometry(rxOut, rzOut, rxIn, rzIn, upperRowStepH, 0.28),
            upperRiserMat
          );
          tierMesh.position.y = elev - upperRowStepH;
          addInkEdges(tierMesh, 24, '#050810', 0.26);
          stadiumGroup.add(tierMesh);

          const midRx = (rxIn + rxOut) * 0.5;
          const midRz = (rzIn + rzOut) * 0.5;
          const rowFrac = totalUpper > 1 ? r / (totalUpper - 1) : 0.5;
          const octSeats = sampleUniformOctagonSeats({
            rx: midRx,
            rz: midRz,
            chamfer: 0.28,
            targetPitch: 0.74,
          });

          for (let si = 0; si < octSeats.length; si++) {
            const pt = octSeats[si];
            const { zone, edgeFrac } = mapOctZone(pt.sideIdx, pt.frac);
            registerSeat(pt.x, elev + 0.16, pt.z, pt.rotY, {
              zone,
              tier: 'upper',
              rowFrac,
              edgeFrac,
              isAwayBenchPocket: pt.sideIdx === 1 && r <= 2,
              sectionIndex: 30 + pt.sideIdx,
              colIndex: pt.colIndex,
              rowIndex: r,
            });
          }
        }

        const crownRx = upperStartRx + totalUpper * stepDr;
        const crownRz = upperStartRz + totalUpper * stepDr;
        const crownY = upperStartY + totalUpper * upperRowStepH;

        // Octagonal plinth sized tightly around actual crown + exterior concourse concessions & entrance gates
        const octPlinthPad = 6.8 + sizeRatio * 1.4;
        const plinthMesh = new THREE.Mesh(
          createOctagonRingGeometry(crownRx + octPlinthPad, crownRz + octPlinthPad, 1.0, 1.0, 1.35, 0.28),
          upperRiserMat
        );
        plinthMesh.position.y = -1.52;
        addInkEdges(plinthMesh, 24, '#050810', 0.65);
        stadiumGroup.add(plinthMesh);

        const octShellH = 0.88 + sizeRatio * 1.15;
        lifeCrownRx = crownRx;
        lifeCrownRz = crownRz;
        lifeCrownY = crownY;
        lifeRimTopY = crownY - 0.18 + octShellH + 0.04;

        // Dark-metal beveled octagonal shell
        const shellMesh = new THREE.Mesh(
          createOctagonRingGeometry(crownRx + 1.35, crownRz + 1.35, crownRx - 0.1, crownRz - 0.1, octShellH, 0.28),
          wallMat
        );
        shellMesh.position.y = crownY - 0.18;
        addInkEdges(shellMesh, 22, '#050810', 0.6);
        stadiumGroup.add(shellMesh);

        // Signature Halo Dome Glass Atrium Light-Blades (scaled cleanly to complement the sleek low-rake dome)
        const bladeGlassMat = makeToonMat('#7DD3FC', {
          emissive: '#38BDF8',
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.56,
        });
        const bladeH = 1.25 + sizeRatio * 2.15;
        const bladeD = 1.35 + sizeRatio * 1.4;
        const bladeCount = 16;
        for (let b = 0; b < bladeCount; b++) {
          const pt = sampleOctPerimeter(crownRx + 0.55, crownRz + 0.55, (b + 0.5) / bladeCount);
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, bladeH, bladeD), bladeGlassMat);
          blade.position.set(pt.x, crownY + octShellH * 0.55 + bladeH * 0.45, pt.z);
          blade.rotation.y = Math.atan2(-pt.x, -pt.z);
          blade.rotation.x = 0.24;
          addInkEdges(blade, 22, '#090D16', 0.6);
          stadiumGroup.add(blade);
        }

        roofY = crownY + octShellH + bladeH * 0.68;
        ringW = crownRx * 2;
        ringD = crownRz * 2;
      } else {
        // =========================================================================
        // ORTHOGONAL ARCHITECTURAL ARCHETYPES:
        // ARCHETYPE 2: COLLEGIATE PAVILION (Exposed Steel Truss Roof + Mid-Stand VIP + End-Wall Boards)
        // ARCHETYPE 4: HISTORIC FIELDHOUSE (Warm Brick Walls + Arched Clerestory Windows + Barrel-Vault Ribs)
        // ARCHETYPE 5: EURO CAULDRON (Ultra-Steep Stands + Corner Floodlights + Behind-Goal Tifo Wall)
        // =========================================================================
        const isPavilion = geomStyle === 'collegiate_pavilion';
        const isFieldhouse = geomStyle === 'historic_fieldhouse';
        const isCauldron = geomStyle === 'euro_cauldron';

        const brickTex = isFieldhouse ? createBrickWallTexture() : null;
        const fieldhouseWallMat = brickTex ? makeToonMat('#FFFFFF', { map: brickTex }) : wallMat;

        // Clean architectural base plinth (extended into an exterior concourse promenade after crowns compute)
        const plinthBaseY = -0.82;

        const populateStand = (cfg: {
          axis: 'north' | 'south' | 'west' | 'east';
          sectionBase: number;
          spanLen: number;
          rowsLower: number;
          rowsUpper: number;
          cols: number;
          includeVip?: boolean;
          includePress?: boolean;
          isStandingTerrace?: boolean;
        }) => {
          const {
            axis,
            sectionBase,
            spanLen,
            rowsLower,
            rowsUpper,
            cols,
            includeVip,
            includePress,
            isStandingTerrace,
          } = cfg;
          const isHoriz = axis === 'north' || axis === 'south';
          const dir = axis === 'north' || axis === 'west' ? -1 : 1;
          const baseDist = isHoriz ? innerZ : innerX;
          const rotY = axis === 'north' ? 0 : axis === 'south' ? Math.PI : axis === 'west' ? Math.PI / 2 : -Math.PI / 2;

          for (let r = 0; r < rowsLower; r++) {
            const d = baseDist + r * rowStepD;
            const elev = (r + 1) * rowStepH;
            const geo = isHoriz
              ? new THREE.BoxGeometry(spanLen, stepOr(rowStepH), rowStepD + 0.14)
              : new THREE.BoxGeometry(rowStepD + 0.14, stepOr(rowStepH), spanLen);
            const riser = new THREE.Mesh(geo, riserMat);
            riser.position.set(
              isHoriz ? 0 : dir * (d + rowStepD * 0.5),
              elev - rowStepH * 0.5,
              isHoriz ? dir * (d + rowStepD * 0.5) : 0
            );
            addInkEdges(riser, 28, '#090D16', 0.26);
            stadiumGroup.add(riser);

            const colStep = (spanLen - 1.6) / Math.max(1, cols);
            const rowFrac = rowsLower > 1 ? r / (rowsLower - 1) : 0;

            for (let c = 0; c < cols; c++) {
              if (!isStandingTerrace && (c === Math.floor(cols * 0.33) || c === Math.floor(cols * 0.66))) {
                continue;
              }
              const along = -spanLen / 2 + 0.8 + (c + 0.5) * colStep;
              const edgeFrac = Math.abs((c + 0.5) / cols - 0.5) * 2;
              const sxPos = isHoriz ? along : dir * (d + rowStepD * 0.45);
              const szPos = isHoriz ? dir * (d + rowStepD * 0.45) : along;

              const zone: SeatZone = isHoriz
                ? edgeFrac < 0.48
                  ? 'sideline_center'
                  : 'sideline_wing'
                : 'baseline';

              // Away supporters tucked into the northeast corner (far-right of north + top-corner of east)
              const isAwayBenchPocket =
                (axis === 'north' && along > spanLen * 0.28 && r <= 4) ||
                (axis === 'east' && along < -spanLen * 0.22 && r <= 4);
              const isHomeUltrasEnd = axis === 'west';

              registerSeat(sxPos, elev + 0.16, szPos, rotY, {
                zone,
                tier: 'lower',
                rowFrac,
                edgeFrac,
                isAwayBenchPocket,
                isHomeUltrasEnd,
                sectionIndex: sectionBase + (c < cols * 0.33 ? 0 : c < cols * 0.66 ? 1 : 2),
                colIndex: c,
                rowIndex: r,
              });
            }
          }

          // Standing Terrace crush rails (full tifo banner only for ultra-culture nations, never oversized in GER/Nordic bowls)
          if (isStandingTerrace) {
            const railMat = makeToonMat('#CBD5E1');
            for (let r = 1; r < rowsLower; r += 2) {
              const d = baseDist + r * rowStepD + 0.08;
              const elev = (r + 1) * rowStepH + 0.55;
              const rail = new THREE.Mesh(
                new THREE.BoxGeometry(0.1, 0.1, spanLen - 1.4),
                railMat
              );
              rail.position.set(dir * d, elev, 0);
              stadiumGroup.add(rail);
            }
            if (hostUltraProfile.hasMiniUltraSection) {
              const compactBannerW = Math.min(spanLen - 4.0, Math.max(4.6, hostUltraProfile.bannerWidthMeters + 0.8));
              const tifoD = baseDist + rowsLower * rowStepD + 0.25;
              const tifoY = rowsLower * rowStepH + 1.15;
              const tifoBanner = new THREE.Mesh(
                new THREE.BoxGeometry(0.24, 1.12, compactBannerW),
                makeToonMat(hostPrimary)
              );
              tifoBanner.position.set(dir * tifoD, tifoY, 0);
              addInkEdges(tifoBanner, 25, '#090D16', 0.85);
              stadiumGroup.add(tifoBanner);

              const tifoStripe = new THREE.Mesh(
                new THREE.BoxGeometry(0.30, 0.26, compactBannerW - 0.4),
                makeToonMat(hostSecondary)
              );
              tifoStripe.position.set(dir * tifoD, tifoY, 0);
              stadiumGroup.add(tifoStripe);
            }
          }

          const lowerEndDist = baseDist + rowsLower * rowStepD;
          const lowerTopY = rowsLower * rowStepH;
          const hasStandUpperBand = rowsUpper > 0 || Boolean(includeVip);

          // Concourse fascia & continuous 4-side glowing LED ribbon (clean pro-arena visual separator)
          const fasciaH = hasStandUpperBand ? 0.6 : 0.36;
          const fasciaD = hasStandUpperBand ? 0.68 : 0.42;
          const fasciaGeo = isHoriz
            ? new THREE.BoxGeometry(spanLen, fasciaH, fasciaD)
            : new THREE.BoxGeometry(fasciaD, fasciaH, spanLen);
          const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
          fascia.position.set(
            isHoriz ? 0 : dir * (lowerEndDist + fasciaD * 0.5),
            lowerTopY + fasciaH * 0.5,
            isHoriz ? dir * (lowerEndDist + fasciaD * 0.5) : 0
          );
          addInkEdges(fascia, 26, '#090D16', 0.48);
          stadiumGroup.add(fascia);

          if (model.showTierRibbons && (hasStandUpperBand || model.capacity >= 3500)) {
            const ledGeo = isHoriz
              ? new THREE.BoxGeometry(spanLen - 0.5, 0.3, 0.14)
              : new THREE.BoxGeometry(0.14, 0.3, spanLen - 0.5);
            const ledStrip = new THREE.Mesh(ledGeo, ribbonGlowMat);
            ledStrip.position.set(
              isHoriz ? 0 : dir * (lowerEndDist - 0.04),
              lowerTopY + (hasStandUpperBand ? 0.36 : 0.2),
              isHoriz ? dir * (lowerEndDist - 0.04) : 0
            );
            stadiumGroup.add(ledStrip);
          }

          // Uniform concourse & upper deck origin so all 4 sides scale identically in radial depth and height
          const upperBaseDist = lowerEndDist + symDims.concourseDepth;
          const upperBaseY = lowerTopY + symDims.concourseRise;

          // Press Tribune along North Sideline
          if (includePress && axis === 'north') {
            const pressDesk = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.64, 1.35), makeToonMat('#1E293B'));
            pressDesk.position.set(0, lowerTopY + 0.54, -(lowerEndDist + 0.62));
            addInkEdges(pressDesk, 25, '#090D16', 0.65);
            stadiumGroup.add(pressDesk);

            const monitorMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
            for (let m = -4.2; m <= 4.2; m += 1.68) {
              const mon = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.36, 0.1), monitorMat);
              mon.position.set(m, lowerTopY + 1.04, -(lowerEndDist + 0.28));
              addInkEdges(mon, 25, '#090D16', 0.55);
              stadiumGroup.add(mon);
            }
          }

          // Mid-Stand VIP Suites / Club Boxes (sleek proportional band fitting cleanly beneath upper deck)
          if (includeVip && isHoriz) {
            const vipH = 1.28;
            const vipD = 1.95;
            const vipBox = new THREE.Mesh(
              new THREE.BoxGeometry(spanLen - 1.2, vipH, vipD),
              makeToonMat('#162033')
            );
            vipBox.position.set(0, lowerTopY + 0.52 + vipH * 0.5, dir * (lowerEndDist + 1.28));
            addInkEdges(vipBox, 24, '#090D16', 0.55);
            stadiumGroup.add(vipBox);

            const glassMat = new THREE.MeshBasicMaterial({ color: interior.vipTrimHex });
            const boxCount = 8;
            const bw = (spanLen - 3.6) / boxCount;
            for (let b = 0; b < boxCount; b++) {
              const bx = -(spanLen - 3.6) / 2 + (b + 0.5) * bw;
              const win = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.78, 0.78, 0.12), glassMat);
              win.position.set(bx, lowerTopY + 0.52 + vipH * 0.58, dir * (lowerEndDist + 0.28));
              addInkEdges(win, 25, '#090D16', 0.55);
              stadiumGroup.add(win);

              // Register VIP seats along the club box balcony
              for (let s = 0; s < 2; s++) {
                const sxPos = bx + (s === 0 ? -0.9 : 0.9);
                registerSeat(sxPos, lowerTopY + 0.76, dir * (lowerEndDist + 0.78), rotY, {
                  zone: 'club_vip',
                  tier: 'club',
                  rowFrac: 0.15,
                  edgeFrac: Math.abs(bx / (spanLen * 0.5)),
                  sectionIndex: (axis === 'north' ? 60 : 70) + b,
                  colIndex: b * 2 + s,
                  rowIndex: 0,
                });
              }
            }
          } else if (hasOrthoVipBand && !isHoriz) {
            // Matching mid-level concourse gallery band on East & West endzones for 360° structural parity
            const galleryDeck = new THREE.Mesh(
              new THREE.BoxGeometry(1.9, 1.05, spanLen - 1.2),
              makeToonMat('#162033')
            );
            galleryDeck.position.set(dir * (lowerEndDist + 1.25), lowerTopY + 1.02, 0);
            addInkEdges(galleryDeck, 24, '#090D16', 0.55);
            stadiumGroup.add(galleryDeck);
          }

          // Upper Tier Risers & Seats
          for (let r = 0; r < rowsUpper; r++) {
            const d = upperBaseDist + r * rowStepD;
            const elev = upperBaseY + (r + 1) * upperRowStepH;
            const geo = isHoriz
              ? new THREE.BoxGeometry(spanLen, stepOr(upperRowStepH), rowStepD + 0.14)
              : new THREE.BoxGeometry(rowStepD + 0.14, stepOr(upperRowStepH), spanLen);
            const riser = new THREE.Mesh(geo, upperRiserMat);
            riser.position.set(
              isHoriz ? 0 : dir * (d + rowStepD * 0.5),
              elev - upperRowStepH * 0.5,
              isHoriz ? dir * (d + rowStepD * 0.5) : 0
            );
            addInkEdges(riser, 28, '#090D16', 0.26);
            stadiumGroup.add(riser);

            const colStep = (spanLen - 1.6) / Math.max(1, cols);
            const rowFrac = rowsUpper > 1 ? r / (rowsUpper - 1) : 0.5;

            for (let c = 0; c < cols; c++) {
              if (c === Math.floor(cols * 0.33) || c === Math.floor(cols * 0.66)) continue;
              const along = -spanLen / 2 + 0.8 + (c + 0.5) * colStep;
              const edgeFrac = Math.abs((c + 0.5) / cols - 0.5) * 2;
              const sxPos = isHoriz ? along : dir * (d + rowStepD * 0.45);
              const szPos = isHoriz ? dir * (d + rowStepD * 0.45) : along;
              const zone: SeatZone = isHoriz
                ? edgeFrac < 0.48
                  ? 'sideline_center'
                  : 'sideline_wing'
                : 'baseline';

              registerSeat(sxPos, elev + 0.16, szPos, rotY, {
                zone,
                tier: 'upper',
                rowFrac,
                edgeFrac,
                sectionIndex: sectionBase + 10 + (c < cols * 0.33 ? 0 : c < cols * 0.66 ? 1 : 2),
                colIndex: c,
                rowIndex: r,
              });
            }
          }

          const crownDist = upperBaseDist + rowsUpper * rowStepD + (rowsUpper > 0 ? 0.85 : 0.45);
          const crownY = upperBaseY + rowsUpper * upperRowStepH;

          // Rear Perimeter Wall (equal uniform height on all 4 sides for 360° symmetrical scaling!)
          const wallH = symDims.perimeterWallHeight;
          const wallGeo = isHoriz
            ? new THREE.BoxGeometry(spanLen + 1.2, wallH, 0.76)
            : new THREE.BoxGeometry(0.76, wallH, spanLen + 1.2);
          const wall = new THREE.Mesh(wallGeo, isFieldhouse ? fieldhouseWallMat : wallMat);
          wall.position.set(
            isHoriz ? 0 : dir * crownDist,
            crownY + wallH * 0.5 - 0.35,
            isHoriz ? dir * crownDist : 0
          );
          addInkEdges(wall, 24, '#090D16', 0.85);
          stadiumGroup.add(wall);

          // Historic Fieldhouse Signature: Glowing Arched Clerestory Windows symmetrically around all 4 brick walls!
          if (isFieldhouse) {
            const winCount = isHoriz ? 7 : 4;
            const winSpan = spanLen - 5.0;
            const winGlowMat = new THREE.MeshBasicMaterial({ color: '#FDE6A8' });
            const winFrameMat = makeToonMat('#3E261E');
            const winScale = Math.max(0.55, Math.min(1.05, (wallH - 0.35) / 2.2));

            for (let wi = 0; wi < winCount; wi++) {
              const along = -winSpan / 2 + ((wi + 0.5) / winCount) * winSpan;
              const wGroup = new THREE.Group();
              const rectPane = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 0.16), winGlowMat);
              rectPane.position.y = 0;
              addInkEdges(rectPane, 25, '#1F1410', 0.85);
              wGroup.add(rectPane);

              const archTop = new THREE.Mesh(
                new THREE.CylinderGeometry(0.95, 0.95, 0.16, 14, 1, false, 0, Math.PI),
                winGlowMat
              );
              archTop.rotation.z = Math.PI / 2;
              archTop.rotation.y = Math.PI / 2;
              archTop.position.y = 0.62;
              wGroup.add(archTop);

              const sill = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.32), winFrameMat);
              sill.position.y = -0.68;
              addInkEdges(sill, 25, '#090D16', 0.8);
              wGroup.add(sill);

              wGroup.scale.set(winScale, winScale, 1);
              wGroup.position.set(
                isHoriz ? along : dir * (crownDist - 0.42),
                crownY + wallH * 0.48 - 0.15,
                isHoriz ? dir * (crownDist - 0.42) : along
              );
              wGroup.rotation.y = rotY;
              stadiumGroup.add(wGroup);
            }
          }

          return { crownDist, crownY, wallTopY: crownY + wallH - 0.35 };
        };

        const denseSidelineCols = computeUniformOrthogonalCols(COURT_LENGTH + 6, 0.68);
        const denseEndzoneCols = computeUniformOrthogonalCols(COURT_WIDTH + 4, 0.68);

        const northCrown = populateStand({
          axis: 'north',
          sectionBase: 0,
          spanLen: COURT_LENGTH + 6,
          rowsLower: symDims.northLowerRows,
          rowsUpper: symDims.northUpperRows,
          cols: denseSidelineCols,
          includeVip: hasOrthoVipBand,
          includePress: features.pressSeats,
        });
        const southCrown = populateStand({
          axis: 'south',
          sectionBase: 20,
          spanLen: COURT_LENGTH + 6,
          rowsLower: symDims.southLowerRows,
          rowsUpper: symDims.southUpperRows,
          cols: denseSidelineCols,
          includeVip: hasOrthoVipBand,
        });
        const westCrown = populateStand({
          axis: 'west',
          sectionBase: 40,
          spanLen: COURT_WIDTH + 4,
          rowsLower: symDims.westLowerRows,
          rowsUpper: symDims.westUpperRows,
          cols: denseEndzoneCols,
          isStandingTerrace: features.standingTerrace,
        });
        const eastCrown = populateStand({
          axis: 'east',
          sectionBase: 60,
          spanLen: COURT_WIDTH + 4,
          rowsLower: symDims.eastLowerRows,
          rowsUpper: symDims.eastUpperRows,
          cols: denseEndzoneCols,
        });

        // Optional Filled Corners — Symmetrical Full-Depth Lower + Upper Continuous Wrap-Around Corner Tiers!
        if (features.filledCorners) {
          const cornerSigns: [number, number][] = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ];
          const cornerOriginX = COURT_LENGTH / 2 + 2.25;
          const cornerOriginZ = COURT_WIDTH / 2 + 2.25;
          const localLowerRows = symDims.cornerLowerRows;
          const localUpperRows = symDims.cornerUpperRows;

          for (let ci = 0; ci < cornerSigns.length; ci++) {
            const [sx, sz] = cornerSigns[ci];

            // 1. Continuous Lower Corner Risers & Dense 0.68-pitch Seats
            for (let r = 0; r < localLowerRows; r++) {
              const rad = 1.65 + r * rowStepD;
              const elev = (r + 1) * rowStepH;
              const arcLen = (Math.PI / 2) * rad;
              const seatSlots = Math.max(4, Math.round(arcLen / 0.72));
              const blockW = Math.max(1.25, (arcLen / seatSlots) + 0.45);
              const rowFrac = localLowerRows > 1 ? r / (localLowerRows - 1) : 0;

              for (let s = 0; s < seatSlots; s++) {
                const ang = ((s + 0.5) / seatSlots) * (Math.PI / 2);
                const cxPos = sx * (cornerOriginX + Math.cos(ang) * rad);
                const czPos = sz * (cornerOriginZ + Math.sin(ang) * rad);
                const block = new THREE.Mesh(
                  new THREE.BoxGeometry(blockW, stepOr(rowStepH), rowStepD + 0.35),
                  riserMat
                );
                block.position.set(cxPos, elev - rowStepH * 0.5, czPos);
                block.rotation.y = Math.atan2(-sx * Math.cos(ang), -sz * Math.sin(ang));
                addInkEdges(block, 28, '#090D16', 0.24);
                stadiumGroup.add(block);

                const cornerEdgeFrac = 0.72 + Math.abs(s / Math.max(1, seatSlots - 1) - 0.5) * 0.24;
                registerSeat(cxPos, elev + 0.16, czPos, Math.atan2(-cxPos, -czPos), {
                  zone: 'corner',
                  tier: 'lower',
                  rowFrac,
                  edgeFrac: cornerEdgeFrac,
                  isAwayBenchPocket: sx === 1 && sz === -1 && r <= 5,
                  sectionIndex: 80 + ci,
                  colIndex: s,
                  rowIndex: r,
                });
              }
            }

            // 2. Curved Corner Concourse Fascia Band + LED Ribbon (sleek low rail on single-tier halls)
            const cornerLowerTopY = localLowerRows * rowStepH;
            const hasCornerUpper = localUpperRows > 0 || hasOrthoVipBand;
            const cornerFasciaH = hasCornerUpper ? 0.6 : 0.36;
            const cornerConcRad = 1.65 + localLowerRows * rowStepD + (hasCornerUpper ? 0.42 : 0.22);
            const fasciaSegs = 6;
            for (let f = 0; f < fasciaSegs; f++) {
              const ang = ((f + 0.5) / fasciaSegs) * (Math.PI / 2);
              const fx = sx * (cornerOriginX + Math.cos(ang) * cornerConcRad);
              const fz = sz * (cornerOriginZ + Math.sin(ang) * cornerConcRad);
              const segLen = ((Math.PI / 2) * cornerConcRad) / fasciaSegs + 0.45;
              const fBlock = new THREE.Mesh(
                new THREE.BoxGeometry(segLen, cornerFasciaH, hasCornerUpper ? 0.68 : 0.42),
                fasciaMat
              );
              fBlock.position.set(fx, cornerLowerTopY + cornerFasciaH * 0.5, fz);
              fBlock.rotation.y = Math.atan2(-sx * Math.cos(ang), -sz * Math.sin(ang));
              addInkEdges(fBlock, 26, '#090D16', 0.48);
              stadiumGroup.add(fBlock);

              if (model.showTierRibbons && (hasCornerUpper || model.capacity >= 3500)) {
                const lx = sx * (cornerOriginX + Math.cos(ang) * (cornerConcRad - 0.3));
                const lz = sz * (cornerOriginZ + Math.sin(ang) * (cornerConcRad - 0.3));
                const cLed = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.22, 0.12), ribbonGlowMat);
                cLed.position.set(lx, cornerLowerTopY + (hasCornerUpper ? 0.34 : 0.19), lz);
                cLed.rotation.y = Math.atan2(-sx * Math.cos(ang), -sz * Math.sin(ang));
                stadiumGroup.add(cLed);
              }
            }

            // 3. Continuous Upper Corner Risers & Seats (matched identically to all 4 stands!)
            const upperCornerBaseRad = 1.65 + localLowerRows * rowStepD + symDims.concourseDepth;
            const upperCornerBaseY = cornerLowerTopY + symDims.concourseRise;
            for (let r = 0; r < localUpperRows; r++) {
              const rad = upperCornerBaseRad + r * rowStepD;
              const elev = upperCornerBaseY + (r + 1) * upperRowStepH;
              const arcLen = (Math.PI / 2) * rad;
              const seatSlots = Math.max(6, Math.round(arcLen / 0.76));
              const blockW = Math.max(1.3, (arcLen / seatSlots) + 0.48);
              const rowFrac = localUpperRows > 1 ? r / (localUpperRows - 1) : 0.5;

              for (let s = 0; s < seatSlots; s++) {
                const ang = ((s + 0.5) / seatSlots) * (Math.PI / 2);
                const cxPos = sx * (cornerOriginX + Math.cos(ang) * rad);
                const czPos = sz * (cornerOriginZ + Math.sin(ang) * rad);
                const block = new THREE.Mesh(
                  new THREE.BoxGeometry(blockW, stepOr(upperRowStepH), rowStepD + 0.38),
                  upperRiserMat
                );
                block.position.set(cxPos, elev - upperRowStepH * 0.5, czPos);
                block.rotation.y = Math.atan2(-sx * Math.cos(ang), -sz * Math.sin(ang));
                addInkEdges(block, 28, '#090D16', 0.24);
                stadiumGroup.add(block);

                registerSeat(cxPos, elev + 0.16, czPos, Math.atan2(-cxPos, -czPos), {
                  zone: 'corner',
                  tier: 'upper',
                  rowFrac,
                  edgeFrac: 0.76 + Math.abs(s / Math.max(1, seatSlots - 1) - 0.5) * 0.2,
                  isAwayBenchPocket: sx === 1 && sz === -1 && r <= 2,
                  sectionIndex: 84 + ci,
                  colIndex: s,
                  rowIndex: r,
                });
              }
            }

            // 4. Curved Corner Rear Perimeter Wall (uniform symmetrical height all 360° around!)
            const cornerWallRad = upperCornerBaseRad + localUpperRows * rowStepD + (localUpperRows > 0 ? 0.85 : 0.45);
            const cornerCrownY = upperCornerBaseY + localUpperRows * upperRowStepH;
            const cWallH = symDims.perimeterWallHeight;
            const wallSegs = 6;
            for (let wIdx = 0; wIdx < wallSegs; wIdx++) {
              const ang = ((wIdx + 0.5) / wallSegs) * (Math.PI / 2);
              const wx = sx * (cornerOriginX + Math.cos(ang) * cornerWallRad);
              const wz = sz * (cornerOriginZ + Math.sin(ang) * cornerWallRad);
              const segLen = ((Math.PI / 2) * cornerWallRad) / wallSegs + 0.55;
              const cWall = new THREE.Mesh(
                new THREE.BoxGeometry(segLen, cWallH, 0.76),
                isFieldhouse ? fieldhouseWallMat : wallMat
              );
              cWall.position.set(wx, cornerCrownY + cWallH * 0.5 - 0.3, wz);
              cWall.rotation.y = Math.atan2(-sx * Math.cos(ang), -sz * Math.sin(ang));
              addInkEdges(cWall, 24, '#090D16', 0.62);
              stadiumGroup.add(cWall);
            }
          }
        }

        lifeNorthCrownDist = northCrown.crownDist;
        lifeNorthWallTopY = northCrown.wallTopY;
        lifeSouthCrownDist = southCrown.crownDist;
        lifeWestCrownDist = westCrown.crownDist;
        lifeWestWallTopY = westCrown.wallTopY;
        lifeEastCrownDist = eastCrown.crownDist;
        lifeEastWallTopY = eastCrown.wallTopY;
        roofY =
          Math.max(northCrown.wallTopY, southCrown.wallTopY, westCrown.wallTopY, eastCrown.wallTopY) +
          (upperRows > 0 ? 1.15 : 0.65);
        ringW = Math.max(westCrown.crownDist, eastCrown.crownDist) * 2 + 1.2;
        ringD = Math.max(northCrown.crownDist, southCrown.crownDist) * 2 + 1.2;

        // Solid architectural plinth + exterior concourse promenade apron sized cleanly for small vs mega venues
        const orthoPlinthMargin = 15.4 + sizeRatio * 3.8;
        const plinthW = ringW + orthoPlinthMargin;
        const plinthD = ringD + orthoPlinthMargin;
        const plinthMesh = new THREE.Mesh(
          new THREE.BoxGeometry(plinthW, 1.3, plinthD),
          upperRiserMat
        );
        plinthMesh.position.y = plinthBaseY;
        addInkEdges(plinthMesh, 25, '#090D16', 0.85);
        stadiumGroup.add(plinthMesh);

        // Euro Cauldron Signature: 4 Corner Floodlight Masts scaled smoothly with venue height
        if (isCauldron) {
          const mastMat = makeToonMat('#293448');
          const lampMat = new THREE.MeshBasicMaterial({ color: '#FEF9C3' });
          const corners: [number, number][] = [
            [-ringW * 0.48, -ringD * 0.46],
            [ringW * 0.48, -ringD * 0.46],
            [-ringW * 0.48, ringD * 0.46],
            [ringW * 0.48, ringD * 0.46],
          ];
          const headScale = 0.72 + sizeRatio * 0.4;
          for (const [mx, mz] of corners) {
            const mastH = roofY + 1.8 + sizeRatio * 2.4;
            const mast = new THREE.Mesh(new THREE.BoxGeometry(0.62, mastH, 0.62), mastMat);
            mast.position.set(mx, mastH * 0.5 - 0.5, mz);
            addInkEdges(mast, 24, '#090D16', 0.85);
            stadiumGroup.add(mast);

            const head = new THREE.Mesh(
              new THREE.BoxGeometry(2.3 * headScale, 1.3 * headScale, 0.52),
              makeToonMat('#111827')
            );
            head.position.set(mx, mastH - 0.35, mz);
            head.lookAt(0, 0, 0);
            addInkEdges(head, 24, '#090D16', 0.85);
            stadiumGroup.add(head);

            const glow = new THREE.Mesh(
              new THREE.BoxGeometry(1.95 * headScale, 0.9 * headScale, 0.12),
              lampMat
            );
            glow.position.set(0, 0, 0.28);
            head.add(glow);
          }
        }

        // Historic Fieldhouse Signature: Symmetrical Barrel-Vault Roof Ribs along both North & South eaves!
        if (isFieldhouse) {
          const ribMat = makeToonMat('#8F5C38');
          const ribRise = 1.45 + sizeRatio * 1.35;
          for (const zSign of [-1, 1] as const) {
            for (let i = -3; i <= 3; i++) {
              const xPos = i * (ringW / 7.5);
              const archSpan = ringD * (0.12 + sizeRatio * 0.06);
              const curve = new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(xPos, roofY - 0.8, zSign * (ringD * 0.5)),
                new THREE.Vector3(xPos, roofY + ribRise, zSign * (ringD * 0.5 - archSpan * 0.55)),
                new THREE.Vector3(xPos, roofY + ribRise * 0.75, zSign * (ringD * 0.5 - archSpan))
              );
              const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.24 + sizeRatio * 0.08, 6, false);
              const rib = new THREE.Mesh(tubeGeo, ribMat);
              addInkEdges(rib, 28, '#1A100A', 0.78);
              stadiumGroup.add(rib);
            }
          }
        }

        // Collegiate Pavilion Signature: Symmetrical Exposed Steel-Truss Roof Rafters on both eaves!
        if (isPavilion) {
          const steelMat = makeToonMat('#475569');
          const trussDepth = ringD * (0.11 + sizeRatio * 0.07);
          const trussH = 0.75 + sizeRatio * 0.5;
          for (const zSign of [-1, 1] as const) {
            for (let i = -3; i <= 3; i++) {
              const xPos = i * (ringW / 7.4);
              const zOuter = zSign * (ringD * 0.5);
              const zInner = zSign * (ringD * 0.5 - trussDepth);
              const zMid = (zOuter + zInner) * 0.5;

              const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, trussDepth), steelMat);
              topChord.position.set(xPos, roofY + trussH, zMid);
              addInkEdges(topChord, 25, '#090D16', 0.8);
              stadiumGroup.add(topChord);

              const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, trussDepth), steelMat);
              botChord.position.set(xPos, roofY + 0.08, zMid);
              addInkEdges(botChord, 25, '#090D16', 0.8);
              stadiumGroup.add(botChord);

              for (let s = -1; s <= 1; s++) {
                const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, trussH * 0.92, 0.16), steelMat);
                strut.position.set(xPos, roofY + trussH * 0.52, zMid + s * (trussDepth * 0.3));
                strut.rotation.x = s % 2 === 0 ? 0.38 : -0.38;
                stadiumGroup.add(strut);
              }
            }
          }
        }
      }

      // 7. Roof Crown Architecture (honors effectiveRoofStyle symmetrically on all 4 sides!)
      const backZSign = p.isHomeGame ? -1 : 1;

      if (effectiveRoofStyle === 'led_halo') {
        const haloMat = new THREE.MeshBasicMaterial({ color: hostPrimary });
        const haloAccentMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
        if (isCurvedBowl) {
          const haloRing = new THREE.Mesh(
            createOvalRingGeometry(
              ringW * 0.5 + 0.4,
              ringD * 0.5 + 0.4,
              ringW * 0.5 - 0.55,
              ringD * 0.5 - 0.55,
              0.46,
              48
            ),
            haloMat
          );
          haloRing.position.y = roofY;
          addInkEdges(haloRing, 28, '#050810', 0.7);
          stadiumGroup.add(haloRing);
        } else if (geomStyle === 'halo_dome') {
          const octHalo = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 + 0.3,
              ringD * 0.5 + 0.3,
              ringW * 0.5 - 0.65,
              ringD * 0.5 - 0.65,
              0.52,
              0.28
            ),
            haloMat
          );
          octHalo.position.y = roofY;
          addInkEdges(octHalo, 22, '#050810', 0.8);
          stadiumGroup.add(octHalo);

          const innerCyanHalo = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 - 0.75,
              ringD * 0.5 - 0.75,
              ringW * 0.5 - 1.25,
              ringD * 0.5 - 1.25,
              0.3,
              0.28
            ),
            haloAccentMat
          );
          innerCyanHalo.position.y = roofY - 0.25;
          stadiumGroup.add(innerCyanHalo);
        } else {
          const addHaloBar = (w: number, d: number, x: number, z: number, mat: THREE.Material) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d), mat);
            m.position.set(x, roofY, z);
            addInkEdges(m, 25, '#090D16', 0.75);
            stadiumGroup.add(m);
          };
          addHaloBar(ringW, 0.55, 0, -ringD / 2, haloMat);
          addHaloBar(ringW, 0.55, 0, ringD / 2, haloMat);
          addHaloBar(0.55, ringD, -ringW / 2, 0, haloAccentMat);
          addHaloBar(0.55, ringD, ringW / 2, 0, haloAccentMat);
        }
      } else if (effectiveRoofStyle === 'timber_arches') {
        const oakMat = makeToonMat('#B6895B');
        if (isCurvedBowl) {
          const oakRing = new THREE.Mesh(
            createOvalRingGeometry(
              ringW * 0.5 + 0.6,
              ringD * 0.5 + 0.6,
              ringW * 0.5 - 1.35,
              ringD * 0.5 - 1.35,
              0.72,
              48
            ),
            oakMat
          );
          oakRing.position.y = roofY - 0.15;
          addInkEdges(oakRing, 28, '#1A100A', 0.85);
          stadiumGroup.add(oakRing);

          for (let a = 0; a < 12; a++) {
            const ang = (a / 12) * Math.PI * 2;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 2.2), oakMat);
            const rx = Math.cos(ang) * (ringW * 0.5 - 0.35);
            const rz = Math.sin(ang) * (ringD * 0.5 - 0.35);
            rib.position.set(rx, roofY + 0.32, rz);
            rib.rotation.y = Math.atan2(-rx, -rz);
            addInkEdges(rib, 25, '#1A100A', 0.8);
            stadiumGroup.add(rib);
          }
        } else if (geomStyle === 'halo_dome') {
          const octOak = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 + 0.55,
              ringD * 0.5 + 0.55,
              ringW * 0.5 - 1.3,
              ringD * 0.5 - 1.3,
              0.72,
              0.28
            ),
            oakMat
          );
          octOak.position.y = roofY - 0.15;
          addInkEdges(octOak, 24, '#1A100A', 0.85);
          stadiumGroup.add(octOak);
        } else {
          for (const zSign of [-1, 1] as const) {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(ringW, 0.68, 0.92), oakMat);
            beam.position.set(0, roofY, zSign * (ringD / 2));
            addInkEdges(beam, 25, '#1A100A', 0.85);
            stadiumGroup.add(beam);
          }
          for (const xSign of [-1, 1] as const) {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, ringD), oakMat);
            beam.position.set(xSign * (ringW / 2), roofY, 0);
            addInkEdges(beam, 25, '#1A100A', 0.85);
            stadiumGroup.add(beam);
          }
        }
      } else if (effectiveRoofStyle === 'skylight_grid') {
        const frostMat = makeToonMat('#BAE6FD', {
          emissive: '#38BDF8',
          emissiveIntensity: 0.2,
          transparent: true,
          opacity: 0.45,
        });
        if (isCurvedBowl) {
          const skyRing = new THREE.Mesh(
            createOvalRingGeometry(
              ringW * 0.5 + 0.5,
              ringD * 0.5 + 0.5,
              ringW * 0.5 - 3.0,
              ringD * 0.5 - 3.0,
              0.3,
              48
            ),
            frostMat
          );
          skyRing.position.y = roofY;
          addInkEdges(skyRing, 28, '#090D16', 0.7);
          stadiumGroup.add(skyRing);
        } else if (geomStyle === 'halo_dome') {
          const octSky = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 + 0.45,
              ringD * 0.5 + 0.45,
              ringW * 0.5 - 2.9,
              ringD * 0.5 - 2.9,
              0.32,
              0.28
            ),
            frostMat
          );
          octSky.position.y = roofY;
          addInkEdges(octSky, 24, '#090D16', 0.72);
          stadiumGroup.add(octSky);
        } else {
          for (const zSign of [-1, 1] as const) {
            const canopySide = new THREE.Mesh(new THREE.BoxGeometry(ringW, 0.28, 2.2), frostMat);
            canopySide.position.set(0, roofY, zSign * (ringD / 2 - 0.9));
            addInkEdges(canopySide, 25, '#090D16', 0.75);
            stadiumGroup.add(canopySide);
          }
          for (const xSign of [-1, 1] as const) {
            const canopyEnd = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, ringD), frostMat);
            canopyEnd.position.set(xSign * (ringW / 2 - 0.9), roofY, 0);
            addInkEdges(canopyEnd, 25, '#090D16', 0.75);
            stadiumGroup.add(canopyEnd);
          }
        }
      } else if (effectiveRoofStyle === 'concrete_ribs') {
        const concMat = makeToonMat('#3E475B');
        const amberBarMat = new THREE.MeshBasicMaterial({ color: '#F59E0B' });
        if (isCurvedBowl) {
          const concRing = new THREE.Mesh(
            createOvalRingGeometry(
              ringW * 0.5 + 0.65,
              ringD * 0.5 + 0.65,
              ringW * 0.5 - 1.85,
              ringD * 0.5 - 1.85,
              0.78,
              48
            ),
            concMat
          );
          concRing.position.y = roofY;
          addInkEdges(concRing, 28, '#090D16', 0.85);
          stadiumGroup.add(concRing);

          const amberRing = new THREE.Mesh(
            createOvalRingGeometry(
              ringW * 0.5 - 1.72,
              ringD * 0.5 - 1.72,
              ringW * 0.5 - 1.94,
              ringD * 0.5 - 1.94,
              0.2,
              48
            ),
            amberBarMat
          );
          amberRing.position.y = roofY - 0.08;
          stadiumGroup.add(amberRing);
        } else if (geomStyle === 'halo_dome') {
          const octConc = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 + 0.6,
              ringD * 0.5 + 0.6,
              ringW * 0.5 - 1.8,
              ringD * 0.5 - 1.8,
              0.78,
              0.28
            ),
            concMat
          );
          octConc.position.y = roofY;
          addInkEdges(octConc, 24, '#090D16', 0.85);
          stadiumGroup.add(octConc);

          const octAmber = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 - 1.68,
              ringD * 0.5 - 1.68,
              ringW * 0.5 - 1.9,
              ringD * 0.5 - 1.9,
              0.2,
              0.28
            ),
            amberBarMat
          );
          octAmber.position.y = roofY - 0.08;
          stadiumGroup.add(octAmber);
        } else {
          for (const zSign of [-1, 1] as const) {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(ringW, 0.76, 1.8), concMat);
            slab.position.set(0, roofY + 0.28, zSign * (ringD / 2 - 0.5));
            addInkEdges(slab, 25, '#090D16', 0.85);
            stadiumGroup.add(slab);
          }
          for (const xSign of [-1, 1] as const) {
            const endSlab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.76, ringD), concMat);
            endSlab.position.set(xSign * (ringW / 2 - 0.5), roofY + 0.28, 0);
            addInkEdges(endSlab, 25, '#090D16', 0.85);
            stadiumGroup.add(endSlab);
          }
        }
      } else {
        // Steel Truss / Coliseum Stone Cornice
        const ringMat = makeToonMat(
          effectiveRoofStyle === 'coliseum_vault' ? '#D6C2A3' : '#475569'
        );
        if (isCurvedBowl) {
          const crownRing = new THREE.Mesh(
            createOvalRingGeometry(
              ringW * 0.5 + 0.7,
              ringD * 0.5 + 0.7,
              ringW * 0.5 - 1.6,
              ringD * 0.5 - 1.6,
              0.68,
              48
            ),
            ringMat
          );
          crownRing.position.y = roofY - 0.35;
          addInkEdges(crownRing, 26, '#090D16', 0.8);
          stadiumGroup.add(crownRing);
        } else if (geomStyle === 'halo_dome') {
          const octCrown = new THREE.Mesh(
            createOctagonRingGeometry(
              ringW * 0.5 + 0.65,
              ringD * 0.5 + 0.65,
              ringW * 0.5 - 1.55,
              ringD * 0.5 - 1.55,
              0.66,
              0.28
            ),
            ringMat
          );
          octCrown.position.y = roofY - 0.3;
          addInkEdges(octCrown, 24, '#090D16', 0.82);
          stadiumGroup.add(octCrown);
        } else {
          for (const zSign of [-1, 1] as const) {
            const rSide = new THREE.Mesh(new THREE.BoxGeometry(ringW, 0.5, 0.65), ringMat);
            rSide.position.set(0, roofY, zSign * (ringD / 2));
            addInkEdges(rSide, 25, '#090D16', 0.85);
            stadiumGroup.add(rSide);
          }
          for (const xSign of [-1, 1] as const) {
            const rEnd = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.5, ringD), ringMat);
            rEnd.position.set(xSign * (ringW / 2), roofY, 0);
            addInkEdges(rEnd, 25, '#090D16', 0.85);
            stadiumGroup.add(rEnd);
          }
        }
      }

      // 8. Arena Scoreboard Architecture (jumbotron_cube | halo_ring | endzone_wall | classic_board)
      const resolvedJumbotronAccent =
        p.broadcastAccentHex || (isNeutralVenue ? '#F59E0B' : hostPrimary);
      drawJumbotronCanvas(jumbotronCanvas, {
        venueName: p.venueName,
        hostCode: p.hostClubCode,
        visitorCode: p.visitorClubCode,
        scoreHome: p.scoreHome,
        scoreVisitor: p.scoreVisitor,
        hostColor: hostPrimary,
        visitorColor: visitorPrimary,
        accentHex: p.broadcastAccentHex,
      });
      jumbotronTexture.needsUpdate = true;
      const screenMat = new THREE.MeshBasicMaterial({ map: jumbotronTexture });
      const frameMat = makeToonMat('#111827');

      const jumbotronAccentMat = new THREE.MeshBasicMaterial({ color: resolvedJumbotronAccent });
      jumbotronAccentMatRef = jumbotronAccentMat;
      const fixtureScale = 0.74 + sizeRatio * 0.44;
      if (effectiveBoardStyle === 'jumbotron_cube') {
        const jGroup = new THREE.Group();
        const jY = Math.max(9.8, roofY + 0.35);
        const capMat = makeToonMat('#334155');
        const cube = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 4.3), [
          screenMat,
          screenMat,
          capMat,
          frameMat,
          screenMat,
          screenMat,
        ]);
        addInkEdges(cube, 25, '#090D16', 0.9);
        jGroup.add(cube);

        const topAccent = new THREE.Mesh(
          new THREE.BoxGeometry(5.9, 0.22, 4.6),
          jumbotronAccentMat
        );
        topAccent.position.y = 1.32;
        addInkEdges(topAccent, 25, '#090D16', 0.8);
        jGroup.add(topAccent);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(5.9, 0.22, 4.6),
          jumbotronAccentMat
        );
        trim.position.y = -1.32;
        addInkEdges(trim, 25, '#090D16', 0.8);
        jGroup.add(trim);

        const cableMat = new THREE.MeshBasicMaterial({ color: '#94A3B8' });
        for (const cxSign of [-1, 1]) {
          for (const czSign of [-1, 1]) {
            const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.2, 6), cableMat);
            cable.position.set(cxSign * 2.4, 3.4, czSign * 1.8);
            jGroup.add(cable);
          }
        }
        jGroup.scale.setScalar(fixtureScale);
        jGroup.position.y = jY;
        stadiumGroup.add(jGroup);
      } else if (effectiveBoardStyle === 'halo_ring') {
        const haloY = Math.max(9.4, roofY - 0.55);
        const haloR = 4.6 * fixtureScale;
        const haloH = 1.65 * fixtureScale;
        const ringCylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(haloR, haloR, haloH, 32, 1, true),
          new THREE.MeshBasicMaterial({ map: jumbotronTexture, side: THREE.DoubleSide })
        );
        ringCylinder.position.y = haloY;
        stadiumGroup.add(ringCylinder);

        const topLip = new THREE.Mesh(
          new THREE.TorusGeometry(haloR + 0.02, 0.12, 8, 36),
          jumbotronAccentMat
        );
        topLip.rotation.x = Math.PI / 2;
        topLip.position.y = haloY + haloH * 0.52;
        stadiumGroup.add(topLip);

        const botLip = new THREE.Mesh(
          new THREE.TorusGeometry(haloR + 0.02, 0.12, 8, 36),
          new THREE.MeshBasicMaterial({ color: p.broadcastAccentHex || '#38BDF8' })
        );
        botLip.rotation.x = Math.PI / 2;
        botLip.position.y = haloY - haloH * 0.52;
        stadiumGroup.add(botLip);
      } else if (effectiveBoardStyle === 'endzone_wall') {
        const isWrapBowl = isCurvedBowl || geomStyle === 'halo_dome';
        const wallY = isWrapBowl
          ? Math.max(5.4, (lifeCrownY ?? roofY - 1.8) + 1.55)
          : Math.max(5.2, roofY - 1.45);
        const endX = isWrapBowl
          ? (lifeCrownRx ?? ringW * 0.5) - 0.85
          : ringW * 0.5 - 1.35;
        const boardSpan = (isWrapBowl ? 9.4 : 11.2) * Math.max(0.76, fixtureScale);
        const boardH = 2.8 * Math.max(0.74, fixtureScale);
        for (const xSign of [-1, 1] as const) {
          const board = new THREE.Mesh(new THREE.BoxGeometry(0.45, boardH, boardSpan), [
            screenMat,
            screenMat,
            frameMat,
            frameMat,
            frameMat,
            frameMat,
          ]);
          board.position.set(xSign * endX, wallY, 0);
          addInkEdges(board, 25, '#090D16', 0.9);
          stadiumGroup.add(board);
        }
      }

      // 8b. Living Championship Rafter Banners (Tied to Club Silverware) & 3D Trophy Confetti Rig
      {
        const isWrapBowl = isCurvedBowl || geomStyle === 'halo_dome';
        const bannerZ = backZSign * (isWrapBowl ? ringD * 0.36 : ringD * 0.44);
        const bannerY = Math.max(5.8, roofY - 1.35);
        const bannerScale = 0.76 + sizeRatio * 0.36;
        const goldMat = makeToonMat('#FACC15');

        const liveBanners = !isNeutralVenue && Array.isArray(p.rafterBanners) ? p.rafterBanners : null;
        const resolvedLegends = !isNeutralVenue
          ? resolveClubRetiredLegends(p.hostClubName, p.hostCountry || 'GER', p.retiredLegends)
          : [];
        let renderedBannerCount = 0;

        // Combine earned club silverware banners + Retired Club Legend Jerseys in the 3D rafters!
        type CombinedRafterItem =
          | { kind: 'trophy'; entry: RafterBannerEntry }
          | { kind: 'legend'; legend: RetiredJerseyLegend };
        const combinedRafters: CombinedRafterItem[] = [];
        if (liveBanners !== null) {
          liveBanners.slice(0, model.capacity < 3500 ? 3 : 6).forEach((entry) =>
            combinedRafters.push({ kind: 'trophy', entry })
          );
        }
        resolvedLegends.slice(0, model.capacity < 3500 ? 1 : 3).forEach((legend) =>
          combinedRafters.push({ kind: 'legend', legend })
        );

        if (combinedRafters.length > 0 && !isNeutralVenue) {
          const count = combinedRafters.length;
          const stepX = count > 5 ? 3.8 : isWrapBowl ? 4.8 : 5.6;
          for (let i = 0; i < count; i++) {
            const item = combinedRafters[i];
            const bx = (i - (count - 1) / 2) * stepX;
            const bGroup = new THREE.Group();
            const bTex =
              item.kind === 'trophy'
                ? createRafterBannerTexture(item.entry)
                : createRetiredJerseyBannerTexture(item.legend, hostPrimary, hostSecondary);
            bTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
            const faceMat = new THREE.MeshBasicMaterial({ map: bTex });
            const sideMat = makeToonMat(item.kind === 'trophy' ? item.entry.bgHex : '#0F172A');
            const cloth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.3, 0.1), [
              sideMat,
              sideMat,
              sideMat,
              sideMat,
              faceMat,
              faceMat,
            ]);
            addInkEdges(cloth, 25, '#090D16', 0.8);
            bGroup.add(cloth);

            const goldBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.55, 8), goldMat);
            goldBar.rotation.z = Math.PI / 2;
            goldBar.position.y = 1.72;
            bGroup.add(goldBar);

            const bottomTrim = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 0.13), goldMat);
            bottomTrim.position.y = -1.68;
            bGroup.add(bottomTrim);

            bGroup.scale.setScalar(bannerScale);
            bGroup.position.set(bx, bannerY, bannerZ);
            stadiumGroup.add(bGroup);
            renderedBannerCount++;
          }
        } else if (model.showRafterBanners) {
          // Neutral championship venue fallback banners
          const bannerStepX = isWrapBowl ? 5.2 : 6.4;
          const bannerLimit = model.capacity < 3500 ? 1 : 2;
          const bannerPriMat = makeToonMat(isNeutralVenue ? '#1E293B' : hostPrimary);
          const bannerSecMat = makeToonMat(isNeutralVenue ? '#F59E0B' : hostSecondary);

          for (let bi = -bannerLimit; bi <= bannerLimit; bi++) {
            const bx = bi * bannerStepX;
            const bGroup = new THREE.Group();
            const cloth = new THREE.Mesh(
              new THREE.BoxGeometry(2.1, 2.9, 0.1),
              bi % 2 === 0 ? bannerPriMat : bannerSecMat
            );
            addInkEdges(cloth, 25, '#090D16', 0.8);
            bGroup.add(cloth);

            const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.14), goldMat);
            goldTrim.position.y = 1.45;
            bGroup.add(goldTrim);

            const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), goldMat);
            star.position.set(0, 0.1, 0.08 * -backZSign);
            bGroup.add(star);

            bGroup.scale.setScalar(bannerScale);
            bGroup.position.set(bx, bannerY, bannerZ);
            stadiumGroup.add(bGroup);
            renderedBannerCount++;
          }
        }

        renderer.domElement.dataset.rafterCount = String(renderedBannerCount);
        renderer.domElement.dataset.retiredLegendsCount = String(resolvedLegends.length);
        renderer.domElement.dataset.venueName = p.venueName || '';

        // Zero-GC 3D Trophy Confetti InstancedMesh (activated on trophy wins / celebration bursts)
        const confettiCount = 140;
        const confGeo = new THREE.PlaneGeometry(0.34, 0.18);
        const confMat = new THREE.MeshBasicMaterial({
          color: '#FFFFFF',
          side: THREE.DoubleSide,
        });
        const inst = new THREE.InstancedMesh(confGeo, confMat, confettiCount);
        inst.frustumCulled = false;
        inst.visible = false;
        const paletteHex = ['#FACC15', '#FEF08A', hostPrimary, hostSecondary, '#FFFFFF'];
        const tmpColor = new THREE.Color();
        const particles: ConfettiParticle[] = [];
        for (let ci = 0; ci < confettiCount; ci++) {
          const seedA = Math.sin(ci * 12.9898) * 43758.5453;
          const r1 = seedA - Math.floor(seedA);
          const seedB = Math.sin(ci * 78.233 + 1.7) * 43758.5453;
          const r2 = seedB - Math.floor(seedB);
          const seedC = Math.sin(ci * 39.425 + 4.1) * 43758.5453;
          const r3 = seedC - Math.floor(seedC);
          particles.push({
            baseX: (r1 - 0.5) * (COURT_LENGTH * 0.92),
            baseZ: (r2 - 0.5) * (COURT_WIDTH * 0.92),
            speedY: 1.9 + r3 * 2.1,
            driftX: (r2 - 0.5) * 1.4,
            driftZ: (r1 - 0.5) * 1.4,
            phase: r3 * Math.PI * 2,
            spinSpeed: 3.2 + r1 * 5.0,
          });
          confettiDummy.position.set(0, -10, 0);
          confettiDummy.updateMatrix();
          inst.setMatrixAt(ci, confettiDummy.matrix);
          tmpColor.set(paletteHex[ci % paletteHex.length]);
          inst.setColorAt(ci, tmpColor);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        stadiumGroup.add(inst);
        confettiInst = inst;
        confettiParticles = particles;
      }

      // Sleek thin stadium overhead camera/rigging tension cables across upper bowl
      {
        const cableMat = new THREE.LineBasicMaterial({
          color: '#64748B',
          transparent: true,
          opacity: 0.42,
        });
        const cableY = Math.max(7.4, roofY - 0.35);
        const cablePts = [
          new THREE.Vector3(-ringW * 0.46, cableY, -ringD * 0.44),
          new THREE.Vector3(ringW * 0.46, cableY, ringD * 0.44),
          new THREE.Vector3(-ringW * 0.46, cableY, ringD * 0.44),
          new THREE.Vector3(ringW * 0.46, cableY, -ringD * 0.44),
        ];
        const cableGeo = new THREE.BufferGeometry().setFromPoints(cablePts);
        stadiumGroup.add(new THREE.LineSegments(cableGeo, cableMat));
      }

      // 8c. Sweeping Arena Show Spotlight Cones (activated on goals, timeouts & hype huddles!)
      if (!p.isEmptyInfrastructure) {
        const spotY = Math.max(10.5, roofY + 0.2);
        const spotConfigs: [number, number, string, number][] = [
          [-10.5, -8.5, isNeutralVenue ? hostPrimary : hostPrimary, 0],
          [10.5, -8.5, isNeutralVenue ? visitorPrimary : '#FDE68A', Math.PI * 0.85],
        ];
        for (const [sx, sz, hex, phaseOffset] of spotConfigs) {
          const sGroup = new THREE.Group();
          sGroup.position.set(sx, spotY, sz);
          const coneGeo = new THREE.ConeGeometry(4.2, 16.5, 16, 1, true);
          coneGeo.translate(0, -8.25, 0);
          const coneMat = new THREE.MeshBasicMaterial({
            color: hex,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          const coneMesh = new THREE.Mesh(coneGeo, coneMat);
          sGroup.add(coneMesh);
          stadiumGroup.add(sGroup);
          showSpotlightRigs.push({ group: sGroup, mat: coneMat, baseX: sx, baseZ: sz, phaseOffset });
        }
      }

      // 9. Stage B Ranked Seat Population & 3-Part Cel-Shaded Crowd (Torsos + Skin-Toned Heads + Regional Mini-Ultra Flags & Scarves!)
      const shouldRenderCrowd = p.showCrowd !== undefined ? p.showCrowd : !p.isEmptyInfrastructure;
      const effectiveOccupancy = shouldRenderCrowd
        ? p.isEmptyInfrastructure
          ? model.occupancyRatio
          : model.occupancyRatio > 0.001
          ? Math.max(model.occupancyRatio, 0.96)
          : 0
        : 0;
      builtOccupancyRatio = effectiveOccupancy;

      const isEuropeanCulture = hostUltraProfile.hasMiniUltraSection;

      const assignments = populateArenaSeatsRanked(
        allSeats.map((s) => ({
          ...s.seat,
          isVisitorHalf: s.x >= 0,
        })),
        {
          occupancyRatio: effectiveOccupancy,
          fanStrategy: isNeutralVenue ? 'balanced' : model.fanStrategy,
          isEuropeanCulture,
          isNeutralVenue,
          seed: Math.round(model.capacity * 0.37) + p.hostClubName.length * 19,
        }
      );

      // Select compact country-authentic mini-ultra pocket behind the home goal (30-40 max ESP/POR, ~16-20 POL, 0 GER/Nordic)
      const hostUltraCluster = selectMiniUltraSeatIds({
        seats: allSeats,
        assignments,
        profile: hostUltraProfile,
        occupancyRatio: effectiveOccupancy,
        homeSide: true,
      });
      const neutralVisitorUltraCluster = isNeutralVenue
        ? selectMiniUltraSeatIds({
            seats: allSeats,
            assignments,
            profile: visitorUltraProfile,
            occupancyRatio: effectiveOccupancy,
            homeSide: false,
          })
        : { seatIds: new Set<number>(), targetCount: 0, bounds: null };

      // Bare chairs respect custom seatColorOverride or blend interior seat shell with club accent
      const baseChairCol = model.resolvedSeatHex && !isNeutralVenue
        ? new THREE.Color(normalizeHexColor(model.resolvedSeatHex, '#2B3A54'))
        : isNeutralVenue
        ? new THREE.Color(interior.emptySeatHex)
        : new THREE.Color(interior.emptySeatHex).lerp(new THREE.Color(hostPrimary), 0.18);
      const vipChairCol = new THREE.Color('#27324A').lerp(new THREE.Color('#D4AF37'), 0.28);

      // Authentic home supporter palette (handles white-primary clubs like THW Kiel & dark-primary clubs cleanly)
      const hostPalette = resolveHostFanPalette({
        hostPrimaryHex: hostPrimary,
        hostSecondaryHex: hostSecondary,
      });
      const hostPriCol = new THREE.Color(hostPalette.primaryHex);
      const hostDeepCol = new THREE.Color(hostPalette.deepHex);
      const hostLightCol = new THREE.Color(hostPalette.lightHex);
      const hostWhiteCol = new THREE.Color('#F8FAFC');
      const hostSecCol = new THREE.Color(hostPalette.secondaryHex);
      const hostFlagPriCol = new THREE.Color(hostPalette.flagPrimaryHex);
      const hostFlagSecCol = new THREE.Color(hostPalette.flagSecondaryHex);

      // Visiting supporters wear their club's authentic primary & secondary club colors
      const awayPalette = resolveAwayFanPalette({
        hostPrimaryHex: hostPrimary,
        visitorPrimaryHex: visitorPrimary,
        visitorSecondaryHex: p.visitorSecondaryHex,
      });
      const visPriCol = new THREE.Color(awayPalette.primaryHex);
      const visDeepCol = new THREE.Color(awayPalette.deepHex);
      const visSecCol = new THREE.Color(awayPalette.secondaryHex);
      const visFlagPriCol = new THREE.Color(awayPalette.flagPrimaryHex);
      const visFlagSecCol = new THREE.Color(awayPalette.flagSecondaryHex);
      const vipExecDarkCol = new THREE.Color('#1E293B');
      const vipExecNavyCol = new THREE.Color('#1E3A5F');
      // Grounded European broadcast crowd casual outerwear tones (charcoal, navy, slate, heather, denim, warm stone)
      // blended with club jerseys & scarves so the bowl looks like a real HBL/EHF broadcast crowd!
      const casualJacketCols = [
        new THREE.Color('#242B38'), // charcoal jacket
        new THREE.Color('#1F2A40'), // dark navy hoodie
        new THREE.Color('#475569'), // slate grey sweater
        new THREE.Color('#64748B'), // heather grey
        new THREE.Color('#3B4E6B'), // muted denim
        new THREE.Color('#8A7F72'), // warm stone/beige coat
        new THREE.Color('#333B48'), // graphite fleece
      ];
      const skinColors = CROWD_SKIN_TONES.map((hex) => new THREE.Color(hex));

      const dummy = new THREE.Object3D();

      // Render every bare chair in the bowl
      if (allSeats.length > 0) {
        const seatGeo = new THREE.BoxGeometry(0.58, 0.30, 0.46);
        const seatMat = makeToonMat('#FFFFFF');
        const seatInst = new THREE.InstancedMesh(seatGeo, seatMat, allSeats.length);
        seatIsVipRef = new Uint8Array(allSeats.length);
        for (let i = 0; i < allSeats.length; i++) {
          const sp = allSeats[i];
          const isVipSeat = sp.seat.tier === 'club' || sp.seat.tier === 'courtside';
          seatIsVipRef[i] = isVipSeat ? 1 : 0;
          dummy.position.set(sp.x, sp.y - 0.01, sp.z);
          dummy.rotation.set(0, sp.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          seatInst.setMatrixAt(i, dummy.matrix);
          seatInst.setColorAt(i, isVipSeat ? vipChairCol : baseChairCol);
        }
        seatInst.instanceMatrix.needsUpdate = true;
        if (seatInst.instanceColor) seatInst.instanceColor.needsUpdate = true;
        seatInstRef = seatInst;
        stadiumGroup.add(seatInst);
      }

      interface FanInstanceRecord {
        x: number;
        y: number;
        z: number;
        rotY: number;
        torsoColor: THREE.Color;
        torsoRole: number;
        headColor: THREE.Color;
        heightScale: number;
        hasFlag: boolean;
        hasScarf: boolean;
        flagColor: THREE.Color;
        flagTilt: number;
        phase: number;
        freq: number;
        ampScale: number;
        waveDelay: number;
        burstSeed: number;
        isAway: boolean;
      }

      const regularFans: FanInstanceRecord[] = [];
      const ultrasFans: FanInstanceRecord[] = [];
      let awayFlagsPlaced = 0;
      let awayScarvesPlaced = 0;

      if (shouldRenderCrowd && effectiveOccupancy > 0.001) {
        for (let i = 0; i < allSeats.length; i++) {
          const sp = allSeats[i];
          const assigned = assignments.get(sp.seat.id);
          if (!assigned || !assigned.occupied) continue;

          // Deterministic hash per seat for skin tone, jersey shade, height jitter & individual jump cadence
          const h = ((sp.seat.id * 2654435761) >>> 0) % 1000;
          const h2 = (((sp.seat.id * 1597334677) ^ 0x5bd1e995) >>> 0) % 1000;
          const headColor = skinColors[h % skinColors.length];
          const heightScale = 0.92 + (h2 % 18) * 0.01;
          const yawJitter = ((h % 21) - 10) * 0.025;
          // Radial distance from attacking right goal drives rolling stadium goal waves
          const distFromGoal = Math.hypot(sp.x - 19.5, sp.z) / 56;
          const waveDelay = distFromGoal * 1.15 + (h2 / 1000) * 0.55;
          const freq = 4.6 + (h / 1000) * 3.1;
          const ampScale = 0.65 + (h2 / 1000) * 0.7;
          const burstSeed = (((h * 7 + h2 * 3) % 1000) / 1000) * Math.PI * 2;
          const isAway = assigned.role === 'away_fan';
          const isInHomeMiniUltra = hostUltraCluster.seatIds.has(sp.seat.id);

          if (isInHomeMiniUltra) {
            let torsoColor = hostPriCol;
            let torsoRole = 1;
            if (hostPalette.isLightPrimary) {
              if (h2 < 520) {
                torsoColor = hostPriCol;
                torsoRole = 1;
              } else if (h2 < 880) {
                torsoColor = hostSecCol;
                torsoRole = 4;
              } else {
                torsoColor = hostLightCol;
                torsoRole = 3;
              }
            } else {
              if (h2 < 560) {
                torsoColor = hostPriCol;
                torsoRole = 1;
              } else if (h2 < 740) {
                torsoColor = hostDeepCol;
                torsoRole = 2;
              } else if (h2 < 880) {
                torsoColor = hostWhiteCol;
                torsoRole = 0;
              } else {
                torsoColor = hostSecCol;
                torsoRole = 4;
              }
            }
            const flagColor = hostPalette.isLightPrimary
              ? h % 2 === 0
                ? hostFlagPriCol
                : hostFlagSecCol
              : h % 3 === 0
              ? hostFlagPriCol
              : h % 3 === 1
              ? hostLightCol
              : hostFlagSecCol;
            const prop = assignMiniUltraFanProp(sp.seat.id, hostUltraProfile, model.showCrowdFlags);
            ultrasFans.push({
              x: sp.x,
              y: sp.y + 0.37,
              z: sp.z,
              rotY: sp.rotY + yawJitter,
              torsoColor,
              torsoRole,
              headColor,
              heightScale: heightScale * 1.06,
              hasFlag: prop.hasFlag,
              hasScarf: prop.hasScarf,
              flagColor,
              flagTilt: ((h % 13) - 6) * 0.045,
              phase: (h / 1000) * Math.PI * 2,
              freq: 5.4 + (h / 1000) * 2.2,
              ampScale: 0.8 + (h2 / 1000) * 0.5,
              waveDelay: waveDelay * 0.65,
              burstSeed,
              isAway: false,
            });
          } else {
            let torsoColor = hostPriCol;
            let torsoRole = 1;
            let flagColor = hostFlagPriCol;
            let hasFlag = false;
            let hasScarf = false;

            if (isAway) {
              const isNeutralAwayUltra = neutralVisitorUltraCluster.seatIds.has(sp.seat.id);
              const isNeutralAwayEnd =
                isNeutralVenue && sp.seat.zone === 'baseline' && sp.seat.tier === 'lower';
              if (isNeutralVenue && !isNeutralAwayEnd) {
                if (h2 < 280) {
                  torsoColor = casualJacketCols[(h + h2) % casualJacketCols.length];
                  torsoRole = 0;
                } else if (h2 < 640) {
                  torsoColor = visPriCol;
                  torsoRole = 5;
                } else if (h2 < 820) {
                  torsoColor = visDeepCol;
                  torsoRole = 6;
                } else {
                  torsoColor = visSecCol;
                  torsoRole = 7;
                }
              } else {
                if (h2 < 540) {
                  torsoColor = visPriCol;
                  torsoRole = 5;
                } else if (h2 < 740) {
                  torsoColor = visDeepCol;
                  torsoRole = 6;
                } else if (h2 < 920) {
                  torsoColor = visSecCol;
                  torsoRole = 7;
                } else {
                  torsoColor = casualJacketCols[h % casualJacketCols.length];
                  torsoRole = 0;
                }
              }
              flagColor = h % 3 === 0 ? visFlagSecCol : visFlagPriCol;

              if (isNeutralAwayUltra) {
                const prop = assignMiniUltraFanProp(sp.seat.id, visitorUltraProfile, model.showCrowdFlags);
                hasFlag = prop.hasFlag;
                hasScarf = prop.hasScarf;
              } else if (
                !isNeutralVenue &&
                sp.seat.isAwayBenchPocket &&
                (visitorUltraProfile.hasMiniUltraSection || p.isDerby)
              ) {
                // Traveling fans from ultra-culture nations OR packed Regional Derby away blocks bring flags & scarves!
                const derbyFlagCap = p.isDerby ? Math.max(18, visitorUltraProfile.awayPocketMaxFlags * 2) : visitorUltraProfile.awayPocketMaxFlags;
                const derbyScarfCap = p.isDerby ? Math.max(24, visitorUltraProfile.awayPocketMaxScarves * 2) : visitorUltraProfile.awayPocketMaxScarves;
                const prop = assignMiniUltraFanProp(sp.seat.id, visitorUltraProfile, model.showCrowdFlags);
                if ((prop.hasFlag || (p.isDerby && h % 7 === 0)) && awayFlagsPlaced < derbyFlagCap) {
                  hasFlag = true;
                  awayFlagsPlaced++;
                } else if ((prop.hasScarf || (p.isDerby && h % 5 === 0)) && awayScarvesPlaced < derbyScarfCap) {
                  hasScarf = true;
                  awayScarvesPlaced++;
                }
              }
            } else if (isNeutralVenue && p.isFinal4Weekend && p.final4ClubColors && p.final4ClubColors.length === 4) {
              // Final4 Weekend Neutral Cathedral: 4 club blocks blended naturally with realistic European outerwear & white shirts
              const quadIdx = (sp.x >= 0 ? 1 : 0) + (sp.z >= 0 ? 2 : 0);
              const qCol = new THREE.Color(normalizeHexColor(p.final4ClubColors[quadIdx], hostPrimary));
              const qDeepCol = qCol.clone().multiplyScalar(0.72);
              torsoColor =
                h2 < 360
                  ? casualJacketCols[(h + h2) % casualJacketCols.length]
                  : h2 < 540
                    ? hostWhiteCol
                    : h2 < 780
                      ? qCol
                      : qDeepCol;
              torsoRole = 0;
              flagColor = qCol;
            } else if (assigned.role === 'vip_executive') {
              torsoColor =
                h2 < 460
                  ? vipExecDarkCol
                  : h2 < 740
                  ? vipExecNavyCol
                  : h2 < 880
                  ? casualJacketCols[5]
                  : hostWhiteCol;
              torsoRole = 0;
              flagColor = hostLightCol;
            } else if (assigned.role === 'home_secondary') {
              // Authentic mix: ~45% everyday European arena jackets/hoodies + ~55% secondary/white club shirts
              if (hostPalette.isLightPrimary) {
                if (h2 < 360) {
                  torsoColor = casualJacketCols[h % casualJacketCols.length];
                  torsoRole = 0;
                } else if (h2 < 700) {
                  torsoColor = hostSecCol;
                  torsoRole = 4;
                } else {
                  torsoColor = hostPriCol;
                  torsoRole = 1;
                }
              } else {
                if (h2 < 440) {
                  torsoColor = casualJacketCols[h % casualJacketCols.length];
                  torsoRole = 0;
                } else if (h2 < 720) {
                  torsoColor = hostWhiteCol;
                  torsoRole = 0;
                } else if (h2 < 880) {
                  torsoColor = hostLightCol;
                  torsoRole = 3;
                } else {
                  torsoColor = hostSecCol;
                  torsoRole = 4;
                }
              }
              flagColor = h % 2 === 0 ? hostFlagPriCol : hostFlagSecCol;
            } else {
              // Regular home fans: ~34% realistic dark/neutral European outerwear + ~66% club colors
              if (hostPalette.isLightPrimary) {
                if (h2 < 240) {
                  torsoColor = casualJacketCols[(h + h2) % casualJacketCols.length];
                  torsoRole = 0;
                } else if (h2 < 600) {
                  torsoColor = hostPriCol;
                  torsoRole = 1;
                } else if (h2 < 900) {
                  torsoColor = hostSecCol;
                  torsoRole = 4;
                } else {
                  torsoColor = hostLightCol;
                  torsoRole = 3;
                }
              } else {
                if (h2 < 340) {
                  torsoColor = casualJacketCols[(h + h2) % casualJacketCols.length];
                  torsoRole = 0;
                } else if (h2 < 620) {
                  torsoColor = hostPriCol;
                  torsoRole = 1;
                } else if (h2 < 760) {
                  torsoColor = hostDeepCol;
                  torsoRole = 2;
                } else if (h2 < 890) {
                  torsoColor = hostWhiteCol;
                  torsoRole = 0;
                } else if (h2 < 955) {
                  torsoColor = hostLightCol;
                  torsoRole = 3;
                } else {
                  torsoColor = hostSecCol;
                  torsoRole = 4;
                }
              }
              flagColor = hostPalette.isLightPrimary
                ? h % 2 === 0
                  ? hostFlagPriCol
                  : hostFlagSecCol
                : h % 3 === 0
                ? hostFlagPriCol
                : h % 3 === 1
                ? hostLightCol
                : hostFlagSecCol;
            }

            regularFans.push({
              x: sp.x,
              y: sp.y + 0.33,
              z: sp.z,
              rotY: sp.rotY + yawJitter,
              torsoColor,
              torsoRole,
              headColor,
              heightScale,
              hasFlag,
              hasScarf,
              flagColor,
              flagTilt: ((h2 % 15) - 7) * 0.045,
              phase: (h / 1000) * Math.PI * 2,
              freq,
              ampScale,
              waveDelay,
              burstSeed,
              isAway,
            });
          }
        }
      }

      if (regularFans.length > 1) {
        let maxFanY = 1;
        for (let i = 0; i < regularFans.length; i++) {
          if (regularFans[i].y > maxFanY) maxFanY = regularFans[i].y;
        }
        const orderedRegular = orderFansForDynamicFill(regularFans, maxFanY);
        regularFans.length = 0;
        for (let i = 0; i < orderedRegular.length; i++) {
          regularFans.push(orderedRegular[i]);
        }
      }

      const torsoGeo = new THREE.BoxGeometry(0.58, 0.60, 0.44);
      const headGeo = new THREE.SphereGeometry(0.22, 9, 8);

      if (regularFans.length > 0) {
        const torsoMat = makeToonMat('#FFFFFF');
        const headMat = makeToonMat('#FFFFFF');
        const tInst = new THREE.InstancedMesh(torsoGeo, torsoMat, regularFans.length);
        const hInst = new THREE.InstancedMesh(headGeo, headMat, regularFans.length);
        regYOffsets = new Float32Array(regularFans.length);
        fanTorsoRoles = new Uint8Array(regularFans.length);

        for (let i = 0; i < regularFans.length; i++) {
          const fp = regularFans[i];
          fanTorsoRoles[i] = fp.torsoRole;
          const headY = fp.y + 0.42 * fp.heightScale;
          regularFanAnim.push({
            baseY: fp.y,
            headBaseY: headY,
            phase: fp.phase,
            waveDelay: fp.waveDelay,
            freq: fp.freq,
            ampScale: fp.ampScale,
            isAway: fp.isAway,
            burstSeed: fp.burstSeed,
          });
          dummy.position.set(fp.x, fp.y, fp.z);
          dummy.rotation.set(0, fp.rotY, 0);
          dummy.scale.set(1, fp.heightScale, 1);
          dummy.updateMatrix();
          tInst.setMatrixAt(i, dummy.matrix);
          tInst.setColorAt(i, fp.torsoColor);

          dummy.position.set(fp.x, headY, fp.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          hInst.setMatrixAt(i, dummy.matrix);
          hInst.setColorAt(i, fp.headColor);
        }
        tInst.instanceMatrix.needsUpdate = true;
        if (tInst.instanceColor) tInst.instanceColor.needsUpdate = true;
        hInst.instanceMatrix.needsUpdate = true;
        if (hInst.instanceColor) hInst.instanceColor.needsUpdate = true;
        tInst.frustumCulled = false;
        hInst.frustumCulled = false;

        fanTorsoInst = tInst;
        fanHeadInst = hInst;
        stadiumGroup.add(tInst);
        stadiumGroup.add(hInst);
      }

      if (ultrasFans.length > 0) {
        const torsoMat = makeToonMat('#FFFFFF');
        const headMat = makeToonMat('#FFFFFF');
        const uTorso = new THREE.InstancedMesh(torsoGeo, torsoMat, ultrasFans.length);
        const uHead = new THREE.InstancedMesh(headGeo, headMat, ultrasFans.length);
        ultraYOffsets = new Float32Array(ultrasFans.length);
        ultrasTorsoRoles = new Uint8Array(ultrasFans.length);

        for (let i = 0; i < ultrasFans.length; i++) {
          const fp = ultrasFans[i];
          ultrasTorsoRoles[i] = fp.torsoRole;
          const headY = fp.y + 0.43 * fp.heightScale;
          ultrasFanAnim.push({
            baseY: fp.y,
            headBaseY: headY,
            phase: fp.phase,
            waveDelay: fp.waveDelay,
            freq: fp.freq,
            ampScale: fp.ampScale,
            isAway: false,
            burstSeed: fp.burstSeed,
          });
          dummy.position.set(fp.x, fp.y, fp.z);
          dummy.rotation.set(0, fp.rotY, 0);
          dummy.scale.set(1.03, fp.heightScale, 1.03);
          dummy.updateMatrix();
          uTorso.setMatrixAt(i, dummy.matrix);
          uTorso.setColorAt(i, fp.torsoColor);

          dummy.position.set(fp.x, headY, fp.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          uHead.setMatrixAt(i, dummy.matrix);
          uHead.setColorAt(i, fp.headColor);
        }
        uTorso.instanceMatrix.needsUpdate = true;
        if (uTorso.instanceColor) uTorso.instanceColor.needsUpdate = true;
        uHead.instanceMatrix.needsUpdate = true;
        if (uHead.instanceColor) uHead.instanceColor.needsUpdate = true;
        uTorso.frustumCulled = false;
        uHead.frustumCulled = false;

        ultrasTorsoInst = uTorso;
        ultrasHeadInst = uHead;
        stadiumGroup.add(uTorso);
        stadiumGroup.add(uHead);

        // Compact club-colored ultra front banner framing the small 30-40 person pocket behind the goal
        if (hostUltraCluster.bounds) {
          const b = hostUltraCluster.bounds;
          const bannerTex = createStripedFlagTexture(hostPalette.flagPrimaryHex, hostPalette.flagSecondaryHex);
          miniBannerTexRef = bannerTex;
          miniBannerCanvasRef = bannerTex.image as HTMLCanvasElement;
          const bannerMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', map: bannerTex });
          const miniBanner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, b.widthZ), bannerMat);
          miniBanner.position.set(b.frontX + 0.46, Math.max(0.45, b.frontY + 0.16), b.centerZ);
          addInkEdges(miniBanner, 25, '#090D16', 0.85);
          stadiumGroup.add(miniBanner);
        }
      }

      // Waving Club Flags on Poles (concentrated in the compact behind-goal mini-ultra pocket + traveling ultra corner)
      const hostFlagRecords: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[] = [];
      const awayFlagRecords: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[] = [];
      const hostScarfRecords: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[] = [];
      const awayScarfRecords: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[] = [];
      const minFlagSepSq = 1.15 * 1.15;
      const isTooCloseToPlacedFlag = (
        fp: FanInstanceRecord,
        placed: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[]
      ) => {
        for (let j = 0; j < placed.length; j++) {
          const other = placed[j].fp;
          const dx = fp.x - other.x;
          const dy = (fp.y - other.y) * 0.7;
          const dz = fp.z - other.z;
          if (dx * dx + dy * dy + dz * dz < minFlagSepSq) return true;
        }
        return false;
      };

      for (let i = 0; i < ultrasFans.length; i++) {
        const fp = ultrasFans[i];
        if (fp.hasFlag) {
          if (!isTooCloseToPlacedFlag(fp, hostFlagRecords)) {
            hostFlagRecords.push({ fp, isUltra: true, fanIdx: i });
          } else {
            // Avoid shoulder-to-shoulder flag clipping/Z-fighting by switching crowded neighbor to a raised scarf
            hostScarfRecords.push({ fp, isUltra: true, fanIdx: i });
          }
        } else if (fp.hasScarf) {
          hostScarfRecords.push({ fp, isUltra: true, fanIdx: i });
        }
      }
      for (let i = 0; i < regularFans.length; i++) {
        const fp = regularFans[i];
        if (fp.hasFlag) {
          if (fp.isAway) {
            if (!isTooCloseToPlacedFlag(fp, awayFlagRecords)) {
              awayFlagRecords.push({ fp, isUltra: false, fanIdx: i });
            } else {
              awayScarfRecords.push({ fp, isUltra: false, fanIdx: i });
            }
          } else {
            if (!isTooCloseToPlacedFlag(fp, hostFlagRecords)) {
              hostFlagRecords.push({ fp, isUltra: false, fanIdx: i });
            } else {
              hostScarfRecords.push({ fp, isUltra: false, fanIdx: i });
            }
          }
        } else if (fp.hasScarf) {
          if (fp.isAway) awayScarfRecords.push({ fp, isUltra: false, fanIdx: i });
          else hostScarfRecords.push({ fp, isUltra: false, fanIdx: i });
        }
      }

      const maxTexAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const FLAG_CLOTH_ATTACH_Y = 1.44;

      const buildFlagGroup = (
        records: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[],
        priHex: string,
        secHex: string
      ) => {
        const anchors: { x: number; y: number; z: number; rotY: number; tilt: number; phase: number; isUltra: boolean; fanIdx: number; isAway: boolean }[] = [];
        if (records.length === 0) {
          return {
            clothInst: null as THREE.InstancedMesh | null,
            poleInst: null as THREE.InstancedMesh | null,
            anchors,
            clothTex: null as THREE.CanvasTexture | null,
          };
        }
        // Slender flagpole pivoted at its base (fan's raised hand), spanning y = 0..1.72
        const poleGeo = new THREE.CylinderGeometry(0.022, 0.03, 1.72, 6);
        poleGeo.translate(0, 0.86, 0);
        const poleMat = new THREE.MeshBasicMaterial({ color: '#E2E8F0' });
        const pInst = new THREE.InstancedMesh(poleGeo, poleMat, records.length);

        // Two-tone striped cloth flag pivoted cleanly at its left sleeve (x = +0.015 hugs the pole surface)
        // Attached rigidly in pole-local space at y = FLAG_CLOTH_ATTACH_Y so it can never detach or drift!
        const clothGeo = new THREE.BoxGeometry(0.76, 0.48, 0.032);
        clothGeo.translate(0.395, 0, 0);
        const clothTex = createStripedFlagTexture(priHex, secHex);
        clothTex.anisotropy = maxTexAnisotropy;
        const clothMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', map: clothTex });
        const cInst = new THREE.InstancedMesh(clothGeo, clothMat, records.length);

        for (let i = 0; i < records.length; i++) {
          const { fp, isUltra, fanIdx } = records[i];
          const sideX = Math.cos(fp.rotY) * 0.24;
          const sideZ = -Math.sin(fp.rotY) * 0.24;
          const heightStagger = ((i % 3) - 1) * 0.09;
          const fx = fp.x + sideX;
          const fy = fp.y + 0.36 * fp.heightScale + heightStagger;
          const fz = fp.z + sideZ;
          const clampedTilt = Math.max(-0.18, Math.min(0.18, fp.flagTilt));

          anchors.push({
            x: fx,
            y: fy,
            z: fz,
            rotY: fp.rotY,
            tilt: clampedTilt,
            phase: fp.phase,
            isUltra,
            fanIdx,
            isAway: fp.isAway,
          });

          flagPoleDummy.position.set(fx, fy, fz);
          flagPoleDummy.rotation.set(0.10, fp.rotY, clampedTilt);
          flagPoleDummy.scale.set(1, 1, 1);
          flagPoleDummy.updateMatrix();
          pInst.setMatrixAt(i, flagPoleDummy.matrix);

          flagClothLocalDummy.position.set(0, FLAG_CLOTH_ATTACH_Y, 0);
          flagClothLocalDummy.rotation.set(0, 0, 0);
          flagClothLocalDummy.scale.set(1, 1, 1);
          flagClothLocalDummy.updateMatrix();
          flagClothWorldMat.multiplyMatrices(flagPoleDummy.matrix, flagClothLocalDummy.matrix);
          cInst.setMatrixAt(i, flagClothWorldMat);
        }

        pInst.instanceMatrix.needsUpdate = true;
        cInst.instanceMatrix.needsUpdate = true;
        pInst.frustumCulled = false;
        cInst.frustumCulled = false;
        stadiumGroup.add(pInst);
        stadiumGroup.add(cInst);
        return { clothInst: cInst, poleInst: pInst, anchors, clothTex };
      };

      const hostFlagsBuilt = buildFlagGroup(
        hostFlagRecords,
        hostPalette.flagPrimaryHex,
        hostPalette.flagSecondaryHex
      );
      flagInst = hostFlagsBuilt.clothInst;
      flagPoleInst = hostFlagsBuilt.poleInst;
      flagAnchors = hostFlagsBuilt.anchors;
      hostFlagTexRef = hostFlagsBuilt.clothTex;
      hostFlagCanvasRef = hostFlagsBuilt.clothTex ? (hostFlagsBuilt.clothTex.image as HTMLCanvasElement) : null;

      const awayFlagsBuilt = buildFlagGroup(
        awayFlagRecords,
        awayPalette.flagPrimaryHex,
        awayPalette.flagSecondaryHex
      );
      awayFlagInst = awayFlagsBuilt.clothInst;
      awayFlagPoleInst = awayFlagsBuilt.poleInst;
      awayFlagAnchors = awayFlagsBuilt.anchors;
      awayFlagTexRef = awayFlagsBuilt.clothTex;
      awayFlagCanvasRef = awayFlagsBuilt.clothTex ? (awayFlagsBuilt.clothTex.image as HTMLCanvasElement) : null;

      // Raised Overhead Striped Club Scarves (held wide above heads by mini-ultra supporters!)
      const buildScarfGroup = (
        records: { fp: FanInstanceRecord; isUltra: boolean; fanIdx: number }[],
        priHex: string,
        secHex: string
      ) => {
        const anchors: { x: number; y: number; z: number; rotY: number; phase: number; isUltra: boolean; fanIdx: number; isAway: boolean }[] = [];
        if (records.length === 0) {
          return { mesh: null as THREE.InstancedMesh | null, anchors, scarfTex: null as THREE.CanvasTexture | null };
        }
        const scarfGeo = new THREE.BoxGeometry(0.84, 0.19, 0.056);
        const scarfTex = createStripedScarfTexture(priHex, secHex);
        scarfTex.anisotropy = maxTexAnisotropy;
        const scarfMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', map: scarfTex });
        const sInst = new THREE.InstancedMesh(scarfGeo, scarfMat, records.length);

        for (let i = 0; i < records.length; i++) {
          const { fp, isUltra, fanIdx } = records[i];
          const sy = fp.y + 0.84 * fp.heightScale;
          anchors.push({
            x: fp.x,
            y: sy,
            z: fp.z,
            rotY: fp.rotY,
            phase: fp.phase,
            isUltra,
            fanIdx,
            isAway: fp.isAway,
          });
          scarfDummy.position.set(fp.x, sy, fp.z);
          scarfDummy.rotation.set(0.08, fp.rotY, 0);
          scarfDummy.scale.set(1, 1, 1);
          scarfDummy.updateMatrix();
          sInst.setMatrixAt(i, scarfDummy.matrix);
        }
        sInst.instanceMatrix.needsUpdate = true;
        sInst.frustumCulled = false;
        stadiumGroup.add(sInst);
        return { mesh: sInst, anchors, scarfTex };
      };

      const hostScarvesBuilt = buildScarfGroup(
        hostScarfRecords,
        hostPalette.flagPrimaryHex,
        hostPalette.flagSecondaryHex
      );
      scarfInst = hostScarvesBuilt.mesh;
      scarfAnchors = hostScarvesBuilt.anchors;
      hostScarfTexRef = hostScarvesBuilt.scarfTex;
      hostScarfCanvasRef = hostScarvesBuilt.scarfTex ? (hostScarvesBuilt.scarfTex.image as HTMLCanvasElement) : null;

      const awayScarvesBuilt = buildScarfGroup(
        awayScarfRecords,
        awayPalette.flagPrimaryHex,
        awayPalette.flagSecondaryHex
      );
      awayScarfInst = awayScarvesBuilt.mesh;
      awayScarfAnchors = awayScarvesBuilt.anchors;
      awayScarfTexRef = awayScarvesBuilt.scarfTex;
      awayScarfCanvasRef = awayScarvesBuilt.scarfTex ? (awayScarvesBuilt.scarfTex.image as HTMLCanvasElement) : null;

      // Expose deterministic regional mini-ultra telemetry on canvas dataset for verification
      renderer.domElement.dataset.ultraCulture = hostUltraProfile.tier;
      renderer.domElement.dataset.ultraCountry = hostUltraProfile.countryCode;
      renderer.domElement.dataset.ultraFans = String(ultrasFans.length);
      renderer.domElement.dataset.ultraFlags = String(flagAnchors.length + awayFlagAnchors.length);
      renderer.domElement.dataset.ultraScarves = String(scarfAnchors.length + awayScarfAnchors.length);

      // Dedicated Twirling Rally Towels / Handball Clappers Pool (pops up across lower bowl on excitement spikes!)
      const clapperPool: { fp: FanInstanceRecord; fanIdx: number }[] = [];
      for (let i = 0; i < regularFans.length; i++) {
        const fp = regularFans[i];
        if (!fp.hasFlag && !fp.isAway && i % 3 === 0 && clapperPool.length < 220) {
          clapperPool.push({ fp, fanIdx: i });
        }
      }
      if (clapperPool.length > 0 && model.showCrowdFlags) {
        const clapGeo = new THREE.BoxGeometry(0.46, 0.16, 0.08);
        const clapMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
        const cInst = new THREE.InstancedMesh(clapGeo, clapMat, clapperPool.length);
        for (let i = 0; i < clapperPool.length; i++) {
          const { fp, fanIdx } = clapperPool[i];
          const cx = fp.x - Math.cos(fp.rotY) * 0.24;
          const cy = fp.y + 0.76 * fp.heightScale;
          const cz = fp.z + Math.sin(fp.rotY) * 0.24;
          clapperAnchors.push({ x: cx, y: cy, z: cz, rotY: fp.rotY, phase: fp.phase, fanIdx, isAway: fp.isAway });
          clapperDummy.position.set(cx, cy, cz);
          clapperDummy.scale.set(0.001, 0.001, 0.001);
          clapperDummy.updateMatrix();
          cInst.setMatrixAt(i, clapperDummy.matrix);
          cInst.setColorAt(i, i % 2 === 0 ? hostWhiteCol : hostLightCol);
        }
        cInst.instanceMatrix.needsUpdate = true;
        if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
        cInst.frustumCulled = false;
        clapperInst = cInst;
        stadiumGroup.add(cInst);
      }

      // 9b. Consistent Arena Life: Clean Instanced Lower + Upper Aisle Staircases, Exterior Concessions & Moving Fans
      {
        const lifeLayout = buildArenaLifeLayout({
          bowlGeometry: geomStyle,
          capacity: model.capacity,
          scaleTierId: tier.id,
          lowerRows,
          upperRows,
          endLowerRows,
          rowStepH,
          upperRowStepH,
          rowStepD,
          pitElevOffset: lifePitElevOffset,
          baseRx: lifeBaseRx,
          baseRz: lifeBaseRz,
          stepDr: lifeStepDr,
          concRx: lifeConcRx,
          concRz: lifeConcRz,
          upperStartRx: lifeUpperStartRx,
          upperStartRz: lifeUpperStartRz,
          upperStartY: lifeUpperStartY,
          concourseDepth: symDims.concourseDepth,
          concourseRise: symDims.concourseRise,
          crownRx: lifeCrownRx,
          crownRz: lifeCrownRz,
          crownY: lifeCrownY,
          rimTopY: lifeRimTopY,
          innerZ,
          innerX,
          sidelineSpan: COURT_LENGTH + 6,
          endzoneSpan: COURT_WIDTH + 4,
          filledCorners: features.filledCorners,
          northCrownDist: lifeNorthCrownDist,
          northWallTopY: lifeNorthWallTopY,
          southCrownDist: lifeSouthCrownDist,
          westCrownDist: lifeWestCrownDist,
          westWallTopY: lifeWestWallTopY,
          eastCrownDist: lifeEastCrownDist,
          eastWallTopY: lifeEastWallTopY,
          occupancyRatio: shouldRenderCrowd ? effectiveOccupancy : 0,
          seed: Math.round(model.capacity * 0.53) + p.hostClubName.length * 31,
        });

        // Clean architectural concrete/stone aisle staircase treads + crisp subtle nosings (InstancedMesh for ultra-clean look & zero draw-call bloat)
        let totalTreads = 0;
        let totalNosings = 0;
        for (const fl of lifeLayout.stairFlights) {
          const steps = Math.max(4, fl.treadCount);
          totalTreads += steps;
          totalNosings += Math.ceil(steps / 2);
        }
        if (totalTreads > 0) {
          const treadGeo = new THREE.BoxGeometry(1.12, 0.14, 0.86);
          const treadMat = makeToonMat('#94A3B8');
          const treadInst = new THREE.InstancedMesh(treadGeo, treadMat, totalTreads);
          const nosingGeo = new THREE.BoxGeometry(1.06, 0.04, 0.12);
          const nosingMat = new THREE.MeshBasicMaterial({ color: '#E2E8F0' });
          const nosingInst = new THREE.InstancedMesh(nosingGeo, nosingMat, Math.max(1, totalNosings));

          let tIdx = 0;
          let nIdx = 0;
          for (const fl of lifeLayout.stairFlights) {
            const steps = Math.max(4, fl.treadCount);
            for (let s = 0; s < steps; s++) {
              const frac = (s + 0.5) / steps;
              const tx = fl.startX + (fl.endX - fl.startX) * frac;
              const ty = fl.startY + (fl.endY - fl.startY) * frac;
              const tz = fl.startZ + (fl.endZ - fl.startZ) * frac;

              dummy.position.set(tx, ty + 0.01, tz);
              dummy.rotation.set(0, fl.yaw, 0);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              treadInst.setMatrixAt(tIdx++, dummy.matrix);

              if (s % 2 === 0 && nIdx < totalNosings) {
                dummy.position.set(tx, ty + 0.09, tz);
                dummy.rotation.set(0, fl.yaw, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                nosingInst.setMatrixAt(nIdx++, dummy.matrix);
              }
            }
          }
          treadInst.instanceMatrix.needsUpdate = true;
          treadInst.computeBoundingSphere();
          nosingInst.instanceMatrix.needsUpdate = true;
          nosingInst.computeBoundingSphere();
          stadiumGroup.add(treadInst);
          if (nIdx > 0) stadiumGroup.add(nosingInst);
        }

        // Exterior Under-Stand Concourse Pavilions sitting outside the outer stand walls on paved ground plazas
        const plazaPadMat = makeToonMat('#CBD5E1');
        const underStandArchMat = makeToonMat('#111827');
        const archFrameMat = makeToonMat('#334155');
        const bollardMat = makeToonMat('#64748B');
        const boothShellMat = makeToonMat('#1E293B');
        const boothGlowMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });
        const counterMat = makeToonMat('#F8FAFC');
        const awningPriMat = makeToonMat(isNeutralVenue ? '#1E293B' : hostPrimary);
        const awningWhiteMat = makeToonMat('#FFFFFF');
        const vendorApronMat = makeToonMat('#0F172A');
        const vendorHeadMat = makeToonMat('#E5B58B');
        const tableTopMat = makeToonMat('#F1F5F9');

        for (const booth of lifeLayout.concessionBooths) {
          const bg = new THREE.Group();
          bg.position.set(booth.x, booth.y, booth.z);
          bg.rotation.y = booth.yaw;
          const bDepth = Math.min(1.85, booth.depth);
          const dW = booth.deckWidth;
          const dD = booth.deckDepth;

          // Paved exterior concourse patio slab flush on the arena outer promenade
          const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(dW, 0.16, dD), plazaPadMat);
          plazaPad.position.set(0, -0.02, 0.55);
          addInkEdges(plazaPad, 26, '#090D16', 0.8);
          bg.add(plazaPad);

          // Architectural Under-Stand Entry Archway & Overhang Canopy behind the concession connecting into the stands
          const archFrame = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width + 1.35, 3.05, 0.55),
            archFrameMat
          );
          archFrame.position.set(0, 1.52, -1.55);
          addInkEdges(archFrame, 26, '#090D16', 0.8);
          bg.add(archFrame);

          const archPortal = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width + 0.5, 2.25, 0.62),
            underStandArchMat
          );
          archPortal.position.set(0, 1.15, -1.55);
          bg.add(archPortal);

          // Subtle perimeter bollards marking the exterior fan plaza edge
          for (const bx of [-dW * 0.44, dW * 0.44]) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.68, 8), bollardMat);
            bollard.position.set(bx, 0.36, 0.55 + dD * 0.44);
            addInkEdges(bollard, 28, '#090D16', 0.7);
            bg.add(bollard);
          }

          // Main Concession Pavilion Shell sitting cleanly on the exterior concourse plaza
          const shell = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width, 2.35, bDepth),
            boothShellMat
          );
          shell.position.set(0, 1.24, -0.35);
          addInkEdges(shell, 26, '#090D16', 0.85);
          bg.add(shell);

          // Warm glowing concession interior alcove
          const interiorBack = new THREE.Mesh(
            new THREE.PlaneGeometry(booth.width - 0.36, 1.48),
            boothGlowMat
          );
          interiorBack.position.set(0, 1.28, -0.35 + bDepth * 0.5 + 0.03);
          bg.add(interiorBack);

          // Bright serving counter + accent trim
          const counter = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width - 0.1, 0.78, 0.62),
            counterMat
          );
          counter.position.set(0, 0.44, -0.35 + bDepth * 0.5 + 0.24);
          addInkEdges(counter, 26, '#090D16', 0.8);
          bg.add(counter);

          const counterTrim = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width - 0.08, 0.16, 0.66),
            new THREE.MeshBasicMaterial({ color: booth.accentHex })
          );
          counterTrim.position.set(0, 0.84, -0.35 + bDepth * 0.5 + 0.24);
          bg.add(counterTrim);

          // Stylized concession staff behind the illuminated serving counter
          const staffXs = booth.width < 4.5 ? [0] : [-booth.width * 0.22, booth.width * 0.22];
          for (const vx of staffXs) {
            const vBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.32), vendorApronMat);
            vBody.position.set(vx, 1.02, -0.35 + bDepth * 0.5 - 0.06);
            bg.add(vBody);
            const vHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 7), vendorHeadMat);
            vHead.position.set(vx, 1.5, -0.35 + bDepth * 0.5 - 0.06);
            bg.add(vHead);
          }

          // Bold Striped Awning Canopy projecting cleanly over the exterior serving counter
          const stripeCount = booth.width < 4.5 ? 5 : 7;
          const stripeW = (booth.width + 0.3) / stripeCount;
          for (let st = 0; st < stripeCount; st++) {
            const stripe = new THREE.Mesh(
              new THREE.BoxGeometry(stripeW - 0.02, 0.16, 1.15),
              st % 2 === 0 ? awningPriMat : awningWhiteMat
            );
            stripe.position.set(
              -(booth.width + 0.3) * 0.5 + (st + 0.5) * stripeW,
              2.04,
              -0.35 + bDepth * 0.5 + 0.44
            );
            stripe.rotation.x = 0.24;
            addInkEdges(stripe, 28, '#090D16', 0.72);
            bg.add(stripe);
          }

          // Crisp Glowing Rooftop Marquee Sign ("PRETZEL & GRILL", "ARENA DRINKS", "CLUB FAN SHOP", "SNACK BAR", etc.)
          const signTex = createConcessionSignTexture(booth.title, booth.accentHex);
          const signMesh = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width + 0.16, 0.76, 0.22),
            [
              boothShellMat,
              boothShellMat,
              boothShellMat,
              boothShellMat,
              new THREE.MeshBasicMaterial({ map: signTex }),
              new THREE.MeshBasicMaterial({ map: signTex }),
            ]
          );
          signMesh.position.set(0, 2.72, -0.35 + bDepth * 0.32);
          addInkEdges(signMesh, 26, '#090D16', 0.85);
          bg.add(signMesh);

          // Scaled exterior high-top bistro tables on the patio in front of the kiosk
          const tableXs =
            booth.bistroCount <= 1
              ? [0]
              : booth.bistroCount === 2
              ? [-dW * 0.32, dW * 0.32]
              : [-dW * 0.35, 0, dW * 0.35];
          for (const tx of tableXs) {
            const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.78, 8), archFrameMat);
            tLeg.position.set(tx, 0.44, 1.72);
            bg.add(tLeg);
            const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.1, 12), tableTopMat);
            tTop.position.set(tx, 0.86, 1.72);
            addInkEdges(tTop, 26, '#090D16', 0.7);
            bg.add(tTop);
          }

          stadiumGroup.add(bg);
        }

        // Architectural Exterior Arena Entrance Portals (Grand Canopies, Illuminated Glass Vestibules, Welcome Carpets & Turnstiles)
        const gateStoneMat = makeToonMat('#E2E8F0');
        const gatePierMat = makeToonMat('#1E293B');
        const gateCanopyMat = makeToonMat('#0F172A');
        const gateGlassMat = new THREE.MeshBasicMaterial({ color: '#FEF9C3' });
        const gateMullionMat = makeToonMat('#334155');
        const gateAccentMat = new THREE.MeshBasicMaterial({
          color: isNeutralVenue ? '#F59E0B' : hostPrimary,
        });
        const gateCarpetMat = makeToonMat(isNeutralVenue ? '#1E3A8A' : hostPrimary);
        const gateTurnstileMat = makeToonMat('#94A3B8');
        const gateLedGreenMat = new THREE.MeshBasicMaterial({ color: '#34D399' });
        const gateSoffitMat = new THREE.MeshBasicMaterial({ color: '#E0F2FE' });

        for (const gate of lifeLayout.entranceGates) {
          const gg = new THREE.Group();
          gg.position.set(gate.x, gate.y, gate.z);
          gg.rotation.y = gate.yaw;

          const gW = gate.width;
          const gH = gate.height;
          const gD = gate.depth;
          const apronW = gW + (gate.isGrand ? 3.2 : 2.2);
          const apronD = gate.isGrand ? 5.2 : 4.4;

          // 1. Wide Paved Arrival Plaza Apron flush on the outer concourse
          const apron = new THREE.Mesh(new THREE.BoxGeometry(apronW, 0.16, apronD), gateStoneMat);
          apron.position.set(0, -0.02, 1.35);
          addInkEdges(apron, 26, '#090D16', 0.78);
          gg.add(apron);

          // 2. Club-Colored Arrival Welcome Carpet leading straight into the doors
          const carpet = new THREE.Mesh(
            new THREE.BoxGeometry(gW * 0.62, 0.04, apronD - 0.55),
            gateCarpetMat
          );
          carpet.position.set(0, 0.08, 1.45);
          gg.add(carpet);

          // 3. Structural Vestibule Housing anchored cleanly back into the arena facade
          const vestibule = new THREE.Mesh(
            new THREE.BoxGeometry(gW, gH, gD),
            gatePierMat
          );
          vestibule.position.set(0, gH * 0.5, -gD * 0.35);
          addInkEdges(vestibule, 26, '#090D16', 0.85);
          gg.add(vestibule);

          // 4. Illuminated Glass Atrium Entry Doors + crisp dark architectural mullions
          const glassW = gW - 1.25;
          const glassH = gH - 0.75;
          const glassFrontZ = -gD * 0.35 + gD * 0.5 + 0.04;
          const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(glassW, glassH), gateGlassMat);
          glassPane.position.set(0, glassH * 0.5 + 0.08, glassFrontZ);
          gg.add(glassPane);

          const doorBays = gate.isGrand ? 4 : 3;
          for (let m = 0; m <= doorBays; m++) {
            const mx = -glassW * 0.5 + (m / doorBays) * glassW;
            const mullion = new THREE.Mesh(
              new THREE.BoxGeometry(0.12, glassH, 0.12),
              gateMullionMat
            );
            mullion.position.set(mx, glassH * 0.5 + 0.08, glassFrontZ + 0.03);
            gg.add(mullion);
          }
          // Transom horizontal crossbar above door height
          const transom = new THREE.Mesh(
            new THREE.BoxGeometry(glassW + 0.1, 0.14, 0.12),
            gateMullionMat
          );
          transom.position.set(0, glassH * 0.68, glassFrontZ + 0.03);
          gg.add(transom);

          // 5. Flanking Architectural Gate Columns supporting the cantilevered canopy
          const canopyD = gate.isGrand ? 3.2 : 2.6;
          const canopyW = gW + (gate.isGrand ? 1.8 : 1.2);
          const canopyFrontZ = glassFrontZ + canopyD - 0.35;
          for (const side of [-1, 1]) {
            const colX = side * (gW * 0.5 + 0.25);
            const pillar = new THREE.Mesh(
              new THREE.BoxGeometry(0.46, gH + 0.15, 0.46),
              gateMullionMat
            );
            pillar.position.set(colX, (gH + 0.15) * 0.5, canopyFrontZ - 0.35);
            addInkEdges(pillar, 26, '#090D16', 0.8);
            gg.add(pillar);

            // Arrival plaza wayfinding beacon bollard at the outer corners
            const beacon = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.17, 0.92, 8),
              gatePierMat
            );
            beacon.position.set(side * (apronW * 0.44), 0.46, 1.35 + apronD * 0.43);
            addInkEdges(beacon, 28, '#090D16', 0.7);
            gg.add(beacon);

            const beaconCap = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.14, 0.14, 8),
              gateAccentMat
            );
            beaconCap.position.set(side * (apronW * 0.44), 0.96, 1.35 + apronD * 0.43);
            gg.add(beaconCap);
          }

          // 6. Cantilevered Architectural Entrance Canopy + Glowing Club Accent Fascia + Soffit Light
          const canopyH = gate.isGrand ? 0.52 : 0.42;
          const canopy = new THREE.Mesh(
            new THREE.BoxGeometry(canopyW, canopyH, canopyD),
            gateCanopyMat
          );
          canopy.position.set(0, gH + canopyH * 0.45, glassFrontZ + canopyD * 0.5 - 0.35);
          addInkEdges(canopy, 26, '#090D16', 0.85);
          gg.add(canopy);

          const canopyTrim = new THREE.Mesh(
            new THREE.BoxGeometry(canopyW + 0.08, 0.16, canopyD + 0.08),
            gateAccentMat
          );
          canopyTrim.position.set(0, gH + canopyH * 0.45, glassFrontZ + canopyD * 0.5 - 0.35);
          gg.add(canopyTrim);

          const soffitStrip = new THREE.Mesh(
            new THREE.BoxGeometry(gW - 0.6, 0.05, canopyD * 0.55),
            gateSoffitMat
          );
          soffitStrip.position.set(0, gH + 0.02, glassFrontZ + canopyD * 0.42 - 0.25);
          gg.add(soffitStrip);

          // 7. Illuminated Gate Marquee Sign ("GATE A · MAIN ENTRANCE", "GATE B · EAST GATE", etc.)
          const gateSignTex = createEntranceGateSignTexture(
            gate.gateCode,
            gate.label,
            isNeutralVenue ? '#F59E0B' : hostPrimary
          );
          const signW = Math.min(canopyW - 0.3, gate.isGrand ? 6.8 : 5.4);
          const signH = gate.isGrand ? 1.02 : 0.88;
          const gateSign = new THREE.Mesh(
            new THREE.BoxGeometry(signW, signH, 0.24),
            [
              gateCanopyMat,
              gateCanopyMat,
              gateCanopyMat,
              gateCanopyMat,
              new THREE.MeshBasicMaterial({ map: gateSignTex }),
              new THREE.MeshBasicMaterial({ map: gateSignTex }),
            ]
          );
          gateSign.position.set(0, gH + canopyH + signH * 0.45, canopyFrontZ - 0.12);
          addInkEdges(gateSign, 26, '#090D16', 0.85);
          gg.add(gateSign);

          // 8. Row of Metallic Ticket Turnstile Stanchions with Emerald Access LEDs
          const tCount = Math.max(2, gate.turnstileCount);
          const tSpan = gW - 1.3;
          for (let ti = 0; ti < tCount; ti++) {
            const tx =
              tCount > 1 ? -tSpan * 0.5 + (ti / (tCount - 1)) * tSpan : 0;
            const stanchion = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, 0.82, 0.54),
              gateTurnstileMat
            );
            stanchion.position.set(tx, 0.45, glassFrontZ + 1.25);
            addInkEdges(stanchion, 26, '#090D16', 0.65);
            gg.add(stanchion);

            const ledDot = new THREE.Mesh(
              new THREE.BoxGeometry(0.14, 0.08, 0.14),
              gateLedGreenMat
            );
            ledDot.position.set(tx, 0.89, glassFrontZ + 1.42);
            gg.add(ledDot);
          }

          stadiumGroup.add(gg);
        }

        renderer.domElement.dataset.concessionsCount = String(lifeLayout.concessionBooths.length);
        renderer.domElement.dataset.entrancesCount = String(lifeLayout.entranceGates.length);

        // Mid-Tier Concourse Sponsor Fascia Boards (signed sponsors + kit maker clearly visible around bowl)
        const bannerFrameMat = makeToonMat('#0D1320');
        const cachedBannerMats = sponsorPanels.map((panel) => {
          const tex = createConcourseSponsorTexture(panel);
          return new THREE.MeshBasicMaterial({ map: tex });
        });
        for (const banner of lifeLayout.concourseBanners) {
          const faceMat = cachedBannerMats[banner.panelIndex % cachedBannerMats.length];
          const bMesh = new THREE.Mesh(
            new THREE.BoxGeometry(banner.width, banner.height, 0.18),
            [bannerFrameMat, bannerFrameMat, bannerFrameMat, bannerFrameMat, faceMat, faceMat]
          );
          bMesh.position.set(banner.x, banner.y, banner.z);
          bMesh.rotation.y = banner.yaw;
          addInkEdges(bMesh, 26, '#090D16', 0.75);
          stadiumGroup.add(bMesh);
        }

        // Animated Moving Fans (Stair Walkers, Indoor Concourse Strollers, Concession Walkers & Patrons)
        renderer.domElement.dataset.lifeAgentsCount = String(
          shouldRenderCrowd ? lifeLayout.agents.length : 0
        );
        if (shouldRenderCrowd && lifeLayout.agents.length > 0) {
          lifeAgents = lifeLayout.agents;
          const lifeTorsoGeo = new THREE.BoxGeometry(0.58, 0.7, 0.44);
          const lifeHeadGeo = new THREE.SphereGeometry(0.24, 9, 8);
          const lifeCupGeo = new THREE.CylinderGeometry(0.1, 0.075, 0.26, 7);
          const ltMat = makeToonMat('#FFFFFF');
          const lhMat = makeToonMat('#FFFFFF');
          const lcMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });

          const tInst = new THREE.InstancedMesh(lifeTorsoGeo, ltMat, lifeAgents.length);
          const hInst = new THREE.InstancedMesh(lifeHeadGeo, lhMat, lifeAgents.length);
          const cupOwnerIndices: number[] = [];

          for (let i = 0; i < lifeAgents.length; i++) {
            const ag = lifeAgents[i];
            const pose = evaluateArenaLifeAgent(ag, 0.2);
            const agentIsAway = isNeutralVenue ? pose.x >= 0 : ag.isAwayFan;
            const torsoCol = agentIsAway
              ? ag.jerseyVariant % 3 === 0
                ? visSecCol
                : ag.jerseyVariant % 3 === 1
                ? visDeepCol
                : visPriCol
              : hostPalette.isLightPrimary
              ? ag.jerseyVariant % 2 === 0
                ? hostPriCol
                : hostSecCol
              : ag.jerseyVariant === 0
              ? hostPriCol
              : ag.jerseyVariant === 1
              ? hostDeepCol
              : ag.jerseyVariant === 2
              ? hostWhiteCol
              : ag.jerseyVariant === 3
              ? hostLightCol
              : hostSecCol;
            const headCol = skinColors[ag.skinVariant % skinColors.length];

            lifeDummy.position.set(pose.x, pose.y + 0.37 * ag.heightScale, pose.z);
            lifeDummy.rotation.set(0, pose.rotY, 0);
            lifeDummy.scale.set(1, ag.heightScale, 1);
            lifeDummy.updateMatrix();
            tInst.setMatrixAt(i, lifeDummy.matrix);
            tInst.setColorAt(i, torsoCol);

            lifeDummy.position.set(pose.x, pose.y + 0.86 * ag.heightScale, pose.z);
            lifeDummy.rotation.set(0, pose.rotY, 0);
            lifeDummy.scale.set(1, 1, 1);
            lifeDummy.updateMatrix();
            hInst.setMatrixAt(i, lifeDummy.matrix);
            hInst.setColorAt(i, headCol);

            if (ag.holdingCup) {
              cupOwnerIndices.push(i);
            }
          }

          tInst.instanceMatrix.needsUpdate = true;
          if (tInst.instanceColor) tInst.instanceColor.needsUpdate = true;
          tInst.frustumCulled = false;
          hInst.instanceMatrix.needsUpdate = true;
          if (hInst.instanceColor) hInst.instanceColor.needsUpdate = true;
          hInst.frustumCulled = false;

          lifeTorsoInst = tInst;
          lifeHeadInst = hInst;
          stadiumGroup.add(tInst);
          stadiumGroup.add(hInst);

          if (cupOwnerIndices.length > 0) {
            lifeCupIndices = cupOwnerIndices;
            const cInst = new THREE.InstancedMesh(lifeCupGeo, lcMat, cupOwnerIndices.length);
            const cupColors = [
              new THREE.Color('#FACC15'),
              new THREE.Color('#EF4444'),
              new THREE.Color('#38BDF8'),
              new THREE.Color('#F8FAFC'),
            ];
            for (let ci = 0; ci < cupOwnerIndices.length; ci++) {
              const ownerIdx = cupOwnerIndices[ci];
              const ag = lifeAgents[ownerIdx];
              const pose = evaluateArenaLifeAgent(ag, 0.2);
              const sideX = Math.cos(pose.rotY) * 0.3;
              const sideZ = -Math.sin(pose.rotY) * 0.3;
              lifeDummy.position.set(pose.x + sideX, pose.y + 0.48 * ag.heightScale, pose.z + sideZ);
              lifeDummy.rotation.set(0, pose.rotY, 0);
              lifeDummy.scale.set(1, 1, 1);
              lifeDummy.updateMatrix();
              cInst.setMatrixAt(ci, lifeDummy.matrix);
              cInst.setColorAt(ci, cupColors[ci % cupColors.length]);
            }
            cInst.instanceMatrix.needsUpdate = true;
            if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
            cInst.frustumCulled = false;
            lifeCupInst = cInst;
            stadiumGroup.add(cInst);
          }
        }
      }

      // 10. Live Camera Flashes in the Stands (only when fans are present!)
      const allOccupiedFans = [...regularFans, ...ultrasFans];
      if (allOccupiedFans.length >= 16 && shouldRenderCrowd && !p.isEmptyInfrastructure) {
        const flashCount = Math.min(22, Math.floor(allOccupiedFans.length / 10));
        const flashGeo = new THREE.OctahedronGeometry(0.32, 0);
        const flashMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
        const flashInst = new THREE.InstancedMesh(flashGeo, flashMat, flashCount);
        for (let i = 0; i < flashCount; i++) {
          const pick = allOccupiedFans[(i * 37 + 11) % allOccupiedFans.length];
          flashAnchors.push({
            x: pick.x,
            y: pick.y + 0.64,
            z: pick.z,
            phase: (i * 0.63) % 3.2,
            period: 2.2 + (i % 5) * 0.55,
          });
          flashDummy.position.set(pick.x, pick.y + 0.64, pick.z);
          flashDummy.scale.set(0.001, 0.001, 0.001);
          flashDummy.updateMatrix();
          flashInst.setMatrixAt(i, flashDummy.matrix);
        }
        flashInst.instanceMatrix.needsUpdate = true;
        flashInstancedMesh = flashInst;
        stadiumGroup.add(flashInst);
      }

      // Apply exact live attendance fill over the deterministically ordered crowd & cache this real 3D arena
      const initModel = p.arenaModel;
      const initVenueMode: 'home' | 'away' | 'neutral' = p.venueMode ?? (p.isHomeGame ? 'home' : 'away');
      const initSponsorSig = p.sponsors.map((s) => s.name).join('|');
      lastAppliedSkinSig = [
        p.venueName || '', p.hostClubName, p.hostClubCode, p.visitorClubName, p.visitorClubCode,
        initModel.resolvedApronHex || '', initModel.resolvedCreaseHex || '',
        initModel.resolvedCenterCircleHex || '', initModel.resolvedSeatHex || '',
        p.hostPrimaryHex, p.hostSecondaryHex, p.visitorPrimaryHex, p.visitorSecondaryHex,
        p.hostKit.primary, p.hostKit.secondary, p.hostKit.shorts, p.hostKit.pattern, p.hostKit.accent,
        p.visitorKit.primary, p.visitorKit.secondary, p.visitorKit.shorts, p.visitorKit.pattern, p.visitorKit.accent,
        initVenueMode, p.broadcastAccentHex || '', p.kitMakerLabel || '', initSponsorSig, p.clubLogoUrl || '',
      ].join('|');
      lastSharedKitSig = [
        p.venueName || '', p.hostClubCode, p.visitorClubCode,
        p.hostPrimaryHex, p.visitorPrimaryHex, p.broadcastAccentHex || '',
        p.hostKit.primary, p.hostKit.secondary, p.hostKit.shorts, p.hostKit.pattern, p.hostKit.accent,
        p.visitorKit.primary, p.visitorKit.secondary, p.visitorKit.shorts, p.visitorKit.pattern, p.visitorKit.accent,
      ].join('|');
      applyLiveCrowdFill();
      snapshotActiveStadiumToCache(cacheKey, stageBg);

      // Keep ortho frustum synced with arena scale
      if (isOrthoCameraMode(p.cameraMode)) {
        syncOrthoFrustum(p.cameraMode);
      }
    };

    const buildPlayersAndBall = () => {
      disposeObjectTree(playersGroup, protectedTextures);
      playersGroup.clear();
      hostRigs = [];
      visitorRigs = [];
      refereeRigs = [];
      sprintingKeeperRig = null;
      mopperRigs = [];
      hostOutfieldMatRef = null;
      hostGkMatRef = null;
      hostTorsoCanvasRef = null;
      hostTorsoTexRef = null;
      hostShortsMatRef = null;
      hostSockMatRef = null;
      visTorsoCanvasRef = null;
      visTorsoTexRef = null;
      visShortsMatRef = null;
      visSockMatRef = null;
      visGkMatRef = null;
      ballMesh = null;
      ballTrailMeshes = [];

      const p = propsRef.current;
      if (p.isEmptyInfrastructure) {
        renderer.domElement.dataset.refereesCount = '0';
        return;
      }

      const { tex: hostTorsoTex, canvas: hostTorsoCanvas } = createKitTorsoTexture(p.hostKit);
      const { tex: visTorsoTex, canvas: visTorsoCanvas } = createKitTorsoTexture(p.visitorKit);

      const hostTorsoMat = makeToonMat('#FFFFFF', { map: hostTorsoTex });
      const hostShortsMat = makeToonMat(normalizeHexColor(p.hostKit.shorts, '#18181B'));
      const hostSockMat = makeToonMat(normalizeHexColor(p.hostKit.secondary, '#FFFFFF'));
      const hostGkHex = pickContrastingGkHex(p.hostKit.primary, p.visitorKit.primary, 0);
      const hostGkMat = makeToonMat(hostGkHex);
      hostOutfieldMatRef = hostTorsoMat;
      hostGkMatRef = hostGkMat;
      hostTorsoCanvasRef = hostTorsoCanvas;
      hostTorsoTexRef = hostTorsoTex;
      hostShortsMatRef = hostShortsMat;
      hostSockMatRef = hostSockMat;

      const visTorsoMat = makeToonMat('#FFFFFF', { map: visTorsoTex });
      const visShortsMat = makeToonMat(normalizeHexColor(p.visitorKit.shorts, '#F8FAFC'));
      const visSockMat = makeToonMat(normalizeHexColor(p.visitorKit.accent, '#38BDF8'));
      const visGkHex = pickContrastingGkHex(p.hostKit.primary, p.visitorKit.primary, 1);
      const visGkMat = makeToonMat(visGkHex);
      visTorsoCanvasRef = visTorsoCanvas;
      visTorsoTexRef = visTorsoTex;
      visShortsMatRef = visShortsMat;
      visSockMatRef = visSockMat;
      visGkMatRef = visGkMat;

      for (let i = 0; i < 7; i++) {
        const rig = buildCompositePlayer(
          i === 0 ? hostGkMat : hostTorsoMat,
          hostShortsMat,
          hostSockMat,
          SKIN_TONES[i % SKIN_TONES.length],
          '#FFFFFF',
          toonGradient,
          i === 0
        );
        playersGroup.add(rig.root);
        hostRigs.push(rig);
      }
      for (let i = 0; i < 7; i++) {
        const rig = buildCompositePlayer(
          i === 0 ? visGkMat : visTorsoMat,
          visShortsMat,
          visSockMat,
          SKIN_TONES[(i + 2) % SKIN_TONES.length],
          '#18181B',
          toonGradient,
          i === 0
        );
        playersGroup.add(rig.root);
        visitorRigs.push(rig);
      }

      // Authentic Handball Two-Referee Pair (Court Referee + Goal-Line Referee in high-vis yellow/black)
      const refTorsoMat = makeToonMat('#FACC15');
      const refShortsMat = makeToonMat('#0F172A');
      const refSockMat = makeToonMat('#0F172A');
      for (let r = 0; r < 2; r++) {
        const refRig = buildCompositePlayer(
          refTorsoMat,
          refShortsMat,
          refSockMat,
          SKIN_TONES[(r + 1) % SKIN_TONES.length],
          '#111827',
          toonGradient,
          false
        );
        refRig.root.scale.setScalar(0.96);
        playersGroup.add(refRig.root);
        refereeRigs.push(refRig);
      }
      renderer.domElement.dataset.refereesCount = String(refereeRigs.length);

      // Sprinting Goalkeeper Rig (visible sprinting off to bench during 7v6 empty-net substitution!)
      sprintingKeeperRig = buildCompositePlayer(
        hostGkMat,
        hostShortsMat,
        hostSockMat,
        SKIN_TONES[0],
        '#FFFFFF',
        toonGradient,
        true
      );
      sprintingKeeperRig.root.visible = false;
      playersGroup.add(sprintingKeeperRig.root);

      // Two Courtside Floor Moppers (Wischer) who dart onto both 6m zones during Team Timeouts!
      const mopperShirtMat = makeToonMat('#0EA5E9');
      const mopperPantsMat = makeToonMat('#1E293B');
      const mopStickMat = makeToonMat('#CBD5E1');
      const mopPadMat = makeToonMat('#F8FAFC');
      for (let m = 0; m < 2; m++) {
        const mRoot = new THREE.Group();
        const mBody = new THREE.Group();
        mRoot.add(mBody);
        const mLegs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.24), mopperPantsMat);
        mLegs.position.y = 0.28;
        mBody.add(mLegs);
        const mTorso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.28), mopperShirtMat);
        mTorso.position.y = 0.82;
        mBody.add(mTorso);
        const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.175, 8, 7), makeToonMat(SKIN_TONES[(m + 3) % SKIN_TONES.length]));
        mHead.position.y = 1.26;
        mBody.add(mHead);
        const mopPivot = new THREE.Group();
        mopPivot.position.set(0, 0.84, 0.24);
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), mopStickMat);
        stick.rotation.x = 0.62;
        stick.position.set(0, -0.35, 0.42);
        mopPivot.add(stick);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.28), mopPadMat);
        pad.position.set(0, -0.78, 0.78);
        mopPivot.add(pad);
        mBody.add(mopPivot);
        mRoot.visible = false;
        playersGroup.add(mRoot);
        mopperRigs.push({ root: mRoot, body: mBody, mopPivot });
      }

      ballMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 12, 10),
        makeToonMat('#F59E0B', { emissive: '#F59E0B', emissiveIntensity: 0.3 })
      );
      ballMesh.position.set(0, 1.2, 0);
      playersGroup.add(ballMesh);

      // Sleek 6-dot cel-shaded ball speed trail (visible on 9m rockets, Kempa lobs & fast-break passes!)
      const trailGeo = new THREE.SphereGeometry(0.16, 8, 6);
      for (let i = 0; i < 6; i++) {
        const tMesh = new THREE.Mesh(
          trailGeo,
          new THREE.MeshBasicMaterial({
            color: i < 2 ? '#FEF08A' : '#F59E0B',
            transparent: true,
            opacity: 0.55 - i * 0.08,
            depthWrite: false,
          })
        );
        tMesh.visible = false;
        playersGroup.add(tMesh);
        ballTrailMeshes.push(tMesh);
      }
    };

    let lastDatasetTacticCall = '';
    let lastDatasetDerby = '';
    let lastDatasetEventCue = '';
    const updateMatchAnimation = (elapsedSec: number, updateCrowd = true) => {
      const p = propsRef.current;
      if (p.isEmptyInfrastructure || hostRigs.length < 7 || visitorRigs.length < 7) return;

      const attRatio =
        p.arenaModel.capacity > 0
          ? Math.min(1, p.arenaModel.attendance / p.arenaModel.capacity)
          : 0.7;

      const frame = computeRichHandballFrame(p.tactic, elapsedSec, {
        isSimulatingLive: p.isSimulatingLive,
        attendanceRatio: attRatio,
        stakesBoost: p.stakesBoost ?? 0.14,
        matchdayCall: p.matchdayCall,
        isDerby: p.isDerby,
        opponentPlaystyleId: p.opponentPlaystyleId,
        liveEventCue: p.liveEventCue,
      });

      const nextTacticCall = p.matchdayCall || 'balanced';
      const nextDerby = p.isDerby ? 'true' : 'false';
      const nextEventCue = p.liveEventCue || 'none';
      if (nextTacticCall !== lastDatasetTacticCall) {
        lastDatasetTacticCall = nextTacticCall;
        renderer.domElement.dataset.tacticCall = nextTacticCall;
      }
      if (nextDerby !== lastDatasetDerby) {
        lastDatasetDerby = nextDerby;
        renderer.domElement.dataset.derby = nextDerby;
      }
      if (nextEventCue !== lastDatasetEventCue) {
        lastDatasetEventCue = nextEventCue;
        renderer.domElement.dataset.eventCue = nextEventCue;
      }

      const mapU = (u: number) => u * (COURT_LENGTH / 2);
      const mapV = (v: number) => v * (COURT_WIDTH / 2);
      const ballX = mapU(frame.ballPos[0]);
      const ballY = 0.34 + frame.ballZ * 3.1;
      const ballZ = mapV(frame.ballPos[1]);

      const applyRigPose = (rig: PlayerRig, pose: (typeof frame.home)[number], isHostGkSlot: boolean) => {
        const x = mapU(pose.u);
        const z = mapV(pose.v);
        const jumpY = pose.z * 2.15;
        rig.root.position.set(x, 0, z);
        rig.body.position.y = jumpY;
        rig.body.rotation.x = pose.bodyPitch ?? 0;
        rig.body.rotation.z = pose.bodyRoll ?? 0;

        const shadowScale = Math.max(0.55, 1 - pose.z * 0.42);
        rig.shadow.scale.set(shadowScale, shadowScale, 1);

        rig.root.rotation.y =
          pose.yaw !== undefined
            ? pose.yaw
            : Math.atan2(ballZ - z, ballX - x) + Math.PI / 2;

        const rightArmAng = -pose.armRaise * 2.55;
        const leftArmAng = -(pose.leftArmRaise ?? pose.armRaise * 0.65) * 2.45;
        rig.rightArm.rotation.x = rightArmAng;
        rig.leftArm.rotation.x = leftArmAng;
        rig.rightArm.rotation.z = pose.isCelebrating ? -0.32 : 0;
        rig.leftArm.rotation.z = pose.isCelebrating ? 0.32 : 0;

        const strideAng = (pose.legStride ?? 0) * 0.65;
        rig.leftLeg.rotation.x = strideAng;
        rig.rightLeg.rotation.x = -strideAng;

        // Swap home GK jersey to fluorescent 7v6 Leibchen bib when running 7-on-6 empty-net overload!
        if (isHostGkSlot && hostOutfieldMatRef && hostGkMatRef) {
          rig.torsoMesh.material = pose.isEmptyNetAttacker ? hostOutfieldMatRef : hostGkMatRef;
          if (rig.neonBibMesh) {
            rig.neonBibMesh.visible = Boolean(pose.isEmptyNetAttacker);
          }
        }
      };

      for (let i = 0; i < 7; i++) {
        if (frame.home[i] && hostRigs[i]) {
          applyRigPose(hostRigs[i], frame.home[i], i === 0);
        }
        if (frame.away[i] && visitorRigs[i]) {
          applyRigPose(visitorRigs[i], frame.away[i], false);
        }
      }

      // Animate Two-Referee Tandem (Court Referee + Goal-Line Referee with live passive-play / 2-min / timeout signals!)
      if (frame.referees && refereeRigs.length >= 2) {
        for (let r = 0; r < 2; r++) {
          const rp = frame.referees[r];
          const rig = refereeRigs[r];
          const rx = mapU(rp.u);
          const rz = mapV(rp.v);
          rig.root.position.set(rx, 0, rz);
          rig.root.rotation.y = rp.yaw;
          rig.body.position.y = 0;
          rig.rightArm.rotation.x = -rp.armRaise * 2.55;
          rig.leftArm.rotation.x = -rp.leftArmRaise * 2.45;
          rig.rightArm.rotation.z = rp.signal === 'timeout' ? -0.35 : 0;
          rig.leftArm.rotation.z = rp.signal === 'timeout' ? 0.35 : 0;
          rig.leftLeg.rotation.x = rp.legStride * 0.55;
          rig.rightLeg.rotation.x = -rp.legStride * 0.55;
        }
      }

      // Animate Sprinting Goalkeeper racing to the bench during early 7v6 transition
      if (sprintingKeeperRig) {
        if (frame.sprintingKeeper) {
          sprintingKeeperRig.root.visible = true;
          applyRigPose(sprintingKeeperRig, frame.sprintingKeeper, false);
        } else {
          sprintingKeeperRig.root.visible = false;
        }
      }

      // Animate Courtside Floor Moppers (Wischer) wiping sweat & resin off the 6m zone during Team Timeouts
      if (frame.moppers && mopperRigs.length >= 2) {
        for (let m = 0; m < 2; m++) {
          const mp = frame.moppers[m];
          const mr = mopperRigs[m];
          mr.root.visible = mp.active;
          if (mp.active) {
            mr.root.position.set(mapU(mp.u), 0, mapV(mp.v));
            mr.root.rotation.y = mp.yaw;
            mr.mopPivot.rotation.y = mp.sweepPhase * 0.35;
          }
        }
      }

      // Live Scorer's Table Timeout Green "T" Card, Buzzer Glow, 2:00 Penalty LEDs & Player Tunnel Pyro!
      if (timeoutCardMeshRef) {
        timeoutCardMeshRef.visible = frame.isTimeout;
        if (frame.isTimeout) {
          timeoutCardMeshRef.position.y = 1.18 + Math.abs(Math.sin(elapsedSec * 5)) * 0.14;
        }
      }
      if (timeoutBuzzerMatRef) {
        timeoutBuzzerMatRef.color.set(frame.isTimeout ? '#22C55E' : '#EF4444');
      }
      if (twoMinHomeLedMatRef && twoMinAwayLedMatRef) {
        const pen = frame.twoMinSuspension;
        const blink = Math.sin(elapsedSec * 9) > 0;
        twoMinHomeLedMatRef.color.set(
          pen?.active && pen.side === -1 ? (blink ? '#F97316' : '#EF4444') : '#334155'
        );
        twoMinAwayLedMatRef.color.set(
          pen?.active && pen.side === 1 ? (blink ? '#F97316' : '#EF4444') : '#334155'
        );
      }
      if (tunnelPyroMatRef) {
        const pyroGlow = Math.max(frame.goalImpactIntensity * 0.72, frame.isTimeout ? 0.35 : 0);
        tunnelPyroMatRef.opacity = pyroGlow;
      }

      if (ballMesh) {
        ballMesh.position.set(ballX, ballY, ballZ);
        // Shift ring buffer for cel-shaded flight trail
        for (let i = ballHistory.length - 1; i > 0; i--) {
          ballHistory[i][0] = ballHistory[i - 1][0];
          ballHistory[i][1] = ballHistory[i - 1][1];
          ballHistory[i][2] = ballHistory[i - 1][2];
        }
        ballHistory[0][0] = ballX;
        ballHistory[0][1] = ballY;
        ballHistory[0][2] = ballZ;

        const showTrail = frame.ballSpeed > 0.55;
        for (let i = 0; i < ballTrailMeshes.length; i++) {
          const tm = ballTrailMeshes[i];
          if (!showTrail) {
            tm.visible = false;
            continue;
          }
          const hPt = ballHistory[i];
          tm.visible = true;
          tm.position.set(hPt[0], hPt[1], hPt[2]);
          const sc = Math.max(0.28, (1 - i * 0.14) * frame.ballSpeed);
          tm.scale.set(sc, sc, sc);
        }
      }

      // Dynamic Goal Net Ripple, Goal-Frame Micro-Shake & Goal-Line LED Flash!
      for (let gi = 0; gi < goalRigs.length; gi++) {
        const gr = goalRigs[gi];
        const hit = frame.goalImpactSide === gr.side ? frame.goalImpactIntensity : 0;

        // Micro-shake goalposts on thunderous shots / Kempa strikes
        if (hit > 0.15) {
          const shake = Math.sin(elapsedSec * 58) * 0.08 * hit;
          gr.group.position.set(shake * gr.side, 0, shake * 0.5);
        } else {
          gr.group.position.set(0, 0, 0);
        }

        // Physical ripple + billow across back-net mesh vertices
        const posAttr = gr.backNetGeo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const baseArr = gr.backNetBasePos;
        if (hit > 0.02) {
          for (let vi = 0; vi < posAttr.count; vi++) {
            const idx = vi * 3;
            const bx = baseArr[idx];
            const by = baseArr[idx + 1];
            const bz = baseArr[idx + 2];
            const centerWeight = Math.max(0, 1 - Math.hypot(bx / 1.6, by / 1.1));
            const ripple =
              Math.sin(elapsedSec * 36 + bx * 2.5 + by * 2.2) * 0.18 * hit +
              0.42 * hit * centerWeight;
            arr[idx] = bx;
            arr[idx + 1] = by;
            arr[idx + 2] = bz + ripple * gr.side;
          }
          posAttr.needsUpdate = true;
        } else if (arr[2] !== baseArr[2]) {
          arr.set(baseArr);
          posAttr.needsUpdate = true;
        }

        // Flash goal-line LED strip brightly on score!
        if (hit > 0.02) {
          const pulse = 0.55 + 0.45 * Math.abs(Math.sin(elapsedSec * 24));
          scratchColor.copy(gr.baseLedColor).lerp(ribbonFlashColor, pulse * hit);
          gr.goalLedMat.color.copy(scratchColor);
        } else {
          scratchColor.copy(gr.baseLedColor).multiplyScalar(0.28 + frame.crowdExcitement * 0.22);
          gr.goalLedMat.color.copy(scratchColor);
        }
      }

      // Animated 3D Sideline Head Coaches (step forward & gesture with clipboards during Team Timeouts!)
      for (let ci = 0; ci < coachRigs.length; ci++) {
        const cr = coachRigs[ci];
        const zStep = frame.isTimeout ? 1.15 : Math.sin(elapsedSec * 1.4 + cr.side) * 0.25;
        const xPace = frame.isTimeout ? 0 : Math.sin(elapsedSec * 1.1 + cr.side) * 0.65;
        cr.group.position.set(cr.baseX + xPace, 0.02, cr.baseZ + zStep);
        cr.group.rotation.y = frame.isTimeout ? 0 : Math.sin(elapsedSec * 0.9 + cr.side) * 0.25;
        cr.clipPivot.rotation.x = frame.isTimeout
          ? -0.45 - frame.coachGesturePhase * 0.65
          : -0.18 - frame.celebrationIntensity * 0.55;
      }

      // Perimeter LED Ribbon pulse driven by live crowdExcitement & goalImpactIntensity
      if (ribbonGlowMatRef) {
        const pulseMix = Math.min(
          1,
          frame.goalImpactIntensity * (0.5 + 0.5 * Math.abs(Math.sin(elapsedSec * 18))) +
            Math.max(0, frame.crowdExcitement - 0.85) * 0.45
        );
        scratchColor.copy(ribbonBaseColor).lerp(ribbonFlashColor, pulseMix);
        ribbonGlowMatRef.color.copy(scratchColor);
      }

      // Sweeping Arena Show Spotlights on Goals, Timeouts & Hype Huddles!
      const showIntensity = Math.max(
        frame.showSpotlightIntensity ?? 0,
        frame.isTimeout ? 0.62 : 0,
        frame.goalImpactIntensity * 0.95
      );
      for (let si = 0; si < showSpotlightRigs.length; si++) {
        const sr = showSpotlightRigs[si];
        if (showIntensity > 0.04) {
          sr.mat.opacity = Math.min(0.24, showIntensity * 0.22);
          const sweepX = Math.sin(elapsedSec * 2.1 + sr.phaseOffset) * 0.42;
          const sweepZ = Math.cos(elapsedSec * 1.65 + sr.phaseOffset) * 0.34;
          sr.group.rotation.set(sweepZ, 0, sweepX);
          sr.group.visible = true;
        } else {
          sr.mat.opacity = 0;
          sr.group.visible = false;
        }
      }

      // 3D Trophy Confetti Cascade during Championship / Cup Victory!
      if (confettiInst && confettiParticles.length > 0) {
        const showConfetti = Boolean(p.confettiActive || p.liveEventCue === 'trophy_win');
        confettiInst.visible = showConfetti;
        if (showConfetti) {
          const dropCeiling = 13.5;
          for (let ci = 0; ci < confettiParticles.length; ci++) {
            const cp = confettiParticles[ci];
            const fallSpan = ((elapsedSec * cp.speedY + cp.phase * 2.1) % dropCeiling);
            const y = dropCeiling - fallSpan + 0.35;
            const swayX = cp.baseX + Math.sin(elapsedSec * 2.2 + cp.phase) * 1.15 + cp.driftX;
            const swayZ = cp.baseZ + Math.cos(elapsedSec * 1.9 + cp.phase) * 1.05 + cp.driftZ;
            confettiDummy.position.set(swayX, y, swayZ);
            confettiDummy.rotation.set(
              elapsedSec * cp.spinSpeed + cp.phase,
              elapsedSec * (cp.spinSpeed * 0.7),
              Math.sin(elapsedSec * 3 + cp.phase) * 0.8
            );
            confettiDummy.scale.setScalar(1.0);
            confettiDummy.updateMatrix();
            confettiInst.setMatrixAt(ci, confettiDummy.matrix);
          }
          confettiInst.instanceMatrix.needsUpdate = true;
        }
      }

      // Organic Staggered Per-Fan Jumping Waves (zero-GC direct instanceMatrix Y translation updates)
      if (!updateCrowd) return;
      const excite = frame.crowdExcitement;
      const isHomeGoalSurge = frame.goalImpactSide === 1 || (frame.celebrationIntensity > 0.2 && frame.goalImpactSide !== -1);
      const isAwaySurge = frame.goalImpactSide === -1 || frame.scene === 'counter_transition';
      const isUltrasCulture = p.arenaModel.fanStrategy === 'ultras';

      if (fanTorsoInst && fanHeadInst && regularFanAnim.length > 0) {
        const tArr = fanTorsoInst.instanceMatrix.array as Float32Array;
        const hArr = fanHeadInst.instanceMatrix.array as Float32Array;
        const baseHomeAmp = excite > 0.82 ? 0.14 + (excite - 0.82) * 0.44 : 0.018 + excite * 0.04;
        const baseAwayAmp = isAwaySurge ? 0.32 : frame.isTimeout ? 0.16 : isHomeGoalSurge ? 0.015 : 0.05;

        const regAnimLimit = Math.min(regularFanAnim.length, visibleRegularCount);
        for (let i = 0; i < regAnimLimit; i++) {
          const a = regularFanAnim[i];
          let yOff = 0;
          if (a.isAway) {
            // Away corner supporters jump asynchronously on away plays/timeouts and stay muted on home goals
            const tLocal = elapsedSec - a.waveDelay * 0.4;
            const burst = 0.35 + 0.65 * Math.max(0, Math.sin(tLocal * 1.35 + a.burstSeed));
            const rawSin = Math.sin(tLocal * a.freq + a.phase);
            yOff = rawSin > 0 ? rawSin * rawSin * baseAwayAmp * a.ampScale * burst : 0;
          } else {
            // Home fans erupt in a rolling wave radiating from the scoring goal with individual jump pauses
            const tLocal = elapsedSec - a.waveDelay;
            const waveGate = isHomeGoalSurge
              ? 0.25 + 0.75 * Math.max(0, Math.sin(tLocal * 1.65 + a.burstSeed))
              : 0.2 + 0.8 * Math.max(0, Math.sin(tLocal * 0.95 + a.burstSeed));
            const rawSin = Math.sin(tLocal * a.freq + a.phase);
            const hopLin = rawSin > 0.08 ? (rawSin - 0.08) / 0.92 : 0;
            const hop = hopLin * hopLin;
            yOff = hop * baseHomeAmp * a.ampScale * waveGate;
          }
          regYOffsets[i] = yOff;
          tArr[i * 16 + 13] = a.baseY + yOff;
          hArr[i * 16 + 13] = a.headBaseY + yOff;
        }
        fanTorsoInst.instanceMatrix.needsUpdate = true;
        fanHeadInst.instanceMatrix.needsUpdate = true;
      }

      // Behind-the-goal Mini-Ultra pocket bounces in energetic staggered ripples
      if (ultrasTorsoInst && ultrasHeadInst && ultrasFanAnim.length > 0) {
        const utArr = ultrasTorsoInst.instanceMatrix.array as Float32Array;
        const uhArr = ultrasHeadInst.instanceMatrix.array as Float32Array;
        const ultraMult = (isUltrasCulture ? 1.26 : 1.05) * hostUltraEnergyMult;
        const ultraBaseAmp = (0.08 + excite * 0.24) * ultraMult;

        const ultraAnimLimit = Math.min(ultrasFanAnim.length, visibleUltrasCount);
        for (let i = 0; i < ultraAnimLimit; i++) {
          const a = ultrasFanAnim[i];
          const tLocal = elapsedSec - a.waveDelay * 0.55;
          const burst = 0.45 + 0.55 * Math.max(0, Math.sin(tLocal * 1.4 + a.burstSeed));
          const rawSin = Math.sin(tLocal * (a.freq * 1.1) + a.phase);
          const hop = rawSin > 0 ? rawSin * rawSin : 0;
          const yOff = hop * ultraBaseAmp * a.ampScale * burst;
          ultraYOffsets[i] = yOff;
          utArr[i * 16 + 13] = a.baseY + yOff;
          uhArr[i * 16 + 13] = a.headBaseY + yOff;
        }
        ultrasTorsoInst.instanceMatrix.needsUpdate = true;
        ultrasHeadInst.instanceMatrix.needsUpdate = true;
      }

      // Waving club flags on poles (zero-GC rigid pole->cloth hierarchy for home mini-ultra & away flags)
      const animateFlagSet = (
        cInst: THREE.InstancedMesh | null,
        pInst: THREE.InstancedMesh | null,
        anchors: typeof flagAnchors
      ) => {
        if (!cInst || !pInst || anchors.length === 0) return;
        const waveAmp = 0.16 + excite * 0.18;
        const waveFreq = 3.6 + excite * 1.8;
        for (let i = 0; i < anchors.length; i++) {
          const a = anchors[i];
          const ownerVisible = a.isUltra ? a.fanIdx < visibleUltrasCount : a.fanIdx < visibleRegularCount;
          if (!ownerVisible) {
            flagPoleDummy.position.set(a.x, -50, a.z);
            flagPoleDummy.scale.set(0.0001, 0.0001, 0.0001);
            flagPoleDummy.updateMatrix();
            pInst.setMatrixAt(i, flagPoleDummy.matrix);
            cInst.setMatrixAt(i, flagPoleDummy.matrix);
            continue;
          }
          const fanJump = a.isUltra ? (ultraYOffsets[a.fanIdx] ?? 0) : (regYOffsets[a.fanIdx] ?? 0);
          const localExcite = a.isAway ? (isAwaySurge ? 1.2 : isHomeGoalSurge ? 0.35 : 0.72) : Math.max(0.55, excite);
          const sway = Math.sin(elapsedSec * waveFreq + a.phase);
          const flutter = Math.cos(elapsedSec * (waveFreq * 1.45) + a.phase * 1.3);
          const poleRoll = a.tilt + sway * waveAmp * (a.isAway && isHomeGoalSurge ? 0.35 : 1);
          const polePitch = 0.10 + flutter * 0.04;
          const baseY = a.y + fanJump + Math.abs(sway) * 0.045 * localExcite;

          // 1) Pole world transform (YXZ: face court via rotY first, then pitch forward, then sway side-to-side)
          flagPoleDummy.position.set(a.x, baseY, a.z);
          flagPoleDummy.rotation.set(polePitch, a.rotY, poleRoll);
          flagPoleDummy.scale.set(1, 1, 1);
          flagPoleDummy.updateMatrix();
          pInst.setMatrixAt(i, flagPoleDummy.matrix);

          // 2) Cloth transform strictly in pole-local space (riveted at y = 1.44, hinges cleanly around pole Y axis)
          flagClothLocalDummy.position.set(0, 1.44, 0);
          flagClothLocalDummy.rotation.set(0, flutter * 0.24, 0);
          flagClothLocalDummy.scale.set(1, 1, 1);
          flagClothLocalDummy.updateMatrix();
          flagClothWorldMat.multiplyMatrices(flagPoleDummy.matrix, flagClothLocalDummy.matrix);
          cInst.setMatrixAt(i, flagClothWorldMat);
        }
        pInst.instanceMatrix.needsUpdate = true;
        cInst.instanceMatrix.needsUpdate = true;
      };
      animateFlagSet(flagInst, flagPoleInst, flagAnchors);
      animateFlagSet(awayFlagInst, awayFlagPoleInst, awayFlagAnchors);

      // Raised overhead striped club scarves swaying rhythmically above mini-ultra fans
      const animateScarfSet = (
        sInst: THREE.InstancedMesh | null,
        anchors: typeof scarfAnchors
      ) => {
        if (!sInst || anchors.length === 0) return;
        const chantFreq = 3.8 + excite * 1.6;
        for (let i = 0; i < anchors.length; i++) {
          const a = anchors[i];
          const ownerVisible = a.isUltra ? a.fanIdx < visibleUltrasCount : a.fanIdx < visibleRegularCount;
          if (!ownerVisible) {
            scarfDummy.position.set(a.x, -50, a.z);
            scarfDummy.scale.set(0.0001, 0.0001, 0.0001);
            scarfDummy.updateMatrix();
            sInst.setMatrixAt(i, scarfDummy.matrix);
            continue;
          }
          const fanJump = a.isUltra ? (ultraYOffsets[a.fanIdx] ?? 0) : (regYOffsets[a.fanIdx] ?? 0);
          const sway = Math.sin(elapsedSec * chantFreq + a.phase);
          const lift = Math.abs(Math.sin(elapsedSec * (chantFreq * 0.5) + a.phase)) * (0.08 + excite * 0.06);
          scarfDummy.position.set(a.x, a.y + fanJump + lift, a.z);
          scarfDummy.rotation.set(0.08 + sway * 0.04, a.rotY, sway * 0.12);
          scarfDummy.scale.set(1, 1, 1);
          scarfDummy.updateMatrix();
          sInst.setMatrixAt(i, scarfDummy.matrix);
        }
        sInst.instanceMatrix.needsUpdate = true;
      };
      animateScarfSet(scarfInst, scarfAnchors);
      animateScarfSet(awayScarfInst, awayScarfAnchors);

      // Twirling rally towels & handball Klatschpappen clappers scaled by Matchday Rituals!
      if (clapperInst && clapperAnchors.length > 0) {
        const ritualClapperMult = evaluateMatchdayRituals(
          p.matchdayRituals,
          p.arenaModel.capacity,
          1,
          p.hostCountry || 'GER'
        ).clapperIntensity;
        const clapperLift = Math.max(0, Math.min(1.2, ((excite - 0.52) / 0.55) * ritualClapperMult));
        for (let i = 0; i < clapperAnchors.length; i++) {
          const a = clapperAnchors[i];
          if (clapperLift <= 0.02 || a.fanIdx >= visibleRegularCount) {
            clapperDummy.position.set(a.x, a.y, a.z);
            clapperDummy.scale.set(0.001, 0.001, 0.001);
          } else {
            const fanJump = regYOffsets[a.fanIdx] ?? 0;
            const spin = elapsedSec * (9.5 + excite * 4) + a.phase;
            clapperDummy.position.set(
              a.x,
              a.y + fanJump + 0.12 * clapperLift + Math.abs(Math.sin(spin)) * 0.12,
              a.z
            );
            clapperDummy.rotation.set(Math.sin(spin) * 0.45, a.rotY + spin * 0.7, Math.cos(spin) * 0.55);
            clapperDummy.scale.set(clapperLift, clapperLift, clapperLift);
          }
          clapperDummy.updateMatrix();
          clapperInst.setMatrixAt(i, clapperDummy.matrix);
        }
        clapperInst.instanceMatrix.needsUpdate = true;
      }

      // Live stadium camera flashes sparkling faster during big goals, derbies & marquee nights
      if (flashInstancedMesh && flashAnchors.length > 0) {
        const speedMult = 0.75 + excite * 0.85;
        for (let i = 0; i < flashAnchors.length; i++) {
          const a = flashAnchors[i];
          const t = (elapsedSec * speedMult + a.phase) % a.period;
          const active = t < 0.15;
          const s = active ? (1.0 - t / 0.15) * (0.85 + excite * 0.35) : 0.001;
          flashDummy.position.set(a.x, a.y, a.z);
          flashDummy.rotation.set(0, elapsedSec * 3.5, 0);
          flashDummy.scale.set(s, s, s);
          flashDummy.updateMatrix();
          flashInstancedMesh.setMatrixAt(i, flashDummy.matrix);
        }
        flashInstancedMesh.instanceMatrix.needsUpdate = true;
      }

      // Lively Moving Arena Fans (climbing/descending aisle stairs, strolling indoor concourses & walking to/from concessions)
      if (lifeTorsoInst && lifeHeadInst && lifeAgents.length > 0) {
        for (let i = 0; i < lifeAgents.length; i++) {
          const ag = lifeAgents[i];
          const pose = evaluateArenaLifeAgent(ag, elapsedSec);
          const strideLean =
            ag.role !== 'concession_patron' && pose.bobY > 0.002
              ? Math.sin(pose.stridePhase) * 0.085
              : 0;
          lifeDummy.position.set(pose.x, pose.y + 0.37 * ag.heightScale, pose.z);
          lifeDummy.rotation.set(0, pose.rotY, strideLean);
          lifeDummy.scale.set(1, ag.heightScale, 1);
          lifeDummy.updateMatrix();
          lifeTorsoInst.setMatrixAt(i, lifeDummy.matrix);

          lifeDummy.position.set(pose.x, pose.y + 0.86 * ag.heightScale, pose.z);
          lifeDummy.rotation.set(0, pose.rotY, strideLean * 0.5);
          lifeDummy.scale.set(1, 1, 1);
          lifeDummy.updateMatrix();
          lifeHeadInst.setMatrixAt(i, lifeDummy.matrix);
        }
        lifeTorsoInst.instanceMatrix.needsUpdate = true;
        lifeHeadInst.instanceMatrix.needsUpdate = true;

        if (lifeCupInst && lifeCupIndices.length > 0) {
          for (let ci = 0; ci < lifeCupIndices.length; ci++) {
            const ag = lifeAgents[lifeCupIndices[ci]];
            const pose = evaluateArenaLifeAgent(ag, elapsedSec);
            const sideX = Math.cos(pose.rotY) * 0.34;
            const sideZ = -Math.sin(pose.rotY) * 0.34;
            lifeDummy.position.set(
              pose.x + sideX,
              pose.y + 0.52 * ag.heightScale,
              pose.z + sideZ
            );
            lifeDummy.rotation.set(0, pose.rotY, 0);
            lifeDummy.scale.set(1, 1, 1);
            lifeDummy.updateMatrix();
            lifeCupInst.setMatrixAt(ci, lifeDummy.matrix);
          }
          lifeCupInst.instanceMatrix.needsUpdate = true;
        }
      }
    };

    const stepCameraTransition = (dt: number) => {
      if (!transitionActive || userDragging) return;
      offsetVec.copy(activeCamera.position).sub(controls.target);
      currentSph.setFromVector3(offsetVec);

      let dTheta = desiredSph.theta - currentSph.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;

      const alpha = isSoftwareGl ? 1 : 1 - Math.exp(-6.5 * dt);
      currentSph.radius += (desiredSph.radius - currentSph.radius) * alpha;
      currentSph.phi += (desiredSph.phi - currentSph.phi) * alpha;
      currentSph.theta += dTheta * alpha;

      offsetVec.setFromSpherical(currentSph);
      activeCamera.position.copy(controls.target).add(offsetVec);
      activeCamera.lookAt(controls.target);

      if (
        Math.abs(desiredSph.radius - currentSph.radius) < 0.08 &&
        Math.abs(desiredSph.phi - currentSph.phi) < 0.008 &&
        Math.abs(dTheta) < 0.008
      ) {
        offsetVec.setFromSpherical(desiredSph);
        activeCamera.position.copy(controls.target).add(offsetVec);
        activeCamera.lookAt(controls.target);
        renderer.domElement.dataset.camPos = `${activeCamera.position.x.toFixed(2)},${activeCamera.position.y.toFixed(2)},${activeCamera.position.z.toFixed(2)}`;
        transitionActive = false;
      }
    };

    buildStadiumGeometry();
    buildPlayersAndBall();
    updateMatchAnimation(0.18);

    let disposed = false;
    let rafId = 0;
    let pollTimerId = 0;
    let renderQueued = false;
    let inViewport = true;
    let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
    let hasRenderedInitial = false;
    const startMs = performance.now();
    let prevMs = startMs;
    let lastRenderMs = -Infinity;
    let lastCrowdUpdateMs = -Infinity;

    const isLoopPaused = () =>
      hasRenderedInitial && (Boolean(propsRef.current.paused) || !inViewport || !pageVisible);

    const afterDraw = (onReady: () => void) => {
      if (disposed || isLoopPaused()) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(onReady);
        return;
      }
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const fence =
        typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!fence) {
        pollTimerId = window.setTimeout(onReady, 120);
        return;
      }
      gl.flush();
      let polls = 0;
      const maxPolls = 18;
      const poll = () => {
        if (disposed || isLoopPaused()) {
          gl.deleteSync(fence);
          return;
        }
        const status = gl.clientWaitSync(fence, 0, 0);
        polls += 1;
        if (status === gl.TIMEOUT_EXPIRED && polls < maxPolls) {
          pollTimerId = window.setTimeout(poll, 16);
        } else {
          gl.deleteSync(fence);
          const delayMs = needsImmediateSkinRender ? 0 : 85;
          needsImmediateSkinRender = false;
          pollTimerId = window.setTimeout(onReady, delayMs);
        }
      };
      pollTimerId = window.setTimeout(poll, 16);
    };

    let needsRedrawOnResume = false;
    const drawSingleFrame = (forceCrowd = false) => {
      if (disposed) return;
      needsRedrawOnResume = false;
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevMs) / 1000);
      prevMs = now;
      lastRenderMs = now;
      hasRenderedInitial = true;
      stepCameraTransition(dt);
      // Only update OrbitControls when interactive orbit is active and no preset transition is running;
      // prevents damping inertia or spherical clamping from drifting/bouncing a locked camera.
      if (controls.enabled && !transitionActive) {
        controls.update();
      }
      const crowdInterval = perfProfile.crowdUpdateIntervalMs;
      const shouldUpdateCrowd =
        forceCrowd || crowdInterval <= 0 || now - lastCrowdUpdateMs >= crowdInterval;
      if (shouldUpdateCrowd) {
        lastCrowdUpdateMs = now;
      }
      updateMatchAnimation((now - startMs) / 1000, shouldUpdateCrowd);
      renderer.render(scene, activeCamera);
    };

    const requestRender = (forceCrowd = false) => {
      if (disposed) return;
      if (renderQueued) {
        if (forceCrowd) needsRedrawOnResume = true;
        return;
      }
      renderQueued = true;
      rafId = requestAnimationFrame(() => {
        renderQueued = false;
        drawSingleFrame(forceCrowd || needsRedrawOnResume);
        if (transitionActive) {
          requestRender();
        }
      });
    };

    let loopRunning = false;
    const loop = () => {
      if (disposed) {
        loopRunning = false;
        return;
      }
      if (isLoopPaused()) {
        loopRunning = false;
        return;
      }
      if (propsRef.current.isEmptyInfrastructure && !propsRef.current.showCrowd) {
        loopRunning = false;
        drawSingleFrame(true);
        return;
      }
      const now = performance.now();
      const minIntervalMs = !isSoftwareGl ? perfProfile.targetFrameIntervalMs : 0;
      if (hasRenderedInitial && minIntervalMs > 0 && now - lastRenderMs < minIntervalMs) {
        loopRunning = true;
        rafId = requestAnimationFrame(loop);
        return;
      }
      loopRunning = true;
      drawSingleFrame();
      afterDraw(loop);
    };

    const resumeLoopIfNeeded = () => {
      if (disposed || isLoopPaused()) return;
      if (propsRef.current.isEmptyInfrastructure && !propsRef.current.showCrowd) {
        requestRender(true);
        return;
      }
      if (!loopRunning) {
        prevMs = performance.now();
        loop();
      } else if (needsRedrawOnResume) {
        requestRender(true);
      }
    };

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          const nextVisible = entry ? entry.isIntersecting || entry.intersectionRatio > 0 : true;
          if (nextVisible === inViewport) return;
          inViewport = nextVisible;
          if (inViewport) {
            resumeLoopIfNeeded();
          } else {
            loopRunning = false;
            renderQueued = false;
            cancelAnimationFrame(rafId);
            clearTimeout(pollTimerId);
          }
        },
        { threshold: 0.02 }
      );
      intersectionObserver.observe(container);
    }

    const handleVisibilityChange = () => {
      pageVisible = !document.hidden;
      if (pageVisible) {
        resumeLoopIfNeeded();
      } else {
        loopRunning = false;
        renderQueued = false;
        cancelAnimationFrame(rafId);
        clearTimeout(pollTimerId);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    controls.addEventListener('change', () => {
      if (propsRef.current.isEmptyInfrastructure && !propsRef.current.showCrowd) {
        requestRender();
      }
    });

    rebuildStadiumRef.current = () => {
      buildStadiumGeometry();
      const mode = propsRef.current.cameraMode;
      if (isOrthoCameraMode(mode)) {
        syncOrthoFrustum(mode, false);
      } else if (!propsRef.current.isSimulatingLive && !hasUserCustomOrbitRef.current) {
        const sph = getCameraSphericalTarget(
          mode,
          lastAppliedAzimuthOffset,
          propsRef.current.arenaModel.capacity
        );
        desiredSph.set(sph.radius, sph.polar, sph.azimuth);
        offsetVec.setFromSpherical(desiredSph);
        activeCamera.position.copy(controls.target).add(offsetVec);
        activeCamera.lookAt(controls.target);
        if (controls.enabled) controls.update();
      }
      if (isLoopPaused()) {
        needsRedrawOnResume = true;
      } else if (
        (!propsRef.current.isEmptyInfrastructure || propsRef.current.showCrowd) &&
        !loopRunning
      ) {
        loop();
      } else {
        requestRender(true);
      }
    };
    rebuildPlayersRef.current = () => {
      buildPlayersAndBall();
      updateMatchAnimation((performance.now() - startMs) / 1000);
      if (isLoopPaused()) {
        needsRedrawOnResume = true;
      } else {
        requestRender();
      }
    };
    updateJumbotronScoreRef.current = () => {
      const p = propsRef.current;
      drawJumbotronCanvas(jumbotronCanvas, {
        venueName: p.venueName,
        hostCode: p.hostClubCode,
        visitorCode: p.visitorClubCode,
        scoreHome: p.scoreHome,
        scoreVisitor: p.scoreVisitor,
        hostColor: normalizeHexColor(p.hostPrimaryHex, '#155A9C'),
        visitorColor: normalizeHexColor(p.visitorPrimaryHex, '#B91C1C'),
        accentHex: p.broadcastAccentHex,
      });
      jumbotronTexture.needsUpdate = true;
      if (isLoopPaused()) {
        needsRedrawOnResume = true;
      } else if (!loopRunning) {
        requestRender();
      }
    };
    const repaintCourtSurfaceInPlace = () => {
      if (!courtCanvasRef || !courtTextureRef) return;
      const p = propsRef.current;
      const effectiveVenueMode: 'home' | 'away' | 'neutral' =
        p.venueMode ?? (p.isHomeGame ? 'home' : 'away');
      const isNeutralVenue = effectiveVenueMode === 'neutral';
      const isHomeBranding = effectiveVenueMode === 'home';
      const hostPrimary = normalizeHexColor(p.hostPrimaryHex, '#DF642A');
      const sponsorPanels = resolveArenaSponsorSignage({
        sponsors: isHomeBranding ? p.sponsors : [],
        kitMakerLabel: isHomeBranding ? p.kitMakerLabel : undefined,
        hostClubName: p.hostClubName,
        accentHex: isNeutralVenue ? '#F59E0B' : hostPrimary,
        isHomeGame: isHomeBranding,
        venueMode: effectiveVenueMode,
      });
      drawCourtSurfaceCanvas(courtCanvasRef, {
        arenaModel: p.arenaModel,
        hostClubCode: p.hostClubCode,
        hostClubName: p.hostClubName,
        logoImage: isNeutralVenue ? null : logoImageRef.current,
        sponsorLabels: sponsorPanels.map((sp) => sp.label),
        centerBadgeText: p.isFinal4Weekend && isNeutralVenue ? 'FINAL4' : isNeutralVenue ? 'FINAL' : undefined,
      });
      courtTextureRef.needsUpdate = true;
    };
    repaintCourtLogoRef.current = () => {
      repaintCourtSurfaceInPlace();
      if (isLoopPaused()) {
        needsRedrawOnResume = true;
      } else if (!loopRunning) {
        requestRender();
      }
    };
    // Instant (<2ms) in-place arena skin switch: updates apron, court, jumbotron, LEDs, seats, crowd jerseys,
    // flags, scarves, ultra banner, and both teams' kits with ZERO 3D geometry teardown or shader recompiles!
    applyLiveArenaSkinRef.current = () => {
      const p = propsRef.current;
      const model = p.arenaModel;
      const effectiveVenueMode: 'home' | 'away' | 'neutral' =
        p.venueMode ?? (p.isHomeGame ? 'home' : 'away');
      const liveSponsorSig = p.sponsors.map((s) => s.name).join('|');
      const skinSig = [
        p.venueName || '',
        p.hostClubName,
        p.hostClubCode,
        p.visitorClubName,
        p.visitorClubCode,
        model.resolvedApronHex || '',
        model.resolvedCreaseHex || '',
        model.resolvedCenterCircleHex || '',
        model.resolvedSeatHex || '',
        p.hostPrimaryHex,
        p.hostSecondaryHex,
        p.visitorPrimaryHex,
        p.visitorSecondaryHex,
        p.hostKit.primary,
        p.hostKit.secondary,
        p.hostKit.shorts,
        p.hostKit.pattern,
        p.hostKit.accent,
        p.visitorKit.primary,
        p.visitorKit.secondary,
        p.visitorKit.shorts,
        p.visitorKit.pattern,
        p.visitorKit.accent,
        effectiveVenueMode,
        p.broadcastAccentHex || '',
        p.kitMakerLabel || '',
        liveSponsorSig,
        p.clubLogoUrl || '',
      ].join('|');
      const sharedKitSig = [
        p.venueName || '', p.hostClubCode, p.visitorClubCode,
        p.hostPrimaryHex, p.visitorPrimaryHex, p.broadcastAccentHex || '',
        p.hostKit.primary, p.hostKit.secondary, p.hostKit.shorts, p.hostKit.pattern, p.hostKit.accent,
        p.visitorKit.primary, p.visitorKit.secondary, p.visitorKit.shorts, p.visitorKit.pattern, p.visitorKit.accent,
      ].join('|');
      const needsArenaSkin = skinSig !== lastAppliedSkinSig;
      const needsSharedKits = sharedKitSig !== lastSharedKitSig;
      if (!needsArenaSkin && !needsSharedKits) {
        return;
      }
      if (!needsArenaSkin && needsSharedKits) {
        lastSharedKitSig = sharedKitSig;
        needsImmediateSkinRender = true;
        renderer.domElement.dataset.venueName = p.venueName || '';
        const isNeutral = effectiveVenueMode === 'neutral';
        const hostPri = normalizeHexColor(p.hostPrimaryHex, '#DF642A');
        if (jumbotronAccentMatRef) {
          jumbotronAccentMatRef.color.set(p.broadcastAccentHex || (isNeutral ? '#F59E0B' : hostPri));
        }
        drawJumbotronCanvas(jumbotronCanvas, {
          venueName: p.venueName,
          hostCode: p.hostClubCode,
          visitorCode: p.visitorClubCode,
          scoreHome: p.scoreHome,
          scoreVisitor: p.scoreVisitor,
          hostColor: normalizeHexColor(p.hostPrimaryHex, '#155A9C'),
          visitorColor: normalizeHexColor(p.visitorPrimaryHex, '#B91C1C'),
          accentHex: p.broadcastAccentHex,
        });
        jumbotronTexture.needsUpdate = true;
        if (hostTorsoCanvasRef && hostTorsoTexRef) {
          drawKitTorsoCanvas(hostTorsoCanvasRef, p.hostKit);
          hostTorsoTexRef.needsUpdate = true;
        }
        if (hostShortsMatRef) hostShortsMatRef.color.set(normalizeHexColor(p.hostKit.shorts, '#18181B'));
        if (hostSockMatRef) hostSockMatRef.color.set(normalizeHexColor(p.hostKit.secondary, '#FFFFFF'));
        if (hostGkMatRef) hostGkMatRef.color.set(pickContrastingGkHex(p.hostKit.primary, p.visitorKit.primary, 0));
        if (visTorsoCanvasRef && visTorsoTexRef) {
          drawKitTorsoCanvas(visTorsoCanvasRef, p.visitorKit);
          visTorsoTexRef.needsUpdate = true;
        }
        if (visShortsMatRef) visShortsMatRef.color.set(normalizeHexColor(p.visitorKit.shorts, '#F8FAFC'));
        if (visSockMatRef) visSockMatRef.color.set(normalizeHexColor(p.visitorKit.accent, '#38BDF8'));
        if (visGkMatRef) visGkMatRef.color.set(pickContrastingGkHex(p.hostKit.primary, p.visitorKit.primary, 1));
        if (isLoopPaused()) needsRedrawOnResume = true;
        else if (!loopRunning) requestRender();
        return;
      }
      lastAppliedSkinSig = skinSig;
      lastSharedKitSig = sharedKitSig;
      needsImmediateSkinRender = true;
      renderer.domElement.dataset.venueName = p.venueName || '';
      const isNeutralVenue = effectiveVenueMode === 'neutral';
      const isHomeBranding = effectiveVenueMode === 'home';
      const hostPrimary = normalizeHexColor(p.hostPrimaryHex, '#DF642A');
      const hostSecondary = normalizeHexColor(p.hostSecondaryHex, '#F8FAFC');
      const visitorPrimary = normalizeHexColor(p.visitorPrimaryHex, '#2563EB');

      const apronHex = normalizeHexColor(model.resolvedApronHex, '#1E293B');
      if (apronCanvasRef && apronTextureRef) {
        drawApronCanvas(apronCanvasRef, {
          apronHex,
          accentHex: isNeutralVenue ? '#F59E0B' : hostPrimary,
          venueName: p.venueName,
          hostClubName: p.hostClubName,
          primarySponsor: isHomeBranding ? p.sponsors[0]?.name : undefined,
          kitMakerLabel: isHomeBranding ? p.kitMakerLabel : undefined,
          isNeutralVenue,
        });
        apronTextureRef.needsUpdate = true;
      }
      if (apronSideMatRef) {
        apronSideMatRef.color.set(apronHex);
      }

      repaintCourtSurfaceInPlace();

      // Update jumbotron branding, rim accent & score
      if (jumbotronAccentMatRef) {
        jumbotronAccentMatRef.color.set(
          p.broadcastAccentHex || (isNeutralVenue ? '#F59E0B' : hostPrimary)
        );
      }
      drawJumbotronCanvas(jumbotronCanvas, {
        venueName: p.venueName,
        hostCode: p.hostClubCode,
        visitorCode: p.visitorClubCode,
        scoreHome: p.scoreHome,
        scoreVisitor: p.scoreVisitor,
        hostColor: normalizeHexColor(p.hostPrimaryHex, '#155A9C'),
        visitorColor: normalizeHexColor(p.visitorPrimaryHex, '#B91C1C'),
        accentHex: p.broadcastAccentHex,
      });
      jumbotronTexture.needsUpdate = true;

      // Update LED ribbon & goal-line LED base colors
      ribbonBaseColor.set(hostPrimary);
      for (let gi = 0; gi < goalRigs.length; gi++) {
        const gr = goalRigs[gi];
        gr.baseLedColor.set(gr.side === 1 ? hostPrimary : visitorPrimary);
      }

      // Update bare seat colors (skipping VIP/courtside seats)
      if (seatInstRef && seatInstRef.instanceColor && seatIsVipRef.length > 0) {
        const baseChairCol =
          model.resolvedSeatHex && !isNeutralVenue
            ? new THREE.Color(normalizeHexColor(model.resolvedSeatHex, '#2B3A54'))
            : isNeutralVenue
            ? new THREE.Color(model.interior.emptySeatHex)
            : new THREE.Color(model.interior.emptySeatHex).lerp(new THREE.Color(hostPrimary), 0.18);
        for (let i = 0; i < seatIsVipRef.length; i++) {
          if (seatIsVipRef[i] === 0) {
            seatInstRef.setColorAt(i, baseChairCol);
          }
        }
        seatInstRef.instanceColor.needsUpdate = true;
      }

      // Update crowd jerseys & ultras colors in-place via compact role tags
      const hostPalette = resolveHostFanPalette({
        hostPrimaryHex: hostPrimary,
        hostSecondaryHex: hostSecondary,
      });
      const awayPalette = resolveAwayFanPalette({
        hostPrimaryHex: hostPrimary,
        visitorPrimaryHex: visitorPrimary,
        visitorSecondaryHex: p.visitorSecondaryHex,
      });
      const roleCols: (THREE.Color | null)[] = [
        null,
        new THREE.Color(hostPalette.primaryHex),
        new THREE.Color(hostPalette.deepHex),
        new THREE.Color(hostPalette.lightHex),
        new THREE.Color(hostPalette.secondaryHex),
        new THREE.Color(awayPalette.primaryHex),
        new THREE.Color(awayPalette.deepHex),
        new THREE.Color(awayPalette.secondaryHex),
      ];
      const recolorTorsoInst = (inst: THREE.InstancedMesh | null, roles: Uint8Array) => {
        if (!inst || !inst.instanceColor || roles.length === 0) return;
        for (let i = 0; i < roles.length; i++) {
          const col = roleCols[roles[i]];
          if (col) inst.setColorAt(i, col);
        }
        inst.instanceColor.needsUpdate = true;
      };
      recolorTorsoInst(fanTorsoInst, fanTorsoRoles);
      recolorTorsoInst(ultrasTorsoInst, ultrasTorsoRoles);

      // Repaint mini-ultra front banner, striped flags, and striped scarves
      if (miniBannerCanvasRef && miniBannerTexRef) {
        drawStripedFlagCanvas(miniBannerCanvasRef, hostPalette.flagPrimaryHex, hostPalette.flagSecondaryHex);
        miniBannerTexRef.needsUpdate = true;
      }
      if (hostFlagCanvasRef && hostFlagTexRef) {
        drawStripedFlagCanvas(hostFlagCanvasRef, hostPalette.flagPrimaryHex, hostPalette.flagSecondaryHex);
        hostFlagTexRef.needsUpdate = true;
      }
      if (awayFlagCanvasRef && awayFlagTexRef) {
        drawStripedFlagCanvas(awayFlagCanvasRef, awayPalette.flagPrimaryHex, awayPalette.flagSecondaryHex);
        awayFlagTexRef.needsUpdate = true;
      }
      if (hostScarfCanvasRef && hostScarfTexRef) {
        drawStripedScarfCanvas(hostScarfCanvasRef, hostPalette.flagPrimaryHex, hostPalette.flagSecondaryHex);
        hostScarfTexRef.needsUpdate = true;
      }
      if (awayScarfCanvasRef && awayScarfTexRef) {
        drawStripedScarfCanvas(awayScarfCanvasRef, awayPalette.flagPrimaryHex, awayPalette.flagSecondaryHex);
        awayScarfTexRef.needsUpdate = true;
      }

      // Repaint both teams' kits (jerseys, shorts, socks, GK shirts) in place
      if (hostTorsoCanvasRef && hostTorsoTexRef) {
        drawKitTorsoCanvas(hostTorsoCanvasRef, p.hostKit);
        hostTorsoTexRef.needsUpdate = true;
      }
      if (hostShortsMatRef) {
        hostShortsMatRef.color.set(normalizeHexColor(p.hostKit.shorts, '#18181B'));
      }
      if (hostSockMatRef) {
        hostSockMatRef.color.set(normalizeHexColor(p.hostKit.secondary, '#FFFFFF'));
      }
      if (hostGkMatRef) {
        hostGkMatRef.color.set(pickContrastingGkHex(p.hostKit.primary, p.visitorKit.primary, 0));
      }
      if (visTorsoCanvasRef && visTorsoTexRef) {
        drawKitTorsoCanvas(visTorsoCanvasRef, p.visitorKit);
        visTorsoTexRef.needsUpdate = true;
      }
      if (visShortsMatRef) {
        visShortsMatRef.color.set(normalizeHexColor(p.visitorKit.shorts, '#F8FAFC'));
      }
      if (visSockMatRef) {
        visSockMatRef.color.set(normalizeHexColor(p.visitorKit.accent, '#38BDF8'));
      }
      if (visGkMatRef) {
        visGkMatRef.color.set(pickContrastingGkHex(p.hostKit.primary, p.visitorKit.primary, 1));
      }

      if (isLoopPaused()) {
        needsRedrawOnResume = true;
      } else if (!loopRunning) {
        requestRender();
      }
    };
    applyLiveCrowdFillRef.current = () => {
      applyLiveCrowdFill();
      needsImmediateSkinRender = true;
      if (isLoopPaused()) {
        needsRedrawOnResume = true;
      } else if (!loopRunning) {
        requestRender();
      }
    };
    syncPausedStateRef.current = (paused: boolean) => {
      if (paused) {
        loopRunning = false;
        renderQueued = false;
        cancelAnimationFrame(rafId);
        clearTimeout(pollTimerId);
      } else {
        resumeLoopIfNeeded();
      }
    };
    requestRenderRef.current = requestRender;

    setCameraTargetRef.current = (mode, azimuthOffset, immediate, forceFrustum = true) => {
      const targetOrtho = isOrthoCameraMode(mode);
      const nextCam: THREE.OrthographicCamera | THREE.PerspectiveCamera = targetOrtho
        ? orthoCamera
        : perspCamera;
      const projectionChanged = nextCam !== activeCamera;

      renderer.domElement.dataset.camera = mode;
      renderer.domElement.dataset.projection = targetOrtho ? 'orthographic' : 'perspective';

      const effectiveAzimuthOffset = propsRef.current.isSimulatingLive
        ? lockedSimAzimuthOffset
        : azimuthOffset;
      lastAppliedAzimuthOffset = effectiveAzimuthOffset;

      if (targetOrtho) {
        orthoCamera.zoom = 1;
        syncOrthoFrustum(mode, forceFrustum);
      }

      if (projectionChanged) {
        nextCam.position.copy(activeCamera.position);
        activeCamera = nextCam;
        controls.object = activeCamera;
      }

      const sph = getCameraSphericalTarget(
        mode,
        effectiveAzimuthOffset,
        propsRef.current.arenaModel.capacity
      );
      desiredSph.set(sph.radius, sph.polar, sph.azimuth);

      if (immediate || isSoftwareGl || projectionChanged || propsRef.current.isSimulatingLive) {
        offsetVec.setFromSpherical(desiredSph);
        activeCamera.position.copy(controls.target).add(offsetVec);
        activeCamera.lookAt(controls.target);
        if (controls.enabled) {
          controls.update();
        }
        renderer.domElement.dataset.camPos = `${activeCamera.position.x.toFixed(2)},${activeCamera.position.y.toFixed(2)},${activeCamera.position.z.toFixed(2)}`;
        transitionActive = false;
        requestRender();
      } else {
        transitionActive = true;
        requestRender();
      }
    };

    setOrbitControlRef.current = (orbitEnabled, autoOrbit, isSimulatingLive) => {
      const canOrbit = resolveOrbitInteractiveState(orbitEnabled, isSimulatingLive);
      const simActive = Boolean(isSimulatingLive);
      renderer.domElement.dataset.orbit = canOrbit ? 'active' : 'locked';
      renderer.domElement.dataset.simCameraLocked = simActive ? 'true' : 'false';
      controls.enabled = canOrbit;
      controls.enableRotate = canOrbit;
      controls.enableZoom = canOrbit;
      controls.enableDamping = !isSoftwareGl && canOrbit;
      controls.autoRotate = !isSoftwareGl && canOrbit && Boolean(autoOrbit);
      renderer.domElement.style.touchAction = canOrbit ? 'none' : 'pan-y';
      if (!canOrbit) {
        userDragging = false;
        transitionActive = false;
        if (simActive && lockedSimFrustumH === null) {
          lockedSimFrustumH = currentOrthoFrustumH;
          lockedSimAzimuthOffset = lastAppliedAzimuthOffset;
        }
        renderer.domElement.dataset.camPos = `${activeCamera.position.x.toFixed(2)},${activeCamera.position.y.toFixed(2)},${activeCamera.position.z.toFixed(2)}`;
      } else {
        lockedSimFrustumH = null;
        // Re-sync OrbitControls internal state cleanly to current camera position without moving it
        controls.update();
      }
      requestRender();
    };

    if (propsRef.current.isEmptyInfrastructure) {
      drawSingleFrame();
    } else {
      loop();
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      viewportW = rect.width;
      viewportH = rect.height;
      perfProfile = readBrowserDioramaViewportProfile(isSoftwareGl);
      renderer.setPixelRatio(perfProfile.pixelRatio);
      perspCamera.aspect = viewportW / viewportH;
      perspCamera.updateProjectionMatrix();
      syncOrthoFrustum(propsRef.current.cameraMode);
      renderer.setSize(viewportW, viewportH, false);
      requestRender(true);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(pollTimerId);
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      controls.dispose();
      const disposedGroups = new Set<THREE.Group>();
      stadiumCache.forEach((entry) => {
        disposedGroups.add(entry.group);
        disposeObjectTree(entry.group, protectedTextures, protectedMaterials);
      });
      stadiumCache.clear();
      if (!disposedGroups.has(stadiumGroup)) {
        disposeObjectTree(stadiumGroup, protectedTextures, protectedMaterials);
      }
      disposeObjectTree(playersGroup, protectedTextures, protectedMaterials);
      sharedInkMatCache.forEach((mat) => mat.dispose());
      sharedInkMatCache.clear();
      protectedMaterials.clear();
      toonGradient.dispose();
      jumbotronTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rebuildStadiumRef.current = null;
      rebuildPlayersRef.current = null;
      updateJumbotronScoreRef.current = null;
      applyLiveArenaSkinRef.current = null;
      applyLiveCrowdFillRef.current = null;
      repaintCourtLogoRef.current = null;
      syncPausedStateRef.current = null;
      requestRenderRef.current = null;
      setCameraTargetRef.current = null;
      setOrbitControlRef.current = null;
      didMountStadiumRef.current = false;
      didMountPlayersRef.current = false;
      didMountSkinRef.current = false;
    };
  }, []);

  const sponsorSig = props.sponsors.map((s) => s.name).join('|');
  const rafterBannerSig = Array.isArray(props.rafterBanners)
    ? props.rafterBanners.map((b) => `${b.tier}:${b.yearLabel}`).join('|')
    : 'default';
  const retiredLegendSig = Array.isArray(props.retiredLegends)
    ? props.retiredLegends.map((l) => `${l.number}:${l.name}`).join('|')
    : 'default';
  const final4ColorsSig = Array.isArray(props.final4ClubColors)
    ? props.final4ClubColors.join('|')
    : '';
  // Real 3D arena architecture switcher backed by LRU cache:
  // First visit builds the genuine venue (roof, bowl, scoreboard, capacity, lighting, rafters, sponsors);
  // repeat visits swap the cached THREE.Group in <1 ms with zero teardown or shader recompiles!
  useEffect(() => {
    if (!didMountStadiumRef.current) {
      didMountStadiumRef.current = true;
      return;
    }
    rebuildStadiumRef.current?.();
  }, [
    props.arenaModel.design.id,
    props.arenaModel.interior.id,
    props.arenaModel.features.filledCorners,
    props.arenaModel.features.vipSuites,
    props.arenaModel.features.pressSeats,
    props.arenaModel.features.centerJumbotron,
    props.arenaModel.features.standingTerrace,
    props.arenaModel.showBroadcastCrew,
    props.arenaModel.showRafterBanners,
    props.arenaModel.showCrowdFlags,
    props.arenaModel.showTierRibbons,
    props.arenaModel.effectiveRoofStyle,
    props.arenaModel.effectiveLightingPreset,
    props.arenaModel.effectiveBoardStyle,
    props.arenaModel.capacity,
    props.arenaModel.tier.id,
    props.arenaModel.tier.lowerRows,
    props.arenaModel.tier.upperRows,
    props.arenaModel.fanStrategy,
    props.venueName,
    props.hostClubName,
    props.venueMode,
    props.isEmptyInfrastructure,
    props.showCrowd,
    props.isFinal4Weekend,
    final4ColorsSig,
    sponsorSig,
    rafterBannerSig,
    retiredLegendSig,
  ]);

  // Instant (<0.05ms) dynamic crowd fill update for real changing attendance per matchday
  useEffect(() => {
    applyLiveCrowdFillRef.current?.();
  }, [props.arenaModel.attendance, props.arenaModel.capacity, props.showCrowd]);

  // Opponent / club color / kit skin updates inside the active real arena (never rebuilds geometry)
  useEffect(() => {
    if (!didMountSkinRef.current) {
      didMountSkinRef.current = true;
      return;
    }
    if (propsRef.current.isSimulatingLive) {
      applyLiveArenaSkinRef.current?.();
      return;
    }
    rebuildStadiumRef.current?.();
  }, [
    props.arenaModel.resolvedApronHex,
    props.arenaModel.resolvedCreaseHex,
    props.arenaModel.resolvedCenterCircleHex,
    props.arenaModel.resolvedSeatHex,
    props.hostClubCode,
    props.visitorClubName,
    props.visitorClubCode,
    props.hostCountry,
    props.visitorCountry,
    props.hostPrimaryHex,
    props.hostSecondaryHex,
    props.visitorPrimaryHex,
    props.visitorSecondaryHex,
    props.isHomeGame,
    props.broadcastAccentHex,
    props.kitMakerLabel,
    props.isDerby,
  ]);

  // Fast <0.2ms in-place Canvas2D jumbotron score repaint (never rebuilds 3D stadium geometry)
  useEffect(() => {
    updateJumbotronScoreRef.current?.();
  }, [
    props.scoreHome,
    props.scoreVisitor,
    props.hostClubCode,
    props.visitorClubCode,
    props.venueName,
    props.hostPrimaryHex,
    props.visitorPrimaryHex,
    props.broadcastAccentHex,
  ]);

  useEffect(() => {
    syncPausedStateRef.current?.(Boolean(props.paused));
  }, [props.paused]);

  useEffect(() => {
    if (!props.isSimulatingLive) {
      if (pendingStadiumRebuildAfterSimRef.current) {
        pendingStadiumRebuildAfterSimRef.current = false;
        rebuildStadiumRef.current?.();
      }
      if (pendingPlayersRebuildAfterSimRef.current) {
        pendingPlayersRebuildAfterSimRef.current = false;
        rebuildPlayersRef.current?.();
      }
    }
  }, [props.isSimulatingLive]);

  useEffect(() => {
    if (!didMountPlayersRef.current) {
      didMountPlayersRef.current = true;
      return;
    }
    if (propsRef.current.isSimulatingLive) {
      applyLiveArenaSkinRef.current?.();
      return;
    }
    rebuildPlayersRef.current?.();
  }, [
    props.hostKit.primary,
    props.hostKit.secondary,
    props.hostKit.shorts,
    props.hostKit.pattern,
    props.hostKit.accent,
    props.visitorKit.primary,
    props.visitorKit.secondary,
    props.visitorKit.shorts,
    props.visitorKit.pattern,
    props.visitorKit.accent,
    props.isEmptyInfrastructure,
  ]);

  useEffect(() => {
    const prev = prevCameraSyncRef.current;
    const cameraModeChanged = props.cameraMode !== prev.cameraMode;
    const azimuthOffsetChanged = Math.abs(props.cameraAzimuthOffsetRad - prev.azimuthOffset) > 1e-4;
    const wasSimulatingLive = prev.isSimulatingLive;

    prevCameraSyncRef.current = {
      cameraMode: props.cameraMode,
      azimuthOffset: props.cameraAzimuthOffsetRad,
      isSimulatingLive: props.isSimulatingLive,
    };

    const shouldApply = shouldApplyCameraTargetUpdate({
      cameraModeChanged,
      azimuthOffsetChanged,
      isSimulatingLive: props.isSimulatingLive,
      wasSimulatingLive,
      hasUserCustomOrbit: hasUserCustomOrbitRef.current,
    });

    if (shouldApply) {
      if (cameraModeChanged) {
        hasUserCustomOrbitRef.current = false;
      }
      setCameraTargetRef.current?.(
        props.cameraMode,
        props.cameraAzimuthOffsetRad,
        props.isSimulatingLive,
        cameraModeChanged
      );
    }
  }, [props.cameraMode, props.cameraAzimuthOffsetRad, props.isSimulatingLive]);

  useEffect(() => {
    setOrbitControlRef.current?.(props.orbitEnabled, props.autoOrbit, props.isSimulatingLive);
  }, [props.orbitEnabled, props.autoOrbit, props.isSimulatingLive]);

  if (webglUnavailable) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white bg-[#0B101C]">
        <div className="text-sm font-bold">{props.venueName}</div>
        <div className="text-xs text-white/70 mt-1">
          {props.arenaModel.interior.name} · {props.arenaModel.capacity.toLocaleString()} seats
        </div>
      </div>
    );
  }

  const canOrbitNow = resolveOrbitInteractiveState(props.orbitEnabled, props.isSimulatingLive);
  const effectiveVenueMode = props.venueMode ?? (props.isHomeGame ? 'home' : 'away');
  const resolvedHostPreview = resolveHostFanPalette({
    hostPrimaryHex: props.hostPrimaryHex,
    hostSecondaryHex: props.hostSecondaryHex,
  });
  const resolvedAwayPreview = resolveAwayFanPalette({
    hostPrimaryHex: props.hostPrimaryHex,
    visitorPrimaryHex: props.visitorPrimaryHex,
    visitorSecondaryHex: props.visitorSecondaryHex,
  });

  const resolvedHostUltraPreview = resolveRegionalUltraProfile({
    country: props.hostCountry,
    fanStrategy: effectiveVenueMode === 'neutral' ? 'balanced' : props.arenaModel.fanStrategy,
    stakesBoost: props.stakesBoost,
  });

  return (
    <div
      ref={mountRef}
      data-orbit-state={canOrbitNow ? 'active' : 'locked'}
      data-venue-mode={effectiveVenueMode}
      data-ultra-culture={resolvedHostUltraPreview.tier}
      data-ultra-country={resolvedHostUltraPreview.countryCode}
      data-host-fan-primary={resolvedHostPreview.primaryHex}
      data-host-fan-secondary={resolvedHostPreview.secondaryHex}
      data-away-fan-primary={resolvedAwayPreview.primaryHex}
      data-away-fan-secondary={resolvedAwayPreview.secondaryHex}
      data-center-logo-url={effectiveVenueMode === 'neutral' ? '' : props.clubLogoUrl || ''}
      className={`absolute inset-0 w-full h-full ${
        canOrbitNow ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-default touch-pan-y'
      }`}
      aria-label={`Interactive 3D Cel-Shaded Diorama View of ${props.venueName}`}
    />
  );
};
