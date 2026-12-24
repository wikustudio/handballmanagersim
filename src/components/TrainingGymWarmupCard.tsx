import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ArenaDesignId } from '../utils/arenaArchitecture';
import { CourtsideAnalytics, resolveArenaColorScheme } from '../utils/courtsideStats';
import { resolveClubKits } from '../utils/kitSystem';
import {
  buildTrainingGymModel,
  computeWarmupFrame,
  GymCameraMode,
  TrainingGymModel,
} from '../utils/trainingGymArchitecture';
import {
  addInkOutline,
  createCelToonGradient,
  createInkBox,
  detectSoftwareWebGL,
  disposeThreeHierarchy,
  makeCelMaterial,
  normalizeHex,
  setupDioramaLights,
  startPacedDioramaLoop,
} from '../utils/celDioramaHelpers';
import { ClubLogo } from './ClubLogo';
import {
  ActiveSponsorBrand,
  resolveActiveSponsorBrands,
} from '../utils/sponsorBranding';
import { ArenaSponsorPanel, resolveArenaSponsorSignage } from '../utils/arenaLifeSimulation';
import {
  computeResponsiveOrthoFrustumHeight,
  readBrowserDioramaViewportProfile,
  readTouchOrbitLockedDefault,
} from '../utils/mobilePerfProfile';

interface TrainingGymWarmupCardProps {
  analytics: CourtsideAnalytics;
  club: any;
  tactic: string;
  squadSize: number;
  morale: number;
  baseOvr: number;
  activeYouthCount: number;
  youthSlotLimit: number;
  designId?: ArenaDesignId;
  sponsors?: ActiveSponsorBrand[];
  kitMakerLabel?: string;
  onOpenTactics: () => void;
  onOpenOvr: () => void;
  onOpenTeamModal?: (clubObj?: any) => void;
}

const COURT_L = 20; // 40m scaled 0.5
const COURT_W = 10; // 20m scaled 0.5
const APRON_L = 24.4;
const APRON_W = 14.2;

const SKIN_TONES = ['#F2C9A8', '#E2AE84', '#C68C5A', '#9A633C', '#E8BA96'];

