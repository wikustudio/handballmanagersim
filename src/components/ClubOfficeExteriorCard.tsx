import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { formatMoney, formatNum, getCorporateEntityInfo, getCurrencyForCountry } from '../data/gameConstants';
import {
  buildOfficeArchitectureModel,
  OfficeArchitectureModel,
  OfficeCameraMode,
} from '../utils/officeArchitecture';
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

interface ClubOfficeExteriorCardProps {
  club: any;
  clubFullName: string;
  clubShortName: string;
  clubId?: string | number;
  clubColor?: string;
  clubColor2?: string;
  clubLogo?: string;
  clubFallbackLogo?: string;
  country: string;
  reputation: number;
  budget: number;
  estRevenue: number;
  projNet: number;
  fanBase: number;
  signedSponsorCount: number;
  hasActiveLoan: boolean;
  academyLevel?: number;
  medicalLevel?: number;
  onOpenLedger: () => void;
  onOpenSponsors: () => void;
  onOpenIPO: () => void;
  onOpenClubProfile: () => void;
}

function createFacadeSignTexture(clubShortName: string, primaryHex: string, trimHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 82, 512, 14);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = `${(clubShortName || 'CLUB').toUpperCase()} HQ`.slice(0, 20);
  ctx.fillText(label, 256, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlassWindowTexture(rows: number, cols: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#D9DEE7';
  ctx.fillRect(0, 0, 512, 512);

  const padX = 16;
  const padY = 18;
  const cellW = (512 - padX * (cols + 1)) / Math.max(1, cols);
  const cellH = (512 - padY * (rows + 1)) / Math.max(1, rows);

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = padX + col * (cellW + padX);
      const y = padY + r * (cellH + padY);
      const warmLit = (r * 7 + col * 11) % 5 === 0;
      const grad = ctx.createLinearGradient(x, y, x, y + cellH);
      if (warmLit) {
        grad.addColorStop(0, '#FDE68A');
        grad.addColorStop(1, '#F59E0B');
      } else {
        grad.addColorStop(0, '#80B6E8');
        grad.addColorStop(1, '#3B6EA5');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cellW, cellH);

      // Stylized diagonal cel reflection streak
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(x + 4, y + cellH - 4);
      ctx.lineTo(x + cellW * 0.42, y + 4);
      ctx.lineTo(x + cellW * 0.62, y + 4);
      ctx.lineTo(x + cellW * 0.24, y + cellH - 4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#192232';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, cellW, cellH);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTickerTexture(symbol: string, priceStr: string, deltaPct: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#09111E';
  ctx.fillRect(0, 0, 512, 64);

  ctx.fillStyle = deltaPct >= 0 ? '#4ADE80' : '#FB7185';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sign = deltaPct >= 0 ? '▲ +' : '▼ ';
  ctx.fillText(`${symbol}  ${priceStr}  ${sign}${deltaPct.toFixed(1)}%   •   LISTED PLC`, 256, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBusSideTexture(clubShortName: string, bodyHex: string, stripeHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bodyHex;
  ctx.fillRect(0, 0, 512, 160);

  // Tinted coach windows band
  ctx.fillStyle = '#182438';
  ctx.fillRect(22, 18, 468, 56);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 18, 468, 56);
  // Window dividers
  for (let x = 90; x < 480; x += 66) {
    ctx.fillStyle = bodyHex;
    ctx.fillRect(x, 18, 6, 56);
  }

  // Dynamic livery stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 86, 512, 16);

  // Club team bus wordmark
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${(clubShortName || 'TEAM').toUpperCase()} EXPRESS`, 256, 130);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildStylizedTree(
  scale: number,
  gradientMap: THREE.DataTexture,
  inkMat: THREE.LineBasicMaterial
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.16 * scale, 0.85 * scale, 7),
    makeCelMaterial('#7A4F2B', gradientMap)
  );
  trunk.position.y = 0.42 * scale;
  addInkOutline(trunk, inkMat);
  g.add(trunk);

  const crown1 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.62 * scale, 0),
    makeCelMaterial('#2E9A59', gradientMap)
  );
  crown1.position.set(0, 1.18 * scale, 0);
  addInkOutline(crown1, inkMat, 26);
  g.add(crown1);

  const crown2 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.45 * scale, 0),
    makeCelMaterial('#3BB66B', gradientMap)
  );
  crown2.position.set(0.24 * scale, 1.56 * scale, 0.12 * scale);
  addInkOutline(crown2, inkMat, 26);
  g.add(crown2);

  return g;
}

function buildTeamCoachBus(params: {
  clubShortName: string;
  bodyHex: string;
  stripeHex: string;
  gradientMap: THREE.DataTexture;
  inkMat: THREE.LineBasicMaterial;
}): THREE.Group {
  const { clubShortName, bodyHex, stripeHex, gradientMap, inkMat } = params;
  const bus = new THREE.Group();

  const sideTex = createBusSideTexture(clubShortName, bodyHex, stripeHex);
  const bodySideMat = makeCelMaterial('#FFFFFF', gradientMap, { map: sideTex });
  const bodySolidMat = makeCelMaterial(bodyHex, gradientMap);
  const roofMat = makeCelMaterial('#EEF2F7', gradientMap);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.12, 1.18), [
    bodySolidMat,
    bodySolidMat,
    roofMat,
    bodySolidMat,
    bodySideMat,
    bodySideMat,
  ]);
  chassis.position.y = 0.78;
  addInkOutline(chassis, inkMat);
  bus.add(chassis);

  // Front panoramic windshield
  const windshield = createInkBox(0.08, 0.56, 1.0, '#1B2A42', gradientMap, inkMat);
  windshield.position.set(1.91, 0.9, 0);
  bus.add(windshield);

  // Glowing headlights
  [-0.38, 0.38].forEach((hz) => {
    const light = createInkBox(0.06, 0.14, 0.18, '#FEF08A', gradientMap, inkMat, {
      emissive: '#FACC15',
      emissiveIntensity: 0.75,
      noOutline: true,
    });
    light.position.set(1.92, 0.42, hz);
    bus.add(light);
  });

  // Roof AC pod
  const acPod = createInkBox(1.5, 0.16, 0.72, '#D8E0EA', gradientMap, inkMat);
  acPod.position.set(-0.2, 1.42, 0);
  bus.add(acPod);

  // 4 Tires with bright alloy hubs
  const wheelCoords: [number, number][] = [
    [-1.18, 0.58],
    [-1.18, -0.58],
    [1.18, 0.58],
    [1.18, -0.58],
  ];
  wheelCoords.forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12),
      makeCelMaterial('#1B202C', gradientMap)
    );
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, 0.26, wz);
    addInkOutline(tire, inkMat, 30);
    bus.add(tire);
  });

  return bus;
}

function buildExecutiveCar(
  colorHex: string,
  gradientMap: THREE.DataTexture,
  inkMat: THREE.LineBasicMaterial
): THREE.Group {
  const car = new THREE.Group();
  const lower = createInkBox(1.56, 0.36, 0.78, colorHex, gradientMap, inkMat);
  lower.position.y = 0.32;
  car.add(lower);

  const cabin = createInkBox(0.86, 0.3, 0.68, '#1E2C44', gradientMap, inkMat);
  cabin.position.set(-0.08, 0.64, 0);
  car.add(cabin);

  const wheelPos: [number, number][] = [
    [-0.48, 0.38],
    [-0.48, -0.38],
    [0.48, 0.38],
    [0.48, -0.38],
  ];
  wheelPos.forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10),
      makeCelMaterial('#141821', gradientMap)
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.16, wz);
    car.add(wheel);
  });
  return car;
}

function getCameraPreset(mode: OfficeCameraMode, stories: number): {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  frustum: number;
} {
  const hOffset = Math.min(2.2, (stories - 2) * 0.45);
  switch (mode) {
    case 'facade':
      return {
        pos: new THREE.Vector3(2.8, 7.6 + hOffset, 24),
        target: new THREE.Vector3(0, 2.2 + hOffset * 0.55, -0.6),
        frustum: 16.5 + hOffset * 0.8,
      };
    case 'aerial':
      return {
        pos: new THREE.Vector3(6, 26, 12),
        target: new THREE.Vector3(0, 1.0, 0.2),
        frustum: 23.5,
      };
    case 'isometric':
    default:
      return {
        pos: new THREE.Vector3(19.5, 15.8 + hOffset * 0.6, 19.5),
        target: new THREE.Vector3(0, 1.9 + hOffset * 0.45, 0.2),
        frustum: 19.8 + hOffset * 0.8,
      };
  }
}

export const ClubOfficeExteriorCard: React.FC<ClubOfficeExteriorCardProps> = ({
  club,
  clubFullName,
  clubShortName,
  clubId,
  clubColor,
  clubColor2,
  clubLogo,
  clubFallbackLogo,
  country,
  reputation,
  budget,
  estRevenue,
  projNet,
  fanBase,
  signedSponsorCount,
  hasActiveLoan,
  academyLevel = 1,
  medicalLevel = 1,
  onOpenLedger,
  onOpenSponsors,
  onOpenIPO,
  onOpenClubProfile,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState<OfficeCameraMode>('isometric');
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

  const officeModel: OfficeArchitectureModel = useMemo(
    () =>
      buildOfficeArchitectureModel({
        tier: club?.tier ?? 1,
        baseOvr: club?.baseOvr ?? 74,
        reputation,
        budget,
        fanBase,
        country,
        isPublic: Boolean(club?.isPublic),
        stockPrice: club?.stockPrice,
        ipoPrice: club?.ipoPrice,
        signedSponsorCount,
        hasActiveLoan,
        clubColor,
        clubColor2,
        academyLevel,
        medicalLevel,
      }),
    [
      club?.tier,
      club?.baseOvr,
      club?.isPublic,
      club?.stockPrice,
      club?.ipoPrice,
      reputation,
      budget,
      fanBase,
      country,
      signedSponsorCount,
      hasActiveLoan,
      clubColor,
      clubColor2,
      academyLevel,
      medicalLevel,
    ]
  );

  const corpInfo = useMemo(() => getCorporateEntityInfo(country), [country]);
  const currencySym = useMemo(() => getCurrencyForCountry(country).symbol, [country]);

  const cameraModeRef = useRef<OfficeCameraMode>(camera);
  const transitionActiveRef = useRef<boolean>(false);
  const initPreset = getCameraPreset(camera, officeModel.stories);
  const targetPosRef = useRef<THREE.Vector3>(initPreset.pos.clone());
  const targetLookRef = useRef<THREE.Vector3>(initPreset.target.clone());
  const targetFrustumRef = useRef<number>(initPreset.frustum);

  useEffect(() => {
    cameraModeRef.current = camera;
    const preset = getCameraPreset(camera, officeModel.stories);
    targetPosRef.current.copy(preset.pos);
    targetLookRef.current.copy(preset.target);
    targetFrustumRef.current = preset.frustum;
    transitionActiveRef.current = true;
  }, [camera, officeModel.stories]);

  const visualSig = useMemo(
    () =>
      [
        officeModel.hqLevel,
        officeModel.stories,
        officeModel.wingCount,
        officeModel.flagpoleCount,
        officeModel.sponsorTotemCount,
        officeModel.treeCount,
        officeModel.pedestrianCount,
        officeModel.vehicleCount,
        officeModel.hasTeamBus ? 1 : 0,
        officeModel.hasStockTickerFascia ? 1 : 0,
        officeModel.hasPlazaWaterFeature ? 1 : 0,
        officeModel.hasRooftopTerrace ? 1 : 0,
        officeModel.effectiveStockPrice.toFixed(2),
        officeModel.stockDeltaPct.toFixed(1),
        officeModel.primaryHex,
        officeModel.clubTrimHex,
        officeModel.busBodyHex,
        officeModel.busStripeHex,
        clubShortName,
        currencySym,
      ].join('|'),
    [officeModel, clubShortName, currencySym]
  );

  const rebuildSceneRef = useRef<(() => void) | null>(null);
  const scenePropsRef = useRef({
    officeModel,
    clubShortName,
    currencySym,
  });

  useEffect(() => {
    scenePropsRef.current = {
      officeModel,
      clubShortName,
      currencySym,
    };
    rebuildSceneRef.current?.();
  }, [visualSig]);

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
      warmKey: 0xfff8eb,
      skyColor: 0xeef6ff,
      groundColor: 0x263147,
      keyIntensity: 1.42,
      hemiIntensity: 1.18,
      rimIntensity: 0.58,
    });

    const gradientMap = createCelToonGradient();
    const inkMat = new THREE.LineBasicMaterial({ color: 0x111722 });
    const sharedMats = new Set<THREE.Material>([inkMat]);

    const startPreset = getCameraPreset(cameraModeRef.current, scenePropsRef.current.officeModel.stories);
    let currentFrustum = startPreset.frustum;
    const aspect = initW / Math.max(1, initH);
    const initResponsiveFrustum = computeResponsiveOrthoFrustumHeight(currentFrustum, aspect, 1.35);
    const orthoCam = new THREE.OrthographicCamera(
      (-initResponsiveFrustum * aspect) / 2,
      (initResponsiveFrustum * aspect) / 2,
      initResponsiveFrustum / 2,
      -initResponsiveFrustum / 2,
      -25,
      90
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
    controls.minZoom = 0.7;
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

    let flagMeshes: THREE.Mesh[] = [];
    let pedestrians: { group: THREE.Group; baseX: number; baseZ: number; amp: number; speed: number; phase: number; axis: 'x' | 'z' }[] = [];
    let waterMesh: THREE.Mesh | null = null;

    const buildOfficeCampus = () => {
      disposeThreeHierarchy(rootGroup, sharedMats);
      rootGroup.clear();
      flagMeshes = [];
      pedestrians = [];
      waterMesh = null;

      const { officeModel: m, clubShortName: shortName, currencySym: curr } = scenePropsRef.current;
      const primaryHex = normalizeHex(m.primaryHex, '#C83232');
      const trimHex = normalizeHex(m.clubTrimHex, '#FFFFFF');

      const campusW = 18.4;
      const campusD = 15.2;

      // 1. Cutaway Architectural Campus Plinth (strictly separated Y layers to eliminate z-fighting)
      const plinth = createInkBox(campusW + 0.6, 0.72, campusD + 0.6, '#1B2335', gradientMap, inkMat);
      plinth.position.set(0, -0.46, 0); // top = -0.10
      rootGroup.add(plinth);

      // Warm travertine stone plaza base (bottom = -0.08, top = +0.08)
      const plaza = createInkBox(campusW, 0.16, campusD, '#E4DED3', gradientMap, inkMat);
      plaza.position.set(0, 0, 0);
      rootGroup.add(plaza);

      // Landscaped Emerald Lawn Quadrants (bottom = +0.10, cleanly above plaza top)
      const lawnLeft = createInkBox(4.3, 0.08, 6.4, '#47A661', gradientMap, inkMat);
      lawnLeft.position.set(-6.6, 0.14, -3.5);
      rootGroup.add(lawnLeft);

      const lawnRight = createInkBox(4.3, 0.08, 6.4, '#47A661', gradientMap, inkMat);
      lawnRight.position.set(6.6, 0.14, -3.5);
      rootGroup.add(lawnRight);

      // Front Asphalt Avenue & Driveway Drop-off (bottom = +0.10, top = +0.16)
      const road = createInkBox(campusW - 0.1, 0.06, 3.6, '#363E4F', gradientMap, inkMat);
      road.position.set(0, 0.13, 5.25);
      rootGroup.add(road);

      // Crisp white dashed lane markers (bottom = +0.175, cleanly above road top +0.16)
      for (let rx = -7.2; rx <= 7.2; rx += 2.4) {
        const dash = createInkBox(1.1, 0.02, 0.14, '#F8FAFC', gradientMap, inkMat, { noOutline: true });
        dash.position.set(rx, 0.185, 5.25);
        rootGroup.add(dash);
      }

      // 2. Main Club Headquarters Tower (scales 2 to 6 stories with Academy & Medical HQ Level!)
      const floorH = 1.15;
      const towerH = m.stories * floorH;
      const towerW = m.wingCount >= 3 ? 7.6 : m.wingCount === 2 ? 6.8 : 6.0;
      const towerD = 4.6;
      const towerZ = -2.6;

      const winTex = createGlassWindowTexture(Math.max(2, m.stories - 1), m.wingCount >= 2 ? 6 : 5);
      const facadeMat = makeCelMaterial('#FFFFFF', gradientMap, { map: winTex, outlineDepthBias: true });
      const stoneMat = makeCelMaterial('#F0ECE3', gradientMap, { outlineDepthBias: true });
      const roofSlateMat = makeCelMaterial('#333C4F', gradientMap, { outlineDepthBias: true });

      const upperTowerH = Math.max(1.2, towerH - 1.28);
      const upperTower = new THREE.Mesh(new THREE.BoxGeometry(towerW, upperTowerH, towerD), [
        facadeMat,
        facadeMat,
        roofSlateMat,
        stoneMat,
        facadeMat,
        facadeMat,
      ]);
      // Spans y = 1.28 to towerH
      upperTower.position.set(0, 1.28 + upperTowerH / 2, towerZ);
      addInkOutline(upperTower, inkMat);
      rootGroup.add(upperTower);

      // Ground-Floor Warm Illuminated Reception Atrium (spans y = 0.10 to 1.24, cleanly below upperTower)
      const lobbyBody = createInkBox(towerW - 0.16, 1.14, towerD - 0.16, '#22314A', gradientMap, inkMat);
      lobbyBody.position.set(0, 0.67, towerZ);
      rootGroup.add(lobbyBody);

      // Reception window glow placed cleanly proud of lobby front face
      const lobbyGlow = createInkBox(towerW - 1.1, 0.9, 0.08, '#FDE68A', gradientMap, inkMat, {
        emissive: '#F59E0B',
        emissiveIntensity: 0.42,
      });
      lobbyGlow.position.set(0, 0.63, towerZ + (towerD - 0.16) / 2 + 0.06);
      rootGroup.add(lobbyGlow);

      // Cantilevered Entrance Canopy + Columns (non-intersecting with lobby front & plaza)
      const canopy = createInkBox(3.8, 0.16, 1.55, primaryHex, gradientMap, inkMat);
      canopy.position.set(0, 1.38, towerZ + towerD / 2 + 0.86);
      rootGroup.add(canopy);

      [-1.6, 1.6].forEach((cx) => {
        const pillar = createInkBox(0.18, 1.18, 0.18, '#E2E8F0', gradientMap, inkMat);
        pillar.position.set(cx, 0.69, towerZ + towerD / 2 + 1.45);
        rootGroup.add(pillar);
      });

      // Vertical Club-Primary Architectural Corner Pilasters (strictly outside towerW & stopping cleanly below crown)
      const pilasterH = Math.max(1.2, towerH - 0.14);
      [-towerW / 2 - 0.18, towerW / 2 + 0.18].forEach((px) => {
        const pilaster = createInkBox(0.32, pilasterH, towerD + 0.2, primaryHex, gradientMap, inkMat);
        pilaster.position.set(px, 0.1 + pilasterH / 2, towerZ);
        rootGroup.add(pilaster);
      });

      // Roof Crown Fascia + Club HQ Signboard (starts cleanly at towerH + 0.04)
      const crown = createInkBox(towerW + 0.72, 0.72, towerD + 0.32, primaryHex, gradientMap, inkMat);
      crown.position.set(0, towerH + 0.4, towerZ);
      rootGroup.add(crown);

      const signTex = createFacadeSignTexture(shortName, primaryHex, trimHex);
      const signMat = new THREE.MeshBasicMaterial({
        map: signTex,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(towerW - 0.2, 0.6), signMat);
      signFace.position.set(0, towerH + 0.4, towerZ + (towerD + 0.32) / 2 + 0.06);
      rootGroup.add(signFace);

      // Optional Stock Ticker LED Fascia (when Listed / Public)
      if (m.hasStockTickerFascia) {
        const tickerSymbol = shortName.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'CLUB';
        const tickerTex = createTickerTexture(
          tickerSymbol,
          `${curr}${m.effectiveStockPrice.toFixed(2)}`,
          m.stockDeltaPct
        );
        const tickerMat = new THREE.MeshBasicMaterial({
          map: tickerTex,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const tickerMesh = new THREE.Mesh(new THREE.PlaneGeometry(towerW - 0.5, 0.34), tickerMat);
        tickerMesh.position.set(0, 1.58, towerZ + towerD / 2 + 0.12);
        rootGroup.add(tickerMesh);
      }

      // Optional Rooftop Executive Terrace & Skylight (cleanly above crown top towerH + 0.76)
      if (m.hasRooftopTerrace) {
        const skylight = createInkBox(3.4, 0.44, 2.0, '#7FB7E8', gradientMap, inkMat);
        skylight.position.set(-0.9, towerH + 1.0, towerZ);
        rootGroup.add(skylight);

        const roofTree = buildStylizedTree(0.55, gradientMap, inkMat);
        roofTree.position.set(2.2, towerH + 0.78, towerZ + 0.4);
        rootGroup.add(roofTree);
      }

      // 3. Flanking Architectural Side Wings (wingCount >= 2 / 3 — placed flush outside pilasters with zero interpenetration)
      if (m.wingCount >= 2) {
        const wingH = Math.max(2.1, towerH * 0.62);
        const wingW = 3.1;
        const wingD = 3.7;
        const wingWinTex = createGlassWindowTexture(Math.max(2, Math.floor(m.stories * 0.6)), 3);
        const wingFaceMat = makeCelMaterial('#FFFFFF', gradientMap, { map: wingWinTex, outlineDepthBias: true });

        const sides = m.wingCount >= 3 ? [-1, 1] : [-1];
        sides.forEach((dir) => {
          const wx = dir * (towerW / 2 + 0.38 + wingW / 2);
          const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingD), [
            wingFaceMat,
            wingFaceMat,
            roofSlateMat,
            stoneMat,
            wingFaceMat,
            wingFaceMat,
          ]);
          wing.position.set(wx, 0.1 + wingH / 2, towerZ + 0.25);
          addInkOutline(wing, inkMat);
          rootGroup.add(wing);

          const wingBand = createInkBox(wingW + 0.18, 0.26, wingD + 0.18, trimHex, gradientMap, inkMat);
          wingBand.position.set(wx, 0.1 + wingH + 0.15, towerZ + 0.25);
          rootGroup.add(wingBand);
        });
      }

      // 4. Reflecting Plaza Water Feature (clean non-overlapping basin + 4 separate perimeter curbs)
      if (m.hasPlazaWaterFeature) {
        const poolX = -4.3;
        const poolZ = 1.85;
        const poolW = 4.8;
        const poolD = 1.9;
        const curbT = 0.22;
        const curbH = 0.22;
        // North & South curbs
        [-1, 1].forEach((szDir) => {
          const curbNS = createInkBox(poolW, curbH, curbT, '#C7C2B7', gradientMap, inkMat);
          curbNS.position.set(poolX, 0.1 + curbH / 2, poolZ + szDir * (poolD / 2 - curbT / 2));
          rootGroup.add(curbNS);
        });
        // East & West curbs (fitting strictly between N/S curbs)
        [-1, 1].forEach((sxDir) => {
          const curbEW = createInkBox(curbT, curbH, poolD - curbT * 2 - 0.02, '#C7C2B7', gradientMap, inkMat);
          curbEW.position.set(poolX + sxDir * (poolW / 2 - curbT / 2), 0.1 + curbH / 2, poolZ);
          rootGroup.add(curbEW);
        });

        waterMesh = createInkBox(poolW - curbT * 2 - 0.04, 0.1, poolD - curbT * 2 - 0.04, '#38BDF8', gradientMap, inkMat, {
          emissive: '#0284C7',
          emissiveIntensity: 0.25,
          noOutline: true,
        });
        waterMesh.position.set(poolX, 0.19, poolZ);
        rootGroup.add(waterMesh);
      }

      // 5. Animated Club Flagpoles
      const flagCount = Math.min(5, Math.max(1, m.flagpoleCount));
      for (let f = 0; f < flagCount; f++) {
        const fx = 2.6 + f * 1.15;
        const fz = 1.9;
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.055, 3.0, 6),
          makeCelMaterial('#E2E8F0', gradientMap)
        );
        pole.position.set(fx, 1.6, fz);
        rootGroup.add(pole);

        const flag = createInkBox(
          0.76,
          0.44,
          0.04,
          f % 2 === 0 ? primaryHex : trimHex,
          gradientMap,
          inkMat
        );
        flag.position.set(fx + 0.44, 2.82, fz);
        rootGroup.add(flag);
        flagMeshes.push(flag);
      }

      // 6. Sponsor Monolith Totems (badge cleanly mounted proud on front face)
      for (let s = 0; s < m.sponsorTotemCount; s++) {
        const sx = -7.6 + s * 1.5;
        const sz = 2.4;
        const totem = createInkBox(0.46, 1.65, 0.22, '#1A2233', gradientMap, inkMat);
        totem.position.set(sx, 0.93, sz);
        rootGroup.add(totem);

        const badge = createInkBox(
          0.34,
          0.65,
          0.05,
          s % 2 === 0 ? primaryHex : '#F59E0B',
          gradientMap,
          inkMat,
          { emissive: s % 2 === 0 ? primaryHex : '#F59E0B', emissiveIntensity: 0.35, noOutline: true }
        );
        badge.position.set(sx, 1.12, sz + 0.145);
        rootGroup.add(badge);
      }

      // 7. Stylized Campus Trees
      const treeSlots: [number, number][] = [
        [-7.6, -5.6],
        [-5.8, -5.9],
        [7.6, -5.6],
        [5.9, -5.9],
        [-7.8, -1.2],
        [7.8, -1.2],
        [-7.9, 1.0],
        [7.9, 1.0],
        [-5.4, -0.8],
        [5.4, -0.8],
      ];
      for (let t = 0; t < Math.min(m.treeCount, treeSlots.length); t++) {
        const [tx, tz] = treeSlots[t];
        const tree = buildStylizedTree(0.92 + (t % 3) * 0.14, gradientMap, inkMat);
        tree.position.set(tx, 0.12, tz);
        rootGroup.add(tree);
      }

      // 8. Official Club Team Coach Bus parked in Forecourt
      if (m.hasTeamBus) {
        const bus = buildTeamCoachBus({
          clubShortName: shortName,
          bodyHex: m.busBodyHex,
          stripeHex: m.busStripeHex,
          gradientMap,
          inkMat,
        });
        bus.position.set(2.2, 0.12, 4.75);
        rootGroup.add(bus);
      }

      // 9. Executive Vehicles
      const carPalette = ['#E2E8F0', '#253147', '#C83232', '#3B82F6', '#475569'];
      const carSpots: [number, number, number][] = [
        [-4.5, 5.45, 0],
        [-1.6, 5.65, 0],
        [6.6, 5.55, Math.PI],
        [-7.2, 5.55, 0],
        [6.4, 3.65, -Math.PI / 2],
      ];
      for (let v = 0; v < Math.min(m.vehicleCount, carSpots.length); v++) {
        const [vx, vz, vyaw] = carSpots[v];
        const car = buildExecutiveCar(carPalette[v % carPalette.length], gradientMap, inkMat);
        car.position.set(vx, 0.12, vz);
        car.rotation.y = vyaw;
        rootGroup.add(car);
      }

      // 10. Animated Walking Staff & Visitors on Plaza
      const pedColors = [primaryHex, '#25334D', '#3B82F6', '#D97706', '#10B981', '#475569'];
      for (let p = 0; p < Math.min(10, m.pedestrianCount); p++) {
        const pg = new THREE.Group();
        const body = createInkBox(0.24, 0.44, 0.18, pedColors[p % pedColors.length], gradientMap, inkMat);
        body.position.y = 0.34;
        pg.add(body);
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 8),
          makeCelMaterial('#F0C29B', gradientMap)
        );
        head.position.y = 0.68;
        pg.add(head);

        const axis: 'x' | 'z' = p % 2 === 0 ? 'x' : 'z';
        const baseX = -3.8 + (p % 5) * 1.9;
        const baseZ = 1.6 + Math.floor(p / 5) * 1.5;
        pg.position.set(baseX, 0.1, baseZ);
        rootGroup.add(pg);
        pedestrians.push({
          group: pg,
          baseX,
          baseZ,
          amp: 0.9 + (p % 3) * 0.45,
          speed: 0.55 + (p % 4) * 0.14,
          phase: p * 1.3,
          axis,
        });
      }
    };

    rebuildSceneRef.current = buildOfficeCampus;
    buildOfficeCampus();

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

        // Gently wave club flags
        flagMeshes.forEach((flag, idx) => {
          flag.rotation.y = Math.sin(elapsed * 3.1 + idx * 0.9) * 0.24;
        });

        // Animate walking staff across the plaza
        pedestrians.forEach((ped) => {
          const wave = Math.sin(elapsed * ped.speed + ped.phase);
          if (ped.axis === 'x') {
            ped.group.position.x = ped.baseX + wave * ped.amp;
          } else {
            ped.group.position.z = ped.baseZ + wave * ped.amp;
          }
          ped.group.position.y = 0.1 + Math.abs(Math.sin(elapsed * 5.2 + ped.phase)) * 0.04;
        });

        if (waterMesh) {
          const mat = waterMesh.material as THREE.MeshToonMaterial;
          mat.emissiveIntensity = 0.22 + Math.sin(elapsed * 2.1) * 0.07;
        }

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

  const isPublic = Boolean(club?.isPublic);
  const netPositive = projNet >= 0;

  return (
    <section
      aria-label="3D Club Office Exterior"
      className="relative w-full rounded-[20px] sm:rounded-[24px] overflow-hidden bg-white sm:bg-[#131B2E] shadow-[0_8px_26px_rgba(15,23,42,0.06)] sm:shadow-[0_14px_36px_rgba(15,23,42,0.12)] border border-black/[0.06] select-none flex flex-col sm:block"
    >
      {/* MOBILE (< 640px) DOCKED HQ HEADER & VALUATION (keeps 3D exterior 100% unobstructed) */}
      <div className="sm:hidden bg-white px-3 py-2.5 border-b border-black/[0.06] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenClubProfile}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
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
              <h2 className="text-[13px] font-bold text-[#14161D] leading-tight truncate">
                {clubFullName} HQ
              </h2>
              <p className="text-[10px] font-medium text-[#6E7381] truncate">
                {officeModel.tierLabel} · {officeModel.stories}F Exterior
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenIPO}
            className="text-right shrink-0 cursor-pointer tabular-nums"
            title="Inspect Club Valuation & Ownership"
          >
            <div className="text-[14px] font-extrabold text-[#14161D] leading-tight">
              {formatMoney(officeModel.trueValuation, country)}
            </div>
            <div className="text-[10px] font-semibold">
              <span className={netPositive ? 'text-[#15803D]' : 'text-[#C83232]'}>
                {netPositive ? '+' : ''}
                {formatMoney(projNet, country)}
              </span>
              <span className="text-[#6E7381]"> net</span>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenLedger}
            className="flex-1 py-1.5 px-3 rounded-full bg-[#18191F] text-white text-[11px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation"
          >
            Financial Ledger
          </button>
          <button
            type="button"
            onClick={onOpenIPO}
            className="py-1.5 px-3 rounded-full bg-[#F3F1EC] text-[#14161D] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation"
          >
            {isPublic ? `${corpInfo.legalForm} Shares` : 'Valuation'}
          </button>
        </div>
      </div>

      {/* SINGLE 3D EXTERIOR DIORAMA VIEWPORT */}
      <div className="relative w-full h-[228px] sm:h-[365px] lg:h-[338px] xl:h-[346px] bg-[#131B2E] overflow-hidden">
        <div
          ref={mountRef}
          data-testid="club-office-canvas"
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

        {/* TABLET & DESKTOP (>= 640px) Top Floating Overlay Bar */}
        <div className="hidden sm:flex absolute inset-x-0 top-0 z-20 p-3.5 items-start justify-between gap-2.5 pointer-events-none">
          {/* Top-Left Club Headquarters Identity Card */}
          <div className="pointer-events-auto bg-white/95 rounded-[22px] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-black/[0.05] min-w-0 flex-1 max-w-[300px]">
            <button
              type="button"
              onClick={onOpenClubProfile}
              className="flex items-center gap-2 min-w-0 w-full text-left hover:opacity-80 transition cursor-pointer"
              title="Open Club Profile & Identity"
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
              <div className="min-w-0 flex-1 overflow-hidden">
                <h2 className="text-[15px] font-bold text-[#14161D] leading-tight truncate">
                  {clubFullName} HQ
                </h2>
                <p className="text-[11px] font-medium text-[#6E7381] truncate">
                  {officeModel.tierLabel} · {officeModel.stories}F Exterior
                </p>
              </div>
            </button>

            <div className="mt-2 pt-2 border-t border-black/[0.06] flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenLedger}
                className="py-1.5 px-3 rounded-full bg-[#18191F] hover:bg-[#2A2D37] text-white text-[11px] font-semibold transition cursor-pointer whitespace-nowrap touch-manipulation"
              >
                Financial Ledger
              </button>
              <button
                type="button"
                onClick={onOpenIPO}
                className="inline-flex py-1.5 px-2.5 rounded-full bg-[#F3F1EC] hover:bg-[#E7E4DC] text-[#14161D] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
              >
                {isPublic ? `${corpInfo.legalForm} Shares` : 'Valuation'}
              </button>
            </div>
          </div>

          {/* Top-Right Valuation & Ownership Card */}
          <button
            type="button"
            onClick={onOpenIPO}
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-[22px] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(15,23,42,0.14)] border border-black/[0.05] text-left transition cursor-pointer shrink-0 touch-manipulation"
            title="Inspect Club Valuation & Ownership"
          >
            <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-[#525866]">
              <span>Club Valuation</span>
              <span className="font-semibold text-[#14161D]">
                {isPublic ? `Listed ${corpInfo.legalForm}` : 'Private'}
              </span>
            </div>
            <div className="mt-1 text-[19px] font-extrabold text-[#14161D] tracking-tight tabular-nums leading-tight">
              {formatMoney(officeModel.trueValuation, country)}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#525866] tabular-nums whitespace-nowrap">
              <span>Proj. Net </span>
              <span className={netPositive ? 'text-[#15803D] font-semibold' : 'text-[#C83232] font-semibold'}>
                {netPositive ? '+' : ''}
                {formatMoney(projNet, country)}
              </span>
            </div>
          </button>
        </div>

        {/* TABLET & DESKTOP (>= 640px) Bottom Floating Camera Switcher & Commercial Summary */}
        <div className="hidden sm:flex absolute inset-x-0 bottom-0 z-20 p-3.5 flex-wrap items-end justify-between gap-2 pointer-events-none">
          <div
            role="group"
            aria-label="Office Exterior Camera Angle"
            className="pointer-events-auto bg-white/95 rounded-full px-2.5 py-1.5 shadow-[0_10px_26px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-1 shrink-0"
          >
            <span className="text-[11px] font-semibold text-[#525866] pl-1.5 pr-1">
              Camera
            </span>
            {(
              [
                { id: 'isometric', label: 'Iso', aria: 'Isometric office view' },
                { id: 'facade', label: 'Front', aria: 'Front facade view' },
                { id: 'aerial', label: 'Aerial', aria: 'Aerial campus view' },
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
            onClick={onOpenSponsors}
            aria-label="Open Commercial Partnerships"
            className="pointer-events-auto bg-white/95 hover:bg-white rounded-full px-4 py-1.5 shadow-[0_10px_26px_rgba(15,23,42,0.16)] border border-black/[0.06] flex items-center gap-3 min-w-0 text-left transition cursor-pointer touch-manipulation"
          >
            <div className="flex flex-col min-w-0">
              <span className="text-[9px] font-medium text-[#525866] whitespace-nowrap leading-none">
                Est. Revenue
              </span>
              <span className="text-[12px] font-bold text-[#14161D] tabular-nums leading-tight whitespace-nowrap mt-0.5">
                {formatMoney(estRevenue, country)}
              </span>
            </div>

            <div className="h-5 w-px bg-black/[0.08] shrink-0" aria-hidden="true" />

            <div className="flex flex-col shrink-0">
              <span className="text-[9px] font-medium text-[#525866] whitespace-nowrap leading-none">
                Supporters
              </span>
              <span className="text-[12px] font-bold text-[#14161D] tabular-nums leading-tight whitespace-nowrap mt-0.5">
                {formatNum(fanBase)}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* MOBILE (< 640px) DOCKED CAMERA BAR & COMMERCIAL SUMMARY */}
      <div className="sm:hidden bg-white px-2.5 py-2 border-t border-black/[0.06] flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Office Exterior Camera Angle"
          className="bg-[#F3F1EC] rounded-full p-0.5 flex items-center gap-0.5 shrink-0"
        >
          {(
            [
              { id: 'isometric', label: 'Iso', aria: 'Isometric office view' },
              { id: 'facade', label: 'Front', aria: 'Front facade view' },
              { id: 'aerial', label: 'Aerial', aria: 'Aerial campus view' },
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
          onClick={onOpenSponsors}
          aria-label="Open Commercial Partnerships"
          className="flex items-center gap-2 text-right shrink-0 cursor-pointer touch-manipulation min-h-[38px]"
        >
          <div className="flex flex-col leading-tight">
            <span className="text-[10.5px] font-medium text-[#525866]">Est. Rev</span>
            <span className="text-[11.5px] font-bold text-[#14161D] tabular-nums">
              {formatMoney(estRevenue, country)}
            </span>
          </div>
          <div className="h-5 w-px bg-black/[0.08]" aria-hidden="true" />
          <div className="flex flex-col leading-tight">
            <span className="text-[10.5px] font-medium text-[#525866]">Fans</span>
            <span className="text-[11.5px] font-bold text-[#14161D] tabular-nums">
              {formatNum(fanBase)}
            </span>
          </div>
        </button>
      </div>
    </section>
  );
};
