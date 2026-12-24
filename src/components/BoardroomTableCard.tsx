import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BoardroomArchitectureModel,
  BoardroomCameraMode,
  buildBoardroomArchitectureModel,
} from '../utils/boardroomArchitecture';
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
  computeResponsiveOrthoFrustumHeight,
  readBrowserDioramaViewportProfile,
  readTouchOrbitLockedDefault,
} from '../utils/mobilePerfProfile';

interface BoardroomTableCardProps {
  club: any;
  clubFullName: string;
  clubShortName: string;
  clubId?: string | number;
  clubColor?: string;
  clubColor2?: string;
  clubLogo?: string;
  clubFallbackLogo?: string;
  managerName: string;
  archetype: string;
  skillPoints: number;
  impactScore: number;
  boardConfidence?: number;
  immunityShields: number;
  reputation: number;
  mediaScore: number;
  trophyTotal: number;
  signedSponsorCount: number;
  completedGoals: number;
  totalGoals: number;
  onOpenBoardExpectations: () => void;
  onOpenImpact: () => void;
  onOpenRoadmap: () => void;
  onOpenProfile: () => void;
}

const SKIN_TONES = ['#F2C9A8', '#E2AE84', '#C68C5A', '#9A633C', '#E8BA96', '#D59C71'];
const SUIT_TONES = ['#222938', '#293347', '#1E2533', '#2E374B', '#252D3F', '#323C52'];
const HAIR_TONES = ['#1E1E24', '#4A3423', '#6E5238', '#8C8E96', '#2B231E', '#3A2B20'];

function createOakFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#C9955A';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 32;
  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    const toneShift = ((row * 37) % 18) - 9;
    ctx.fillStyle = `rgb(${201 + toneShift}, ${149 + Math.round(toneShift * 0.7)}, ${90 + Math.round(toneShift * 0.45)})`;
    ctx.fillRect(0, y, 512, plankH);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(92, 56, 26, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + plankH * 0.35);
    ctx.lineTo(512, y + plankH * 0.35);
    ctx.stroke();

    // Crisp plank horizontal seam
    ctx.strokeStyle = '#6D4524';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    // Vertical end-butt joints
    const offset = (row % 3) * 140 + 64;
    for (let x = offset; x < 512; x += 220) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + plankH);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.needsUpdate = true;
  return tex;
}

