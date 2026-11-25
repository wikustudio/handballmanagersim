import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameState, Language } from '../types';
import { CourtsideAnalytics, LiveSeasonProgress, resolveArenaColorScheme } from '../utils/courtsideStats';
import {
  ArenaArchitectureModel,
  ArenaDesignId,
  ArenaInteriorFeatures,
  ArenaInteriorId,
  buildArenaArchitectureModel,
  evaluateArenaSeat,
} from '../utils/arenaArchitecture';
import { ClubLogo } from './ClubLogo';
import { SimulatingOverlay, SimulatedFixture } from './SimulatingOverlay';
import {
  ActiveSponsorBrand,
  computeFittedBoardFontPx,
  formatSponsorBoardText,
  normalizeReadableBoardAngle,
  resolveActiveSponsorBrands,
} from '../utils/sponsorBranding';
import { computeCourtPlayFrame, CourtPlayFrame } from '../utils/courtPlayScenes';
import {
  computeFanAnimationPose,
  resolveSpectatorHeadColor,
} from '../utils/arenaCrowdAnimation';

export type CourtCameraMode = 'isometric' | 'topdown' | 'endzone';

interface CourtSimulationCardProps {
  analytics: CourtsideAnalytics;
  club?: any;
  simState?: GameState;
  tactic: string;
  isFirstHalf: boolean;
  hasSupercup: boolean;
  supercupTitle?: string;
  isRelegationFight?: boolean;
  mediaPressureScore: number;
  disabled?: boolean;
  lang?: Language;
  variant?: 'matchday' | 'infrastructure';
  overrideCapacity?: number;
  overrideAttendance?: number;
  overrideDesignId?: ArenaDesignId;
  overrideInteriorId?: ArenaInteriorId;
  overrideInteriorFeatures?: Partial<ArenaInteriorFeatures>;
  sponsors?: ActiveSponsorBrand[];
  isSimulatingLive?: boolean;
  simulationPhase?: 'first_half' | 'second_half' | 'full' | 'idle';
  totalMatchdays?: number;
  onSimulationComplete?: () => void;
  onLiveProgressChange?: (progress: LiveSeasonProgress | null) => void;
  onOpenTeamModal?: (clubObj?: any) => void;
  onSimulate: () => void;
  onOpenTactics: () => void;
  onOpenPressRoom: () => void;
  onOpenArena: () => void;
}

interface Vec2 {
  x: number;
  y: number;
}

