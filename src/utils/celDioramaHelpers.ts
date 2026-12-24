import * as THREE from 'three';

/**
 * Shared Stylized Flat-Vector / Cel-Shaded Architectural Diorama helpers
 * Used across the 3D Arena, Training Gym, Commercial Club HQ, and Executive Boardroom
 * so every 3D scene shares identical cel-shading bands, dark-ink architectural edges,
 * orthographic diorama lighting, and software-WebGL pacing.
 */

let cachedSoftwareWebGL: boolean | null = null;

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedSoftwareWebGL = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    cachedSoftwareWebGL = isSw;
    return isSw;
  } catch {
    cachedSoftwareWebGL = false;
    return false;
  }
}

export function normalizeHex(hex?: string | null, fallback = '#2563EB'): string {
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

export function createCelToonGradient(): THREE.DataTexture {
  const data = new Uint8Array([136, 188, 234, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function makeCelMaterial(
  color: string | number,
  gradientMap: THREE.DataTexture,
  opts?: {
    map?: THREE.Texture | null;
    emissive?: string | number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
    polygonOffset?: boolean;
    /** Push solid faces slightly back in depth so EdgesGeometry ink outlines never z-fight or flicker */
    outlineDepthBias?: boolean;
  }
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: typeof color === 'string' ? normalizeHex(color) : color,
    gradientMap,
    map: opts?.map ?? null,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
    depthWrite: opts?.depthWrite ?? true,
  });
  if (opts?.emissive !== undefined) {
    mat.emissive = new THREE.Color(
      typeof opts.emissive === 'string' ? normalizeHex(opts.emissive) : opts.emissive
    );
    mat.emissiveIntensity = opts.emissiveIntensity ?? 0.35;
  }
  if (opts?.polygonOffset) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
  } else if (opts?.outlineDepthBias) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = 1;
    mat.polygonOffsetUnits = 1;
  }
  return mat;
}

export function addInkOutline(
  mesh: THREE.Mesh,
  inkLineMat: THREE.LineBasicMaterial,
  thresholdAngle = 22
): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(edges, inkLineMat);
  line.renderOrder = 2;
  mesh.add(line);
  return line;
}

export function createInkBox(
  w: number,
  h: number,
  d: number,
  color: string | number,
  gradientMap: THREE.DataTexture,
  inkLineMat: THREE.LineBasicMaterial,
  opts?: {
    emissive?: string | number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    map?: THREE.Texture | null;
    noOutline?: boolean;
  }
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = makeCelMaterial(color, gradientMap, {
    ...opts,
    outlineDepthBias: !opts?.noOutline,
  });
  const mesh = new THREE.Mesh(geo, mat);
  if (!opts?.noOutline) {
    addInkOutline(mesh, inkLineMat);
  }
  return mesh;
}

export function setupDioramaLights(
  scene: THREE.Scene,
  opts?: {
    warmKey?: number;
    skyColor?: number;
    groundColor?: number;
    keyIntensity?: number;
    hemiIntensity?: number;
    rimIntensity?: number;
  }
): void {
  const hemi = new THREE.HemisphereLight(
    opts?.skyColor ?? 0xf4f8ff,
    opts?.groundColor ?? 0x263147,
    opts?.hemiIntensity ?? 1.15
  );
  scene.add(hemi);

  const key = new THREE.DirectionalLight(
    opts?.warmKey ?? 0xfff5e4,
    opts?.keyIntensity ?? 1.35
  );
  key.position.set(22, 34, 24);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xcbe0ff, opts?.rimIntensity ?? 0.55);
  fill.position.set(-24, 18, -18);
  scene.add(fill);
}

/**
 * Software-WebGL-safe frame pacing using WebGL2 fenceSync (`afterDraw`),
 * matching the Three.js skill architecture so headless & GPU users see identical scenes.
 */