function createStrategyScreenTexture(params: {
  clubShortName: string;
  primaryHex: string;
  impactScore: number;
  reputation: number;
  mediaScore: number;
  completedGoals: number;
  totalGoals: number;
  moodLabel: string;
  moodAccentHex: string;
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0D1526';
  ctx.fillRect(0, 0, 512, 256);

  // Header accent strip
  ctx.fillStyle = params.primaryHex;
  ctx.fillRect(0, 0, 512, 16);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.fillText(`${params.clubShortName.toUpperCase()} · BOARD STRATEGY`, 20, 48);

  // Status badge
  ctx.fillStyle = params.moodAccentHex;
  ctx.beginPath();
  ctx.arc(464, 42, 8, 0, Math.PI * 2);
  ctx.fill();

  // KPI Cards
  const kpis = [
    { label: 'TRUST', val: `${params.impactScore}%`, pct: params.impactScore / 100, col: params.moodAccentHex },
    { label: 'REPUTATION', val: `${Math.min(100, params.reputation)}`, pct: Math.min(1, params.reputation / 100), col: '#38BDF8' },
    { label: 'MANDATES', val: `${params.completedGoals}/${Math.max(1, params.totalGoals)}`, pct: params.completedGoals / Math.max(1, params.totalGoals), col: '#F59E0B' },
  ];

  kpis.forEach((k, idx) => {
    const x = 20 + idx * 158;
    ctx.fillStyle = '#18243E';
    ctx.fillRect(x, 70, 146, 82);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, 70, 146, 82);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(k.label, x + 12, 92);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px Inter, system-ui, sans-serif';
    ctx.fillText(k.val, x + 12, 126);

    ctx.fillStyle = '#0B1220';
    ctx.fillRect(x + 12, 136, 122, 8);
    ctx.fillStyle = k.col;
    ctx.fillRect(x + 12, 136, Math.max(8, Math.round(122 * Math.max(0, Math.min(1, k.pct)))), 8);
  });

  // Lower sparkline bars
  ctx.fillStyle = '#131D33';
  ctx.fillRect(20, 168, 472, 68);
  const bars = [0.42, 0.56, 0.52, 0.68, 0.74, 0.69, 0.82, Math.max(0.25, params.impactScore / 100)];
  bars.forEach((b, i) => {
    const bx = 36 + i * 56;
    const bh = Math.round(44 * b);
    ctx.fillStyle = i === bars.length - 1 ? params.primaryHex : '#3B82F6';
    ctx.fillRect(bx, 224 - bh, 34, bh);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCrestMedallionTexture(clubShortName: string, primaryHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#7A4826';
  ctx.fillRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fillStyle = primaryHex;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#151A26';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  const initials = (clubShortName || 'HB')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 72px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCabinetPlaqueTexture(trophyTotal: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3B2312';
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#F5C451';
  ctx.font = 'bold 17px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`TROPHY CABINET · ${trophyTotal} ${trophyTotal === 1 ? 'TITLE' : 'TITLES'}`, 128, 25);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildChairAndDirector(params: {
  x: number;
  z: number;
  yaw: number;
  idx: number;
  isHeadGM: boolean;
  primaryHex: string;
  gradientMap: THREE.DataTexture;
  inkMat: THREE.LineBasicMaterial;
}): { group: THREE.Group; headPivot: THREE.Group } {
  const { x, z, yaw, idx, isHeadGM, primaryHex, gradientMap, inkMat } = params;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const chairSeatColor = isHeadGM ? primaryHex : '#2D3548';
  const chairBackColor = isHeadGM ? primaryHex : '#232A3A';

  // Pedestal base + stem
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.48, 0.1, 8),
    makeCelMaterial('#191E2A', gradientMap)
  );
  base.position.y = 0.08;
  addInkOutline(base, inkMat);
  group.add(base);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.09, 0.42, 8),
    makeCelMaterial('#333B4D', gradientMap)
  );
  stem.position.y = 0.34;
  group.add(stem);

  // Seat cushion
  const seat = createInkBox(0.84, 0.16, 0.8, chairSeatColor, gradientMap, inkMat);
  seat.position.set(0, 0.6, 0);
  group.add(seat);

  // Backrest
  const back = createInkBox(0.84, isHeadGM ? 1.06 : 0.9, 0.16, chairBackColor, gradientMap, inkMat);
  back.position.set(0, isHeadGM ? 1.15 : 1.06, -0.34);
  group.add(back);

  // Armrests
  [-0.44, 0.44].forEach((ax) => {
    const arm = createInkBox(0.1, 0.3, 0.68, '#1C2230', gradientMap, inkMat);
    arm.position.set(ax, 0.82, -0.02);
    group.add(arm);
  });

  // Seated Director / GM figure
  const suitHex = isHeadGM ? '#161D2C' : SUIT_TONES[idx % SUIT_TONES.length];
  const skinHex = SKIN_TONES[idx % SKIN_TONES.length];
  const hairHex = HAIR_TONES[idx % HAIR_TONES.length];

  // Torso
  const torso = createInkBox(0.58, 0.68, 0.36, suitHex, gradientMap, inkMat);
  torso.position.set(0, 1.02, -0.04);
  group.add(torso);

  // White shirt V + club-color tie
  const shirt = createInkBox(0.18, 0.32, 0.05, '#F8FAFC', gradientMap, inkMat, { noOutline: true });
  shirt.position.set(0, 1.14, 0.15);
  group.add(shirt);

  const tie = createInkBox(0.07, 0.28, 0.04, isHeadGM ? primaryHex : '#3B82F6', gradientMap, inkMat, {
    noOutline: true,
  });
  tie.position.set(0, 1.11, 0.175);
  group.add(tie);

  // Arms resting toward table
  [-0.35, 0.35].forEach((ax) => {
    const sleeve = createInkBox(0.16, 0.2, 0.46, suitHex, gradientMap, inkMat);
    sleeve.position.set(ax, 0.94, 0.14);
    group.add(sleeve);

    const hand = createInkBox(0.12, 0.1, 0.14, skinHex, gradientMap, inkMat, { noOutline: true });
    hand.position.set(ax * 0.92, 0.93, 0.4);
    group.add(hand);
  });

  // Head pivot for subtle executive nodding/listening motion
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.42, -0.02);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    makeCelMaterial(skinHex, gradientMap)
  );
  head.position.y = 0.22;
  addInkOutline(head, inkMat, 36);
  headPivot.add(head);

  // Stylized hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.252, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    makeCelMaterial(hairHex, gradientMap)
  );
  hair.position.y = 0.24;
  headPivot.add(hair);

  group.add(headPivot);

  return { group, headPivot };
}