export const CourtSimulationCard: React.FC<CourtSimulationCardProps> = ({
  analytics,
  club,
  simState,
  tactic,
  isFirstHalf,
  hasSupercup,
  supercupTitle,
  isRelegationFight = false,
  mediaPressureScore,
  disabled = false,
  lang = 'en',
  variant = 'matchday',
  overrideCapacity,
  overrideAttendance,
  overrideDesignId,
  overrideInteriorId,
  overrideInteriorFeatures,
  sponsors,
  isSimulatingLive = false,
  simulationPhase = 'full',
  totalMatchdays = 34,
  onSimulationComplete,
  onLiveProgressChange,
  onOpenTeamModal,
  onSimulate,
  onOpenTactics,
  onOpenArena,
}) => {
  const activeSponsors = useMemo(
    () => sponsors ?? resolveActiveSponsorBrands(simState),
    [sponsors, simState]
  );
  const [camera, setCamera] = useState<CourtCameraMode>('isometric');
  const [liveOpponent, setLiveOpponent] = useState<{
    color?: string;
    color2?: string;
  } | null>(null);

  const onLiveProgressChangeRef = useRef(onLiveProgressChange);
  useEffect(() => {
    onLiveProgressChangeRef.current = onLiveProgressChange;
  }, [onLiveProgressChange]);

  useEffect(() => {
    if (!isSimulatingLive) {
      setLiveOpponent(null);
      onLiveProgressChangeRef.current?.(null);
    }
  }, [isSimulatingLive]);

  const handleLiveFixtureChange = useCallback(
    (
      fixture: SimulatedFixture,
      _matchday: number,
      _targetEnd: number,
      liveProgress: LiveSeasonProgress
    ) => {
      setLiveOpponent({
        color: fixture.opponent.color,
        color2: fixture.opponent.color2,
      });
      onLiveProgressChangeRef.current?.(liveProgress);
    },
    []
  );

  const activeColors = useMemo(
    () =>
      resolveArenaColorScheme(
        club?.color || analytics.clubColor,
        club?.color2 || analytics.clubColor2,
        liveOpponent?.color || analytics.featuredMatch.opponentColor,
        liveOpponent?.color2 || analytics.featuredMatch.opponentColor2
      ),
    [
      club?.color,
      club?.color2,
      analytics.clubColor,
      analytics.clubColor2,
      liveOpponent?.color,
      liveOpponent?.color2,
      analytics.featuredMatch.opponentColor,
      analytics.featuredMatch.opponentColor2,
    ]
  );

  const isEmptyInfrastructure = variant === 'infrastructure';
  const effectiveCapacity = overrideCapacity ?? club?.stadium ?? analytics.stadiumCapacity ?? 4500;
  const effectiveAttendance = isEmptyInfrastructure
    ? 0
    : overrideAttendance ?? analytics.featuredMatch.attendanceNumeric ?? Math.round(effectiveCapacity * 0.85);
  const effectiveDesignId: ArenaDesignId =
    overrideDesignId ?? club?.arenaDesign ?? analytics.arenaDesign ?? 'terracotta_courtside';
  const effectiveInteriorId: ArenaInteriorId =
    overrideInteriorId ?? club?.arenaInterior ?? analytics.arenaInterior ?? 'hexenkessel_cauldron';
  const effectiveInteriorFeatures: Partial<ArenaInteriorFeatures> | undefined =
    overrideInteriorFeatures ?? club?.arenaInteriorFeatures ?? analytics.arenaInteriorFeatures;

  const activeFanStrategy = club?.fanStrategy || simState?.fanStrategy || 'balanced';
  const isVipStrategyActive = activeFanStrategy === 'corporate';
  const isUltrasStrategyActive = activeFanStrategy === 'ultras';
  const careerTrophyCount = Math.max(0, Number(simState?.totals?.trophies || 0));

  const arenaModel: ArenaArchitectureModel = useMemo(
    () =>
      buildArenaArchitectureModel({
        capacity: effectiveCapacity,
        attendance: effectiveAttendance,
        designId: effectiveDesignId,
        interiorId: effectiveInteriorId,
        interiorFeatures: effectiveInteriorFeatures,
        clubColors: activeColors,
        vipEnabled: isVipStrategyActive,
        seed: (analytics.selectedYear || 2026) + String(analytics.clubFullName || '').length * 13,
      }),
    [
      effectiveCapacity,
      effectiveAttendance,
      effectiveDesignId,
      effectiveInteriorId,
      effectiveInteriorFeatures,
      activeColors,
      isVipStrategyActive,
      analytics.selectedYear,
      analytics.clubFullName,
    ]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const centerLogoImgRef = useRef<HTMLImageElement | null>(null);

  // Preload official local club crest if present so it can be painted cleanly at center court
  useEffect(() => {
    const candidateLogo = club?.logo || analytics.clubLogo;
    if (!candidateLogo || typeof Image === 'undefined') {
      centerLogoImgRef.current = null;
      redrawRef.current?.();
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      centerLogoImgRef.current = img;
      redrawRef.current?.();
    };
    img.onerror = () => {
      centerLogoImgRef.current = null;
      redrawRef.current?.();
    };
    img.src = candidateLogo;
  }, [club?.logo, analytics.clubLogo]);

  const propsRef = useRef({
    camera,
    tactic,
    clubShortName: analytics.clubShortName,
    clubCode: analytics.clubCode,
    arenaName: analytics.arenaName,
    activeColors,
    arenaModel,
    activeSponsors,
    isSimulatingLive,
    variant,
    isUltrasActive: isUltrasStrategyActive,
    careerTrophies: careerTrophyCount,
    opponentShort: analytics.featuredMatch.opponentShort,
  });

  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    propsRef.current = {
      camera,
      tactic,
      clubShortName: analytics.clubShortName,
      clubCode: analytics.clubCode,
      arenaName: analytics.arenaName,
      activeColors,
      arenaModel,
      activeSponsors,
      isSimulatingLive,
      variant,
      isUltrasActive: isUltrasStrategyActive,
      careerTrophies: careerTrophyCount,
      opponentShort: analytics.featuredMatch.opponentShort,
    };
    redrawRef.current?.();
  }, [
    camera,
    tactic,
    analytics.clubShortName,
    analytics.clubCode,
    analytics.arenaName,
    activeColors,
    arenaModel,
    activeSponsors,
    isSimulatingLive,
    variant,
    isUltrasStrategyActive,
    careerTrophyCount,
    analytics.featuredMatch.opponentShort,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scheduleNext = () => {
      if (unmounted || prefersReducedMotion || propsRef.current.variant === 'infrastructure') return;
      const delayMs = propsRef.current.isSimulatingLive ? 45 : 64;
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        if (!unmounted) {
          rafId = requestAnimationFrame(renderFrame);
        }
      }, delayMs);
    };

    const renderFrame = (timestamp: number) => {
      if (unmounted) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) {
        scheduleNext();
        return;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const W = rect.width;
      const H = rect.height;
      const isCompact = W < 500;

      const {
        camera: cam,
        tactic: curTactic,
        clubShortName,
        clubCode,
        arenaName: curArenaName,
        activeColors: colors,
        arenaModel: arch,
        activeSponsors: curSponsors,
        isSimulatingLive: liveSim,
        variant: curVariant,
        isUltrasActive: curUltrasActive,
        careerTrophies: curCareerTrophies,
        opponentShort: curOpponentShort,
      } = propsRef.current;

      const { design, interior, features, tier } = arch;

      // 1. Arena Bowl Background (Driven by Selected Interior Architecture)
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, interior.bowlBgStops[0]);
      bgGrad.addColorStop(0.5, interior.bowlBgStops[1]);
      bgGrad.addColorStop(1, interior.bowlBgStops[2]);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Architectural Ceiling & Spotlight Atmosphere tailored to each Interior Style
      const spotY = curVariant === 'infrastructure' ? H * 0.54 : isCompact ? H * 0.57 : H * 0.55;
      const spot = ctx.createRadialGradient(
        W * 0.5,
        spotY,
        16,
        W * 0.5,
        spotY,
        W * (tier.hasLuxuryFinish ? 0.64 : 0.58)
      );
      spot.addColorStop(0, interior.spotlightRgba);
      spot.addColorStop(1, interior.spotlightOuterRgba);
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);

      if (interior.id === 'nordic_timber_hall') {
        // Warm diffused Scandinavian skylight glow along upper roof bay
        const skyGlow = ctx.createLinearGradient(0, 0, 0, H * 0.42);
        skyGlow.addColorStop(0, 'rgba(255, 232, 194, 0.16)');
        skyGlow.addColorStop(1, 'rgba(255, 232, 194, 0)');
        ctx.fillStyle = skyGlow;
        ctx.fillRect(0, 0, W, H * 0.42);
      } else if (interior.id === 'cyber_obsidian_arena') {
        // Crisp broadcast upper rim glow tinted subtly by club LED accent
        const rimGlow = ctx.createRadialGradient(W * 0.5, H * 0.16, 12, W * 0.5, H * 0.28, W * 0.52);
        rimGlow.addColorStop(0, 'rgba(56, 189, 248, 0.13)');
        rimGlow.addColorStop(1, 'rgba(10, 14, 23, 0)');
        ctx.fillStyle = rimGlow;
        ctx.fillRect(0, 0, W, H * 0.58);
      } else if (interior.id === 'mediterranean_palau') {
        // Warm Mediterranean golden-ochre architectural dome uplight
        const domeGlow = ctx.createRadialGradient(W * 0.5, H * 0.24, 18, W * 0.5, H * 0.34, W * 0.56);
        domeGlow.addColorStop(0, 'rgba(245, 196, 120, 0.16)');
        domeGlow.addColorStop(1, 'rgba(40, 32, 30, 0)');
        ctx.fillStyle = domeGlow;
        ctx.fillRect(0, 0, W, H * 0.62);
      }

      // Responsive 3D -> 2D Camera Projection (scales cleanly down to 320px mobile!)
      const hasUpper = tier.upperRows > 0;
      const bowlZoomAdjust = hasUpper ? 0.92 : 0.98;

      const project = (u: number, v: number, z = 0): Vec2 => {
        if (cam === 'topdown') {
          const maxWFactor = isCompact ? 0.72 : 0.62;
          const maxHFactor = isCompact ? 0.66 : 0.92;
          const cw = Math.min(W * maxWFactor, H * maxHFactor) * bowlZoomAdjust;
          const ch = cw * 0.5;
          const cx = W * 0.5;
          const cy = curVariant === 'infrastructure' ? H * 0.53 : isCompact ? H * 0.58 : H * 0.56;
          return {
            x: cx + u * (cw * 0.5),
            y: cy + v * (ch * 0.5) - z * 11,
          };
        }
        if (cam === 'endzone') {
          const depth = (u + 1) * 0.5;
          const persp = 0.48 + depth * 0.5;
          const cx = W * 0.5;
          const topBase = curVariant === 'infrastructure' ? H * 0.29 : isCompact ? H * 0.36 : H * 0.31;
          const spanH = isCompact ? H * 0.43 : H * 0.48;
          const cy = topBase + depth * spanH;
          return {
            x: cx + v * (W * (isCompact ? 0.35 : 0.33)) * persp * bowlZoomAdjust,
            y: cy - z * 24 * persp,
          };
        }
        const cx = W * 0.495;
        const cy =
          curVariant === 'infrastructure'
            ? H * 0.555
            : isCompact
            ? H * 0.595
            : H * 0.565;
        const baseScale = isCompact
          ? Math.min(W / 540, H / 430)
          : Math.min(W / 685, H / 455);
        const scale = baseScale * bowlZoomAdjust;
        const ux = 196 * scale;
        const uy = 93 * scale;
        const vx = -122 * scale;
        const vy = 70 * scale;
        return {
          x: cx + u * ux + v * vx,
          y: cy + u * uy + v * vy - z * 34 * scale,
        };
      };

      const seatScale = Math.max(0.62, Math.min(1.08, W / 640));

      // Solve on-court play frame upfront so every stadium tribune reacts live to goals, saves & fast breaks
      let activePlayFrame: CourtPlayFrame | null = null;
      let activeCyclePhase = 0.18;
      if (curVariant !== 'infrastructure') {
        const tempoFactor = liveSim ? 2.4 : 1;
        const cycleDuration = 22 / tempoFactor;
        activeCyclePhase = prefersReducedMotion
          ? 0.18
          : ((timestamp * 0.001) % cycleDuration) / cycleDuration;
        activePlayFrame = computeCourtPlayFrame(curTactic, activeCyclePhase);
        if (canvas.dataset.scene !== activePlayFrame.scene) {
          canvas.dataset.scene = activePlayFrame.scene;
        }
        const nextCrowdState =
          arch.attendance <= 0
            ? 'empty'
            : activePlayFrame.scene === 'goal_celebration'
            ? 'celebrating'
            : activePlayFrame.scene === 'fast_break'
            ? 'surging'
            : activePlayFrame.scene === 'counter_transition'
            ? 'defending'
            : 'chanting';
        if (canvas.dataset.crowdState !== nextCrowdState) {
          canvas.dataset.crowdState = nextCrowdState;
        }
      } else if (canvas.dataset.crowdState !== 'empty') {
        canvas.dataset.crowdState = 'empty';
      }

      const fillQuad = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, fill: string, stroke?: string) => {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      };

      // Helper: Draw a single seat shell or animated spectator at projected 2D point
      const drawSeatOrFan = (
        pt: Vec2,
        occupant: ReturnType<typeof evaluateArenaSeat>,
        standIdx: number,
        tierIdx: 0 | 1,
        rowIdx: number,
        colIdx: number,
        totalCols: number,
        isTopDown = false
      ) => {
        const rBase = (isTopDown ? 2.2 : 2.76) * seatScale;
        if (occupant === 'empty') {
          // Empty structural arena seat tailored to selected interior architecture
          if (interior.seatStyle === 'timber_frame') {
            // Nordic Timber: Deep forest cushion framed in pale Scandinavian oak trim
            ctx.fillStyle = interior.emptySeatHex;
            ctx.fillRect(pt.x - rBase * 0.92, pt.y - rBase * 0.72, rBase * 1.84, rBase * 1.32);
            ctx.fillStyle = interior.emptySeatBackHex;
            ctx.fillRect(pt.x - rBase * 0.96, pt.y - rBase * 1.12, rBase * 1.92, rBase * 0.44);
            ctx.fillRect(pt.x - rBase * 0.96, pt.y - rBase * 0.68, rBase * 0.24, rBase * 1.2);
            ctx.fillRect(pt.x + rBase * 0.72, pt.y - rBase * 0.68, rBase * 0.24, rBase * 1.2);
          } else if (interior.seatStyle === 'sleek_bucket') {
            // Modern Glass & LED: Sleek obsidian bucket shell with brushed chrome top rail
            ctx.fillStyle = interior.emptySeatHex;
            ctx.fillRect(pt.x - rBase * 0.92, pt.y - rBase * 0.75, rBase * 1.84, rBase * 1.35);
            ctx.fillStyle = interior.emptySeatBackHex;
            ctx.fillRect(pt.x - rBase * 0.9, pt.y - rBase * 1.04, rBase * 1.8, rBase * 0.34);
          } else if (interior.seatStyle === 'classic_shell') {
            // Mediterranean Coliseum: Rounded terracotta-crimson classic stadium shell
            ctx.fillStyle = interior.emptySeatHex;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y - rBase * 0.12, rBase * 0.92, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = interior.emptySeatBackHex;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y - rBase * 0.52, rBase * 0.78, Math.PI, Math.PI * 2);
            ctx.fill();
          } else {
            // Classic Cauldron: Molded dark slate stadium bucket seat
            ctx.fillStyle = interior.emptySeatHex;
            ctx.fillRect(pt.x - rBase * 0.95, pt.y - rBase * 0.75, rBase * 1.9, rBase * 1.35);
            ctx.fillStyle = interior.emptySeatBackHex;
            ctx.fillRect(pt.x - rBase * 0.85, pt.y - rBase * 1.05, rBase * 1.7, rBase * 0.45);
          }
          return;
        }

        const fanColor =
          occupant === 'away_fan'
            ? colors.awayJerseyColor
            : occupant === 'home_primary'
            ? colors.homeJerseyColor
            : colors.homeShortsColor;

        const isAwayOccupant = occupant === 'away_fan';
        const teamPrimaryHex = isAwayOccupant ? colors.awayJerseyColor : colors.homeJerseyColor;
        const teamSecondaryRaw = isAwayOccupant ? colors.awayShortsColor : colors.homeShortsColor;
        const teamSecondaryHex =
          teamSecondaryRaw.toUpperCase() === teamPrimaryHex.toUpperCase()
            ? '#FFFFFF'
            : teamSecondaryRaw;

        const fanPose = computeFanAnimationPose({
          occupant,
          standIndex: standIdx,
          tierIndex: tierIdx,
          rowIndex: rowIdx,
          colIndex: colIdx,
          totalCols,
          timestampMs: timestamp,
          scene: activePlayFrame ? activePlayFrame.scene : 'set_play',
          cyclePhase: activeCyclePhase,
          celebrationIntensity: activePlayFrame ? activePlayFrame.celebrationIntensity : 0,
          isSimulatingLive: liveSim,
          prefersReducedMotion,
          isUltrasActive: curUltrasActive,
        });

        if (isTopDown) {
          const pulsedR = rBase * 1.06 * fanPose.topDownPulse;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pulsedR, 0, Math.PI * 2);
          ctx.fillStyle = fanColor;
          ctx.fill();
          if (fanPose.wavingFlag) {
            ctx.fillStyle = teamPrimaryHex;
            ctx.fillRect(pt.x - pulsedR * 1.35, pt.y - pulsedR * 1.25, pulsedR * 1.35, pulsedR * 0.9);
            ctx.fillStyle = teamSecondaryHex;
            ctx.fillRect(pt.x, pt.y - pulsedR * 1.25, pulsedR * 1.35, pulsedR * 0.9);
          } else if (fanPose.holdingScarf) {
            ctx.fillStyle = teamSecondaryHex;
            ctx.fillRect(pt.x - pulsedR * 0.95, pt.y - pulsedR * 0.32, pulsedR * 1.9, pulsedR * 0.64);
          }
          return;
        }

        const dx = fanPose.swayXNormalized * rBase;
        const dy = fanPose.dyNormalized * rBase;
        const fx = pt.x + dx;
        const fy = pt.y + dy;

        // Subtle bucket-seat base glimpse underneath jumping supporters
        if (fanPose.dyNormalized < -0.55) {
          ctx.fillStyle = interior.emptySeatHex;
          ctx.fillRect(pt.x - rBase * 0.8, pt.y - rBase * 0.35, rBase * 1.6, rBase * 0.75);
        }

        // Raised cheering / clapping arms & optional overhead Ultras scarf (fast fillRect V-arms)
        if (fanPose.armRaise > 0.26) {
          const armLift = (1.05 + fanPose.armRaise * 1.55) * rBase;
          const armSpread = (0.92 + fanPose.armRaise * 0.48) * rBase;
          const armThick = Math.max(1.15, 0.54 * rBase);
          const shoulderY = fy - rBase * 0.42;

          ctx.fillStyle = fanColor;
          ctx.fillRect(fx - rBase * 0.96, shoulderY - armLift * 0.56, armThick, armLift * 0.6);
          ctx.fillRect(fx - armSpread - armThick * 0.35, shoulderY - armLift, armThick, armLift * 0.58);
          ctx.fillRect(fx + rBase * 0.96 - armThick, shoulderY - armLift * 0.56, armThick, armLift * 0.6);
          ctx.fillRect(fx + armSpread - armThick * 0.65, shoulderY - armLift, armThick, armLift * 0.58);

          if (fanPose.holdingScarf && !fanPose.wavingFlag) {
            const scarfY = shoulderY - armLift - rBase * 0.18;
            const scarfHalfW = armSpread * 1.08;
            const scarfH = Math.max(1.45, rBase * 0.58);
            ctx.fillStyle = teamPrimaryHex;
            ctx.fillRect(fx - scarfHalfW, scarfY - scarfH * 0.5, scarfHalfW * 2, scarfH);
            ctx.fillStyle = teamSecondaryHex;
            ctx.fillRect(fx - scarfHalfW, scarfY - scarfH * 0.5, scarfHalfW * 0.36, scarfH);
            ctx.fillRect(fx + scarfHalfW * 0.64, scarfY - scarfH * 0.5, scarfHalfW * 0.36, scarfH);
          }
        }

        // Spectator shoulders/shirt (slightly fuller shoulder span for authentic dense cauldron crowd)
        ctx.beginPath();
        ctx.ellipse(fx, fy, rBase * 1.28, rBase * 1.0, 0, 0, Math.PI * 2);
        ctx.fillStyle = fanColor;
        ctx.fill();

        // Spectator head with natural non-striped variation
        ctx.beginPath();
        ctx.arc(fx, fy - rBase * 1.14, rBase * 0.69, 0, Math.PI * 2);
        ctx.fillStyle = resolveSpectatorHeadColor(standIdx, tierIdx, rowIdx, colIdx);
        ctx.fill();

        // Waving Team-Colored Supporter Flag (home or away club colors!)
        if (fanPose.wavingFlag) {
          const tilt = fanPose.flagWaveAngle * 0.42;
          const poleLen = rBase * 4.4;
          const baseX = fx + rBase * 0.72;
          const baseY = fy - rBase * 0.55;
          const tipX = baseX + Math.sin(tilt) * poleLen;
          const tipY = baseY - Math.cos(tilt) * poleLen;

          // Flagpole shaft
          ctx.fillStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(baseX - 0.6, baseY);
          ctx.lineTo(baseX + 0.6, baseY);
          ctx.lineTo(tipX + 0.6, tipY);
          ctx.lineTo(tipX - 0.6, tipY);
          ctx.closePath();
          ctx.fill();

          const dirSign = tilt >= 0 ? 1 : -1;
          const flagW = rBase * 3.35 * dirSign;
          const flagH = rBase * 2.15;
          const flutter = Math.sin(fanPose.flagWaveAngle * 2.4) * rBase * 0.75;
          const attachLowX = baseX + Math.sin(tilt) * (poleLen - flagH);
          const attachLowY = baseY - Math.cos(tilt) * (poleLen - flagH);
          const midAttachX = (tipX + attachLowX) * 0.5;
          const midAttachY = (tipY + attachLowY) * 0.5;
          const outerTopX = tipX + flagW;
          const outerTopY = tipY + flutter;
          const outerMidX = midAttachX + flagW;
          const outerMidY = midAttachY + flutter;
          const outerBotX = attachLowX + flagW;
          const outerBotY = attachLowY + flutter;

          // Upper stripe (Team Primary Color)
          ctx.fillStyle = teamPrimaryHex;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(outerTopX, outerTopY);
          ctx.lineTo(outerMidX, outerMidY);
          ctx.lineTo(midAttachX, midAttachY);
          ctx.closePath();
          ctx.fill();

          // Lower stripe (Team Secondary Color)
          ctx.fillStyle = teamSecondaryHex;
          ctx.beginPath();
          ctx.moveTo(midAttachX, midAttachY);
          ctx.lineTo(outerMidX, outerMidY);
          ctx.lineTo(outerBotX, outerBotY);
          ctx.lineTo(attachLowX, attachLowY);
          ctx.closePath();
          ctx.fill();
        }
      };

      // Helper: Render a stepped 3D stand section along either a constant-v sideline or constant-u endzone
      const render3DStand = (opts: {
        axis: 'sideline_far' | 'endzone_left' | 'sideline_near_cutaway' | 'endzone_right_cutaway' | 'sideline_left_ez' | 'sideline_right_ez';
        standIndex: number;
        spanStart: number;
        spanEnd: number;
        baseOffset: number;
        rowDepth: number;
        rowRise: number;
        lowerRows: number;
        upperRows: number;
        cols: number;
        hasVip: boolean;
        hasPress?: boolean;
      }) => {
        const mapPoint = (along: number, depthOut: number, z: number): Vec2 => {
          if (opts.axis === 'sideline_far' || opts.axis === 'sideline_left_ez') {
            return project(along, -(opts.baseOffset + depthOut), z);
          }
          if (opts.axis === 'sideline_near_cutaway' || opts.axis === 'sideline_right_ez') {
            return project(along, opts.baseOffset + depthOut, z);
          }
          if (opts.axis === 'endzone_left') {
            return project(-(opts.baseOffset + depthOut), along, z);
          }
          return project(opts.baseOffset + depthOut, along, z);
        };

        const effectiveRowRise = opts.rowRise * interior.rakeMultiplier;
        const totalLowerDepth = opts.lowerRows * opts.rowDepth;
        const totalLowerZ = opts.lowerRows * effectiveRowRise;
        const isBackgroundStand =
          opts.axis !== 'sideline_near_cutaway' && opts.axis !== 'endzone_right_cutaway';

        // Lower Bowl Structural Riser Slab
        const lb0 = mapPoint(opts.spanStart, 0, 0);
        const lb1 = mapPoint(opts.spanEnd, 0, 0);
        const lb2 = mapPoint(opts.spanEnd, totalLowerDepth + 0.04, totalLowerZ);
        const lb3 = mapPoint(opts.spanStart, totalLowerDepth + 0.04, totalLowerZ);
        fillQuad(lb0, lb1, lb2, lb3, interior.riserBaseHex, interior.riserEdgeStroke);

        // Stepped Terrace Lines on Lower Bowl
        ctx.strokeStyle = interior.riserEdgeStroke;
        ctx.lineWidth = 0.85;
        for (let r = 1; r <= opts.lowerRows; r++) {
          const d = r * opts.rowDepth;
          const z = r * effectiveRowRise;
          const a = mapPoint(opts.spanStart, d, z);
          const b = mapPoint(opts.spanEnd, d, z);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }

        // Architectural Concrete / Timber Staircase Aisles
        const aisleStride = Math.max(7, Math.floor(opts.cols / (tier.aisleCount + 1)));
        if (isBackgroundStand) {
          for (let c = aisleStride; c < opts.cols - 1; c += aisleStride) {
            const tCenter = opts.cols > 1 ? c / (opts.cols - 1) : 0.5;
            const halfStep = 0.014;
            const alongA = opts.spanStart + (opts.spanEnd - opts.spanStart) * Math.max(0, tCenter - halfStep);
            const alongB = opts.spanStart + (opts.spanEnd - opts.spanStart) * Math.min(1, tCenter + halfStep);
            const s0 = mapPoint(alongA, 0.01, 0.004);
            const s1 = mapPoint(alongB, 0.01, 0.004);
            const s2 = mapPoint(alongB, totalLowerDepth + 0.02, totalLowerZ + 0.004);
            const s3 = mapPoint(alongA, totalLowerDepth + 0.02, totalLowerZ + 0.004);
            fillQuad(s0, s1, s2, s3, interior.aisleStepHex);

            // Recessed Concrete Vomitory Entry Portal on Classic Cauldron stands
            if (interior.perimeterWallStyle === 'vomitories' && opts.lowerRows >= 4) {
              const vDepthStart = Math.max(0.08, totalLowerDepth * 0.48);
              const vDepthEnd = Math.min(totalLowerDepth + 0.01, vDepthStart + opts.rowDepth * 1.9);
              const vZStart = vDepthStart / opts.rowDepth * effectiveRowRise;
              const vZEnd = vDepthEnd / opts.rowDepth * effectiveRowRise;
              const vSpan = 0.024;
              const va = opts.spanStart + (opts.spanEnd - opts.spanStart) * Math.max(0.02, tCenter - vSpan);
              const vb = opts.spanStart + (opts.spanEnd - opts.spanStart) * Math.min(0.98, tCenter + vSpan);
              const vp0 = mapPoint(va, vDepthStart, vZStart + 0.005);
              const vp1 = mapPoint(vb, vDepthStart, vZStart + 0.005);
              const vp2 = mapPoint(vb, vDepthEnd, vZEnd + 0.005);
              const vp3 = mapPoint(va, vDepthEnd, vZEnd + 0.005);
              fillQuad(vp0, vp1, vp2, vp3, '#0B101B', 'rgba(148,163,184,0.38)');
            }
          }
        }

        // Draw Lower Bowl Seats (back-to-front or row-by-row)
        const rowOrderLower =
          opts.axis === 'sideline_near_cutaway' || opts.axis === 'endzone_right_cutaway'
            ? Array.from({ length: opts.lowerRows }, (_, i) => i)
            : Array.from({ length: opts.lowerRows }, (_, i) => opts.lowerRows - 1 - i);

        for (const r of rowOrderLower) {
          const d = (r + 0.55) * opts.rowDepth;
          const z = (r + 0.55) * effectiveRowRise;
          for (let c = 0; c < opts.cols; c++) {
            if (c > 0 && c < opts.cols - 1 && c % aisleStride === 0) continue;

            const t = opts.cols > 1 ? c / (opts.cols - 1) : 0.5;
            const along = opts.spanStart + (opts.spanEnd - opts.spanStart) * t;
            const pt = mapPoint(along, d, z);
            const occ = evaluateArenaSeat({
              standIndex: opts.standIndex,
              tierIndex: 0,
              rowIndex: r,
              totalRowsInTier: opts.lowerRows,
              colIndex: c,
              totalCols: opts.cols,
              occupancyRatio: arch.occupancyRatio,
            });
            drawSeatOrFan(pt, occ, opts.standIndex, 0, r, c, opts.cols, false);
          }
        }

        // VIP Hospitality Skybox Gallery — styled to match selected Interior Architecture
        const renderVipSkyboxBand = (vipD0: number, vipZ0: number, vipD1: number, vipZ1: number) => {
          const v0 = mapPoint(opts.spanStart, vipD0, vipZ0);
          const v1 = mapPoint(opts.spanEnd, vipD0, vipZ0);
          const v2 = mapPoint(opts.spanEnd, vipD1, vipZ1);
          const v3 = mapPoint(opts.spanStart, vipD1, vipZ1);

          fillQuad(v0, v1, v2, v3, interior.vipWallHex, interior.vipTrimHex);

          const suiteCount = Math.max(
            4,
            Math.min(10, tier.vipSuiteCount || Math.floor(opts.cols / 5))
          );
          for (let sb = 0; sb < suiteCount; sb++) {
            const st0 = sb / suiteCount;
            const st1 = (sb + 1) / suiteCount;
            const u0 = opts.spanStart + (opts.spanEnd - opts.spanStart) * (st0 + 0.012);
            const u1 = opts.spanStart + (opts.spanEnd - opts.spanStart) * (st1 - 0.012);
            const b0 = mapPoint(u0, vipD0 + 0.008, vipZ0 + 0.014);
            const b1 = mapPoint(u1, vipD0 + 0.008, vipZ0 + 0.014);
            const b2 = mapPoint(u1, vipD1 - 0.006, vipZ1 - 0.012);
            const b3 = mapPoint(u0, vipD1 - 0.006, vipZ1 - 0.012);
            fillQuad(b0, b1, b2, b3, interior.vipGlassHex, interior.vipTrimHex);

            // Interior hospitality counter rail along lower glass pane
            const c0 = mapPoint(u0 + (u1 - u0) * 0.08, vipD0 + 0.025, vipZ0 + (vipZ1 - vipZ0) * 0.28);
            const c1 = mapPoint(u1 - (u1 - u0) * 0.08, vipD0 + 0.025, vipZ0 + (vipZ1 - vipZ0) * 0.28);
            ctx.beginPath();
            ctx.moveTo(c0.x, c0.y);
            ctx.lineTo(c1.x, c1.y);
            ctx.strokeStyle =
              interior.id === 'cyber_obsidian_arena'
                ? 'rgba(186, 230, 253, 0.55)'
                : 'rgba(253, 230, 138, 0.52)';
            ctx.lineWidth = 1.05;
            ctx.stroke();

            // Warm/ice-white pendant suite ceiling glow
            const lamp = mapPoint((u0 + u1) * 0.5, (vipD0 + vipD1) * 0.56, vipZ0 + (vipZ1 - vipZ0) * 0.74);
            ctx.beginPath();
            ctx.arc(lamp.x, lamp.y, 1.75 * seatScale, 0, Math.PI * 2);
            ctx.fillStyle =
              interior.id === 'cyber_obsidian_arena'
                ? 'rgba(224, 242, 254, 0.96)'
                : 'rgba(255, 244, 214, 0.94)';
            ctx.fill();

            // Seated VIP hospitality guests inside glass bays on Matchday
            if (curVariant !== 'infrastructure' && arch.occupancyRatio > 0.1) {
              const guestFracs = [0.34, 0.66];
              guestFracs.forEach((gf, gIdx) => {
                if ((sb * 3 + gIdx) % 5 === 0 && arch.occupancyRatio < 0.72) return;
                const gp = mapPoint(
                  u0 + (u1 - u0) * gf,
                  vipD0 + (vipD1 - vipD0) * 0.36,
                  vipZ0 + (vipZ1 - vipZ0) * 0.36
                );
                const gr = 1.55 * seatScale;
                ctx.beginPath();
                ctx.arc(gp.x, gp.y, gr, 0, Math.PI * 2);
                ctx.fillStyle = gIdx === 0 ? '#0F172A' : colors.homeJerseyColor;
                ctx.fill();
                ctx.beginPath();
                ctx.arc(gp.x, gp.y - gr * 1.1, gr * 0.62, 0, Math.PI * 2);
                ctx.fillStyle = '#F2C9A4';
                ctx.fill();
              });
            }
          }

          ctx.strokeStyle =
            interior.fasciaAccentMode === 'dual_neon'
              ? colors.ledRibbonColor
              : interior.vipTrimHex;
          ctx.lineWidth = interior.fasciaAccentMode === 'dual_neon' ? 2.2 : 1.7;
          ctx.beginPath();
          ctx.moveTo(v0.x, v0.y);
          ctx.lineTo(v1.x, v1.y);
          ctx.moveTo(v3.x, v3.y);
          ctx.lineTo(v2.x, v2.y);
          ctx.stroke();

          // Architectural VIP SUITES cornice badge on far sideline
          if (opts.axis === 'sideline_far' && !isCompact) {
            const pL = mapPoint(-0.18, vipD1, vipZ1 + 0.01);
            const pR = mapPoint(0.18, vipD1, vipZ1 + 0.01);
            const midX = (pL.x + pR.x) * 0.5;
            const midY = (pL.y + pR.y) * 0.5 - 3.5;
            const bAng = normalizeReadableBoardAngle(Math.atan2(pR.y - pL.y, pR.x - pL.x));
            ctx.save();
            ctx.translate(midX, midY);
            ctx.rotate(bAng);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
            ctx.fillRect(-26, -5.5, 52, 10.5);
            ctx.strokeStyle = interior.vipTrimHex;
            ctx.lineWidth = 0.9;
            ctx.strokeRect(-26, -5.5, 52, 10.5);
            ctx.font = '800 6.5px "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = '#FEF3C7';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('VIP SUITES', 0, 0);
            ctx.restore();
          }
        };

        // Dedicated Midfield Press & Broadcast Media Tribune (2 rows of desks, glowing monitors, commentary booths & camera rig)
        const renderPressTribuneBay = (pressD0: number, pressZ0: number) => {
          if (!opts.hasPress) return;
          const isSidelineFar = opts.axis === 'sideline_far';
          const isEndzoneSide = opts.axis === 'sideline_left_ez';
          if (!isSidelineFar && !isEndzoneSide) return;

          const pSpanHalf = isSidelineFar ? 0.35 : 0.32;
          const deckD0 = Math.max(0.03, pressD0 - opts.rowDepth * 1.95);
          const deckD1 = pressD0 + 0.025;
          const deckZ0 = Math.max(0.02, pressZ0 - effectiveRowRise * 1.95);
          const deckZ1 = pressZ0 + 0.024;

          // Recessed press platform slab
          const pd0 = mapPoint(-pSpanHalf, deckD0, deckZ0);
          const pd1 = mapPoint(pSpanHalf, deckD0, deckZ0);
          const pd2 = mapPoint(pSpanHalf, deckD1, deckZ1);
          const pd3 = mapPoint(-pSpanHalf, deckD1, deckZ1);
          fillQuad(pd0, pd1, pd2, pd3, '#101724', 'rgba(148, 163, 184, 0.65)');

          // Front vertical press desk parapet fascia
          const pfTop0 = mapPoint(-pSpanHalf, deckD0, deckZ0 + 0.042);
          const pfTop1 = mapPoint(pSpanHalf, deckD0, deckZ0 + 0.042);
          fillQuad(pd0, pd1, pfTop1, pfTop0, '#1E293B', 'rgba(226, 232, 240, 0.55)');

          // 2 Tiered Rows of Press Desks + Glowing Telemetry Monitors + Media Seats/Journalists
          const deskRows = 2;
          const deskCols = isCompact ? 6 : 9;
          for (let dr = 0; dr < deskRows; dr++) {
            const fracR = (dr + 0.35) / deskRows;
            const dRow = deckD0 + (deckD1 - deckD0) * fracR;
            const zRow = deckZ0 + (deckZ1 - deckZ0) * fracR + 0.03;

            // Continuous long press desk surface
            const dl0 = mapPoint(-pSpanHalf + 0.045, dRow, zRow);
            const dl1 = mapPoint(pSpanHalf - 0.045, dRow, zRow);
            const dl2 = mapPoint(pSpanHalf - 0.045, dRow + 0.024, zRow + 0.01);
            const dl3 = mapPoint(-pSpanHalf + 0.045, dRow + 0.024, zRow + 0.01);
            fillQuad(
              dl0,
              dl1,
              dl2,
              dl3,
              interior.id === 'nordic_timber_hall' ? '#C79F6D' : '#CBD5E1',
              'rgba(15, 23, 42, 0.5)'
            );

            for (let dc = 0; dc < deskCols; dc++) {
              const uDesk =
                -pSpanHalf + 0.075 + ((pSpanHalf * 2 - 0.15) * dc) / Math.max(1, deskCols - 1);
              const screenPt = mapPoint(uDesk, dRow + 0.01, zRow + 0.014);
              const seatPt = mapPoint(uDesk, dRow + 0.034, zRow + 0.018);

              // Glowing press laptop / stats monitor
              const mw = 3.2 * seatScale;
              const mh = 2.0 * seatScale;
              ctx.fillStyle =
                curVariant === 'infrastructure'
                  ? 'rgba(56, 189, 248, 0.58)'
                  : dc % 2 === 0
                  ? '#38BDF8'
                  : '#FDE68A';
              ctx.fillRect(screenPt.x - mw * 0.5, screenPt.y - mh, mw, mh);

              // Media seat (empty executive swivel chair in Infrastructure; journalist with headset on Matchday)
              if (curVariant === 'infrastructure' || arch.occupancyRatio <= 0.05) {
                const sr = 1.75 * seatScale;
                ctx.beginPath();
                ctx.arc(seatPt.x, seatPt.y, sr, 0, Math.PI * 2);
                ctx.fillStyle = '#334155';
                ctx.fill();
                ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
                ctx.lineWidth = 0.6;
                ctx.stroke();
              } else {
                const jr = 2.05 * seatScale;
                ctx.beginPath();
                ctx.arc(seatPt.x, seatPt.y, jr, 0, Math.PI * 2);
                ctx.fillStyle = dc % 3 === 0 ? '#1E293B' : dc % 3 === 1 ? '#334155' : '#0F172A';
                ctx.fill();
                ctx.beginPath();
                ctx.arc(seatPt.x, seatPt.y - jr * 1.05, jr * 0.62, 0, Math.PI * 2);
                ctx.fillStyle = dc % 2 === 0 ? '#E8BE9E' : '#C99672';
                ctx.fill();
              }
            }
          }

          // Flanking Glazed TV Commentary Booths on Left & Right Ends of Press Tribune
          if (isSidelineFar) {
            (
              [
                [-pSpanHalf - 0.065, -pSpanHalf + 0.01],
                [pSpanHalf - 0.01, pSpanHalf + 0.065],
              ] as const
            ).forEach(([bu0, bu1]) => {
              const cb0 = mapPoint(bu0, deckD0 + 0.008, deckZ0 + 0.018);
              const cb1 = mapPoint(bu1, deckD0 + 0.008, deckZ0 + 0.018);
              const cb2 = mapPoint(bu1, deckD1, deckZ1 + 0.07);
              const cb3 = mapPoint(bu0, deckD1, deckZ1 + 0.07);
              fillQuad(cb0, cb1, cb2, cb3, 'rgba(56, 189, 248, 0.28)', '#E2E8F0');
            });

            // Centered Midfield Broadcast TV Camera Rig on Press Parapet
            const camBase = mapPoint(0, deckD0 + 0.006, deckZ0 + 0.055);
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(camBase.x - 4.2 * seatScale, camBase.y - 3.6 * seatScale, 8.4 * seatScale, 4.4 * seatScale);
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = 0.85;
            ctx.strokeRect(camBase.x - 4.2 * seatScale, camBase.y - 3.6 * seatScale, 8.4 * seatScale, 4.4 * seatScale);
            // Red live tally light on Matchday (amber standby in Infrastructure)
            ctx.beginPath();
            ctx.arc(camBase.x + 2.5 * seatScale, camBase.y - 2.3 * seatScale, 1.3 * seatScale, 0, Math.PI * 2);
            ctx.fillStyle = curVariant === 'infrastructure' ? '#FBBF24' : '#EF4444';
            ctx.fill();

            // Crisp PRESS label on front fascia
            const labelMid = mapPoint(0, deckD0, deckZ0 + 0.02);
            const pressAng = normalizeReadableBoardAngle(
              Math.atan2(pd1.y - pd0.y, pd1.x - pd0.x)
            );
            ctx.save();
            ctx.translate(labelMid.x, labelMid.y);
            ctx.rotate(pressAng);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.fillRect(-18, -4.5, 36, 9);
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 0.85;
            ctx.strokeRect(-18, -4.5, 36, 9);
            ctx.font = '800 6px "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = '#E0F2FE';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('PRESS', 0, 0);
            ctx.restore();
          }
        };

        // Helper: Architectural Upper Perimeter Back Wall crowning the top of each background stand
        const renderUpperPerimeterWall = (topDepth: number, topZ: number) => {
          if (!isBackgroundStand) return;
          const wallHeight =
            interior.perimeterWallStyle === 'colonnade_arches'
              ? 0.24
              : interior.perimeterWallStyle === 'timber_slats'
              ? 0.22
              : interior.perimeterWallStyle === 'glass_led_crown'
              ? 0.21
              : 0.17;
          const wBase0 = mapPoint(opts.spanStart, topDepth, topZ);
          const wBase1 = mapPoint(opts.spanEnd, topDepth, topZ);
          const wTop1 = mapPoint(opts.spanEnd, topDepth + 0.015, topZ + wallHeight);
          const wTop0 = mapPoint(opts.spanStart, topDepth + 0.015, topZ + wallHeight);

          fillQuad(wBase0, wBase1, wTop1, wTop0, interior.wallPrimaryHex, 'rgba(255,255,255,0.12)');

          if (interior.perimeterWallStyle === 'timber_slats') {
            // Vertical Nordic oak acoustic slats + warm skylight cornice
            const slatCount = Math.max(14, Math.round(opts.cols * 0.55));
            for (let si = 1; si < slatCount; si++) {
              const frac = si / slatCount;
              const along = opts.spanStart + (opts.spanEnd - opts.spanStart) * frac;
              const sb = mapPoint(along, topDepth, topZ);
              const st = mapPoint(along, topDepth + 0.015, topZ + wallHeight);
              ctx.beginPath();
              ctx.moveTo(sb.x, sb.y);
              ctx.lineTo(st.x, st.y);
              ctx.strokeStyle = si % 2 === 0 ? interior.wallAccentHex : interior.wallSecondaryHex;
              ctx.lineWidth = si % 4 === 0 ? 1.5 : 0.9;
              ctx.stroke();
            }
            // Warm backlit oak crown beam
            ctx.beginPath();
            ctx.moveTo(wTop0.x, wTop0.y);
            ctx.lineTo(wTop1.x, wTop1.y);
            ctx.strokeStyle = '#F3D6A7';
            ctx.lineWidth = 2.4;
            ctx.stroke();
          } else if (interior.perimeterWallStyle === 'glass_led_crown') {
            // Smoked panoramic sky-lounge curtain glass + mullions + dual 360° glowing club LED ribbons
            const panelCount = Math.max(8, Math.round(opts.cols * 0.24));
            for (let gi = 0; gi < panelCount; gi++) {
              const f0 = gi / panelCount + 0.008;
              const f1 = (gi + 1) / panelCount - 0.008;
              const a0 = opts.spanStart + (opts.spanEnd - opts.spanStart) * f0;
              const a1 = opts.spanStart + (opts.spanEnd - opts.spanStart) * f1;
              const gp0 = mapPoint(a0, topDepth + 0.003, topZ + 0.025);
              const gp1 = mapPoint(a1, topDepth + 0.003, topZ + 0.025);
              const gp2 = mapPoint(a1, topDepth + 0.012, topZ + wallHeight - 0.03);
              const gp3 = mapPoint(a0, topDepth + 0.012, topZ + wallHeight - 0.03);
              fillQuad(
                gp0,
                gp1,
                gp2,
                gp3,
                gi % 2 === 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.16)',
                'rgba(226, 232, 240, 0.32)'
              );
            }
            // Lower & Upper glowing club-accent LED strips along the crown wall
            ctx.save();
            ctx.strokeStyle = colors.ledRibbonColor;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(wTop0.x, wTop0.y);
            ctx.lineTo(wTop1.x, wTop1.y);
            ctx.stroke();
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(wBase0.x, wBase0.y);
            ctx.lineTo(wBase1.x, wBase1.y);
            ctx.stroke();
            ctx.restore();
          } else if (interior.perimeterWallStyle === 'colonnade_arches') {
            // Iconic Mediterranean vaulted stone colonnade gallery with warm sunlit clerestory arches
            const archCount = Math.max(5, Math.min(10, Math.round(opts.cols * 0.18)));
            for (let ai = 0; ai < archCount; ai++) {
              const f0 = ai / archCount + 0.018;
              const f1 = (ai + 1) / archCount - 0.018;
              const fMid = (f0 + f1) * 0.5;
              const a0 = opts.spanStart + (opts.spanEnd - opts.spanStart) * f0;
              const a1 = opts.spanStart + (opts.spanEnd - opts.spanStart) * f1;
              const aMid = opts.spanStart + (opts.spanEnd - opts.spanStart) * fMid;
              const pBotL = mapPoint(a0, topDepth + 0.004, topZ + 0.018);
              const pBotR = mapPoint(a1, topDepth + 0.004, topZ + 0.018);
              const pMidL = mapPoint(a0, topDepth + 0.009, topZ + wallHeight * 0.58);
              const pMidR = mapPoint(a1, topDepth + 0.009, topZ + wallHeight * 0.58);
              const pCrown = mapPoint(aMid, topDepth + 0.013, topZ + wallHeight * 0.90);

              ctx.beginPath();
              ctx.moveTo(pBotL.x, pBotL.y);
              ctx.lineTo(pMidL.x, pMidL.y);
              ctx.quadraticCurveTo(pCrown.x, pCrown.y, pMidR.x, pMidR.y);
              ctx.lineTo(pBotR.x, pBotR.y);
              ctx.closePath();
              ctx.fillStyle = 'rgba(255, 214, 148, 0.34)';
              ctx.fill();
              ctx.strokeStyle = interior.wallAccentHex;
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
            // Sculpted travertine stone cornice cap
            ctx.beginPath();
            ctx.moveTo(wTop0.x, wTop0.y);
            ctx.lineTo(wTop1.x, wTop1.y);
            ctx.strokeStyle = interior.wallAccentHex;
            ctx.lineWidth = 2.6;
            ctx.stroke();

            // Midfield Presidential Royal Tribune Box on the Far Sideline
            if (opts.axis === 'sideline_far') {
              const r0 = mapPoint(-0.22, topDepth - 0.01, topZ - 0.01);
              const r1 = mapPoint(0.22, topDepth - 0.01, topZ - 0.01);
              const r2 = mapPoint(0.22, topDepth + 0.014, topZ + wallHeight * 0.72);
              const r3 = mapPoint(-0.22, topDepth + 0.014, topZ + wallHeight * 0.72);
              fillQuad(r0, r1, r2, r3, '#4B2822', '#E3C79E');
            }
          } else {
            // Classic Cauldron: Industrial steel pilasters + concourse safety bays
            const bayCount = Math.max(5, Math.round(opts.cols * 0.16));
            for (let bi = 1; bi < bayCount; bi++) {
              const frac = bi / bayCount;
              const along = opts.spanStart + (opts.spanEnd - opts.spanStart) * frac;
              const pb = mapPoint(along, topDepth, topZ);
              const pt = mapPoint(along, topDepth + 0.015, topZ + wallHeight);
              ctx.beginPath();
              ctx.moveTo(pb.x, pb.y);
              ctx.lineTo(pt.x, pt.y);
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(wTop0.x, wTop0.y);
            ctx.lineTo(wTop1.x, wTop1.y);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        };

        // Midfield Press & Broadcast Media Tribune mounted at upper rim of Lower Bowl
        if (opts.hasPress) {
          renderPressTribuneBay(totalLowerDepth + 0.01, totalLowerZ);
        }

        // Single-tier arena with VIP Suites enabled: crown the lower bowl with an illuminated VIP Hospitality Penthouse Band!
        let crownDepth = totalLowerDepth + 0.04;
        let crownZ = totalLowerZ;
        if (opts.upperRows === 0 && opts.hasVip) {
          renderVipSkyboxBand(
            totalLowerDepth + 0.02,
            totalLowerZ + 0.012,
            totalLowerDepth + 0.135,
            totalLowerZ + 0.145
          );
          crownDepth = totalLowerDepth + 0.135;
          crownZ = totalLowerZ + 0.145;
        }

        // Multi-tier Upper Deck + Mezzanine Fascia / VIP Skybox Ribbon
        if (opts.upperRows > 0) {
          const concourseGap = opts.hasVip ? 0.112 : 0.058;
          const vipRise = opts.hasVip ? 0.118 : 0.052;
          const upperBaseDepth = totalLowerDepth + concourseGap;
          const upperBaseZ = totalLowerZ + vipRise;

          if (opts.hasVip) {
            renderVipSkyboxBand(totalLowerDepth + 0.02, totalLowerZ + 0.01, upperBaseDepth, upperBaseZ);
          } else {
            // Architectural Mezzanine Fascia Beam tailored to selected interior
            const f0 = mapPoint(opts.spanStart, totalLowerDepth + 0.015, totalLowerZ);
            const f1 = mapPoint(opts.spanEnd, totalLowerDepth + 0.015, totalLowerZ);
            const f2 = mapPoint(opts.spanEnd, upperBaseDepth, upperBaseZ);
            const f3 = mapPoint(opts.spanStart, upperBaseDepth, upperBaseZ);
            fillQuad(f0, f1, f2, f3, interior.fasciaHex, interior.riserEdgeStroke);

            if (interior.fasciaAccentMode === 'dual_neon') {
              ctx.strokeStyle = colors.ledRibbonColor;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(f0.x, f0.y);
              ctx.lineTo(f1.x, f1.y);
              ctx.stroke();
              ctx.strokeStyle = '#38BDF8';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(f3.x, f3.y);
              ctx.lineTo(f2.x, f2.y);
              ctx.stroke();
            } else if (interior.fasciaAccentMode === 'warm_timber') {
              ctx.strokeStyle = '#E5C392';
              ctx.lineWidth = 2.1;
              ctx.beginPath();
              ctx.moveTo(f3.x, f3.y);
              ctx.lineTo(f2.x, f2.y);
              ctx.stroke();
            } else if (interior.fasciaAccentMode === 'brass_stone') {
              ctx.strokeStyle = '#E3C79E';
              ctx.lineWidth = 2.0;
              ctx.beginPath();
              ctx.moveTo(f3.x, f3.y);
              ctx.lineTo(f2.x, f2.y);
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.moveTo(f0.x, f0.y);
              ctx.lineTo(f1.x, f1.y);
              ctx.strokeStyle = colors.ledRibbonColor;
              ctx.lineWidth = 2.2;
              ctx.stroke();
            }
          }

          const totalUpperDepth = upperBaseDepth + opts.upperRows * opts.rowDepth * 0.95;
          const totalUpperZ = upperBaseZ + opts.upperRows * effectiveRowRise * 1.12;

          const ub0 = mapPoint(opts.spanStart, upperBaseDepth, upperBaseZ);
          const ub1 = mapPoint(opts.spanEnd, upperBaseDepth, upperBaseZ);
          const ub2 = mapPoint(opts.spanEnd, totalUpperDepth + 0.03, totalUpperZ);
          const ub3 = mapPoint(opts.spanStart, totalUpperDepth + 0.03, totalUpperZ);
          fillQuad(ub0, ub1, ub2, ub3, interior.riserUpperHex, interior.riserEdgeStroke);

          // Upper tier staircase aisles
          if (isBackgroundStand) {
            for (let c = aisleStride; c < opts.cols - 1; c += aisleStride) {
              const tCenter = opts.cols > 1 ? c / (opts.cols - 1) : 0.5;
              const alongA = opts.spanStart + (opts.spanEnd - opts.spanStart) * Math.max(0, tCenter - 0.013);
              const alongB = opts.spanStart + (opts.spanEnd - opts.spanStart) * Math.min(1, tCenter + 0.013);
              const us0 = mapPoint(alongA, upperBaseDepth + 0.005, upperBaseZ + 0.004);
              const us1 = mapPoint(alongB, upperBaseDepth + 0.005, upperBaseZ + 0.004);
              const us2 = mapPoint(alongB, totalUpperDepth + 0.015, totalUpperZ + 0.004);
              const us3 = mapPoint(alongA, totalUpperDepth + 0.015, totalUpperZ + 0.004);
              fillQuad(us0, us1, us2, us3, interior.aisleStepHex);
            }
          }

          for (let r = opts.upperRows - 1; r >= 0; r--) {
            const d = upperBaseDepth + (r + 0.55) * opts.rowDepth * 0.95;
            const z = upperBaseZ + (r + 0.55) * effectiveRowRise * 1.12;
            for (let c = 0; c < opts.cols; c++) {
              if (c > 0 && c < opts.cols - 1 && c % aisleStride === 0) continue;

              const t = opts.cols > 1 ? c / (opts.cols - 1) : 0.5;
              const along = opts.spanStart + (opts.spanEnd - opts.spanStart) * t;
              const pt = mapPoint(along, d, z);
              const occ = evaluateArenaSeat({
                standIndex: opts.standIndex,
                tierIndex: 1,
                rowIndex: r,
                totalRowsInTier: opts.upperRows,
                colIndex: c,
                totalCols: opts.cols,
                occupancyRatio: arch.occupancyRatio,
              });
              drawSeatOrFan(pt, occ, opts.standIndex, 1, r, c, opts.cols, false);
            }
          }

          crownDepth = totalUpperDepth + 0.03;
          crownZ = totalUpperZ;
        }

        renderUpperPerimeterWall(crownDepth, crownZ);
      };

      // =======================================================================
      // 2. DRAW SCALED BACKGROUND SPECTATOR STANDS (BEFORE COURT FLOOR)
      // =======================================================================
      if (cam === 'isometric') {
        const sidelineCols = isCompact ? Math.round(tier.sidelineCols * 0.76) : tier.sidelineCols;
        const endzoneCols = isCompact ? Math.round(tier.endzoneCols * 0.76) : tier.endzoneCols;
        const endLower = Math.max(2, Math.min(tier.lowerRows, tier.endzoneRows));
        const endUpper = tier.upperRows > 0 ? Math.max(1, tier.upperRows - 1) : 0;

        // Architectural Back Corner: Filled Curved Seating Bowl vs. Open Corner Feature
        {
          const cornerRowDepth = 0.066;
          const cornerRowRise = 0.051 * tier.standElevationScale * interior.rakeMultiplier;
          const cornerLowerRows = Math.max(2, Math.min(tier.lowerRows, endLower));
          const cornerUpperRows = endUpper;
          const lowerCornerD = cornerLowerRows * cornerRowDepth;
          const lowerCornerZ = cornerLowerRows * cornerRowRise;
          const hasCornerVip = features.vipSuites;
          const vipD0 = lowerCornerD + 0.02;
          const vipZ0 = lowerCornerZ + 0.012;
          const vipD1 =
            cornerUpperRows > 0
              ? lowerCornerD + (hasCornerVip ? 0.112 : 0.058)
              : lowerCornerD + (hasCornerVip ? 0.135 : 0.04);
          const vipZ1 =
            cornerUpperRows > 0
              ? lowerCornerZ + (hasCornerVip ? 0.118 : 0.052)
              : lowerCornerZ + (hasCornerVip ? 0.145 : 0);

          if (features.filledCorners) {
            // FILLED CORNERS: Curved Multi-Tier Corner Seating Bowl wrapping seamlessly between sidelines & endzone
            const arcSegs = 6;
            const cornerPt = (angleT: number, radialD: number, z: number): Vec2 => {
              const theta = angleT * (Math.PI * 0.5);
              // Bridge (-1.11, -1.01) at theta=0 smoothly to (-1.03, -1.12) at theta=PI/2
              const baseU = -1.02 - 0.09 * Math.cos(theta);
              const baseV = -1.01 - 0.11 * Math.sin(theta);
              const u = baseU - radialD * Math.cos(theta);
              const v = baseV - radialD * Math.sin(theta);
              return project(u, v, z);
            };

            // Curved Lower Corner Riser Slab
            for (let seg = 0; seg < arcSegs; seg++) {
              const a0 = seg / arcSegs;
              const a1 = (seg + 1) / arcSegs;
              fillQuad(
                cornerPt(a0, 0, 0),
                cornerPt(a1, 0, 0),
                cornerPt(a1, lowerCornerD + 0.04, lowerCornerZ),
                cornerPt(a0, lowerCornerD + 0.04, lowerCornerZ),
                interior.riserBaseHex,
                interior.riserEdgeStroke
              );
            }

            // Curved terrace step lines
            ctx.strokeStyle = interior.riserEdgeStroke;
            ctx.lineWidth = 0.85;
            for (let r = 1; r <= cornerLowerRows; r++) {
              const d = r * cornerRowDepth;
              const z = r * cornerRowRise;
              ctx.beginPath();
              for (let seg = 0; seg <= arcSegs; seg++) {
                const pt = cornerPt(seg / arcSegs, d, z);
                if (seg === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
              }
              ctx.stroke();
            }

            // Lower Corner Curved Rows of Seats / Fans
            const cornerColsBase = isCompact ? 5 : 7;
            for (let r = cornerLowerRows - 1; r >= 0; r--) {
              const d = (r + 0.55) * cornerRowDepth;
              const z = (r + 0.55) * cornerRowRise;
              const rowCols = cornerColsBase + Math.floor(r * 0.65);
              for (let c = 0; c < rowCols; c++) {
                const aT = (c + 0.5) / rowCols;
                const pt = cornerPt(aT, d, z);
                const occ = evaluateArenaSeat({
                  standIndex: 4,
                  tierIndex: 0,
                  rowIndex: r,
                  totalRowsInTier: cornerLowerRows,
                  colIndex: c,
                  totalCols: rowCols,
                  occupancyRatio: arch.occupancyRatio,
                });
                drawSeatOrFan(pt, occ, 4, 0, r, c, rowCols, false);
              }
            }

            // Curved Corner VIP Skybox Bridge (when VIP Suites are enabled!)
            if (hasCornerVip) {
              for (let seg = 0; seg < arcSegs; seg++) {
                const a0 = seg / arcSegs;
                const a1 = (seg + 1) / arcSegs;
                fillQuad(
                  cornerPt(a0, vipD0, vipZ0),
                  cornerPt(a1, vipD0, vipZ0),
                  cornerPt(a1, vipD1, vipZ1),
                  cornerPt(a0, vipD1, vipZ1),
                  interior.vipGlassHex,
                  interior.vipTrimHex
                );
              }
            }

            let cornerCrownD = hasCornerVip ? vipD1 : lowerCornerD + 0.04;
            let cornerCrownZ = hasCornerVip ? vipZ1 : lowerCornerZ;

            // Curved Upper Corner Seating Deck (multi-tier arenas)
            if (cornerUpperRows > 0) {
              const upperEndD = vipD1 + cornerUpperRows * cornerRowDepth * 0.95;
              const upperEndZ = vipZ1 + cornerUpperRows * cornerRowRise * 1.12;
              for (let seg = 0; seg < arcSegs; seg++) {
                const a0 = seg / arcSegs;
                const a1 = (seg + 1) / arcSegs;
                fillQuad(
                  cornerPt(a0, vipD1, vipZ1),
                  cornerPt(a1, vipD1, vipZ1),
                  cornerPt(a1, upperEndD + 0.03, upperEndZ),
                  cornerPt(a0, upperEndD + 0.03, upperEndZ),
                  interior.riserUpperHex,
                  interior.riserEdgeStroke
                );
              }
              for (let r = cornerUpperRows - 1; r >= 0; r--) {
                const d = vipD1 + (r + 0.55) * cornerRowDepth * 0.95;
                const z = vipZ1 + (r + 0.55) * cornerRowRise * 1.12;
                const rowCols = cornerColsBase + 3 + r;
                for (let c = 0; c < rowCols; c++) {
                  const aT = (c + 0.5) / rowCols;
                  const pt = cornerPt(aT, d, z);
                  const occ = evaluateArenaSeat({
                    standIndex: 4,
                    tierIndex: 1,
                    rowIndex: r,
                    totalRowsInTier: cornerUpperRows,
                    colIndex: c,
                    totalCols: rowCols,
                    occupancyRatio: arch.occupancyRatio,
                  });
                  drawSeatOrFan(pt, occ, 4, 1, r, c, rowCols, false);
                }
              }
              cornerCrownD = upperEndD + 0.03;
              cornerCrownZ = upperEndZ;
            }

            // Curved Upper Perimeter Wall capping the filled corner seamlessly
            const wallH = interior.perimeterWallStyle === 'colonnade_arches' ? 0.24 : 0.20;
            for (let seg = 0; seg < arcSegs; seg++) {
              const a0 = seg / arcSegs;
              const a1 = (seg + 1) / arcSegs;
              fillQuad(
                cornerPt(a0, cornerCrownD, cornerCrownZ),
                cornerPt(a1, cornerCrownD, cornerCrownZ),
                cornerPt(a1, cornerCrownD + 0.015, cornerCrownZ + wallH),
                cornerPt(a0, cornerCrownD + 0.015, cornerCrownZ + wallH),
                interior.wallPrimaryHex,
                'rgba(255,255,255,0.12)'
              );
            }
            ctx.beginPath();
            for (let seg = 0; seg <= arcSegs; seg++) {
              const pt = cornerPt(seg / arcSegs, cornerCrownD + 0.015, cornerCrownZ + wallH);
              if (seg === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle =
              interior.id === 'cyber_obsidian_arena' ? colors.ledRibbonColor : interior.wallAccentHex;
            ctx.lineWidth = 2.2;
            ctx.stroke();
          } else if (tier.hasCornerTowers || interior.id !== 'hexenkessel_cauldron') {
            // OPEN CORNERS: Architectural Corner Concourse / Media Pylon / Atrium / Rotunda (No Corner Seating)
            const cornerDepth = (tier.lowerRows + tier.upperRows * 0.9) * 0.068 + 0.14;
            const cornerZ = (tier.lowerRows + tier.upperRows * 1.1) * 0.052 * interior.rakeMultiplier;
            const cInner = project(-1.09, -1.11, 0.02);
            const cLeft = project(-1.09 - cornerDepth, -1.11, cornerZ * 0.42);
            const cApex = project(-1.09 - cornerDepth * 0.85, -1.11 - cornerDepth * 0.85, cornerZ * 0.48);
            const cRight = project(-1.09, -1.11 - cornerDepth, cornerZ * 0.42);
            fillQuad(cInner, cLeft, cApex, cRight, '#0B101C', interior.riserEdgeStroke);

            if (interior.id === 'cyber_obsidian_arena') {
              const pyBaseL = project(-1.09 - cornerDepth * 0.62, -1.11 - cornerDepth * 0.28, cornerZ * 0.35);
              const pyBaseR = project(-1.09 - cornerDepth * 0.28, -1.11 - cornerDepth * 0.62, cornerZ * 0.35);
              const pyTopR = project(-1.09 - cornerDepth * 0.28, -1.11 - cornerDepth * 0.62, cornerZ * 1.28);
              const pyTopL = project(-1.09 - cornerDepth * 0.62, -1.11 - cornerDepth * 0.28, cornerZ * 1.28);
              fillQuad(pyBaseL, pyBaseR, pyTopR, pyTopL, 'rgba(15, 23, 42, 0.94)', '#38BDF8');
              ctx.strokeStyle = colors.ledRibbonColor;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(pyBaseL.x, pyBaseL.y);
              ctx.lineTo(pyTopL.x, pyTopL.y);
              ctx.moveTo(pyBaseR.x, pyBaseR.y);
              ctx.lineTo(pyTopR.x, pyTopR.y);
              ctx.stroke();
            } else if (interior.id === 'nordic_timber_hall') {
              const lInner = project(-1.09 - cornerDepth * 0.36, -1.11 - cornerDepth * 0.36, cornerZ * 0.34);
              const lLeft = project(-1.09 - cornerDepth * 0.82, -1.11 - cornerDepth * 0.18, cornerZ * 0.92);
              const lApex = project(-1.09 - cornerDepth * 0.86, -1.11 - cornerDepth * 0.86, cornerZ * 1.08);
              const lRight = project(-1.09 - cornerDepth * 0.18, -1.11 - cornerDepth * 0.82, cornerZ * 0.92);
              fillQuad(lInner, lLeft, lApex, lRight, 'rgba(182, 138, 92, 0.55)', '#F3D6A7');
            } else if (interior.id === 'mediterranean_palau') {
              const lInner = project(-1.09 - cornerDepth * 0.38, -1.11 - cornerDepth * 0.38, cornerZ * 0.34);
              const lLeft = project(-1.09 - cornerDepth * 0.82, -1.11 - cornerDepth * 0.20, cornerZ * 0.92);
              const lApex = project(-1.09 - cornerDepth * 0.86, -1.11 - cornerDepth * 0.86, cornerZ * 1.06);
              const lRight = project(-1.09 - cornerDepth * 0.20, -1.11 - cornerDepth * 0.82, cornerZ * 0.92);
              fillQuad(lInner, lLeft, lApex, lRight, 'rgba(218, 178, 122, 0.36)', '#E3C79E');
            } else if (tier.hasLuxuryFinish) {
              const lInner = project(-1.09 - cornerDepth * 0.42, -1.11 - cornerDepth * 0.42, cornerZ * 0.4);
              const lLeft = project(-1.09 - cornerDepth * 0.82, -1.11 - cornerDepth * 0.2, cornerZ * 0.86);
              const lApex = project(-1.09 - cornerDepth * 0.86, -1.11 - cornerDepth * 0.86, cornerZ * 1.02);
              const lRight = project(-1.09 - cornerDepth * 0.2, -1.11 - cornerDepth * 0.82, cornerZ * 0.86);
              fillQuad(lInner, lLeft, lApex, lRight, 'rgba(251, 211, 128, 0.26)', 'rgba(245, 198, 92, 0.72)');
            }
          }
        }

        // Far Sideline Stand (Top-Right Tribune)
        render3DStand({
          axis: 'sideline_far',
          standIndex: 0,
          spanStart: -1.03,
          spanEnd: 1.03,
          baseOffset: 1.12,
          rowDepth: 0.068,
          rowRise: 0.052 * tier.standElevationScale,
          lowerRows: tier.lowerRows,
          upperRows: tier.upperRows,
          cols: sidelineCols,
          hasVip: features.vipSuites,
          hasPress: features.pressSeats,
        });

        // Left / Home Endzone Stand (Top-Left Tribune behind Left Goal)
        render3DStand({
          axis: 'endzone_left',
          standIndex: 1,
          spanStart: -1.01,
          spanEnd: 0.98,
          baseOffset: 1.11,
          rowDepth: 0.064,
          rowRise: 0.05 * tier.standElevationScale,
          lowerRows: endLower,
          upperRows: endUpper,
          cols: endzoneCols,
          hasVip: features.vipSuites,
        });

        // Overhead Arena Roof & Ceiling Architecture (4 Distinct Architectural Systems!)
        {
          ctx.save();
          const roofZ = tier.hasLuxuryFinish ? 1.02 : 0.96;
          const r1 = project(-0.92, -0.92, roofZ);
          const r2 = project(0.92, -0.92, roofZ);

          if (interior.roofStyle === 'timber_arches') {
            // Sweeping Glulam Laminated-Timber Roof Arches spanning above the bowl
            const archPositions = [-0.72, -0.22, 0.28, 0.76];
            archPositions.forEach((uPos) => {
              const pFar = project(uPos, -1.55, roofZ * 0.68);
              const pNear = project(uPos, -0.58, roofZ * 0.88);
              const pApex = project(uPos, -1.04, roofZ * 1.24);
              ctx.strokeStyle = 'rgba(218, 174, 118, 0.62)';
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(pFar.x, pFar.y);
              ctx.quadraticCurveTo(pApex.x, pApex.y, pNear.x, pNear.y);
              ctx.stroke();

              // Warm recessed pendant downlight under arch apex
              ctx.beginPath();
              ctx.arc(pApex.x, pApex.y + 4, 2.3, 0, Math.PI * 2);
              ctx.fillStyle = '#FEF3C7';
              ctx.fill();
            });
            // Longitudinal timber ridge purlin
            const pr1 = project(-0.88, -1.04, roofZ * 1.14);
            const pr2 = project(0.88, -1.04, roofZ * 1.14);
            ctx.strokeStyle = 'rgba(235, 198, 146, 0.45)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(pr1.x, pr1.y);
            ctx.lineTo(pr2.x, pr2.y);
            ctx.stroke();
          } else if (interior.roofStyle === 'led_halo') {
            // Floating Carbon-Graphite Overhead LED Halo Ring & Broadcast Rig
            const h1 = project(-0.84, -0.96, roofZ * 1.02);
            const h2 = project(0.84, -0.96, roofZ * 1.02);
            const h3 = project(0.76, -0.68, roofZ * 0.94);
            const h4 = project(-0.76, -0.68, roofZ * 0.94);
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            ctx.moveTo(h1.x, h1.y);
            ctx.lineTo(h2.x, h2.y);
            ctx.lineTo(h3.x, h3.y);
            ctx.lineTo(h4.x, h4.y);
            ctx.closePath();
            ctx.stroke();

            // Glowing inner club-color LED Halo rim + crisp cyan outer trim
            ctx.strokeStyle = colors.ledRibbonColor;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(h1.x, h1.y);
            ctx.lineTo(h2.x, h2.y);
            ctx.lineTo(h3.x, h3.y);
            ctx.lineTo(h4.x, h4.y);
            ctx.closePath();
            ctx.stroke();

            // Crisp broadcast LED pods along halo
            const podCount = 6;
            for (let li = 0; li <= podCount; li++) {
              const lt = li / podCount;
              const lx = h1.x + (h2.x - h1.x) * lt;
              const ly = h1.y + (h2.y - h1.y) * lt;
              const halo = ctx.createRadialGradient(lx, ly, 1, lx, ly, 8);
              halo.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
              halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
              ctx.fillStyle = halo;
              ctx.beginPath();
              ctx.arc(lx, ly, 8, 0, Math.PI * 2);
              ctx.fill();
              ctx.beginPath();
              ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
              ctx.fillStyle = '#F0F9FF';
              ctx.fill();
            }
          } else if (interior.roofStyle === 'coliseum_vault') {
            // Vaulted Ribbed Concrete Dome Arches radiating from the upper colonnade
            const ribStops = [-0.82, -0.42, 0.0, 0.42, 0.82];
            const crownPt = project(-0.12, -0.78, roofZ * 1.24);
            ribStops.forEach((uPos) => {
              const pierPt = project(uPos, -1.52, roofZ * 0.66);
              const ctrlPt = project(uPos * 0.55, -1.14, roofZ * 1.18);
              ctx.strokeStyle = 'rgba(227, 199, 158, 0.44)';
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.moveTo(pierPt.x, pierPt.y);
              ctx.quadraticCurveTo(ctrlPt.x, ctrlPt.y, crownPt.x, crownPt.y);
              ctx.stroke();
            });
            // Warm golden oculus ring at dome crown
            ctx.strokeStyle = 'rgba(245, 204, 134, 0.62)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.ellipse(crownPt.x, crownPt.y, 18 * seatScale, 8 * seatScale, -0.22, 0, Math.PI * 2);
            ctx.stroke();
          } else if (tier.hasRoofRig) {
            // Classic Cauldron: Exposed Industrial Double-Chord Steel Lattice Roof Truss
            const r1b = project(-0.88, -0.82, roofZ - 0.06);
            const r2b = project(0.88, -0.82, roofZ - 0.06);
            ctx.strokeStyle = tier.hasLuxuryFinish ? 'rgba(245, 198, 92, 0.58)' : 'rgba(203, 213, 225, 0.34)';
            ctx.lineWidth = tier.hasLuxuryFinish ? 2.2 : 1.7;
            ctx.beginPath();
            ctx.moveTo(r1.x, r1.y);
            ctx.lineTo(r2.x, r2.y);
            ctx.moveTo(r1b.x, r1b.y);
            ctx.lineTo(r2b.x, r2b.y);
            ctx.stroke();

            // Diagonal steel lattice cross-bracing between chords
            const braceSegments = 8;
            ctx.strokeStyle = tier.hasLuxuryFinish ? 'rgba(245, 198, 92, 0.32)' : 'rgba(203, 213, 225, 0.22)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            for (let bs = 0; bs < braceSegments; bs++) {
              const t0 = bs / braceSegments;
              const t1 = (bs + 1) / braceSegments;
              const a0x = r1.x + (r2.x - r1.x) * t0;
              const a0y = r1.y + (r2.y - r1.y) * t0;
              const b1x = r1b.x + (r2b.x - r1b.x) * t1;
              const b1y = r1b.y + (r2b.y - r1b.y) * t1;
              ctx.moveTo(a0x, a0y);
              ctx.lineTo(b1x, b1y);
            }
            ctx.stroke();

            const lightCount = tier.hasLuxuryFinish ? 7 : 5;
            for (let li = 0; li <= lightCount; li++) {
              const lt = li / lightCount;
              const lx = r1.x + (r2.x - r1.x) * lt;
              const ly = r1.y + (r2.y - r1.y) * lt;
              const halo = ctx.createRadialGradient(lx, ly, 1, lx, ly, tier.hasLuxuryFinish ? 10 : 7);
              halo.addColorStop(0, 'rgba(255, 244, 214, 0.62)');
              halo.addColorStop(1, 'rgba(255, 224, 150, 0)');
              ctx.fillStyle = halo;
              ctx.beginPath();
              ctx.arc(lx, ly, tier.hasLuxuryFinish ? 10 : 7, 0, Math.PI * 2);
              ctx.fill();
              ctx.beginPath();
              ctx.arc(lx, ly, tier.hasLuxuryFinish ? 2.5 : 2.2, 0, Math.PI * 2);
              ctx.fillStyle = tier.hasLuxuryFinish ? '#FFFBEB' : 'rgba(255, 250, 230, 0.78)';
              ctx.fill();
            }
          }

          // Hanging Championship Rafter Pennants (earned silverware displayed from the arena ceiling!)
          const visiblePennants = Math.min(6, curCareerTrophies);
          if (visiblePennants > 0 && (tier.hasRoofRig || interior.id !== 'hexenkessel_cauldron')) {
            for (let pi = 0; pi < visiblePennants; pi++) {
              const ptFrac = 0.24 + (pi / Math.max(1, visiblePennants - 1 || 1)) * (visiblePennants === 1 ? 0 : 0.52);
              const px = r1.x + (r2.x - r1.x) * ptFrac;
              const py = r1.y + (r2.y - r1.y) * ptFrac;
              const pw = 6.5 * seatScale;
              const ph = 13 * seatScale;
              ctx.fillStyle = pi % 2 === 0 ? '#D4AF37' : colors.homeJerseyColor;
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
              ctx.lineWidth = 0.8;
              ctx.beginPath();
              ctx.moveTo(px - pw * 0.5, py + 1.5);
              ctx.lineTo(px + pw * 0.5, py + 1.5);
              ctx.lineTo(px + pw * 0.5, py + ph * 0.72);
              ctx.lineTo(px, py + ph);
              ctx.lineTo(px - pw * 0.5, py + ph * 0.72);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // Home Ultras Supporter Balustrade Banners (behind Left Goal — intensifies in Ultras / Home Fortress mode)
        if (curVariant !== 'infrastructure' && arch.occupancyRatio > 0.12) {
          const homeSecHex =
            colors.homeShortsColor.toUpperCase() === colors.homeJerseyColor.toUpperCase()
              ? '#FFFFFF'
              : colors.homeShortsColor;
          const bannerSegments = curUltrasActive
            ? [
                { v0: -0.92, v1: -0.34, label: `${(clubCode || 'HBM').toUpperCase()} ULTRAS` },
                { v0: -0.26, v1: 0.28, label: 'HEXENKESSEL' },
                { v0: 0.36, v1: 0.90, label: (clubShortName || 'HOME').toUpperCase() },
              ]
            : [
                { v0: -0.82, v1: -0.24, label: `${(clubCode || 'HBM').toUpperCase()} FANS` },
                { v0: 0.24, v1: 0.82, label: (clubShortName || 'HOME').toUpperCase() },
              ];
          const bannerZBase = 0.115;
          const bannerZTop = 0.185;
          bannerSegments.forEach((seg, idx) => {
            const b0 = project(-1.12, seg.v0, bannerZBase);
            const b1 = project(-1.12, seg.v1, bannerZBase);
            const t1 = project(-1.12, seg.v1, bannerZTop);
            const t0 = project(-1.12, seg.v0, bannerZTop);
            fillQuad(
              b0,
              b1,
              t1,
              t0,
              idx % 2 === 0 ? colors.homeJerseyColor : homeSecHex,
              'rgba(255,255,255,0.42)'
            );
            const midX = (b0.x + b1.x + t0.x + t1.x) * 0.25;
            const midY = (b0.y + b1.y + t0.y + t1.y) * 0.25;
            const bAng = normalizeReadableBoardAngle(Math.atan2(b1.y - b0.y, b1.x - b0.x));
            const bSpan = Math.hypot(b1.x - b0.x, b1.y - b0.y);
            if (bSpan > 26) {
              ctx.save();
              ctx.translate(midX, midY);
              ctx.rotate(bAng);
              ctx.font = `800 ${Math.max(5.5, Math.min(7.5, bSpan * 0.12))}px "Plus Jakarta Sans", sans-serif`;
              ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#14161D';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(seg.label, 0, 0, bSpan * 0.88);
              ctx.restore();
            }
          });
        }

        // Club-Colored LED Advertising Perimeter Boards (Far Sideline & Left Endzone — Always Right-Side Up & Dynamically Scaled)
        if (curSponsors.length > 0) {
          const drawLedSponsorPanel = (
            uStart: number,
            vStart: number,
            uEnd: number,
            vEnd: number,
            label: string
          ) => {
            const b0 = project(uStart, vStart, 0.005);
            const b1 = project(uEnd, vEnd, 0.005);
            const t1 = project(uEnd, vEnd, 0.095);
            const t0 = project(uStart, vStart, 0.095);
            fillQuad(b0, b1, t1, t0, '#0F172A', 'rgba(255,255,255,0.22)');

            // Top illuminated club-color trim strip
            ctx.beginPath();
            ctx.moveTo(t0.x, t0.y);
            ctx.lineTo(t1.x, t1.y);
            ctx.strokeStyle = colors.ledRibbonColor;
            ctx.lineWidth = 2;
            ctx.stroke();

            const midX = (b0.x + b1.x + t0.x + t1.x) * 0.25;
            const midY = (b0.y + b1.y + t0.y + t1.y) * 0.25;
            const ang = normalizeReadableBoardAngle(Math.atan2(b1.y - b0.y, b1.x - b0.x));
            const panelPx = Math.hypot(b1.x - b0.x, b1.y - b0.y);
            const boardText = formatSponsorBoardText(label, 28);
            const maxFont = Math.round(Math.max(7, Math.min(11, panelPx * 0.145)));
            ctx.save();
            ctx.translate(midX, midY);
            ctx.rotate(ang);
            ctx.font = `800 ${maxFont}px "Plus Jakarta Sans", sans-serif`;
            const measuredAtMax = ctx.measureText(boardText).width;
            const fittedFont = computeFittedBoardFontPx({
              text: boardText,
              panelSpanPx: panelPx,
              maxFontPx: maxFont,
              minFontPx: 5.5,
              measuredWidthAtMaxPx: measuredAtMax,
            });
            ctx.font = `800 ${fittedFont}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(boardText, 0, 0, Math.max(24, panelPx * 0.90));
            ctx.restore();
          };

          const panelCount = 3;
          for (let p = 0; p < panelCount; p++) {
            const uA = -1.03 + (2.06 * p) / panelCount + 0.025;
            const uB = -1.03 + (2.06 * (p + 1)) / panelCount - 0.025;
            const brand = curSponsors[p % curSponsors.length];
            drawLedSponsorPanel(uA, -1.095, uB, -1.095, brand.name);
          }

          const ezCount = 2;
          for (let e = 0; e < ezCount; e++) {
            const vA = -1.0 + (2.0 * e) / ezCount + 0.03;
            const vB = -1.0 + (2.0 * (e + 1)) / ezCount - 0.03;
            const brand = curSponsors[(e + 1) % curSponsors.length];
            drawLedSponsorPanel(-1.095, vA, -1.095, vB, brand.name);
          }
        } else {
          const ledA1 = project(-1.05, -1.095, 0.03);
          const ledA2 = project(1.05, -1.095, 0.03);
          ctx.beginPath();
          ctx.moveTo(ledA1.x, ledA1.y);
          ctx.lineTo(ledA2.x, ledA2.y);
          ctx.strokeStyle = colors.ledRibbonColor;
          ctx.lineWidth = 3.6;
          ctx.stroke();

          const ledB1 = project(-1.095, -1.05, 0.03);
          const ledB2 = project(-1.095, 1.02, 0.03);
          ctx.beginPath();
          ctx.moveTo(ledB1.x, ledB1.y);
          ctx.lineTo(ledB2.x, ledB2.y);
          ctx.strokeStyle = colors.ledRibbonColor;
          ctx.lineWidth = 3.4;
          ctx.stroke();
        }
      } else if (cam === 'endzone') {
        const ezCols = isCompact ? Math.round(tier.endzoneCols * 0.8) : tier.endzoneCols;
        const sideCols = isCompact ? Math.round(tier.sidelineCols * 0.65) : Math.round(tier.sidelineCols * 0.8);
        // Endzone Filled Far Corners (connect Far Endzone to Left & Right Sidelines)
        if (features.filledCorners) {
          const ezCornerRows = Math.max(2, Math.min(4, tier.endzoneRows));
          ([-1, 1] as const).forEach((vDir) => {
            const cD = ezCornerRows * 0.064;
            const cZ = ezCornerRows * 0.048 * tier.standElevationScale * interior.rakeMultiplier;
            fillQuad(
              project(-1.09, vDir * 1.04, 0),
              project(-1.09 - cD, vDir * 1.04, cZ),
              project(-1.09 - cD * 0.85, vDir * (1.04 + cD * 0.9), cZ * 1.02),
              project(-1.09, vDir * (1.04 + cD), cZ),
              interior.riserBaseHex,
              interior.riserEdgeStroke
            );
            for (let r = ezCornerRows - 1; r >= 0; r--) {
              const d = (r + 0.55) * 0.064;
              const z = (r + 0.55) * 0.048 * tier.standElevationScale * interior.rakeMultiplier;
              for (let c = 0; c < 4; c++) {
                const aT = (c + 0.5) / 4;
                const theta = aT * (Math.PI * 0.5);
                const pt = project(
                  -1.09 - d * Math.cos(theta),
                  vDir * (1.04 + d * Math.sin(theta)),
                  z
                );
                const occ = evaluateArenaSeat({
                  standIndex: 4,
                  tierIndex: 0,
                  rowIndex: r,
                  totalRowsInTier: ezCornerRows,
                  colIndex: c,
                  totalCols: 4,
                  occupancyRatio: arch.occupancyRatio,
                });
                drawSeatOrFan(pt, occ, 4, 0, r, c, 4, false);
              }
            }
          });
        }

        // Far Endzone Tribune rising behind far goal
        render3DStand({
          axis: 'endzone_left',
          standIndex: 1,
          spanStart: -1.04,
          spanEnd: 1.04,
          baseOffset: 1.1,
          rowDepth: 0.06,
          rowRise: 0.048 * tier.standElevationScale,
          lowerRows: Math.max(2, tier.endzoneRows),
          upperRows: tier.upperRows > 0 ? Math.max(1, tier.upperRows - 1) : 0,
          cols: ezCols + 4,
          hasVip: features.vipSuites,
        });
        // Left & Right Sideline Tribunes framing the perspective court
        render3DStand({
          axis: 'sideline_left_ez',
          standIndex: 0,
          spanStart: -0.98,
          spanEnd: 0.92,
          baseOffset: 1.1,
          rowDepth: 0.065,
          rowRise: 0.046 * tier.standElevationScale,
          lowerRows: Math.min(5, tier.lowerRows),
          upperRows: Math.min(3, tier.upperRows),
          cols: sideCols,
          hasVip: features.vipSuites,
          hasPress: features.pressSeats,
        });
        render3DStand({
          axis: 'sideline_right_ez',
          standIndex: 2,
          spanStart: -0.98,
          spanEnd: 0.92,
          baseOffset: 1.1,
          rowDepth: 0.065,
          rowRise: 0.046 * tier.standElevationScale,
          lowerRows: Math.min(5, tier.lowerRows),
          upperRows: Math.min(3, tier.upperRows),
          cols: sideCols,
          hasVip: features.vipSuites,
        });

        // Far endzone LED perimeter sponsor boards (strictly off the court, behind far goal)
        if (curSponsors.length > 0) {
          const ezPanels = Math.min(3, curSponsors.length);
          for (let ei = 0; ei < ezPanels; ei++) {
            const vA = -0.92 + (1.84 * ei) / ezPanels + 0.03;
            const vB = -0.92 + (1.84 * (ei + 1)) / ezPanels - 0.03;
            const b0 = project(-1.085, vA, 0.01);
            const b1 = project(-1.085, vB, 0.01);
            const t1 = project(-1.085, vB, 0.11);
            const t0 = project(-1.085, vA, 0.11);
            fillQuad(b0, b1, t1, t0, '#0F172A', 'rgba(255,255,255,0.24)');
            ctx.beginPath();
            ctx.moveTo(t0.x, t0.y);
            ctx.lineTo(t1.x, t1.y);
            ctx.strokeStyle = colors.ledRibbonColor;
            ctx.lineWidth = 1.8;
            ctx.stroke();

            const midX = (b0.x + b1.x + t0.x + t1.x) * 0.25;
            const midY = (b0.y + b1.y + t0.y + t1.y) * 0.25;
            const ang = normalizeReadableBoardAngle(Math.atan2(b1.y - b0.y, b1.x - b0.x));
            const panelPx = Math.hypot(b1.x - b0.x, b1.y - b0.y);
            const ezText = formatSponsorBoardText(curSponsors[ei % curSponsors.length].name, 28);
            const maxEzFont = Math.round(Math.max(7, Math.min(10, panelPx * 0.145)));
            ctx.save();
            ctx.translate(midX, midY);
            ctx.rotate(ang);
            ctx.font = `800 ${maxEzFont}px "Plus Jakarta Sans", sans-serif`;
            const measuredEz = ctx.measureText(ezText).width;
            const fittedEz = computeFittedBoardFontPx({
              text: ezText,
              panelSpanPx: panelPx,
              maxFontPx: maxEzFont,
              minFontPx: 5.5,
              measuredWidthAtMaxPx: measuredEz,
            });
            ctx.font = `800 ${fittedEz}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ezText, 0, 0, Math.max(24, panelPx * 0.90));
            ctx.restore();
          }
        }
      } else if (cam === 'topdown') {
        // Architectural 4-Sided Perimeter Bowl in Top-Down Tactical Camera
        const totalTopRows = Math.min(7, tier.lowerRows + Math.ceil(tier.upperRows * 0.65));
        const tdSidelineCols = isCompact ? Math.round(tier.sidelineCols * 0.72) : tier.sidelineCols;
        const tdEndCols = isCompact ? Math.round(tier.endzoneCols * 0.72) : tier.endzoneCols;

        // North & South Sideline Stands
        ([-1, 1] as const).forEach((vDir, sIdx) => {
          const innerV = vDir * 1.12;
          const outerV = vDir * (1.12 + totalTopRows * 0.095);
          const s0 = project(-1.04, innerV);
          const s1 = project(1.04, innerV);
          const s2 = project(1.04, outerV);
          const s3 = project(-1.04, outerV);
          fillQuad(s0, s1, s2, s3, interior.riserBaseHex, interior.riserEdgeStroke);
          // Interior architectural rim accent along outer bowl perimeter in Top-Down view
          ctx.beginPath();
          ctx.moveTo(s3.x, s3.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.strokeStyle =
            interior.id === 'cyber_obsidian_arena'
              ? colors.ledRibbonColor
              : interior.wallAccentHex;
          ctx.lineWidth = interior.id === 'cyber_obsidian_arena' ? 2.6 : 2.0;
          ctx.stroke();

          for (let r = 0; r < totalTopRows; r++) {
            const isUpperRow = r >= tier.lowerRows;
            const vr = vDir * (1.165 + r * 0.092);
            for (let c = 0; c < tdSidelineCols; c++) {
              if (c > 0 && c < tdSidelineCols - 1 && c % 7 === 0) continue;
              const u = -1.0 + (2.0 * c) / Math.max(1, tdSidelineCols - 1);
              const occ = evaluateArenaSeat({
                standIndex: sIdx === 0 ? 0 : 3,
                tierIndex: isUpperRow ? 1 : 0,
                rowIndex: r,
                totalRowsInTier: totalTopRows,
                colIndex: c,
                totalCols: tdSidelineCols,
                occupancyRatio: arch.occupancyRatio,
              });
              drawSeatOrFan(
                project(u, vr),
                occ,
                sIdx === 0 ? 0 : 3,
                isUpperRow ? 1 : 0,
                r,
                c,
                tdSidelineCols,
                true
              );
            }
          }
        });

        // West & East Endzone Stands
        const ezTopRows = Math.min(5, Math.max(2, Math.ceil(tier.endzoneRows * 0.55)));
        ([-1, 1] as const).forEach((uDir, eIdx) => {
          const innerU = uDir * 1.09;
          const outerU = uDir * (1.09 + ezTopRows * 0.055);
          const e0 = project(innerU, -1.04);
          const e1 = project(outerU, -1.04);
          const e2 = project(outerU, 1.04);
          const e3 = project(innerU, 1.04);
          fillQuad(e0, e1, e2, e3, interior.riserUpperHex, interior.riserEdgeStroke);
          ctx.beginPath();
          ctx.moveTo(e1.x, e1.y);
          ctx.lineTo(e2.x, e2.y);
          ctx.strokeStyle =
            interior.id === 'cyber_obsidian_arena'
              ? '#38BDF8'
              : interior.wallAccentHex;
          ctx.lineWidth = 2.0;
          ctx.stroke();

          for (let r = 0; r < ezTopRows; r++) {
            const ur = uDir * (1.115 + r * 0.052);
            for (let c = 0; c < tdEndCols; c++) {
              if (c > 0 && c < tdEndCols - 1 && c % 6 === 0) continue;
              const v = -0.96 + (1.92 * c) / Math.max(1, tdEndCols - 1);
              const occ = evaluateArenaSeat({
                standIndex: eIdx + 1,
                tierIndex: r >= 3 ? 1 : 0,
                rowIndex: r,
                totalRowsInTier: ezTopRows,
                colIndex: c,
                totalCols: tdEndCols,
                occupancyRatio: arch.occupancyRatio,
              });
              drawSeatOrFan(
                project(ur, v),
                occ,
                eIdx + 1,
                r >= 3 ? 1 : 0,
                r,
                c,
                tdEndCols,
                true
              );
            }
          }
        });

        // Top-Down Filled Corners (4 curved terraced corner seating quadrants creating a full 360° bowl!)
        if (features.filledCorners) {
          const tdCornerRows = Math.min(4, Math.max(2, ezTopRows));
          const cornerSigns: Array<[-1 | 1, -1 | 1]> = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ];
          cornerSigns.forEach(([uDir, vDir], qIdx) => {
            const innerU = uDir * 1.04;
            const innerV = vDir * 1.04;
            const outerU = uDir * (1.09 + ezTopRows * 0.055);
            const outerV = vDir * (1.12 + totalTopRows * 0.095);
            const segs = 5;
            for (let seg = 0; seg < segs; seg++) {
              const t0 = (seg / segs) * (Math.PI * 0.5);
              const t1 = ((seg + 1) / segs) * (Math.PI * 0.5);
              const c0 = project(innerU + uDir * 0.05 * Math.cos(t0), innerV + vDir * 0.08 * Math.sin(t0));
              const c1 = project(innerU + uDir * 0.05 * Math.cos(t1), innerV + vDir * 0.08 * Math.sin(t1));
              const c2 = project(
                innerU + (outerU - innerU) * Math.cos(t1),
                innerV + (outerV - innerV) * Math.sin(t1)
              );
              const c3 = project(
                innerU + (outerU - innerU) * Math.cos(t0),
                innerV + (outerV - innerV) * Math.sin(t0)
              );
              fillQuad(c0, c1, c2, c3, interior.riserBaseHex, interior.riserEdgeStroke);
            }
            // Curved outer rim stroke matching interior accent
            ctx.beginPath();
            for (let seg = 0; seg <= segs; seg++) {
              const t = (seg / segs) * (Math.PI * 0.5);
              const pt = project(
                innerU + (outerU - innerU) * Math.cos(t),
                innerV + (outerV - innerV) * Math.sin(t)
              );
              if (seg === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle =
              interior.id === 'cyber_obsidian_arena' ? colors.ledRibbonColor : interior.wallAccentHex;
            ctx.lineWidth = 2.0;
            ctx.stroke();

            // Corner seats / fans in concentric arcs
            for (let r = 0; r < tdCornerRows; r++) {
              const radFrac = 0.24 + (r / Math.max(1, tdCornerRows)) * 0.68;
              const arcSeats = 3 + r;
              for (let c = 0; c < arcSeats; c++) {
                const t = ((c + 0.5) / arcSeats) * (Math.PI * 0.5);
                const pt = project(
                  innerU + (outerU - innerU) * radFrac * Math.cos(t),
                  innerV + (outerV - innerV) * radFrac * Math.sin(t)
                );
                const occ = evaluateArenaSeat({
                  standIndex: 4 + qIdx,
                  tierIndex: r >= 2 ? 1 : 0,
                  rowIndex: r,
                  totalRowsInTier: tdCornerRows,
                  colIndex: c,
                  totalCols: arcSeats,
                  occupancyRatio: arch.occupancyRatio,
                });
                drawSeatOrFan(pt, occ, 4 + qIdx, r >= 2 ? 1 : 0, r, c, arcSeats, true);
              }
            }
          });
        }

        // Top-Down VIP Suites Glazed Gallery along North Sideline Outer Rim
        if (features.vipSuites) {
          const vipInV = -(1.12 + totalTopRows * 0.095);
          const vipOutV = vipInV - 0.14;
          const vg0 = project(-0.92, vipInV);
          const vg1 = project(0.92, vipInV);
          const vg2 = project(0.92, vipOutV);
          const vg3 = project(-0.92, vipOutV);
          fillQuad(vg0, vg1, vg2, vg3, interior.vipWallHex, interior.vipTrimHex);
          const bayCount = 6;
          for (let bi = 0; bi < bayCount; bi++) {
            const u0 = -0.88 + (1.76 * bi) / bayCount + 0.02;
            const u1 = -0.88 + (1.76 * (bi + 1)) / bayCount - 0.02;
            fillQuad(
              project(u0, vipInV - 0.015),
              project(u1, vipInV - 0.015),
              project(u1, vipOutV + 0.015),
              project(u0, vipOutV + 0.015),
              interior.vipGlassHex,
              interior.vipTrimHex
            );
          }
          const vipMid = project(0, (vipInV + vipOutV) * 0.5);
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
          ctx.fillRect(vipMid.x - 24, vipMid.y - 5, 48, 10);
          ctx.strokeStyle = interior.vipTrimHex;
          ctx.lineWidth = 0.85;
          ctx.strokeRect(vipMid.x - 24, vipMid.y - 5, 48, 10);
          ctx.font = '800 6.2px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#FEF3C7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('VIP SUITES', vipMid.x, vipMid.y);
          ctx.restore();
        }

        // Top-Down Midfield Press & Media Box along South Sideline Inner Rim
        if (features.pressSeats) {
          const pr0 = project(-0.36, 1.125);
          const pr1 = project(0.36, 1.125);
          const pr2 = project(0.36, 1.29);
          const pr3 = project(-0.36, 1.29);
          fillQuad(pr0, pr1, pr2, pr3, '#0F172A', '#38BDF8');
          const deskCount = 8;
          for (let di = 0; di < deskCount; di++) {
            const du = -0.30 + (0.60 * di) / (deskCount - 1);
            const dp = project(du, 1.17);
            ctx.fillStyle = curVariant === 'infrastructure' ? 'rgba(56, 189, 248, 0.65)' : '#38BDF8';
            ctx.fillRect(dp.x - 1.8, dp.y - 1.2, 3.6, 2.2);
          }
          const prMid = project(0, 1.235);
          ctx.save();
          ctx.font = '800 6.2px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#E0F2FE';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PRESS TRIBUNE', prMid.x, prMid.y);
          ctx.restore();
        }

        // North Perimeter LED Sponsor Fascia Boards (Strictly outside playing boundary)
        if (curSponsors.length > 0) {
          const tdSlots = Math.min(3, curSponsors.length);
          for (let ti = 0; ti < tdSlots; ti++) {
            const uA = -0.92 + (1.84 * ti) / tdSlots + 0.03;
            const uB = -0.92 + (1.84 * (ti + 1)) / tdSlots - 0.03;
            const b0 = project(uA, -1.11);
            const b1 = project(uB, -1.11);
            const b2 = project(uB, -1.06);
            const b3 = project(uA, -1.06);
            fillQuad(b0, b1, b2, b3, '#0F172A', colors.ledRibbonColor);
            const mid = project((uA + uB) * 0.5, -1.085);
            const spanTdPx = Math.max(48, Math.hypot(b1.x - b0.x, b1.y - b0.y));
            const tdText = formatSponsorBoardText(curSponsors[ti].name, 28);
            ctx.save();
            ctx.font = '800 8.5px "Plus Jakarta Sans", sans-serif';
            const measuredTd = ctx.measureText(tdText).width;
            const fittedTd = computeFittedBoardFontPx({
              text: tdText,
              panelSpanPx: spanTdPx,
              maxFontPx: 8.5,
              minFontPx: 5.5,
              measuredWidthAtMaxPx: measuredTd,
            });
            ctx.font = `800 ${fittedTd}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tdText, mid.x, mid.y, spanTdPx * 0.90);
            ctx.restore();
          }
        }
      }

      // =======================================================================
      // 3. COURT APRON & 40x20m OFFICIAL HANDBALL PLAYING SURFACE
      // =======================================================================
      const ap1 = project(-1.055, -1.075);
      const ap2 = project(1.055, -1.075);
      const ap3 = project(1.055, 1.075);
      const ap4 = project(-1.055, 1.075);
      fillQuad(ap1, ap2, ap3, ap4, arch.resolvedApronHex, 'rgba(255,255,255,0.12)');

      const p1 = project(-1, -1);
      const p2 = project(1, -1);
      const p3 = project(1, 1);
      const p4 = project(-1, 1);

      const woodGrad = ctx.createLinearGradient(p1.x, p1.y, p3.x, p3.y);
      woodGrad.addColorStop(0, design.floorStops[0]);
      woodGrad.addColorStop(0.5, design.floorStops[1]);
      woodGrad.addColorStop(1, design.floorStops[2]);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.clip();

      // Subtle Longitudinal Parquet Planks / Synthetic Court Seams
      ctx.strokeStyle = design.plankStroke;
      ctx.lineWidth = 1;
      for (let s = -9; s <= 9; s++) {
        const vLine = s / 10;
        const a = project(-1, vLine);
        const b = project(1, vLine);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      const traceHandballArc = (side: -1 | 1, radiusMeters: number) => {
        const du = radiusMeters / 20;
        const dv = radiusMeters / 10;
        const pts: Vec2[] = [];
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          const ang = -Math.PI / 2 + (Math.PI / 2) * (i / steps);
          const u = side - side * Math.cos(ang) * du;
          const v = -0.15 + Math.sin(ang) * dv;
          if (Math.abs(v) <= 1.02) {
            pts.push(project(u, Math.max(-1, Math.min(1, v))));
          }
        }
        for (let i = 0; i <= steps; i++) {
          const ang = (Math.PI / 2) * (i / steps);
          const u = side - side * Math.cos(ang) * du;
          const v = 0.15 + Math.sin(ang) * dv;
          if (Math.abs(v) <= 1.02) {
            pts.push(project(u, Math.max(-1, Math.min(1, v))));
          }
        }
        return pts;
      };

      // 4. Painted 6m Goal Creases (Terracotta / Selected Design), Dashed 9m Free-Throw Arcs, 7m & 4m Marks
      ([-1, 1] as const).forEach((side) => {
        const arcPts = traceHandballArc(side, 6);
        if (arcPts.length > 2) {
          ctx.beginPath();
          const startGoal = project(side, -0.75);
          const endGoal = project(side, 0.75);
          ctx.moveTo(startGoal.x, startGoal.y);
          arcPts.forEach((pt) => ctx.lineTo(pt.x, pt.y));
          ctx.lineTo(endGoal.x, endGoal.y);
          ctx.closePath();
          ctx.fillStyle = arch.resolvedCreaseHex;
          ctx.fill();

          ctx.beginPath();
          arcPts.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = design.lineColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Dashed 9m Free-Throw Arc
        const ninePts = traceHandballArc(side, 9);
        if (ninePts.length > 2) {
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ninePts.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
          ctx.lineWidth = 1.65;
          ctx.stroke();
          ctx.restore();
        }

        // 7m Penalty Mark (1m wide line at 7m from goal line)
        const p7a = project(side - side * (7 / 20), -0.055);
        const p7b = project(side - side * (7 / 20), 0.055);
        ctx.beginPath();
        ctx.moveTo(p7a.x, p7a.y);
        ctx.lineTo(p7b.x, p7b.y);
        ctx.strokeStyle = design.lineColor;
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // 4m Goalkeeper Restraining Line inside 6m Crease
        const p4a = project(side - side * (4 / 20), -0.035);
        const p4b = project(side - side * (4 / 20), 0.035);
        ctx.beginPath();
        ctx.moveTo(p4a.x, p4a.y);
        ctx.lineTo(p4b.x, p4b.y);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      // 5. Center Line, Center Circle & Dynamic Club Crest / Monogram
      const midA = project(0, -1);
      const midB = project(0, 1);
      ctx.beginPath();
      ctx.moveTo(midA.x, midA.y);
      ctx.lineTo(midB.x, midB.y);
      ctx.strokeStyle = design.lineColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const pt = project(Math.cos(a) * 0.115, Math.sin(a) * 0.23);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = arch.resolvedCenterCircleHex;
      ctx.fill();
      ctx.strokeStyle = design.lineColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      const centerPt = project(0, 0);
      const logoImg = centerLogoImgRef.current;
      if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
        const crestSize = Math.max(16, Math.min(28, W * 0.044));
        ctx.save();
        ctx.globalAlpha = 0.94;
        ctx.drawImage(logoImg, centerPt.x - crestSize / 2, centerPt.y - crestSize / 2, crestSize, crestSize);
        ctx.restore();
      } else {
        ctx.save();
        ctx.font = `800 ${Math.round(Math.max(8, Math.min(12, W * 0.019)))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((clubCode || 'HBM').toUpperCase(), centerPt.x, centerPt.y);
        ctx.restore();
      }

      // 6. Official Home Arena Name Stencil (TV-Facing Near Court Wing) & Club Wordmark (Far Court Wing)
      const nearStencilText = (curArenaName || clubShortName || 'HANDBALL ARENA').toUpperCase();
      const labelAnchor = project(0.0, 0.66);
      const labelLeft = project(-0.34, 0.66);
      const labelRight = project(0.34, 0.66);
      const angle = normalizeReadableBoardAngle(
        Math.atan2(labelRight.y - labelLeft.y, labelRight.x - labelLeft.x)
      );
      const nearSpanPx = Math.max(96, Math.hypot(labelRight.x - labelLeft.x, labelRight.y - labelLeft.y));
      const maxNearFont = Math.round(Math.max(10, Math.min(18, W * 0.026)));
      ctx.save();
      ctx.translate(labelAnchor.x, labelAnchor.y);
      ctx.rotate(angle);
      if (cam === 'isometric') {
        ctx.transform(1, 0, -0.35, 0.82, 0, 0);
      }
      ctx.font = `800 ${maxNearFont}px "Plus Jakarta Sans", sans-serif`;
      const measuredNear = ctx.measureText(nearStencilText).width;
      const fittedNearFont = computeFittedBoardFontPx({
        text: nearStencilText,
        panelSpanPx: nearSpanPx * 1.15,
        maxFontPx: maxNearFont,
        minFontPx: 8,
        measuredWidthAtMaxPx: measuredNear,
      });
      ctx.font = `800 ${fittedNearFont}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = design.wordmarkColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nearStencilText, 0, 0, Math.max(100, W * 0.38));
      ctx.restore();

      if (!isCompact && clubShortName) {
        const farStencilText = clubShortName.toUpperCase();
        const farAnchor = project(0.0, -0.68);
        const farLeft = project(-0.28, -0.68);
        const farRight = project(0.28, -0.68);
        const farAngle = normalizeReadableBoardAngle(
          Math.atan2(farRight.y - farLeft.y, farRight.x - farLeft.x)
        );
        const farSpanPx = Math.max(84, Math.hypot(farRight.x - farLeft.x, farRight.y - farLeft.y));
        const maxFarFont = Math.round(Math.max(8, Math.min(13, W * 0.019)));
        ctx.save();
        ctx.translate(farAnchor.x, farAnchor.y);
        ctx.rotate(farAngle);
        if (cam === 'isometric') {
          ctx.transform(1, 0, -0.32, 0.8, 0, 0);
        }
        ctx.font = `700 ${maxFarFont}px "Plus Jakarta Sans", sans-serif`;
        const measuredFar = ctx.measureText(farStencilText).width;
        const fittedFarFont = computeFittedBoardFontPx({
          text: farStencilText,
          panelSpanPx: farSpanPx * 1.1,
          maxFontPx: maxFarFont,
          minFontPx: 7,
          measuredWidthAtMaxPx: measuredFar,
        });
        ctx.font = `700 ${fittedFarFont}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle =
          design.id === 'championship_taraflex'
            ? 'rgba(255, 255, 255, 0.48)'
            : 'rgba(24, 28, 42, 0.42)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(farStencilText, 0, 0, Math.max(80, W * 0.32));
        ctx.restore();
      }

      ctx.restore(); // End court clip

      // Crisp White Outer 40x20m Boundary
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.strokeStyle = design.lineColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 6b. Official 4.5m Substitution Zone Marks, Center Scorer's Table & Home/Away Team Benches (Far Apron)
      const subMarkOffset = 4.5 / 20; // 4.5m on each side of center line
      ([-1, 1] as const).forEach((sDir) => {
        const mIn = project(sDir * subMarkOffset, -0.97, 0);
        const mOut = project(sDir * subMarkOffset, -1.03, 0);
        ctx.beginPath();
        ctx.moveTo(mIn.x, mIn.y);
        ctx.lineTo(mOut.x, mOut.y);
        ctx.strokeStyle = design.lineColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });

      if (cam !== 'endzone') {
        // Center-Court Official Timekeeper / Scorer's Table
        const tbl0 = project(-0.12, -1.035, 0.01);
        const tbl1 = project(0.12, -1.035, 0.01);
        const tbl2 = project(0.12, -1.075, 0.045);
        const tbl3 = project(-0.12, -1.075, 0.045);
        fillQuad(tbl0, tbl1, tbl2, tbl3, '#1E293B', 'rgba(255,255,255,0.45)');

        // Home (Left) & Away (Right) Team Benches flanking Scorer's Table
        const benches: Array<{ u0: number; u1: number; jersey: string; isHome: boolean }> = [
          { u0: -0.64, u1: -0.22, jersey: colors.homeJerseyColor, isHome: true },
          { u0: 0.22, u1: 0.64, jersey: colors.awayJerseyColor, isHome: false },
        ];
        benches.forEach((bench) => {
          const bn0 = project(bench.u0, -1.045, 0.008);
          const bn1 = project(bench.u1, -1.045, 0.008);
          const bn2 = project(bench.u1, -1.08, 0.036);
          const bn3 = project(bench.u0, -1.08, 0.036);
          fillQuad(bn0, bn1, bn2, bn3, '#0F172A', bench.jersey);

          // Seated substitutes & coaching staff (Matchday only)
          if (curVariant !== 'infrastructure') {
            const subCount = isCompact ? 3 : 4;
            for (let si = 0; si < subCount; si++) {
              const uSub = bench.u0 + ((bench.u1 - bench.u0) * (si + 0.5)) / subCount;
              const subPt = project(uSub, -1.062, 0.045);
              const sr = (cam === 'topdown' ? 2.1 : 2.5) * seatScale;
              ctx.beginPath();
              ctx.arc(subPt.x, subPt.y, sr, 0, Math.PI * 2);
              ctx.fillStyle = si === 0 ? '#111827' : bench.jersey; // Head coach in dark blazer + subs in kit
              ctx.fill();
              if (cam !== 'topdown') {
                ctx.beginPath();
                ctx.arc(subPt.x, subPt.y - sr * 1.05, sr * 0.62, 0, Math.PI * 2);
                ctx.fillStyle = '#E6B896';
                ctx.fill();
              }
            }
          }
        });
      }

      // 7. Authentic 3D Handball Goal Frames & Mesh Nets (3m x 2m)
      const drawHandballGoal = (side: -1 | 1) => {
        const postL0 = project(side, -0.17, 0);
        const postR0 = project(side, 0.17, 0);
        const postL1 = project(side, -0.17, 0.44);
        const postR1 = project(side, 0.17, 0.44);
        const backU = side + side * 0.07;
        const backL0 = project(backU, -0.17, 0);
        const backR0 = project(backU, 0.17, 0);
        const backL1 = project(backU, -0.17, 0.4);
        const backR1 = project(backU, 0.17, 0.4);

        // Translucent taut goal net volume
        ctx.fillStyle = 'rgba(255, 255, 255, 0.17)';
        ctx.beginPath();
        ctx.moveTo(postL1.x, postL1.y);
        ctx.lineTo(postR1.x, postR1.y);
        ctx.lineTo(backR1.x, backR1.y);
        ctx.lineTo(backR0.x, backR0.y);
        ctx.lineTo(backL0.x, backL0.y);
        ctx.lineTo(backL1.x, backL1.y);
        ctx.closePath();
        ctx.fill();

        // Net mesh strands
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (let m = 1; m <= 4; m++) {
          const t = m / 5;
          const topA = {
            x: postL1.x + (postR1.x - postL1.x) * t,
            y: postL1.y + (postR1.y - postL1.y) * t,
          };
          const backTop = {
            x: backL1.x + (backR1.x - backL1.x) * t,
            y: backL1.y + (backR1.y - backL1.y) * t,
          };
          const backBot = {
            x: backL0.x + (backR0.x - backL0.x) * t,
            y: backL0.y + (backR0.y - backL0.y) * t,
          };
          ctx.moveTo(topA.x, topA.y);
          ctx.lineTo(backTop.x, backTop.y);
          ctx.lineTo(backBot.x, backBot.y);
        }
        ctx.moveTo(postL0.x, postL0.y);
        ctx.lineTo(backL0.x, backL0.y);
        ctx.lineTo(backR0.x, backR0.y);
        ctx.lineTo(postR0.x, postR0.y);
        ctx.moveTo(postL1.x, postL1.y);
        ctx.lineTo(backL1.x, backL1.y);
        ctx.lineTo(backR1.x, backR1.y);
        ctx.lineTo(postR1.x, postR1.y);
        ctx.stroke();

        // Striped Handball Goalpost & Crossbar Frame
        ctx.strokeStyle = '#181C2A';
        ctx.lineWidth = 4.4;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(postL0.x, postL0.y);
        ctx.lineTo(postL1.x, postL1.y);
        ctx.lineTo(postR1.x, postR1.y);
        ctx.lineTo(postR0.x, postR0.y);
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(postL0.x, postL0.y);
        ctx.lineTo(postL1.x, postL1.y);
        ctx.lineTo(postR1.x, postR1.y);
        ctx.lineTo(postR0.x, postR0.y);
        ctx.stroke();

        // Authentic Handball Red/Terracotta Post Stripes
        ctx.save();
        ctx.setLineDash([3.5, 3.5]);
        ctx.strokeStyle = '#DF4B2A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(postL0.x, postL0.y);
        ctx.lineTo(postL1.x, postL1.y);
        ctx.lineTo(postR1.x, postR1.y);
        ctx.lineTo(postR0.x, postR0.y);
        ctx.stroke();
        ctx.restore();
      };

      drawHandballGoal(-1);

      // 8. Animated 7v7 Play Cut Scenes & Ball (Matchday Only — Infrastructure shows Empty Venue)
      if (activePlayFrame) {
        const formation = activePlayFrame;

        // Subtle celebratory goal-glow highlight around celebrating zone & net during goal_celebration
        if (formation.celebrationIntensity > 0.05) {
          const goalPt = project(0.95, 0, 0.15);
          const glow = ctx.createRadialGradient(goalPt.x, goalPt.y, 4, goalPt.x, goalPt.y, Math.max(54, W * 0.13));
          glow.addColorStop(0, `rgba(251, 191, 36, ${0.28 * formation.celebrationIntensity})`);
          glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(goalPt.x, goalPt.y, Math.max(54, W * 0.13), 0, Math.PI * 2);
          ctx.fill();
        }

        type RenderEntity = {
          kind: 'player' | 'ball';
          screenY: number;
          u: number;
          v: number;
          z: number;
          armRaise?: number;
          team?: 'home' | 'away';
          isGK?: boolean;
        };

        const entities: RenderEntity[] = [];
        formation.home.forEach((pPose, idx) => {
          const p = project(pPose.u, pPose.v, 0);
          entities.push({
            kind: 'player',
            screenY: p.y,
            u: pPose.u,
            v: pPose.v,
            z: pPose.z,
            armRaise: pPose.armRaise,
            team: 'home',
            isGK: idx === 0,
          });
        });
        formation.away.forEach((pPose, idx) => {
          const p = project(pPose.u, pPose.v, 0);
          entities.push({
            kind: 'player',
            screenY: p.y,
            u: pPose.u,
            v: pPose.v,
            z: pPose.z,
            armRaise: pPose.armRaise,
            team: 'away',
            isGK: idx === 0,
          });
        });
        const bProj = project(formation.ballPos[0], formation.ballPos[1], 0);
        entities.push({
          kind: 'ball',
          screenY: bProj.y + 2,
          u: formation.ballPos[0],
          v: formation.ballPos[1],
          z: formation.ballZ,
        });

        entities.sort((a, b) => a.screenY - b.screenY);

        const figScale = Math.max(0.66, Math.min(1.16, W / 630));

        entities.forEach((ent) => {
          if (ent.kind === 'ball') {
            const ground = project(ent.u, ent.v, 0);
            const air = project(ent.u, ent.v, ent.z);

            ctx.beginPath();
            ctx.ellipse(ground.x, ground.y, 4.2 * figScale, 2.2 * figScale, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(20, 22, 30, 0.32)';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(air.x, air.y, 4.4 * figScale, 0, Math.PI * 2);
            ctx.fillStyle = '#DF642A';
            ctx.fill();
            ctx.strokeStyle = '#18191F';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            return;
          }

          const groundPt = project(ent.u, ent.v, 0);
          const base = project(ent.u, ent.v, ent.z);
          const bodyH = (cam === 'topdown' ? 10 : 15) * figScale;
          const bodyW = (cam === 'topdown' ? 8.5 : 7.2) * figScale;
          const shadowShrink = Math.max(0.65, 1 - ent.z * 0.6);

          ctx.beginPath();
          ctx.ellipse(groundPt.x, groundPt.y + 1, bodyW * 0.85 * shadowShrink, bodyW * 0.45 * shadowShrink, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
          ctx.fill();

          if (cam === 'topdown') {
            if ((ent.armRaise || 0) > 0.35) {
              ctx.beginPath();
              ctx.arc(base.x, base.y, 10.5 * figScale, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(base.x, base.y, 7.2 * figScale, 0, Math.PI * 2);
            ctx.fillStyle =
              ent.team === 'home'
                ? ent.isGK
                  ? '#F59E0B'
                  : colors.homeJerseyColor
                : ent.isGK
                ? '#38BDF8'
                : colors.awayJerseyColor;
            ctx.fill();
            ctx.strokeStyle = '#18191F';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            return;
          }

          const jerseyFill =
            ent.team === 'home'
              ? ent.isGK
                ? '#EAB308'
                : colors.homeJerseyColor
              : ent.isGK
              ? '#38BDF8'
              : colors.awayJerseyColor;

          // Raised celebrating / shooting arms behind head & torso
          const armLevel = ent.armRaise || 0;
          if (armLevel > 0.15) {
            const lift = armLevel * 7.5 * figScale;
            const spread = (3.4 + armLevel * 2.2) * figScale;
            const shoulderY = base.y - bodyH * 0.82;
            ctx.strokeStyle = jerseyFill;
            ctx.lineWidth = 2.1 * figScale;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(base.x - bodyW * 0.42, shoulderY);
            ctx.lineTo(base.x - spread, shoulderY - lift);
            ctx.moveTo(base.x + bodyW * 0.42, shoulderY);
            ctx.lineTo(base.x + spread, shoulderY - lift);
            ctx.stroke();
          }

          // Club-matched shorts/legs base
          ctx.fillStyle = ent.team === 'home' ? colors.homeShortsColor : colors.awayShortsColor;
          ctx.beginPath();
          ctx.roundRect(base.x - bodyW * 0.38, base.y - bodyH * 0.45, bodyW * 0.76, bodyH * 0.45, 2);
          ctx.fill();

          // Club-matched jersey capsule torso
          ctx.fillStyle = jerseyFill;
          ctx.strokeStyle = 'rgba(20, 22, 29, 0.65)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.roundRect(base.x - bodyW * 0.5, base.y - bodyH, bodyW, bodyH * 0.68, 3.5 * figScale);
          ctx.fill();
          ctx.stroke();

          // Head sphere
          ctx.beginPath();
          ctx.arc(base.x, base.y - bodyH - 3.3 * figScale, 3.1 * figScale, 0, Math.PI * 2);
          ctx.fillStyle = ent.team === 'home' ? '#5C3A28' : '#D9A784';
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 22, 29, 0.55)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        });
      }

      drawHandballGoal(1);

      // =======================================================================
      // 9. FOREGROUND CUTAWAY FRONT RISERS (ISOMETRIC CAMERA — NEVER COVERS COURT!)
      // =======================================================================
      if (cam === 'isometric') {
        const nearCols = isCompact
          ? Math.round(tier.sidelineCols * 0.66)
          : Math.round(tier.sidelineCols * 0.85);
        const rightEzCols = isCompact
          ? Math.round(tier.endzoneCols * 0.66)
          : Math.round(tier.endzoneCols * 0.82);

        render3DStand({
          axis: 'sideline_near_cutaway',
          standIndex: 3,
          spanStart: -0.98,
          spanEnd: 0.98,
          baseOffset: 1.115,
          rowDepth: 0.058,
          rowRise: 0.024,
          lowerRows: tier.nearCutawayRows,
          upperRows: 0,
          cols: nearCols,
          hasVip: false,
        });

        render3DStand({
          axis: 'endzone_right_cutaway',
          standIndex: 2,
          spanStart: -0.96,
          spanEnd: 0.96,
          baseOffset: 1.105,
          rowDepth: 0.056,
          rowRise: 0.024,
          lowerRows: Math.max(1, tier.nearCutawayRows - 1),
          upperRows: 0,
          cols: rightEzCols,
          hasVip: false,
        });

        // Foreground Cutaway Filled Corner Wedges (Front-Right, Far-Right, and Front-Left) when Filled Corners is enabled
        if (features.filledCorners) {
          const fgRows = Math.max(2, tier.nearCutawayRows);
          const fgCorners: Array<{ uSign: -1 | 1; vSign: -1 | 1; rows: number }> = [
            { uSign: 1, vSign: 1, rows: fgRows },
            { uSign: 1, vSign: -1, rows: Math.max(1, fgRows - 1) },
            { uSign: -1, vSign: 1, rows: Math.max(1, fgRows - 1) },
          ];
          fgCorners.forEach((fc, fcIdx) => {
            const maxD = fc.rows * 0.056;
            const maxZ = fc.rows * 0.024 * interior.rakeMultiplier;
            const segs = 4;
            for (let seg = 0; seg < segs; seg++) {
              const t0 = (seg / segs) * (Math.PI * 0.5);
              const t1 = ((seg + 1) / segs) * (Math.PI * 0.5);
              const p0 = project(fc.uSign * (1.03 + 0.07 * Math.cos(t0)), fc.vSign * (1.03 + 0.08 * Math.sin(t0)), 0);
              const p1 = project(fc.uSign * (1.03 + 0.07 * Math.cos(t1)), fc.vSign * (1.03 + 0.08 * Math.sin(t1)), 0);
              const p2 = project(
                fc.uSign * (1.03 + (0.07 + maxD) * Math.cos(t1)),
                fc.vSign * (1.03 + (0.08 + maxD) * Math.sin(t1)),
                maxZ
              );
              const p3 = project(
                fc.uSign * (1.03 + (0.07 + maxD) * Math.cos(t0)),
                fc.vSign * (1.03 + (0.08 + maxD) * Math.sin(t0)),
                maxZ
              );
              fillQuad(p0, p1, p2, p3, interior.riserBaseHex, interior.riserEdgeStroke);
            }
            for (let r = 0; r < fc.rows; r++) {
              const d = (r + 0.55) * 0.056;
              const z = (r + 0.55) * 0.024 * interior.rakeMultiplier;
              const cols = 3 + r;
              for (let c = 0; c < cols; c++) {
                const t = ((c + 0.5) / cols) * (Math.PI * 0.5);
                const pt = project(
                  fc.uSign * (1.03 + (0.07 + d) * Math.cos(t)),
                  fc.vSign * (1.03 + (0.08 + d) * Math.sin(t)),
                  z
                );
                const occ = evaluateArenaSeat({
                  standIndex: 5 + fcIdx,
                  tierIndex: 0,
                  rowIndex: r,
                  totalRowsInTier: fc.rows,
                  colIndex: c,
                  totalCols: cols,
                  occupancyRatio: arch.occupancyRatio,
                });
                drawSeatOrFan(pt, occ, 5 + fcIdx, 0, r, c, cols, false);
              }
            }
          });
        }

        // Away Supporter Fence Banner along Right Endzone Away Block (Matchday only)
        if (curVariant !== 'infrastructure' && arch.occupancyRatio > 0.12) {
          const aw0 = project(1.10, -0.04, 0.015);
          const aw1 = project(1.10, 0.84, 0.015);
          const aw2 = project(1.10, 0.84, 0.068);
          const aw3 = project(1.10, -0.04, 0.068);
          fillQuad(aw0, aw1, aw2, aw3, colors.awayJerseyColor, 'rgba(255,255,255,0.45)');
          const awMidX = (aw0.x + aw1.x + aw2.x + aw3.x) * 0.25;
          const awMidY = (aw0.y + aw1.y + aw2.y + aw3.y) * 0.25;
          const awAng = normalizeReadableBoardAngle(Math.atan2(aw1.y - aw0.y, aw1.x - aw0.x));
          const awSpan = Math.hypot(aw1.x - aw0.x, aw1.y - aw0.y);
          if (awSpan > 28) {
            ctx.save();
            ctx.translate(awMidX, awMidY);
            ctx.rotate(awAng);
            ctx.font = `800 ${Math.max(5.5, Math.min(7.2, awSpan * 0.11))}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = colors.awayJerseyColor.toUpperCase() === '#FFFFFF' ? '#14161D' : '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${(curOpponentShort || 'AWAY').toUpperCase()}`, 0, 0, awSpan * 0.86);
            ctx.restore();
          }
        }
      }

      ctx.restore();
      scheduleNext();
    };

    const triggerRedraw = () => {
      if (unmounted) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(renderFrame);
    };
    redrawRef.current = triggerRedraw;
    window.addEventListener('resize', triggerRedraw);

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      unmounted = true;
      redrawRef.current = null;
      window.removeEventListener('resize', triggerRedraw);
      cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
    };
  }, []);

  const primaryLabel = hasSupercup
    ? lang === 'de'
      ? 'Supercup spielen'
      : 'Play Supercup'
    : isFirstHalf
    ? lang === 'de'
      ? 'Hinrunde simulieren'
      : 'Simulate 1st Half'
    : lang === 'de'
    ? 'Rückrunde simulieren'
    : 'Simulate 2nd Half';

  const opponentClubObj = useMemo(
    () => ({
      id: analytics.featuredMatch.opponentId,
      name: analytics.featuredMatch.opponentName,
      color: analytics.featuredMatch.opponentColor,
      color2: analytics.featuredMatch.opponentColor2,
      logo: analytics.featuredMatch.opponentLogo,
      fallbackLogo: analytics.featuredMatch.opponentFallbackLogo,
    }),
    [analytics.featuredMatch]
  );

  return (
    <section
      aria-label={
        variant === 'infrastructure'
          ? 'Live 40x20m Handball Arena Architecture Preview'
          : 'Live Handball Arena Simulation'
      }
      data-testid={
        variant === 'infrastructure' ? 'infrastructure-arena-stage' : 'court-simulation-stage'
      }
      data-arena-design={arenaModel.design.id}
      data-arena-interior={arenaModel.interior.id}
      data-arena-corners={arenaModel.features.filledCorners ? 'filled' : 'open'}
      data-arena-vip={arenaModel.features.vipSuites ? 'true' : 'false'}
      data-arena-press={arenaModel.features.pressSeats ? 'true' : 'false'}
      data-arena-tier={arenaModel.tier.id}
      data-arena-name={analytics.arenaName}
      data-arena-capacity={String(arenaModel.capacity)}
      data-arena-utilization={String(arenaModel.utilizationPct)}
      data-sponsor-count={String(activeSponsors.length)}
      data-sponsors={activeSponsors.map((s) => s.name).join('|')}
      data-simulating={isSimulatingLive ? 'true' : 'false'}
      className={`relative w-full rounded-[24px] sm:rounded-[26px] bg-[#1E2538] border border-black/[0.06] shadow-[0_12px_32px_rgba(15,23,42,0.08)] overflow-hidden select-none ${
        variant === 'infrastructure'
          ? 'min-h-[340px] sm:min-h-[395px] xl:min-h-[425px]'
          : 'min-h-[420px] sm:min-h-[430px] xl:min-h-[456px]'
      }`}
    >
      {/* Interactive Isometric / 2D / Endzone Handball Canvas */}
      <canvas
        ref={canvasRef}
        data-camera={camera}
        className="absolute inset-0 w-full h-full block"
      />

      {/* INLINE CENTER-COURT LIVE SEASON SIMULATION */}
      {variant === 'matchday' && isSimulatingLive && onSimulationComplete && (
        <SimulatingOverlay
          inlineOverCourt
          lang={lang}
          phase={simulationPhase === 'idle' ? 'full' : simulationPhase}
          totalMatchdays={totalMatchdays}
          onComplete={onSimulationComplete}
          state={simState}
          onLiveFixtureChange={handleLiveFixtureChange}
        />
      )}

      {/* INFRASTRUCTURE EMPTY VENUE ARCHITECTURAL OVERLAY HEADER */}
      {variant === 'infrastructure' && (
        <>
          {/* Mobile (< 640px) Unified Compact Venue Bar */}
          <div className="relative z-10 p-2.5 flex sm:hidden pointer-events-none">
            <div className="w-full pointer-events-auto bg-white/95 rounded-[18px] px-3 py-2 shadow-[0_10px_24px_rgba(15,23,42,0.14)] border border-black/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ClubLogo
                  club={club}
                  name={analytics.clubFullName}
                  clubId={analytics.clubId}
                  color={analytics.clubColor}
                  color2={analytics.clubColor2}
                  logo={analytics.clubLogo}
                  fallbackLogo={analytics.clubFallbackLogo}
                  className="w-5 h-5 rounded-md object-contain shrink-0"
                />
                <div className="min-w-0 leading-tight">
                  <h3 className="text-[12px] font-bold text-[#14161D] truncate">
                    {analytics.arenaName}
                  </h3>
                  <p className="text-[10px] text-[#686D7B] truncate">
                    {arenaModel.tier.label} · {arenaModel.interior.shortLabel}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums leading-tight">
                <div className="text-[12px] font-extrabold text-[#14161D]">
                  {arenaModel.capacity.toLocaleString()} Seats
                </div>
                <div className="text-[10px] font-semibold text-[#686D7B]">
                  Empty Arena
                </div>
              </div>
            </div>
          </div>

          {/* Tablet & Desktop (>= 640px) Dual Floating Cards */}
          <div className="relative z-10 p-3.5 hidden sm:flex items-start justify-between gap-2.5 pointer-events-none">
            <div className="pointer-events-auto bg-white/95 rounded-[18px] px-3 py-2 shadow-[0_10px_24px_rgba(15,23,42,0.14)] border border-black/[0.06] max-w-[360px]">
              <div className="flex items-center gap-2 min-w-0">
                <ClubLogo
                  club={club}
                  name={analytics.clubFullName}
                  clubId={analytics.clubId}
                  color={analytics.clubColor}
                  color2={analytics.clubColor2}
                  logo={analytics.clubLogo}
                  fallbackLogo={analytics.clubFallbackLogo}
                  className="w-6 h-6 rounded-md object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-[14px] font-bold text-[#14161D] leading-tight truncate">
                    {analytics.arenaName}
                  </h3>
                  <p className="text-[11px] text-[#686D7B] truncate">
                    {arenaModel.tier.label} · {arenaModel.interior.shortLabel} · {arenaModel.design.shortLabel}
                  </p>
                </div>
              </div>
            </div>

            <div className="pointer-events-auto bg-white/95 rounded-[18px] px-3.5 py-2 shadow-[0_10px_24px_rgba(15,23,42,0.14)] border border-black/[0.06] text-right shrink-0 tabular-nums">
              <div className="text-[14px] font-extrabold text-[#14161D] leading-tight">
                {arenaModel.capacity.toLocaleString()} Seats
              </div>
              <div className="text-[10px] font-semibold text-[#686D7B]">
                Empty Bowl · Non-Matchday View
              </div>
            </div>
          </div>
        </>
      )}

      {/* MATCHDAY TOP HUD CARDS WHEN IDLE */}
      {variant === 'matchday' && !isSimulatingLive && (
        <>
          {/* MOBILE (< 640px) COMPACT UNIFIED MATCHUP + SCORE + CTA STRIP — Keeps Center 3D Court & Stands Unobstructed! */}
          <div className="relative z-10 p-2.5 flex sm:hidden flex-col gap-2 pointer-events-none">
            <div className="pointer-events-auto bg-white/95 rounded-[20px] p-2.5 shadow-[0_10px_26px_rgba(15,23,42,0.15)] border border-black/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(club)}
                    className="shrink-0 cursor-pointer hover:opacity-80 transition"
                    aria-label={`Inspect ${analytics.clubFullName}`}
                  >
                    <ClubLogo
                      club={club}
                      name={analytics.clubFullName}
                      clubId={analytics.clubId}
                      color={analytics.clubColor}
                      color2={analytics.clubColor2}
                      logo={analytics.clubLogo}
                      fallbackLogo={analytics.clubFallbackLogo}
                      className="w-6 h-6 rounded-md object-contain shrink-0"
                    />
                  </button>
                  <div className="min-w-0 leading-tight">
                    <h2 className="text-[13px] font-bold text-[#14161D] truncate flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenTeamModal?.(club)}
                        className="hover:underline cursor-pointer truncate"
                      >
                        {analytics.clubShortName}
                      </button>
                      <span className="text-[#5C6270] font-medium">vs</span>
                      <button
                        type="button"
                        onClick={() => onOpenTeamModal?.(opponentClubObj)}
                        className="hover:underline cursor-pointer truncate"
                      >
                        {analytics.featuredMatch.opponentShort}
                      </button>
                    </h2>
                    <span className="text-[10px] text-[#525866] truncate block">
                      {analytics.arenaName} · {analytics.featuredMatch.halfLabel}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  <span className="text-[17px] font-extrabold text-[#14161D]">
                    {analytics.featuredMatch.userScore}
                  </span>
                  <span className="text-xs font-bold text-[#5C6270]">–</span>
                  <span className="text-[17px] font-bold text-[#525866]">
                    {analytics.featuredMatch.opponentScore}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(opponentClubObj)}
                    className="shrink-0 cursor-pointer hover:opacity-80 transition"
                    aria-label={`Inspect ${analytics.featuredMatch.opponentName}`}
                  >
                    <ClubLogo
                      club={opponentClubObj}
                      name={analytics.featuredMatch.opponentName}
                      clubId={analytics.featuredMatch.opponentId}
                      color={analytics.featuredMatch.opponentColor}
                      color2={analytics.featuredMatch.opponentColor2}
                      logo={analytics.featuredMatch.opponentLogo}
                      fallbackLogo={analytics.featuredMatch.opponentFallbackLogo}
                      className="w-6 h-6 rounded-md object-contain shrink-0"
                    />
                  </button>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-black/[0.06] flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSimulate}
                  disabled={disabled}
                  className={`flex-1 min-h-[40px] px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] touch-manipulation shadow-xs min-w-0 ${
                    hasSupercup
                      ? 'bg-amber-500 hover:bg-amber-600 text-zinc-950'
                      : isRelegationFight
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#18191F] hover:bg-[#2A2D37] text-white'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                  title={supercupTitle || primaryLabel}
                >
                  <i className={`fas ${hasSupercup ? 'fa-trophy' : 'fa-play'} text-[10px] shrink-0`} />
                  <span className="truncate whitespace-nowrap">{primaryLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenTactics}
                  className="min-h-[40px] px-3 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] border border-black/[0.06] text-[11px] font-semibold transition cursor-pointer truncate max-w-[116px] shrink-0 whitespace-nowrap"
                  title="Change Tactical System"
                >
                  {tactic}
                </button>
              </div>
            </div>
          </div>

          {/* TABLET & DESKTOP (>= 640px) TWO FLOATING APPLE COURTSIDE CARDS */}
          <div className="relative z-10 p-3.5 hidden sm:flex items-start justify-between gap-2.5 pointer-events-none">
            {/* Top-Left Floating Matchup & Simulate Card */}
            <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-black/[0.05] min-w-0 sm:max-w-[285px] xl:max-w-[350px]">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenTeamModal?.(club)}
                  className="shrink-0 cursor-pointer hover:opacity-80 transition"
                  aria-label={`Inspect ${analytics.clubFullName}`}
                >
                  <ClubLogo
                    club={club}
                    name={analytics.clubFullName}
                    clubId={analytics.clubId}
                    color={analytics.clubColor}
                    color2={analytics.clubColor2}
                    logo={analytics.clubLogo}
                    fallbackLogo={analytics.clubFallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                </button>
                <h2 className="text-[15px] xl:text-[17px] font-bold tracking-tight text-[#14161D] leading-tight truncate flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(club)}
                    className="hover:underline cursor-pointer truncate"
                    title={`Inspect ${analytics.clubFullName}`}
                  >
                    {analytics.clubShortName}
                  </button>
                  <span className="text-[#5C6270] font-semibold shrink-0">vs</span>
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(opponentClubObj)}
                    className="hover:underline cursor-pointer truncate"
                    title={`Inspect ${analytics.featuredMatch.opponentName}`}
                  >
                    {analytics.featuredMatch.opponentShort}
                  </button>
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenTeamModal?.(opponentClubObj)}
                  className="shrink-0 cursor-pointer hover:opacity-80 transition"
                  aria-label={`Inspect ${analytics.featuredMatch.opponentName}`}
                >
                  <ClubLogo
                    club={opponentClubObj}
                    name={analytics.featuredMatch.opponentName}
                    clubId={analytics.featuredMatch.opponentId}
                    color={analytics.featuredMatch.opponentColor}
                    color2={analytics.featuredMatch.opponentColor2}
                    logo={analytics.featuredMatch.opponentLogo}
                    fallbackLogo={analytics.featuredMatch.opponentFallbackLogo}
                    className="w-6 h-6 rounded-md object-contain shrink-0"
                  />
                </button>
              </div>

              <div className="mt-2 flex items-center flex-wrap gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] xl:text-[11px] font-bold tracking-wide text-white ${
                    hasSupercup
                      ? 'bg-amber-500'
                      : isRelegationFight
                      ? 'bg-rose-600'
                      : ''
                  }`}
                  style={
                    !hasSupercup && !isRelegationFight
                      ? { backgroundColor: arenaModel.resolvedCreaseHex }
                      : undefined
                  }
                >
                  <span>{hasSupercup ? 'FINAL' : 'MATCHDAY'}</span>
                </span>

                <button
                  type="button"
                  onClick={onOpenArena}
                  className="px-2.5 py-0.5 rounded-full bg-[#ECEAE4] hover:bg-[#E2DFD7] text-[#374151] text-[10px] xl:text-[11px] font-medium transition cursor-pointer truncate max-w-[125px] xl:max-w-[145px]"
                  title="Inspect Arena & Attendance"
                >
                  {analytics.arenaName}
                </button>

                <span className="px-2.5 py-0.5 rounded-full bg-[#ECEAE4] text-[#374151] text-[10px] xl:text-[11px] font-medium tabular-nums">
                  {analytics.featuredMatch.phaseBadge}
                </span>
              </div>

              {/* Primary Campaign Simulation CTA + Tactical System Button */}
              <div className="mt-2.5 pt-2 border-t border-black/[0.06] flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSimulate}
                  disabled={disabled}
                  className={`flex-1 py-1.5 px-3 rounded-full text-[11px] xl:text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] touch-manipulation shadow-sm min-w-0 ${
                    hasSupercup
                      ? 'bg-amber-500 hover:bg-amber-600 text-zinc-950'
                      : isRelegationFight
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#18191F] hover:bg-[#2A2D37] text-white'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                  title={supercupTitle || primaryLabel}
                >
                  <i className={`fas ${hasSupercup ? 'fa-trophy' : 'fa-play'} text-[10px] shrink-0`} />
                  <span className="truncate whitespace-nowrap">{primaryLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenTactics}
                  className="py-1.5 px-2.5 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] border border-black/[0.06] text-[10px] xl:text-[11px] font-semibold transition cursor-pointer truncate max-w-[100px] xl:max-w-none whitespace-nowrap"
                  title="Change Tactical System"
                >
                  {tactic}
                </button>
              </div>
            </div>

            {/* Top-Right Floating Scoreboard Card with Embedded Team Logos */}
            <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-black/[0.05] sm:min-w-[190px] xl:min-w-[220px] shrink-0">
              <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-[#525866] mb-2">
                <span>Scoreboard</span>
                <span>{analytics.featuredMatch.halfLabel}</span>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(club)}
                    className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition cursor-pointer"
                    title={`Inspect ${analytics.clubFullName}`}
                  >
                    <ClubLogo
                      club={club}
                      name={analytics.clubFullName}
                      clubId={analytics.clubId}
                      color={analytics.clubColor}
                      color2={analytics.clubColor2}
                      logo={analytics.clubLogo}
                      fallbackLogo={analytics.clubFallbackLogo}
                      className="w-7 h-7 xl:w-8 xl:h-8 rounded-[9px] object-contain shrink-0"
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[12px] xl:text-[13px] font-semibold text-[#14161D] hover:underline truncate max-w-[92px] xl:max-w-[115px]">
                        {analytics.clubShortName}
                      </span>
                      <span className="text-[10px] xl:text-[11px] text-[#525866] tabular-nums">
                        {analytics.recordLabel}
                      </span>
                    </div>
                  </button>
                  <span className="text-[20px] xl:text-[22px] font-bold text-[#14161D] tracking-tight tabular-nums leading-none shrink-0">
                    {analytics.featuredMatch.userScore}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenTeamModal?.(opponentClubObj)}
                    className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition cursor-pointer"
                    title={`Inspect ${analytics.featuredMatch.opponentName}`}
                  >
                    <ClubLogo
                      club={opponentClubObj}
                      name={analytics.featuredMatch.opponentName}
                      clubId={analytics.featuredMatch.opponentId}
                      color={analytics.featuredMatch.opponentColor}
                      color2={analytics.featuredMatch.opponentColor2}
                      logo={analytics.featuredMatch.opponentLogo}
                      fallbackLogo={analytics.featuredMatch.opponentFallbackLogo}
                      className="w-7 h-7 xl:w-8 xl:h-8 rounded-[9px] object-contain shrink-0"
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="text-[12px] xl:text-[13px] font-semibold text-[#14161D] hover:underline truncate max-w-[92px] xl:max-w-[115px]">
                        {analytics.featuredMatch.opponentShort}
                      </span>
                      <span className="text-[10px] xl:text-[11px] text-[#525866] tabular-nums">
                        {analytics.featuredMatch.opponentRecord}
                      </span>
                    </div>
                  </button>
                  <span className="text-[20px] xl:text-[22px] font-bold text-[#525866] tracking-tight tabular-nums leading-none shrink-0">
                    {analytics.featuredMatch.opponentScore}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* BOTTOM FLOATING CAMERA SWITCHER & SCALED ATTENDANCE TELEMETRY */}
      <div className="absolute inset-x-0 bottom-0 z-30 p-2.5 sm:p-3.5 flex items-end justify-between gap-1.5 sm:gap-2 pointer-events-none">
        {/* Bottom-Left Camera Switcher */}
        <div
          role="group"
          aria-label="Court Camera Angle"
          className="pointer-events-auto bg-white/95 rounded-[18px] sm:rounded-[20px] p-1 sm:p-1.5 sm:pl-3 shadow-[0_10px_26px_rgba(15,23,42,0.14)] border border-black/[0.05] flex items-center gap-1 sm:gap-2 shrink-0"
        >
          <span className="hidden sm:inline text-[11px] font-semibold text-[#14161D] pr-0.5">
            Camera
          </span>

          {/* 1. Isometric Thumbnail */}
          <button
            type="button"
            onClick={() => setCamera('isometric')}
            aria-label="Isometric camera"
            aria-pressed={camera === 'isometric'}
            className={`w-10 h-8 sm:w-12 sm:h-8 rounded-[10px] sm:rounded-[11px] bg-[#1E2538] flex items-center justify-center transition cursor-pointer touch-manipulation ${
              camera === 'isometric'
                ? 'ring-2 ring-[#18191F] shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            <svg viewBox="0 0 40 26" className="w-8 h-5 sm:w-9 sm:h-6">
              <polygon
                points="20,4 36,13 20,22 4,13"
                fill="#D2955A"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            </svg>
          </button>

          {/* 2. Top-Down Thumbnail */}
          <button
            type="button"
            onClick={() => setCamera('topdown')}
            aria-label="Top-down camera"
            aria-pressed={camera === 'topdown'}
            className={`w-10 h-8 sm:w-12 sm:h-8 rounded-[10px] sm:rounded-[11px] bg-[#1E2538] flex items-center justify-center transition cursor-pointer touch-manipulation ${
              camera === 'topdown'
                ? 'ring-2 ring-[#18191F] shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            <svg viewBox="0 0 40 26" className="w-8 h-5 sm:w-9 sm:h-6">
              <rect
                x="6"
                y="5"
                width="28"
                height="16"
                rx="1.5"
                fill="#D2955A"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <line x1="20" y1="5" x2="20" y2="21" stroke="#FFFFFF" strokeWidth="1" />
              <circle cx="20" cy="13" r="3" fill="none" stroke="#FFFFFF" strokeWidth="1" />
            </svg>
          </button>

          {/* 3. Endzone Thumbnail */}
          <button
            type="button"
            onClick={() => setCamera('endzone')}
            aria-label="Endzone camera"
            aria-pressed={camera === 'endzone'}
            className={`w-10 h-8 sm:w-12 sm:h-8 rounded-[10px] sm:rounded-[11px] bg-[#1E2538] flex items-center justify-center transition cursor-pointer touch-manipulation ${
              camera === 'endzone'
                ? 'ring-2 ring-[#18191F] shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            <svg viewBox="0 0 40 26" className="w-8 h-5 sm:w-9 sm:h-6">
              <polygon
                points="12,6 28,6 35,21 5,21"
                fill="#D2955A"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <line x1="20" y1="6" x2="20" y2="21" stroke="#FFFFFF" strokeWidth="1" />
            </svg>
          </button>
        </div>

        {/* Bottom-Right Attendance & Arena Size Pill (Clicks to Arena Modal) */}
        {!isSimulatingLive && (
          <button
            type="button"
            onClick={onOpenArena}
            aria-label={
              isEmptyInfrastructure
                ? `Open Arena Overview (${arenaModel.capacity.toLocaleString()} arena size)`
                : `Open Arena Overview (${arenaModel.attendance.toLocaleString()} attendance, ${arenaModel.capacity.toLocaleString()} arena size)`
            }
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-[16px] sm:rounded-[18px] px-3 sm:px-4 py-1.5 sm:py-2 shadow-[0_10px_26px_rgba(15,23,42,0.14)] border border-black/[0.05] flex items-center gap-3 sm:gap-5 min-w-0 text-left transition cursor-pointer touch-manipulation"
            title={
              isEmptyInfrastructure
                ? `${analytics.arenaName} · ${arenaModel.capacity.toLocaleString()} seats (Empty Venue)`
                : `${analytics.arenaName} · ${arenaModel.attendance.toLocaleString()} / ${arenaModel.capacity.toLocaleString()} seats (${arenaModel.utilizationPct}% full)`
            }
          >
            {isEmptyInfrastructure ? (
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                  Venue Status
                </span>
                <span className="text-[11px] sm:text-[13px] font-bold text-[#14161D] leading-tight whitespace-nowrap">
                  Empty Arena
                </span>
              </div>
            ) : (
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                  Attendance · {arenaModel.utilizationPct}%
                </span>
                <span className="text-[11px] sm:text-[13px] font-bold text-[#14161D] tabular-nums leading-tight whitespace-nowrap">
                  {arenaModel.attendance.toLocaleString()}
                </span>
              </div>
            )}

            <div className="h-5 w-px bg-black/[0.08] shrink-0" aria-hidden="true" />

            <div className="flex flex-col shrink-0">
              <span className="text-[10px] font-medium text-[#525866] whitespace-nowrap">
                Arena size
              </span>
              <span className="text-[11px] sm:text-[13px] font-bold text-[#14161D] tabular-nums leading-tight whitespace-nowrap">
                {arenaModel.capacity.toLocaleString()}
                <span className="hidden sm:inline text-[10px] font-medium text-[#525866] ml-0.5">
                  seats
                </span>
              </span>
            </div>
          </button>
        )}
      </div>
    </section>
  );
};
