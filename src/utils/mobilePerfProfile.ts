export interface DioramaViewportProfileInput {
  viewportWidth: number;
  devicePixelRatio: number;
  isCoarsePointer: boolean;
  isSoftwareGl: boolean;
}

export interface DioramaViewportProfile {
  isMobilePerfMode: boolean;
  pixelRatio: number;
  antialias: boolean;
  /** Minimum ms between rendered frames (0 = uncapped rAF on desktop) */
  targetFrameIntervalMs: number;
  /** Minimum ms between heavy instanced crowd/flag/concourse matrix uploads (0 = every frame) */
  crowdUpdateIntervalMs: number;
}

/**
 * Pure, deterministic performance profile for 3D WebGL viewports.
 * - Desktop keeps full 2x DPR, MSAA antialiasing, and native refresh rate.
 * - Mobile / coarse-pointer viewports cap DPR to 1.25, disable costly mobile MSAA,
 *   pace frames to ~30fps, and throttle heavy instanced crowd uploads to ~15Hz
 *   without removing any scene geometry or visual content.
 */
export function resolveDioramaViewportProfile(
  input: DioramaViewportProfileInput
): DioramaViewportProfile {
  const safeWidth = Number.isFinite(input.viewportWidth) && input.viewportWidth > 0 ? input.viewportWidth : 1024;
  const safeDpr = Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0 ? input.devicePixelRatio : 1;

  if (input.isSoftwareGl) {
    return {
      isMobilePerfMode: safeWidth < 768 || input.isCoarsePointer,
      pixelRatio: 1,
      antialias: false,
      targetFrameIntervalMs: 0,
      crowdUpdateIntervalMs: 0,
    };
  }

  const isMobilePerfMode = safeWidth < 768 || input.isCoarsePointer;
  if (isMobilePerfMode) {
    return {
      isMobilePerfMode: true,
      pixelRatio: Math.min(safeDpr, 1.25),
      antialias: false,
      targetFrameIntervalMs: 32,
      crowdUpdateIntervalMs: 65,
    };
  }

  return {
    isMobilePerfMode: false,
    pixelRatio: Math.min(safeDpr, 2),
    antialias: true,
    targetFrameIntervalMs: 0,
    crowdUpdateIntervalMs: 0,
  };
}

/**
 * Prevents orthographic 3D dioramas from horizontally cropping on narrow mobile viewports.
 * When the viewport aspect ratio drops below `minDesignAspect`, scales frustum height up
 * proportionally so horizontal frustum width (`height * aspect`) stays wide enough to frame
 * the entire arena, training gym, club HQ, or boardroom.
 */
export function computeResponsiveOrthoFrustumHeight(
  baseFrustumH: number,
  aspect: number,
  minDesignAspect = 1.38
): number {
  const safeBase = Number.isFinite(baseFrustumH) && baseFrustumH > 0 ? baseFrustumH : 40;
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : minDesignAspect;
  if (safeAspect >= minDesignAspect) {
    return safeBase;
  }
  const clampedAspect = Math.max(0.62, safeAspect);
  return safeBase * (minDesignAspect / clampedAspect);
}

/**
 * Browser convenience helper for detecting mobile/coarse-pointer environment safely.
 */
export function readBrowserDioramaViewportProfile(isSoftwareGl: boolean): DioramaViewportProfile {
  if (typeof window === 'undefined') {
    return resolveDioramaViewportProfile({
      viewportWidth: 1280,
      devicePixelRatio: 1,
      isCoarsePointer: false,
      isSoftwareGl,
    });
  }
  const isCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return resolveDioramaViewportProfile({
    viewportWidth: window.innerWidth || 1024,
    devicePixelRatio: window.devicePixelRatio || 1,
    isCoarsePointer,
    isSoftwareGl,
  });
}

/**
 * On mobile / coarse-pointer viewports, vertical thumb scrolling over full-width
 * 3D canvases should scroll the page fluidly by default until the user opts in to orbit.
 */
export function shouldLockTouchOrbitByDefault(
  viewportWidth: number,
  isCoarsePointer: boolean
): boolean {
  const safeWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1024;
  return safeWidth < 640 || isCoarsePointer;
}

export function readTouchOrbitLockedDefault(): boolean {
  if (typeof window === 'undefined') return false;
  const isCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return shouldLockTouchOrbitByDefault(window.innerWidth || 1024, isCoarsePointer);
}