function createGymCourtTexture(params: {
  courtBaseHex: string;
  courtWoodHex: string;
  creaseHex: string;
  clubShortName: string;
  primaryHex: string;
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm timber / sport-floor apron
  ctx.fillStyle = params.courtBaseHex;
  ctx.fillRect(0, 0, 1024, 512);

  // Inner 40m x 20m playing court bounds
  const marginX = 96;
  const marginY = 74;
  const cw = 1024 - marginX * 2; // 832
  const ch = 512 - marginY * 2; // 364

  ctx.fillStyle = params.courtWoodHex;
  ctx.fillRect(marginX, marginY, cw, ch);

  // Subtle horizontal gymnasium parquet planks
  const stripH = 14;
  for (let y = marginY; y < marginY + ch; y += stripH) {
    ctx.fillStyle = (Math.floor(y / stripH) % 2 === 0) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(marginX, y, cw, stripH);
  }

  // Handball 6m Goal-Area D-Creases (left & right)
  const r6 = cw * (6 / 40);
  const r9 = cw * (9 / 40);
  const goalSpan = ch * (3 / 20);
  const midY = marginY + ch / 2;

  const drawCrease = (side: -1 | 1) => {
    const gx = side === -1 ? marginX : marginX + cw;
    ctx.save();
    ctx.beginPath();
    ctx.rect(marginX, marginY, cw, ch);
    ctx.clip();

    // Filled 6m D-crease
    ctx.fillStyle = params.creaseHex;
    ctx.beginPath();
    if (side === -1) {
      ctx.moveTo(gx, midY - goalSpan / 2 - r6);
      ctx.arc(gx, midY - goalSpan / 2, r6, -Math.PI / 2, 0);
      ctx.lineTo(gx + r6, midY + goalSpan / 2);
      ctx.arc(gx, midY + goalSpan / 2, r6, 0, Math.PI / 2);
      ctx.closePath();
    } else {
      ctx.moveTo(gx, midY - goalSpan / 2 - r6);
      ctx.arc(gx, midY - goalSpan / 2, r6, -Math.PI / 2, Math.PI, true);
      ctx.lineTo(gx - r6, midY + goalSpan / 2);
      ctx.arc(gx, midY + goalSpan / 2, r6, Math.PI, Math.PI / 2, true);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Dashed 9m free-throw arc
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (side === -1) {
      ctx.arc(gx, midY - goalSpan / 2, r9, -Math.PI / 2, 0);
      ctx.lineTo(gx + r9, midY + goalSpan / 2);
      ctx.arc(gx, midY + goalSpan / 2, r9, 0, Math.PI / 2);
    } else {
      ctx.arc(gx, midY - goalSpan / 2, r9, -Math.PI / 2, Math.PI, true);
      ctx.lineTo(gx - r9, midY + goalSpan / 2);
      ctx.arc(gx, midY + goalSpan / 2, r9, Math.PI, Math.PI / 2, true);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 7m penalty mark & 4m GK restraining line
    const x7 = gx - side * cw * (7 / 40);
    const x4 = gx - side * cw * (4 / 40);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x7, midY - 12);
    ctx.lineTo(x7, midY + 12);
    ctx.moveTo(x4, midY - 7);
    ctx.lineTo(x4, midY + 7);
    ctx.stroke();

    ctx.restore();
  };

  drawCrease(-1);
  drawCrease(1);

  // Outer perimeter & center line
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5;
  ctx.strokeRect(marginX, marginY, cw, ch);

  ctx.beginPath();
  ctx.moveTo(512, marginY);
  ctx.lineTo(512, marginY + ch);
  ctx.stroke();

  // Center throw-off circle + Club Initials Medallion
  ctx.beginPath();
  ctx.arc(512, midY, 44, 0, Math.PI * 2);
  ctx.fillStyle = params.primaryHex;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  const code = (params.clubShortName || 'HB')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 512, midY + 1);

  // Training court apron wordmark
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.fillText(`${(params.clubShortName || 'CLUB').toUpperCase()} PERFORMANCE CENTER`, 512, 474);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSponsorBannerTexture(panel: ArenaSponsorPanel): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 84;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = panel.bgHex;
  ctx.fillRect(0, 0, 320, 84);

  ctx.strokeStyle = panel.accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 314, 78);

  ctx.fillStyle = panel.accentHex;
  ctx.fillRect(3, 3, 10, 78);

  const fontPx = panel.label.length > 15 ? 21 : panel.label.length > 11 ? 25 : 28;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${fontPx}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(panel.label.slice(0, 18), 164, 34);

  ctx.fillStyle = panel.accentHex;
  ctx.font = '800 11px Inter, system-ui, sans-serif';
  ctx.fillText(panel.subtitle.slice(0, 22), 164, 62);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildHandballGoal(
  gradientMap: THREE.DataTexture,
  inkMat: THREE.LineBasicMaterial
): THREE.Group {
  const goal = new THREE.Group();
  const goalH = 1.25;
  const goalW = 1.9;
  const goalD = 0.72;

  // Red & white striped handball goalposts + crossbar
  const segCount = 5;
  for (let i = 0; i < segCount; i++) {
    const col = i % 2 === 0 ? '#E11D48' : '#FFFFFF';
    const segH = goalH / segCount;
    [-goalW / 2, goalW / 2].forEach((gz) => {
      const postSeg = createInkBox(0.11, segH, 0.11, col, gradientMap, inkMat);
      postSeg.position.set(0, segH / 2 + i * segH, gz);
      goal.add(postSeg);
    });
  }
  const barSegs = 7;
  for (let i = 0; i < barSegs; i++) {
    const col = i % 2 === 0 ? '#E11D48' : '#FFFFFF';
    const segW = (goalW + 0.11) / barSegs;
    const barSeg = createInkBox(0.11, 0.11, segW, col, gradientMap, inkMat);
    barSeg.position.set(0, goalH + 0.055, -(goalW + 0.11) / 2 + segW / 2 + i * segW);
    goal.add(barSeg);
  }

  // Translucent net enclosure
  const netMat = makeCelMaterial('#F8FAFC', gradientMap, {
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalH), netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(-goalD, goalH / 2, 0);
  goal.add(backNet);

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalW), netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(-goalD / 2, goalH, 0);
  goal.add(topNet);

  [-goalW / 2, goalW / 2].forEach((gz) => {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalH), netMat);
    sideNet.position.set(-goalD / 2, goalH / 2, gz);
    goal.add(sideNet);
  });

  // Ground support stanchion
  const baseFrame = createInkBox(goalD, 0.06, goalW, '#CBD5E1', gradientMap, inkMat);
  baseFrame.position.set(-goalD / 2, 0.04, 0);
  goal.add(baseFrame);

  return goal;
}

interface RunnerRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  isGK: boolean;
}

function buildHandballRunnerRig(params: {
  idx: number;
  isGK: boolean;
  jerseyHex: string;
  shortsHex: string;
  gradientMap: THREE.DataTexture;
  inkMat: THREE.LineBasicMaterial;
}): RunnerRig {
  const { idx, isGK, jerseyHex, shortsHex, gradientMap, inkMat } = params;
  const g = new THREE.Group();
  const skin = SKIN_TONES[idx % SKIN_TONES.length];
  const kitTop = isGK ? '#10B981' : jerseyHex;
  const kitBottom = isGK ? '#111827' : shortsHex;

  const leftLeg = createInkBox(0.13, 0.36, 0.13, skin, gradientMap, inkMat, { noOutline: true });
  leftLeg.position.set(0, 0.2, -0.09);
  g.add(leftLeg);

  const rightLeg = createInkBox(0.13, 0.36, 0.13, skin, gradientMap, inkMat, { noOutline: true });
  rightLeg.position.set(0, 0.2, 0.09);
  g.add(rightLeg);

  const shorts = createInkBox(0.24, 0.2, 0.3, kitBottom, gradientMap, inkMat);
  shorts.position.set(0, 0.44, 0);
  g.add(shorts);

  const torso = createInkBox(0.26, 0.38, 0.34, kitTop, gradientMap, inkMat);
  torso.position.set(0, 0.72, 0);
  g.add(torso);

  const leftArm = createInkBox(0.11, 0.32, 0.11, kitTop, gradientMap, inkMat, { noOutline: true });
  leftArm.position.set(0, 0.7, -0.22);
  g.add(leftArm);

  const rightArm = createInkBox(0.11, 0.32, 0.11, kitTop, gradientMap, inkMat, { noOutline: true });
  rightArm.position.set(0, 0.7, 0.22);
  g.add(rightArm);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 10, 8),
    makeCelMaterial(skin, gradientMap)
  );
  head.position.set(0, 1.07, 0);
  addInkOutline(head, inkMat, 36);
  g.add(head);

  return { group: g, leftLeg, rightLeg, leftArm, rightArm, isGK };
}