export interface PacedDioramaLoopOptions {
  container?: HTMLElement | null;
  getTargetFrameIntervalMs?: () => number;
}

export function startPacedDioramaLoop(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  onFrame: (dt: number, elapsed: number) => void,
  opts?: PacedDioramaLoopOptions
): () => void {
  let active = true;
  let rafId = 0;
  let timerId = 0;
  let lastTs = performance.now();
  let lastRenderMs = -Infinity;
  let elapsed = 0;
  let inViewport = true;
  let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
  let hasRenderedFirstFrame = false;

  const isPaused = () => hasRenderedFirstFrame && (!inViewport || !pageVisible);

  const scheduleNext = () => {
    if (!active || isPaused()) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!active || isPaused()) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 85);
        }
      };
      timerId = window.setTimeout(poll, 6);
    } else {
      timerId = window.setTimeout(cb, 95);
    }
  };

  const tick = () => {
    if (!active) return;
    if (isPaused()) return;

    const now = performance.now();
    const minIntervalMs = !isSoftwareGl && opts?.getTargetFrameIntervalMs ? opts.getTargetFrameIntervalMs() : 0;
    if (hasRenderedFirstFrame && minIntervalMs > 0 && now - lastRenderMs < minIntervalMs) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    const dt = Math.min(Math.max((now - lastTs) / 1000, 0), 0.1);
    lastTs = now;
    lastRenderMs = now;
    elapsed += dt;
    hasRenderedFirstFrame = true;
    onFrame(dt, elapsed);
    if (!active) return;
    scheduleNext();
  };

  const resumeIfReady = () => {
    if (!active || isPaused()) return;
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(timerId);
    lastTs = performance.now();
    rafId = window.requestAnimationFrame(tick);
  };

  let io: IntersectionObserver | null = null;
  if (opts?.container && typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const nextVisible = entry ? entry.isIntersecting || entry.intersectionRatio > 0 : true;
        if (nextVisible === inViewport) return;
        inViewport = nextVisible;
        if (inViewport) {
          resumeIfReady();
        } else {
          window.cancelAnimationFrame(rafId);
          window.clearTimeout(timerId);
        }
      },
      { threshold: 0.02 }
    );
    io.observe(opts.container);
  }

  const onVisibilityChange = () => {
    pageVisible = !document.hidden;
    if (pageVisible) {
      resumeIfReady();
    } else {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  rafId = window.requestAnimationFrame(tick);

  return () => {
    active = false;
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(timerId);
    io?.disconnect();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}

export function disposeThreeHierarchy(
  root: THREE.Object3D,
  sharedMaterials?: Set<THREE.Material>
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as any).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if (!m || sharedMaterials?.has(m)) return;
        if (m.map) m.map.dispose();
        m.dispose?.();
      });
    } else if (mat && !sharedMaterials?.has(mat)) {
      if (mat.map) mat.map.dispose();
      mat.dispose?.();
    }
  });
}

export interface ArenaCacheKeyInput {
  designId: string;
  interiorId: string;
  filledCorners: boolean;
  vipSuites: boolean;
  pressSeats: boolean;
  centerJumbotron: boolean;
  standingTerrace: boolean;
  showBroadcastCrew: boolean;
  showRafterBanners: boolean;
  showCrowdFlags: boolean;
  showTierRibbons: boolean;
  effectiveRoofStyle: string;
  effectiveLightingPreset: string;
  effectiveBoardStyle: string;
  capacity: number;
  tierId: string;
  lowerRows: number;
  upperRows: number;
  fanStrategy: string;
  isEmptyInfrastructure: boolean;
  showCrowd: boolean;
  isFinal4Weekend: boolean;
  final4ColorsSig: string;
  effectiveVenueMode: 'home' | 'away' | 'neutral';
  venueName: string;
  hostClubName: string;
  sponsorSig: string;
  rafterBannerSig: string;
  retiredLegendSig: string;
  hasZeroCrowd: boolean;
}