function buildGoldenTrophy(
  scale: number,
  gradientMap: THREE.DataTexture,
  inkMat: THREE.LineBasicMaterial
): THREE.Group {
  const g = new THREE.Group();
  const base = createInkBox(0.28 * scale, 0.14 * scale, 0.28 * scale, '#2C2119', gradientMap, inkMat);
  base.position.y = 0.07 * scale;
  g.add(base);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05 * scale, 0.09 * scale, 0.22 * scale, 8),
    makeCelMaterial('#F5BE3F', gradientMap, { emissive: '#B45309', emissiveIntensity: 0.22 })
  );
  stem.position.y = 0.25 * scale;
  g.add(stem);

  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.09 * scale, 0.34 * scale, 10),
    makeCelMaterial('#FCD34D', gradientMap, { emissive: '#D97706', emissiveIntensity: 0.28 })
  );
  cup.position.y = 0.52 * scale;
  addInkOutline(cup, inkMat, 28);
  g.add(cup);

  return g;
}

function getCameraPreset(mode: BoardroomCameraMode): {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  frustum: number;
} {
  switch (mode) {
    case 'headtable':
      return {
        pos: new THREE.Vector3(16, 10.5, 11.5),
        target: new THREE.Vector3(-0.6, 1.4, -0.4),
        frustum: 14.5,
      };
    case 'trophies':
      return {
        pos: new THREE.Vector3(6.8, 7.6, 13.5),
        target: new THREE.Vector3(3.1, 2.2, -4.4),
        frustum: 9.8,
      };
    case 'topdown':
      return {
        pos: new THREE.Vector3(0.4, 24, 2.2),
        target: new THREE.Vector3(0, 0.6, -0.4),
        frustum: 17.5,
      };
    case 'isometric':
    default:
      return {
        pos: new THREE.Vector3(16.5, 14.2, 16.5),
        target: new THREE.Vector3(-0.3, 1.4, -0.4),
        frustum: 16.8,
      };
  }
}