function getCameraPreset(mode: GymCameraMode): {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  frustum: number;
} {
  switch (mode) {
    case 'endzone':
      return {
        pos: new THREE.Vector3(24, 9.2, 4.5),
        target: new THREE.Vector3(-1.2, 1.2, 0),
        frustum: 14.8,
      };
    case 'topdown':
      return {
        pos: new THREE.Vector3(0.4, 28, 2.2),
        target: new THREE.Vector3(0, 0.4, -0.3),
        frustum: 19.2,
      };
    case 'isometric':
    default:
      return {
        pos: new THREE.Vector3(19.5, 15.5, 19.5),
        target: new THREE.Vector3(0, 1.1, -0.4),
        frustum: 18.6,
      };
  }
}

export const TrainingGymWarmupCard: React.FC<TrainingGymWarmupCardProps> = ({
  analytics,
  club,
  tactic,
  squadSize,
  morale,
  baseOvr,
  activeYouthCount,
  youthSlotLimit,
  designId,
  sponsors,
  kitMakerLabel,
  onOpenTactics,
  onOpenOvr,
  onOpenTeamModal,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState<GymCameraMode>('isometric');
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() => readTouchOrbitLockedDefault());
  const [mobileOrbitUnlocked, setMobileOrbitUnlocked] = useState(false);
  const syncOrbitRef = useRef<((enabled: boolean) => void) | null>(null);
  const orbitEnabled = !isTouchViewport || mobileOrbitUnlocked;
  const orbitEnabledRef = useRef<boolean>(orbitEnabled);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncTouchMode = () => setIsTouchViewport(readTouchOrbitLockedDefault());
    syncTouchMode();
    window.addEventListener('resize', syncTouchMode);
    return () => window.removeEventListener('resize', syncTouchMode);
  }, []);

  useEffect(() => {
    orbitEnabledRef.current = orbitEnabled;
    syncOrbitRef.current?.(orbitEnabled);
  }, [orbitEnabled]);

  const activeSponsors = useMemo(
    () => sponsors ?? resolveActiveSponsorBrands(null),
    [sponsors]
  );

  const activeColors = useMemo(() => {
    const resolvedHomeKit = resolveClubKits({
      color: club?.color || analytics.clubColor,
      color2: club?.color2 || analytics.clubColor2,
      kits: club?.kits,
    }).home;
    return resolveArenaColorScheme(
      resolvedHomeKit.primary,
      resolvedHomeKit.secondary,
      analytics.featuredMatch.opponentColor,
      analytics.featuredMatch.opponentColor2
    );
  }, [
    club?.color,
    club?.color2,
    club?.kits,
    analytics.clubColor,
    analytics.clubColor2,
    analytics.featuredMatch.opponentColor,
    analytics.featuredMatch.opponentColor2,
  ]);

  const gymModel: TrainingGymModel = useMemo(
    () =>
      buildTrainingGymModel({
        squadSize,
        morale,
        baseOvr,
        tactic,
        designId,
        clubColors: activeColors,
      }),
    [squadSize, morale, baseOvr, tactic, designId, activeColors]
  );

  const cameraModeRef = useRef<GymCameraMode>(camera);
  const transitionActiveRef = useRef<boolean>(false);
  const initPreset = getCameraPreset(camera);
  const targetPosRef = useRef<THREE.Vector3>(initPreset.pos.clone());
  const targetLookRef = useRef<THREE.Vector3>(initPreset.target.clone());
  const targetFrustumRef = useRef<number>(initPreset.frustum);

  useEffect(() => {
    cameraModeRef.current = camera;
    const preset = getCameraPreset(camera);
    targetPosRef.current.copy(preset.pos);
    targetLookRef.current.copy(preset.target);
    targetFrustumRef.current = preset.frustum;
    transitionActiveRef.current = true;
  }, [camera]);

  const rebuildSceneRef = useRef<(() => void) | null>(null);
  const scenePropsRef = useRef({
    gymModel,
    activeColors,
    activeSponsors,
    kitMakerLabel,
    clubShortName: analytics.clubShortName,
  });

  useEffect(() => {
    scenePropsRef.current = {
      gymModel,
      activeColors,
      activeSponsors,
      kitMakerLabel,
      clubShortName: analytics.clubShortName,
    };
    rebuildSceneRef.current?.();
  }, [gymModel, activeColors, activeSponsors, kitMakerLabel, analytics.clubShortName]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let perfProfile = readBrowserDioramaViewportProfile(isSoftwareGl);
    const renderer = new THREE.WebGLRenderer({
      antialias: perfProfile.antialias,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(perfProfile.pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x131b2e, 1);

    const initW = Math.max(container.clientWidth, 240);
    const initH = Math.max(container.clientHeight, 200);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x131b2e);
    setupDioramaLights(scene, {
      warmKey: 0xfff6e5,
      skyColor: 0xf4f8ff,
      groundColor: 0x263147,
      keyIntensity: 1.4,
      hemiIntensity: 1.2,
      rimIntensity: 0.52,
    });

    const gradientMap = createCelToonGradient();
    const inkMat = new THREE.LineBasicMaterial({ color: 0x111722 });

    const startPreset = getCameraPreset(cameraModeRef.current);
    let currentFrustum = startPreset.frustum;
    const aspect = initW / Math.max(1, initH);
    const initResponsiveFrustum = computeResponsiveOrthoFrustumHeight(currentFrustum, aspect, 1.35);
    const orthoCam = new THREE.OrthographicCamera(
      (-initResponsiveFrustum * aspect) / 2,
      (initResponsiveFrustum * aspect) / 2,
      initResponsiveFrustum / 2,
      -initResponsiveFrustum / 2,
      -45,
      140
    );
    orthoCam.position.copy(startPreset.pos);
    orthoCam.lookAt(startPreset.target);

    const controls = new OrbitControls(orthoCam, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    const initOrbit = orbitEnabledRef.current;
    controls.enabled = initOrbit;
    controls.enableRotate = initOrbit;
    controls.enableZoom = initOrbit;
    controls.enablePan = false;
    controls.minZoom = 0.72;
    controls.maxZoom = 1.95;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.14;
    controls.target.copy(startPreset.target);
    renderer.domElement.style.touchAction = initOrbit ? 'none' : 'pan-y';
    if (initOrbit) controls.update();
    syncOrbitRef.current = (enabled: boolean) => {
      controls.enabled = enabled;
      controls.enableRotate = enabled;
      controls.enableZoom = enabled;
      controls.enableDamping = !isSoftwareGl && enabled;
      renderer.domElement.style.touchAction = enabled ? 'none' : 'pan-y';
      if (enabled) controls.update();
    };

    const onControlStart = () => {
      transitionActiveRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    let runnerRigs: RunnerRig[] = [];
    let ballMeshes: THREE.Mesh[] = [];
    let warmupPhase = 0;

    const sharedMats = new Set<THREE.Material>([inkMat]);

    const buildTrainingGymDiorama = () => {
      disposeThreeHierarchy(rootGroup, sharedMats);
      rootGroup.clear();
      runnerRigs = [];
      ballMeshes = [];

      const {
        gymModel: gm,
        activeColors: colors,
        activeSponsors: sponsorList,
        kitMakerLabel: kitMaker,
        clubShortName: shortName,
      } = scenePropsRef.current;

      const primaryHex = normalizeHex(colors.homeJerseyColor, '#1E3A8A');
      const shortsHex = normalizeHex(colors.homeSecondaryColor, '#111827');

      // 1. Cutaway Sporthalle Floor Slab & High-Res Procedural Handball Court
      const plinth = createInkBox(APRON_L + 0.6, 0.65, APRON_W + 0.6, '#1D2537', gradientMap, inkMat);
      plinth.position.set(0, -0.38, 0);
      rootGroup.add(plinth);

      const courtTex = createGymCourtTexture({
        courtBaseHex: normalizeHex(gm.design.apronColor || '#2C3D55', '#2C3D55'),
        courtWoodHex: normalizeHex(gm.design.courtBaseColor || '#D9A76E', '#D9A76E'),
        creaseHex: normalizeHex(gm.resolvedCreaseHex, '#D95D24'),
        clubShortName: shortName,
        primaryHex,
      });
      const floorGeo = new THREE.BoxGeometry(APRON_L, 0.14, APRON_W);
      const sideMat = makeCelMaterial('#C5A47E', gradientMap);
      const topCourtMat = makeCelMaterial('#FFFFFF', gradientMap, { map: courtTex });
      const floor = new THREE.Mesh(floorGeo, [
        sideMat,
        sideMat,
        topCourtMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      floor.position.set(0, 0, 0);
      addInkOutline(floor, inkMat);
      rootGroup.add(floor);

      // 2. Two-Wall Cutaway European Sporthalle (Back Wall -Z & Left Wall -X, ZERO Stands!)
      const wallH = 5.2;

      // Back Wall (-Z)
      const backUpper = createInkBox(APRON_L, wallH, 0.34, gm.hallWallHex, gradientMap, inkMat);
      backUpper.position.set(0, wallH / 2, -APRON_W / 2 + 0.17);
      rootGroup.add(backUpper);

      const backTimber = createInkBox(APRON_L - 0.16, 2.25, 0.38, gm.hallTrimHex, gradientMap, inkMat);
      backTimber.position.set(0, 1.15, -APRON_W / 2 + 0.2);
      rootGroup.add(backTimber);

      const backClubStripe = createInkBox(APRON_L + 0.14, 0.28, 0.42, primaryHex, gradientMap, inkMat);
      backClubStripe.position.set(0, wallH + 0.14, -APRON_W / 2 + 0.17);
      rootGroup.add(backClubStripe);

      // Left Wall (-X)
      const leftUpper = createInkBox(0.34, wallH, APRON_W, gm.hallWallHex, gradientMap, inkMat);
      leftUpper.position.set(-APRON_L / 2 + 0.17, wallH / 2, 0);
      rootGroup.add(leftUpper);

      const leftTimber = createInkBox(0.38, 2.25, APRON_W - 0.16, gm.hallTrimHex, gradientMap, inkMat);
      leftTimber.position.set(-APRON_L / 2 + 0.2, 1.15, 0);
      rootGroup.add(leftTimber);

      const leftClubStripe = createInkBox(0.42, 0.28, APRON_W + 0.14, primaryHex, gradientMap, inkMat);
      leftClubStripe.position.set(-APRON_L / 2 + 0.17, wallH + 0.14, 0);
      rootGroup.add(leftClubStripe);

      // Clerestory Daylight Windows along upper Back Wall
      const winCount = Math.min(7, Math.max(4, gm.clerestoryWindowCount));
      for (let w = 0; w < winCount; w++) {
        const wx = -9.2 + (w * 18.4) / Math.max(1, winCount - 1);
        const winFrame = createInkBox(2.25, 1.32, 0.12, '#222B3D', gradientMap, inkMat);
        winFrame.position.set(wx, 3.85, -APRON_W / 2 + 0.38);
        rootGroup.add(winFrame);

        const pane = createInkBox(2.05, 1.1, 0.08, '#D7EEFF', gradientMap, inkMat, {
          emissive: '#BAE6FD',
          emissiveIntensity: 0.45,
          noOutline: true,
        });
        pane.position.set(wx, 3.85, -APRON_W / 2 + 0.42);
        rootGroup.add(pane);
      }

      // Exposed Steel Gym Roof Truss Ribs (cutaway beams)
      for (let rx = -9.6; rx <= 9.6; rx += 4.8) {
        const stub = createInkBox(0.24, 0.28, 3.2, '#3A455A', gradientMap, inkMat);
        stub.position.set(rx, wallH - 0.12, -APRON_W / 2 + 1.6);
        rootGroup.add(stub);
      }

      // 3. Swedish Wooden Wall-Bars (Sprossenwände) along Back Wall
      const barUnits = Math.min(6, Math.max(4, Math.floor(gm.wallBarCount * 0.75)));
      for (let b = 0; b < barUnits; b++) {
        const bx = -8.6 + b * 3.4;
        const unit = new THREE.Group();
        unit.position.set(bx, 0.08, -APRON_W / 2 + 0.46);
        [-0.48, 0.48].forEach((ux) => {
          const stile = createInkBox(0.09, 2.35, 0.12, '#9E6E42', gradientMap, inkMat);
          stile.position.set(ux, 1.18, 0);
          unit.add(stile);
        });
        for (let r = 0; r < 7; r++) {
          const rung = createInkBox(0.92, 0.06, 0.06, '#B88454', gradientMap, inkMat, { noOutline: true });
          rung.position.set(0, 0.3 + r * 0.3, 0.02);
          unit.add(rung);
        }
        rootGroup.add(unit);
      }

      // Club-Accent Padded Crash Mat & Wheeled Handball Rack on Left Wall
      const matPad = createInkBox(0.45, 1.6, 2.6, gm.matAccentHex, gradientMap, inkMat);
      matPad.position.set(-APRON_L / 2 + 0.65, 0.88, -3.5);
      rootGroup.add(matPad);

      const rack = createInkBox(0.7, 0.82, 1.35, '#253046', gradientMap, inkMat);
      rack.position.set(-APRON_L / 2 + 1.0, 0.48, 3.6);
      rootGroup.add(rack);
      for (let bi = 0; bi < 4; bi++) {
        const rb = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          makeCelMaterial('#F59E0B', gradientMap)
        );
        rb.position.set(-APRON_L / 2 + 1.0, 0.98, 3.15 + bi * 0.3);
        rootGroup.add(rb);
      }

      // Wooden Team Bench along back sideline
      const bench = createInkBox(5.2, 0.38, 0.56, '#A67346', gradientMap, inkMat);
      bench.position.set(0, 0.26, -COURT_W / 2 - 1.15);
      rootGroup.add(bench);

      // 4. Signed Sponsor & Kit Maker Perimeter Boards (Back Sideline + Upper Wall Banners)
      const gymSignagePanels = resolveArenaSponsorSignage({
        sponsors: sponsorList,
        kitMakerLabel: kitMaker,
        hostClubName: shortName,
        accentHex: primaryHex,
        isHomeGame: true,
      });

      const backBoardCount = Math.min(4, Math.max(3, gymSignagePanels.length));
      const backSpacing = 4.35;
      const backStartX = -((backBoardCount - 1) * backSpacing) / 2;
      for (let sIdx = 0; sIdx < backBoardCount; sIdx++) {
        const panel = gymSignagePanels[sIdx % gymSignagePanels.length];
        const spTex = createSponsorBannerTexture(panel);
        const sx = backStartX + sIdx * backSpacing;
        const board = createInkBox(3.9, 0.86, 0.14, '#141B2B', gradientMap, inkMat);
        board.position.set(sx, 0.5, -COURT_W / 2 - 0.54);
        rootGroup.add(board);

        const face = new THREE.Mesh(
          new THREE.PlaneGeometry(3.76, 0.74),
          new THREE.MeshBasicMaterial({ map: spTex })
        );
        face.position.set(sx, 0.5, -COURT_W / 2 - 0.45);
        rootGroup.add(face);
      }

      // Left Hall Wall Sponsor & Kit Maker Hanging Banners (high visibility in Isometric & Endzone cameras!)
      const leftBannerOffsets = [-1.2, 3.6];
      leftBannerOffsets.forEach((bz, bIdx) => {
        const panel = gymSignagePanels[bIdx % gymSignagePanels.length];
        const wallTex = createSponsorBannerTexture(panel);
        const frame = createInkBox(0.14, 1.0, 4.2, '#141B2B', gradientMap, inkMat);
        frame.position.set(-APRON_L / 2 + 0.42, 2.95, bz);
        rootGroup.add(frame);

        const wallFace = new THREE.Mesh(
          new THREE.PlaneGeometry(4.04, 0.86),
          new THREE.MeshBasicMaterial({ map: wallTex })
        );
        wallFace.rotation.y = Math.PI / 2;
        wallFace.position.set(-APRON_L / 2 + 0.51, 2.95, bz);
        rootGroup.add(wallFace);
      });

      // 5. Regulation 3D Striped Handball Goals (Left & Right)
      const leftGoal = buildHandballGoal(gradientMap, inkMat);
      leftGoal.position.set(-COURT_L / 2, 0.08, 0);
      rootGroup.add(leftGoal);

      const rightGoal = buildHandballGoal(gradientMap, inkMat);
      rightGoal.position.set(COURT_L / 2, 0.08, 0);
      rightGoal.rotation.y = Math.PI;
      rootGroup.add(rightGoal);

      // 6. Orange Agility Warmup Cones
      gm.conePositions.forEach(([cu, cv]) => {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.3, 6),
          makeCelMaterial('#F97316', gradientMap)
        );
        cone.position.set(cu * (COURT_L / 2), 0.22, cv * (COURT_W / 2));
        addInkOutline(cone, inkMat, 30);
        rootGroup.add(cone);
      });

      // 7. 3D Articulated Squad Runners & Goalkeepers
      const totalPlayers = gm.runnerCount + 2;
      for (let i = 0; i < totalPlayers; i++) {
        const isGK = i >= gm.runnerCount;
        const rig = buildHandballRunnerRig({
          idx: i,
          isGK,
          jerseyHex: primaryHex,
          shortsHex,
          gradientMap,
          inkMat,
        });
        rootGroup.add(rig.group);
        runnerRigs.push(rig);
      }

      // 8. 3D Handballs arcing between warmup pairs
      for (let b = 0; b < 2; b++) {
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 10),
          makeCelMaterial('#FBBF24', gradientMap, { emissive: '#D97706', emissiveIntensity: 0.25 })
        );
        addInkOutline(ball, inkMat, 36);
        rootGroup.add(ball);
        ballMeshes.push(ball);
      }
    };

    rebuildSceneRef.current = buildTrainingGymDiorama;
    buildTrainingGymDiorama();

    const updateSize = () => {
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 200);
      perfProfile = readBrowserDioramaViewportProfile(isSoftwareGl);
      renderer.setPixelRatio(perfProfile.pixelRatio);
      renderer.setSize(w, h, false);
      const asp = w / Math.max(1, h);
      const responsiveFrustum = computeResponsiveOrthoFrustumHeight(currentFrustum, asp, 1.35);
      orthoCam.left = (-responsiveFrustum * asp) / 2;
      orthoCam.right = (responsiveFrustum * asp) / 2;
      orthoCam.top = responsiveFrustum / 2;
      orthoCam.bottom = -responsiveFrustum / 2;
      orthoCam.updateProjectionMatrix();
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(container);
    window.addEventListener('resize', updateSize);

    const stopLoop = startPacedDioramaLoop(
      renderer,
      isSoftwareGl,
      (dt, elapsed) => {
        if (transitionActiveRef.current) {
          const lerpAlpha = 1 - Math.exp(-6.5 * dt);
          orthoCam.position.lerp(targetPosRef.current, lerpAlpha);
          controls.target.lerp(targetLookRef.current, lerpAlpha);
          currentFrustum += (targetFrustumRef.current - currentFrustum) * lerpAlpha;
          const asp = Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1);
          const responsiveFrustum = computeResponsiveOrthoFrustumHeight(currentFrustum, asp, 1.35);
          orthoCam.left = (-responsiveFrustum * asp) / 2;
          orthoCam.right = (responsiveFrustum * asp) / 2;
          orthoCam.top = responsiveFrustum / 2;
          orthoCam.bottom = -responsiveFrustum / 2;
          orthoCam.zoom += (1 - orthoCam.zoom) * lerpAlpha;
          orthoCam.updateProjectionMatrix();

          if (
            orthoCam.position.distanceTo(targetPosRef.current) < 0.06 &&
            controls.target.distanceTo(targetLookRef.current) < 0.04
          ) {
            transitionActiveRef.current = false;
          }
        }

        // Advance deterministic shuttle warmup drill
        const gm = scenePropsRef.current.gymModel;
        warmupPhase = (warmupPhase + dt * 0.075 * gm.tempoFactor) % 1;
        const frame = computeWarmupFrame(warmupPhase, gm.runnerCount);

        frame.runners.forEach((r, idx) => {
          const rig = runnerRigs[idx];
          if (!rig) return;
          const wx = r.u * (COURT_L / 2);
          const wz = r.v * (COURT_W / 2);
          rig.group.position.set(wx, 0.08 + r.strideZ * 1.9, wz);
          rig.group.rotation.y = r.headingDir > 0 ? 0 : Math.PI;

          const swing = Math.sin(elapsed * 10 * gm.tempoFactor + idx * 0.9) * (r.isGK ? 0.22 : 0.55);
          rig.leftLeg.rotation.z = swing;
          rig.rightLeg.rotation.z = -swing;
          rig.leftArm.rotation.z = -swing * 0.85;
          rig.rightArm.rotation.z = swing * 0.85;
        });

        frame.balls.forEach((b, idx) => {
          const mesh = ballMeshes[idx];
          if (!mesh) return;
          mesh.position.set(b.u * (COURT_L / 2), 0.35 + b.z * 2.1, b.v * (COURT_W / 2));
          mesh.rotation.x += dt * 4.5;
          mesh.rotation.z += dt * 3.2;
        });

        controls.update();
        renderer.render(scene, orthoCam);
      },
      {
        container,
        getTargetFrameIntervalMs: () => perfProfile.targetFrameIntervalMs,
      }
    );

    return () => {
      stopLoop();
      rebuildSceneRef.current = null;
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
      disposeThreeHierarchy(rootGroup, sharedMats);
      gradientMap.dispose();
      inkMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section
      aria-label="3D Handball Training Gym Warmup"
      data-testid="squad-training-gym-stage"
      data-runners={String(gymModel.runnerCount + 2)}
      data-sponsor-count={String(activeSponsors.length)}
      data-sponsors={activeSponsors.map((s) => s.name).join('|')}
      data-kit-maker={kitMakerLabel || ''}
      className="relative w-full rounded-[20px] sm:rounded-[24px] bg-white sm:bg-[#131B2E] border border-black/[0.06] shadow-[0_8px_26px_rgba(15,23,42,0.06)] sm:shadow-[0_12px_32px_rgba(15,23,42,0.08)] overflow-hidden select-none flex flex-col sm:block sm:min-h-[380px] xl:min-h-[410px]"
    >
      {/* MOBILE (< 640px) DOCKED TRAINING HALL HEADER (keeps 3D gym 100% unobstructed) */}
      <div className="sm:hidden bg-white px-3 py-2.5 border-b border-black/[0.06] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenTeamModal?.(club)}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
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
          <div className="min-w-0 leading-tight">
            <h3 className="text-[13px] font-bold text-[#14161D] truncate">
              {analytics.clubShortName} Training Hall
            </h3>
            <p className="text-[10px] text-[#686D7B] truncate">
              {squadSize}/22 Active · {morale}% Morale · {tactic}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenTactics}
          className="px-3 py-1.5 rounded-full bg-[#18191F] text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
        >
          Tactics
        </button>
      </div>

      {/* SINGLE 3D TRAINING GYM VIEWPORT */}
      <div className="relative w-full h-[228px] sm:h-auto sm:min-h-[380px] xl:min-h-[410px] bg-[#131B2E] overflow-hidden">
        <div
          ref={mountRef}
          data-camera={camera}
          className={`absolute inset-0 w-full h-full block ${
            orbitEnabled ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-default touch-pan-y'
          }`}
        />

        <button
          type="button"
          onClick={() => setMobileOrbitUnlocked((prev) => !prev)}
          aria-pressed={mobileOrbitUnlocked}
          aria-label={mobileOrbitUnlocked ? 'Lock 3D orbit to scroll page' : 'Unlock 3D orbit drag'}
          className={`sm:hidden absolute bottom-2.5 right-2.5 z-20 min-h-[34px] px-3 rounded-full text-[11px] font-semibold shadow-[0_6px_18px_rgba(0,0,0,0.28)] border inline-flex items-center gap-1.5 cursor-pointer touch-manipulation transition ${
            mobileOrbitUnlocked
              ? 'bg-[#18191F] text-white border-white/25'
              : 'bg-white text-[#14161D] border-black/10'
          }`}
        >
          <i
            aria-hidden="true"
            className={`fas ${mobileOrbitUnlocked ? 'fa-lock' : 'fa-hand-pointer'} text-[10px]`}
          />
          <span>{mobileOrbitUnlocked ? 'Done' : 'Orbit 3D'}</span>
        </button>

        {/* TABLET & DESKTOP (>= 640px) FLOATING TRAINING HALL HEADER */}
        <div className="relative z-10 p-3.5 hidden sm:flex items-start justify-between gap-2.5 pointer-events-none">
          <div className="pointer-events-auto bg-white/95 rounded-[18px] px-3.5 py-2.5 shadow-[0_10px_24px_rgba(15,23,42,0.14)] border border-black/[0.06] flex items-center gap-2.5 max-w-[340px]">
            <button
              type="button"
              onClick={() => onOpenTeamModal?.(club)}
              className="shrink-0 cursor-pointer hover:opacity-85 transition"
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
                className="w-7 h-7 rounded-md object-contain shrink-0"
              />
            </button>
            <div className="min-w-0">
              <h3 className="text-[14px] font-bold text-[#14161D] leading-tight truncate">
                {analytics.clubShortName} Training Gym
              </h3>
              <p className="text-[11px] text-[#686D7B] truncate">
                Full-court shuttle warmup · {tactic}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTactics}
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-[18px] px-3.5 py-2 shadow-[0_10px_24px_rgba(15,23,42,0.14)] border border-black/[0.06] text-right shrink-0 tabular-nums transition cursor-pointer"
            title="Open Coach & Tactical System"
          >
            <div className="text-[13px] font-extrabold text-[#14161D] leading-tight">
              {squadSize}/22 Active · {morale}% Morale
            </div>
            <div className="text-[10px] font-semibold text-[#686D7B]">
              Change Tactical System →
            </div>
          </button>
        </div>

        {/* TABLET & DESKTOP (>= 640px) BOTTOM FLOATING CAMERA SWITCHER & SQUAD TELEMETRY */}
        <div className="hidden sm:flex absolute inset-x-0 bottom-0 z-30 p-3.5 flex-wrap items-end justify-between gap-2 pointer-events-none">
          <div
            role="group"
            aria-label="Gym Camera Angle"
            className="pointer-events-auto bg-white/95 rounded-full px-2.5 py-1.5 shadow-[0_10px_26px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-1 shrink-0"
          >
            <span className="text-[11px] font-semibold text-[#525866] pl-1.5 pr-1">
              Camera
            </span>
            {(
              [
                { id: 'isometric', label: 'Iso', aria: 'Isometric gym camera' },
                { id: 'endzone', label: 'Endzone', aria: 'Endzone gym camera' },
                { id: 'topdown', label: 'Top', aria: 'Top-down gym camera' },
              ] as const
            ).map((cam) => {
              const isActive = camera === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCamera(cam.id)}
                  aria-label={cam.aria}
                  aria-pressed={isActive}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation ${
                    isActive
                      ? 'bg-[#18191F] text-white shadow-xs'
                      : 'text-[#374151] hover:bg-[#F3F1EC] hover:text-[#14161D]'
                  }`}
                >
                  {cam.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenOvr}
            aria-label={`Inspect Squad OVR (${baseOvr} OVR, ${activeYouthCount}/${youthSlotLimit} Youth Slots)`}
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-full px-4 py-1.5 shadow-[0_10px_26px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-3 min-w-0 text-left transition cursor-pointer touch-manipulation"
          >
            <div className="flex flex-col min-w-0">
              <span className="text-[9px] font-medium text-[#525866] whitespace-nowrap leading-none">
                Squad Rating
              </span>
              <span className="text-[12px] font-bold text-[#14161D] tabular-nums leading-tight whitespace-nowrap mt-0.5">
                {baseOvr} OVR
              </span>
            </div>

            <div className="h-5 w-px bg-black/[0.08] shrink-0" aria-hidden="true" />

            <div className="flex flex-col shrink-0">
              <span className="text-[9px] font-medium text-[#525866] whitespace-nowrap leading-none">
                U19 Pipeline
              </span>
              <span className="text-[12px] font-bold text-[#14161D] tabular-nums leading-tight whitespace-nowrap mt-0.5">
                {activeYouthCount}/{youthSlotLimit}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* MOBILE (< 640px) DOCKED CAMERA BAR & SQUAD RATING */}
      <div className="sm:hidden bg-white px-2.5 py-2 border-t border-black/[0.06] flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Gym Camera Angle"
          className="bg-[#F3F1EC] rounded-full p-0.5 flex items-center gap-0.5 shrink-0"
        >
          {(
            [
              { id: 'isometric', label: 'Iso', aria: 'Isometric gym camera' },
              { id: 'endzone', label: 'Endzone', aria: 'Endzone gym camera' },
              { id: 'topdown', label: 'Top', aria: 'Top-down gym camera' },
            ] as const
          ).map((cam) => {
            const isActive = camera === cam.id;
            return (
              <button
                key={`mob-${cam.id}`}
                type="button"
                onClick={() => setCamera(cam.id)}
                aria-label={cam.aria}
                aria-pressed={isActive}
                className={`px-3 py-1.5 min-h-[38px] rounded-full text-[11.5px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation ${
                  isActive ? 'bg-[#18191F] text-white' : 'text-[#374151]'
                }`}
              >
                {cam.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenOvr}
          aria-label={`Inspect Squad OVR (${baseOvr} OVR, ${activeYouthCount}/${youthSlotLimit} Youth Slots)`}
          className="flex items-center gap-2.5 text-right shrink-0 cursor-pointer touch-manipulation min-h-[38px]"
        >
          <div className="flex flex-col leading-tight">
            <span className="text-[10.5px] font-medium text-[#525866]">OVR</span>
            <span className="text-[12.5px] font-bold text-[#14161D] tabular-nums">{baseOvr}</span>
          </div>
          <div className="h-5 w-px bg-black/[0.08]" aria-hidden="true" />
          <div className="flex flex-col leading-tight">
            <span className="text-[10.5px] font-medium text-[#525866]">U19</span>
            <span className="text-[12.5px] font-bold text-[#14161D] tabular-nums">
              {activeYouthCount}/{youthSlotLimit}
            </span>
          </div>
        </button>
      </div>
    </section>
  );
};