/**
 * Canonical cache key identifying a unique REAL 3D arena architecture & host identity.
 * Excludes live score, visitor identity, kits, and exact attendance percentage so one cached
 * 3D stadium per real venue can instantly serve any opponent and any crowd fill level.
 */
export function buildArenaGeometryCacheKey(input: ArenaCacheKeyInput): string {
  return [
    input.effectiveVenueMode,
    input.hostClubName,
    input.venueName,
    input.designId,
    input.interiorId,
    input.effectiveRoofStyle,
    input.effectiveLightingPreset,
    input.effectiveBoardStyle,
    input.capacity,
    input.tierId,
    input.lowerRows,
    input.upperRows,
    input.filledCorners ? 1 : 0,
    input.vipSuites ? 1 : 0,
    input.pressSeats ? 1 : 0,
    input.centerJumbotron ? 1 : 0,
    input.standingTerrace ? 1 : 0,
    input.showBroadcastCrew ? 1 : 0,
    input.showRafterBanners ? 1 : 0,
    input.showCrowdFlags ? 1 : 0,
    input.showTierRibbons ? 1 : 0,
    input.fanStrategy,
    input.isEmptyInfrastructure ? 1 : 0,
    input.showCrowd ? 1 : 0,
    input.hasZeroCrowd ? 1 : 0,
    input.isFinal4Weekend ? 1 : 0,
    input.final4ColorsSig,
    input.sponsorSig,
    input.rafterBannerSig,
    input.retiredLegendSig,
  ].join('|');
}

export interface DynamicCrowdCounts {
  regularCount: number;
  ultrasCount: number;
}

/**
 * Computes live InstancedMesh counts from a cached full-capacity arena so exact matchday
 * attendance changes (e.g. 58% midweek vs 84% vs 100% derby) update in <0.05 ms with zero rebuild.
 * Ultras stay fuller at mid-range attendance before tapering at low turnout, mirroring real arenas.
 */
export function computeVisibleCrowdCounts(params: {
  maxRegular: number;
  maxUltras: number;
  builtOccupancyRatio: number;
  targetOccupancyRatio: number;
  showCrowd: boolean;
}): DynamicCrowdCounts {
  if (!params.showCrowd || params.targetOccupancyRatio <= 0.001 || params.builtOccupancyRatio <= 0.001) {
    return { regularCount: 0, ultrasCount: 0 };
  }
  const fillScale = Math.max(0, Math.min(1, params.targetOccupancyRatio / params.builtOccupancyRatio));
  const ultraScale = fillScale >= 0.72 ? 1 : Math.max(0, Math.min(1, fillScale / 0.72));
  return {
    regularCount: Math.max(0, Math.min(params.maxRegular, Math.round(params.maxRegular * fillScale))),
    ultrasCount: Math.max(0, Math.min(params.maxUltras, Math.round(params.maxUltras * ultraScale))),
  };
}

/**
 * Deterministically sorts fans so any prefix `0..k` spreads evenly across all 4 stands,
 * keeping away supporters visibly present and slightly prioritizing lower-bowl seating.
 */
export function orderFansForDynamicFill<T extends { isAway: boolean; phase: number; burstSeed: number; y: number }>(
  fans: T[],
  maxY: number
): T[] {
  const safeMaxY = Math.max(1, maxY);
  return fans
    .map((fp, idx) => {
      // Deterministic pseudo-random scatter mixed with mild lower-bowl & away-sector priority
      const hash = (((idx * 2654435761 + Math.round(fp.phase * 1000) + Math.round(fp.burstSeed * 577)) >>> 0) % 10000) / 10000;
      const tierBias = (fp.y / safeMaxY) * 0.28;
      const awayBias = fp.isAway ? -0.22 : 0;
      return { fp, priority: hash + tierBias + awayBias };
    })
    .sort((a, b) => a.priority - b.priority)
    .map((entry) => entry.fp);
}