export const BoardroomTableCard: React.FC<BoardroomTableCardProps> = ({
  club,
  clubFullName,
  clubShortName,
  clubId,
  clubColor,
  clubColor2,
  clubLogo,
  clubFallbackLogo,
  managerName,
  impactScore,
  boardConfidence,
  reputation,
  mediaScore,
  trophyTotal,
  signedSponsorCount,
  completedGoals,
  totalGoals,
  onOpenBoardExpectations,
  onOpenImpact,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState<BoardroomCameraMode>('isometric');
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
  const effectiveTrust = Math.max(0, Math.min(100, Math.round(boardConfidence ?? impactScore)));

  const boardModel: BoardroomArchitectureModel = useMemo(
    () =>
      buildBoardroomArchitectureModel({
        tier: club?.tier ?? 1,
        isPublic: Boolean(club?.isPublic),
        impactScore: effectiveTrust,
        reputation,
        mediaPressure: mediaScore,
        signedSponsorCount,
        trophyTotal,
        completedGoals,
        totalGoals,
        clubColor,
        clubColor2,
      }),
    [
      club?.tier,
      club?.isPublic,
      effectiveTrust,
      reputation,
      mediaScore,
      signedSponsorCount,
      trophyTotal,
      completedGoals,
      totalGoals,
      clubColor,
      clubColor2,
    ]
  );

  const cameraModeRef = useRef<BoardroomCameraMode>(camera);
  const transitionActiveRef = useRef<boolean>(false);
  const targetFrustumRef = useRef<number>(getCameraPreset(camera).frustum);
  const targetPosRef = useRef<THREE.Vector3>(getCameraPreset(camera).pos.clone());
  const targetLookRef = useRef<THREE.Vector3>(getCameraPreset(camera).target.clone());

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
    boardModel,
    clubShortName,
    impactScore: effectiveTrust,
    reputation,
    mediaScore,
    trophyTotal,
    completedGoals,
    totalGoals,
  });

  useEffect(() => {
    scenePropsRef.current = {
      boardModel,
      clubShortName,
      impactScore: effectiveTrust,
      reputation,
      mediaScore,
      trophyTotal,
      completedGoals,
      totalGoals,
    };
    rebuildSceneRef.current?.();
  }, [
    boardModel,
    clubShortName,
    effectiveTrust,
    reputation,
    mediaScore,
    trophyTotal,
    completedGoals,
    totalGoals,
  ]);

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
      warmKey: 0xfff3de,
      skyColor: 0xf4f8ff,
      groundColor: 0x263147,
      keyIntensity: 1.38,
      hemiIntensity: 1.15,
      rimIntensity: 0.55,
    });

    const gradientMap = createCelToonGradient();
    const inkMat = new THREE.LineBasicMaterial({ color: 0x111722 });

    const initialPreset = getCameraPreset(cameraModeRef.current);
    let currentFrustum = initialPreset.frustum;
    const aspect = initW / Math.max(1, initH);
    const initResponsiveFrustum = computeResponsiveOrthoFrustumHeight(currentFrustum, aspect, 1.35);
    const orthoCam = new THREE.OrthographicCamera(
      (-initResponsiveFrustum * aspect) / 2,
      (initResponsiveFrustum * aspect) / 2,
      initResponsiveFrustum / 2,
      -initResponsiveFrustum / 2,
      -40,
      120
    );
    orthoCam.position.copy(initialPreset.pos);
    orthoCam.lookAt(initialPreset.target);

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
    controls.target.copy(initialPreset.target);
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

    let headPivots: THREE.Group[] = [];
    let lampGlowMeshes: THREE.Mesh[] = [];

    const sharedMats = new Set<THREE.Material>([inkMat]);

    const buildBoardroomDiorama = () => {
      disposeThreeHierarchy(rootGroup, sharedMats);
      rootGroup.clear();
      headPivots = [];
      lampGlowMeshes = [];

      const {
        boardModel: m,
        clubShortName: shortName,
        impactScore: trust,
        reputation: rep,
        mediaScore: media,
        trophyTotal: trophies,
        completedGoals: doneGoals,
        totalGoals: allGoals,
      } = scenePropsRef.current;

      const primaryHex = normalizeHex(m.primaryHex, '#DC2626');
      const roomW = 13.4;
      const roomD = 11.4;

      // 1. Cutaway Architectural Plinth & Oak Hardwood Floor
      const plinth = createInkBox(roomW + 0.5, 0.56, roomD + 0.5, '#1D2537', gradientMap, inkMat);
      plinth.position.set(0, -0.34, 0);
      rootGroup.add(plinth);

      const oakTex = createOakFloorTexture();
      const floorGeo = new THREE.BoxGeometry(roomW, 0.14, roomD);
      const floorMat = makeCelMaterial('#D9A66C', gradientMap, { map: oakTex });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.set(0, -0.02, 0);
      addInkOutline(floor, inkMat);
      rootGroup.add(floor);

      // 2. Club-Primary Bordered Charcoal Executive Rug
      const rugBorder = createInkBox(9.1, 0.05, 6.7, primaryHex, gradientMap, inkMat);
      rugBorder.position.set(0.15, 0.075, 0.45);
      rootGroup.add(rugBorder);

      const rugInner = createInkBox(8.45, 0.06, 6.05, '#2A3346', gradientMap, inkMat);
      rugInner.position.set(0.15, 0.085, 0.45);
      rootGroup.add(rugInner);

      // 3. Left Back Wall (-X): Panoramic Arena Vista Window + Miniature Stadium Outside
      const wallH = 5.4;
      const leftWallLower = createInkBox(0.32, 1.35, roomD, '#8A5B36', gradientMap, inkMat);
      leftWallLower.position.set(-roomW / 2 + 0.16, 0.72, 0);
      rootGroup.add(leftWallLower);

      const leftWallHeader = createInkBox(0.36, 0.58, roomD + 0.16, '#E8E3D9', gradientMap, inkMat);
      leftWallHeader.position.set(-roomW / 2 + 0.16, wallH - 0.1, 0);
      rootGroup.add(leftWallHeader);

      const leftClubStripe = createInkBox(0.38, 0.24, roomD + 0.18, primaryHex, gradientMap, inkMat);
      leftClubStripe.position.set(-roomW / 2 + 0.16, wallH + 0.3, 0);
      rootGroup.add(leftClubStripe);

      // Panoramic window mullions
      for (let i = 0; i <= 4; i++) {
        const z = -roomD / 2 + 0.2 + (i * (roomD - 0.4)) / 4;
        const mullion = createInkBox(0.24, wallH - 1.5, 0.18, '#1B2231', gradientMap, inkMat);
        mullion.position.set(-roomW / 2 + 0.18, 1.35 + (wallH - 1.5) / 2, z);
        rootGroup.add(mullion);
      }

      // Sky-tinted vista glass pane
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, wallH - 1.7, roomD - 0.45),
        makeCelMaterial('#8CBBE8', gradientMap, { transparent: true, opacity: 0.26, depthWrite: false })
      );
      glassPane.position.set(-roomW / 2 + 0.2, 1.35 + (wallH - 1.7) / 2, 0);
      rootGroup.add(glassPane);

      // Miniature Arena Bowl Vista Backdrop just outside the panoramic window!
      const vistaGroup = new THREE.Group();
      vistaGroup.position.set(-roomW / 2 - 0.95, 1.4, 0);
      const vistaBack = createInkBox(0.14, 3.6, roomD - 0.8, '#1B263B', gradientMap, inkMat);
      vistaBack.position.set(-0.9, 1.85, 0);
      vistaGroup.add(vistaBack);

      for (let tier = 0; tier < 3; tier++) {
        const stand = createInkBox(
          0.42,
          0.55,
          roomD - 1.4 - tier * 0.4,
          tier === 1 ? primaryHex : '#3B4861',
          gradientMap,
          inkMat
        );
        stand.position.set(-0.55 + tier * 0.34, 0.65 + tier * 0.62, 0);
        vistaGroup.add(stand);
      }
      // Mini arena court floor glimpse
      const miniCourt = createInkBox(0.95, 0.12, roomD - 2.4, '#C9955A', gradientMap, inkMat);
      miniCourt.position.set(0.15, 0.18, 0);
      vistaGroup.add(miniCourt);
      rootGroup.add(vistaGroup);

      // 4. Right Back Wall (-Z): Warm Oak Paneling + Strategy Display + Trophy Cabinet
      const backWall = createInkBox(roomW, wallH, 0.34, '#D9A76E', gradientMap, inkMat);
      backWall.position.set(0, wallH / 2, -roomD / 2 + 0.17);
      rootGroup.add(backWall);

      const backWallWainscot = createInkBox(roomW - 0.2, 1.3, 0.38, '#8C5C36', gradientMap, inkMat);
      backWallWainscot.position.set(0, 0.68, -roomD / 2 + 0.19);
      rootGroup.add(backWallWainscot);

      const backWallCrown = createInkBox(roomW + 0.16, 0.42, 0.42, '#EAE5DB', gradientMap, inkMat);
      backWallCrown.position.set(0, wallH - 0.05, -roomD / 2 + 0.17);
      rootGroup.add(backWallCrown);

      const backClubStripe = createInkBox(roomW + 0.18, 0.26, 0.44, primaryHex, gradientMap, inkMat);
      backClubStripe.position.set(0, wallH + 0.29, -roomD / 2 + 0.17);
      rootGroup.add(backClubStripe);

      // Strategy KPI Wall Screen (left-center of back wall)
      const screenFrame = createInkBox(4.8, 2.55, 0.18, '#141B29', gradientMap, inkMat);
      screenFrame.position.set(-2.3, 3.05, -roomD / 2 + 0.42);
      rootGroup.add(screenFrame);

      const screenTex = createStrategyScreenTexture({
        clubShortName: shortName,
        primaryHex,
        impactScore: trust,
        reputation: rep,
        mediaScore: media,
        completedGoals: doneGoals,
        totalGoals: allGoals,
        moodLabel: m.moodLabel,
        moodAccentHex: m.moodAccentHex,
      });
      const screenFace = new THREE.Mesh(
        new THREE.PlaneGeometry(4.48, 2.24),
        new THREE.MeshBasicMaterial({ map: screenTex })
      );
      screenFace.position.set(-2.3, 3.05, -roomD / 2 + 0.52);
      rootGroup.add(screenFace);

      // Illuminated Oak-and-Glass Trophy Cabinet (right half of back wall — matches reference!)
      const cabGroup = new THREE.Group();
      cabGroup.position.set(3.55, 0.05, -roomD / 2 + 0.85);

      const cabBody = createInkBox(4.1, 4.35, 1.05, '#734523', gradientMap, inkMat);
      cabBody.position.set(0, 2.175, 0);
      cabGroup.add(cabBody);

      // Warm backlit cabinet interior recess
      const cabInterior = createInkBox(3.7, 3.45, 0.85, '#3E2514', gradientMap, inkMat, {
        emissive: '#92400E',
        emissiveIntensity: 0.28,
      });
      cabInterior.position.set(0, 2.02, 0.12);
      cabGroup.add(cabInterior);

      // Cabinet header plaque
      const plaqueTex = createCabinetPlaqueTexture(trophies);
      const plaqueMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 0.48),
        new THREE.MeshBasicMaterial({ map: plaqueTex })
      );
      plaqueMesh.position.set(0, 4.02, 0.535);
      cabGroup.add(plaqueMesh);

      // 3 wooden display shelves + golden 3D trophies
      const shelfYs = [0.78, 1.86, 2.94];
      shelfYs.forEach((sy) => {
        const shelf = createInkBox(3.64, 0.1, 0.86, '#9B653B', gradientMap, inkMat);
        shelf.position.set(0, sy, 0.14);
        cabGroup.add(shelf);
      });

      const visibleCups = Math.max(2, Math.min(9, trophies > 0 ? trophies : 3));
      for (let t = 0; t < visibleCups; t++) {
        const shelfIdx = Math.floor(t / 3);
        const colIdx = t % 3;
        const cup = buildGoldenTrophy(
          t === 0 ? 1.15 : 0.92,
          gradientMap,
          inkMat
        );
        cup.position.set(-1.1 + colIdx * 1.1, shelfYs[2 - shelfIdx] + 0.06, 0.2);
        cabGroup.add(cup);
      }

      // Vertical glass divider + subtle glass sheen doors
      const glassCab = new THREE.Mesh(
        new THREE.BoxGeometry(3.68, 3.45, 0.04),
        makeCelMaterial('#DFF0FF', gradientMap, { transparent: true, opacity: 0.14, depthWrite: false })
      );
      glassCab.position.set(0, 2.02, 0.56);
      cabGroup.add(glassCab);

      rootGroup.add(cabGroup);

      // 5. Centerpiece Beveled Walnut Conference Table
      const tableW = 6.8;
      const tableD = 3.5;
      const tableY = 1.18;

      const tableTop = createInkBox(tableW, 0.22, tableD, m.tableTopHex, gradientMap, inkMat);
      tableTop.position.set(0.1, tableY, 0.45);
      rootGroup.add(tableTop);

      const tableApron = createInkBox(tableW - 0.5, 0.24, tableD - 0.5, m.tableTrimHex, gradientMap, inkMat);
      tableApron.position.set(0.1, tableY - 0.2, 0.45);
      rootGroup.add(tableApron);

      // Twin architectural pedestal legs
      [-2.1, 2.3].forEach((px) => {
        const ped = createInkBox(0.75, 0.92, 1.7, '#4B2B17', gradientMap, inkMat);
        ped.position.set(px, 0.55, 0.45);
        rootGroup.add(ped);
      });

      // Inlaid Club Crest Medallion at center of conference table (signature visual from reference!)
      const crestTex = createCrestMedallionTexture(shortName, primaryHex);
      const crestMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.78, 0.04, 24),
        makeCelMaterial('#FFFFFF', gradientMap, { map: crestTex })
      );
      crestMesh.position.set(0.1, tableY + 0.115, 0.45);
      rootGroup.add(crestMesh);

      // Brass Executive Table Lamps + White Agenda Dossiers
      [-2.35, 2.55].forEach((lx) => {
        const lampBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.2, 0.12, 10),
          makeCelMaterial('#D99B29', gradientMap)
        );
        lampBase.position.set(lx, tableY + 0.17, 0.45);
        addInkOutline(lampBase, inkMat);
        rootGroup.add(lampBase);

        const lampShade = new THREE.Mesh(
          new THREE.SphereGeometry(0.19, 10, 8),
          makeCelMaterial('#FEF08A', gradientMap, { emissive: '#F59E0B', emissiveIntensity: 0.65 })
        );
        lampShade.position.set(lx, tableY + 0.36, 0.45);
        rootGroup.add(lampShade);
        lampGlowMeshes.push(lampShade);
      });

      // 6. Seated Board of Governors & General Manager
      const sideDirectors = Math.max(2, Math.min(3, Math.ceil((m.directorCount - 2) / 2)));

      // Far side of table (-Z side, facing +Z)
      for (let i = 0; i < sideDirectors; i++) {
        const x =
          sideDirectors === 1
            ? 0.1
            : -2.0 + (i * 4.2) / Math.max(1, sideDirectors - 1);
        const { group, headPivot } = buildChairAndDirector({
          x,
          z: 0.45 - tableD / 2 - 0.52,
          yaw: 0,
          idx: i,
          isHeadGM: false,
          primaryHex,
          gradientMap,
          inkMat,
        });
        rootGroup.add(group);
        headPivots.push(headPivot);

        // White dossier folder in front of director
        const dossier = createInkBox(0.68, 0.03, 0.48, '#F8FAFC', gradientMap, inkMat);
        dossier.position.set(x, tableY + 0.13, 0.45 - tableD / 2 + 0.52);
        dossier.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.08;
        rootGroup.add(dossier);
      }

      // Near side of table (+Z side, facing -Z)
      for (let i = 0; i < sideDirectors; i++) {
        const x =
          sideDirectors === 1
            ? 0.1
            : -2.0 + (i * 4.2) / Math.max(1, sideDirectors - 1);
        const { group, headPivot } = buildChairAndDirector({
          x,
          z: 0.45 + tableD / 2 + 0.52,
          yaw: Math.PI,
          idx: i + 3,
          isHeadGM: false,
          primaryHex,
          gradientMap,
          inkMat,
        });
        rootGroup.add(group);
        headPivots.push(headPivot);

        const dossier = createInkBox(0.68, 0.03, 0.48, '#F8FAFC', gradientMap, inkMat);
        dossier.position.set(x, tableY + 0.13, 0.45 + tableD / 2 - 0.52);
        dossier.rotation.y = (i % 2 === 0 ? -1 : 1) * 0.07;
        rootGroup.add(dossier);
      }

      // Club President at West Head (-X)
      const pres = buildChairAndDirector({
        x: 0.1 - tableW / 2 - 0.56,
        z: 0.45,
        yaw: Math.PI / 2,
        idx: 6,
        isHeadGM: false,
        primaryHex,
        gradientMap,
        inkMat,
      });
      rootGroup.add(pres.group);
      headPivots.push(pres.headPivot);

      // General Manager at East Foot (+X) in signature Club-Primary Executive Chair
      const gm = buildChairAndDirector({
        x: 0.1 + tableW / 2 + 0.56,
        z: 0.45,
        yaw: -Math.PI / 2,
        idx: 7,
        isHeadGM: true,
        primaryHex,
        gradientMap,
        inkMat,
      });
      rootGroup.add(gm.group);
      headPivots.push(gm.headPivot);

      // Corner Potted Executive Plant near front-left
      const pot = createInkBox(0.68, 0.72, 0.68, '#3B4254', gradientMap, inkMat);
      pot.position.set(-roomW / 2 + 1.05, 0.42, roomD / 2 - 1.05);
      rootGroup.add(pot);

      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.62, 0),
        makeCelMaterial('#2E8B57', gradientMap)
      );
      foliage.position.set(-roomW / 2 + 1.05, 1.32, roomD / 2 - 1.05);
      addInkOutline(foliage, inkMat, 25);
      rootGroup.add(foliage);
    };

    rebuildSceneRef.current = buildBoardroomDiorama;
    buildBoardroomDiorama();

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

        // Subtle living boardroom gestures (nodding & turning toward speaker)
        headPivots.forEach((hp, idx) => {
          hp.rotation.y = Math.sin(elapsed * 0.9 + idx * 1.4) * 0.14;
          hp.rotation.x = Math.sin(elapsed * 1.7 + idx * 0.9) * 0.06;
        });

        lampGlowMeshes.forEach((lm, idx) => {
          const mat = lm.material as THREE.MeshToonMaterial;
          mat.emissiveIntensity = 0.58 + Math.sin(elapsed * 2.2 + idx) * 0.08;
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
      aria-label="3D Boardroom Table"
      data-testid="board-table-stage"
      data-board-directors={String(boardModel.directorCount)}
      data-board-mood={boardModel.boardMood}
      className="relative w-full rounded-[20px] sm:rounded-[24px] overflow-hidden bg-white sm:bg-[#131B2E] shadow-[0_8px_26px_rgba(15,23,42,0.06)] sm:shadow-[0_14px_36px_rgba(15,23,42,0.12)] border border-black/[0.06] select-none flex flex-col sm:block"
    >
      {/* MOBILE (< 640px) DOCKED EXECUTIVE SUITE HEADER (keeps 3D boardroom 100% unobstructed) */}
      <div className="sm:hidden bg-white px-3 py-2.5 border-b border-black/[0.06] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenBoardExpectations}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer touch-manipulation"
          title="Review Board Mandate & Expectations"
        >
          <ClubLogo
            club={club}
            name={clubFullName}
            clubId={clubId}
            color={clubColor}
            color2={clubColor2}
            logo={clubLogo}
            fallbackLogo={clubFallbackLogo}
            className="w-7 h-7 rounded-lg object-contain shrink-0"
          />
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#525866] block truncate">
              Executive Suite · {managerName}
            </span>
            <h2 className="text-[13px] font-bold text-[#14161D] leading-tight truncate">
              {clubShortName} Board of Governors
            </h2>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenImpact}
          aria-label={`Board mood ${boardModel.moodLabel}, Trust ${effectiveTrust}%`}
          className="px-2.5 py-1 rounded-full bg-[#F3F1EC] flex items-center gap-1.5 text-[11px] font-semibold text-[#14161D] shrink-0 cursor-pointer touch-manipulation tabular-nums"
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              effectiveTrust >= 65
                ? 'bg-emerald-500'
                : effectiveTrust >= 40
                ? 'bg-amber-500'
                : 'bg-rose-500'
            }`}
          />
          <span>{effectiveTrust}%</span>
        </button>
      </div>

      {/* SINGLE 3D BOARDROOM VIEWPORT */}
      <div className="relative w-full h-[228px] sm:h-[365px] lg:h-[348px] xl:h-[364px] bg-[#131B2E] overflow-hidden">
        <div
          ref={mountRef}
          data-camera={camera}
          className={`absolute inset-0 w-full h-full ${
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

        {/* TABLET & DESKTOP (>= 640px) Top-Left Executive Suite Badge */}
        <div className="hidden sm:flex absolute inset-x-0 top-0 z-20 p-3.5 items-start justify-between gap-2.5 pointer-events-none">
          <button
            type="button"
            onClick={onOpenBoardExpectations}
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-[20px] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-2.5 min-w-0 max-w-[360px] text-left transition cursor-pointer touch-manipulation"
            title="Review Board Mandate & Expectations"
          >
            <ClubLogo
              club={club}
              name={clubFullName}
              clubId={clubId}
              color={clubColor}
              color2={clubColor2}
              logo={clubLogo}
              fallbackLogo={clubFallbackLogo}
              className="w-8 h-8 rounded-lg object-contain shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#525866] block truncate">
                Executive Suite · {managerName}
              </span>
              <h2 className="text-[14px] font-bold text-[#14161D] leading-tight truncate">
                {clubShortName} Board of Governors
              </h2>
            </div>
          </button>
        </div>

        {/* TABLET & DESKTOP (>= 640px) Bottom Floating Camera Pill & Mood/Trust Status Pill */}
        <div className="hidden sm:flex absolute inset-x-0 bottom-0 z-20 p-3.5 flex-wrap items-end justify-between gap-2 pointer-events-none">
          <div
            role="group"
            aria-label="Boardroom Camera Angle"
            className="pointer-events-auto bg-white/95 rounded-full px-2.5 py-1.5 shadow-[0_10px_26px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-1 shrink-0"
          >
            <span className="text-[11px] font-semibold text-[#525866] pl-1.5 pr-1">
              Camera
            </span>
            {(
              [
                { id: 'isometric', label: 'Iso', aria: 'Isometric boardroom camera' },
                { id: 'headtable', label: 'Front', aria: 'Head of table camera' },
                { id: 'trophies', label: 'Trophies', aria: 'Trophy cabinet camera' },
                { id: 'topdown', label: 'Top', aria: 'Top-down boardroom camera' },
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
            onClick={onOpenImpact}
            aria-label={`Board mood ${boardModel.moodLabel}, Trust ${effectiveTrust}%`}
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-full px-3.5 py-1.5 shadow-[0_10px_26px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-2 text-[11px] font-semibold text-[#14161D] transition cursor-pointer whitespace-nowrap touch-manipulation"
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full shrink-0 ${
                effectiveTrust >= 65
                  ? 'bg-emerald-500'
                  : effectiveTrust >= 40
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
            />
            <span>{boardModel.moodLabel}</span>
            <span aria-hidden="true" className="text-[#8A8F9D]">
              ·
            </span>
            <span className="font-bold tabular-nums">Trust {effectiveTrust}%</span>
          </button>
        </div>
      </div>

      {/* MOBILE (< 640px) DOCKED CAMERA BAR & MOOD */}
      <div className="sm:hidden bg-white px-2.5 py-2 border-t border-black/[0.06] flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Boardroom Camera Angle"
          className="bg-[#F3F1EC] rounded-full p-0.5 flex items-center gap-0.5 overflow-x-auto hide-scrollbar"
        >
          {(
            [
              { id: 'isometric', label: 'Iso', aria: 'Isometric boardroom camera' },
              { id: 'headtable', label: 'Front', aria: 'Head of table camera' },
              { id: 'trophies', label: 'Trophies', aria: 'Trophy cabinet camera' },
              { id: 'topdown', label: 'Top', aria: 'Top-down boardroom camera' },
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
                className={`px-2.5 py-1.5 min-h-[38px] rounded-full text-[11.5px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation ${
                  isActive ? 'bg-[#18191F] text-white' : 'text-[#374151]'
                }`}
              >
                {cam.label}
              </button>
            );
          })}
        </div>

        <span className="text-[10.5px] font-semibold text-[#525866] truncate shrink-0 max-w-[105px]">
          {boardModel.moodLabel}
        </span>
      </div>
    </section>
  );
};
