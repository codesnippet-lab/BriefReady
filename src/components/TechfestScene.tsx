import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type CameraPreset = 'pipeline' | 'scanner' | 'cards' | 'overview';
export type SceneChapter = 'hero' | 'demo' | 'pipeline' | 'verify' | 'roadmap';
export type LightingMood = 'studio' | 'blueprint' | 'amber';

export interface SceneBriefSummary {
  presetLabel: string;
  messageSnippet: string;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  confirmedPreview: string;
  unclearPreview: string;
  missingPreview: string;
  activeFilter: 'ALL' | 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
}

interface TechfestSceneProps {
  theme: 'dark' | 'light';
  scrollProgress: number;
  explodeAmount: number;
  speedMultiplier: number;
  cameraPreset: CameraPreset;
  cameraPresetOverride?: boolean;
  activeChapter?: SceneChapter;
  activePipelineStep?: number;
  compareSplit?: number;
  quoteGuardStatus?: 'idle' | 'confirmed' | 'downgraded';
  scanPulseKey?: number;
  lightingMood?: LightingMood;
  xrayMode?: boolean;
  inspectMode?: boolean;
  securityAlert?: boolean;
  demoStage?: number;
  focusedStatus?: 'CONFIRMED' | 'UNCLEAR' | 'MISSING' | null;
  paused: boolean;
  briefSummary: SceneBriefSummary;
  onCoreHoverChange?: (hoveredPart: string | null) => void;
  onCardClick?: (filter: 'ALL' | 'CONFIRMED' | 'UNCLEAR' | 'MISSING') => void;
}

// Reusable module-scope math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 0.2, 0);
const _cursorWorld = new THREE.Vector3(0, 0.5, 3);
const _cursorTargetWorld = new THREE.Vector3(0, 0.5, 3);
const _rayOriginPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 2.75);
const _clickFloorPt = new THREE.Vector3();
const _planeNormal = new THREE.Vector3();
const _targetGateColor = new THREE.Color(0x0ea5e9);
const _targetEdgeColor = new THREE.Color(0xbae6fd);
const _dummyObj = new THREE.Object3D();
const _instanceColor = new THREE.Color();
const _beamStart = new THREE.Vector3();
const _beamMid = new THREE.Vector3();
const _beamEnd = new THREE.Vector3();
const _strutAnchor = new THREE.Vector3();
const _strutTarget = new THREE.Vector3();
const _strutMid = new THREE.Vector3();
const _strutDir = new THREE.Vector3();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _strutQuat = new THREE.Quaternion();

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) {
        lines[lines.length - 1] = lines[lines.length - 1].slice(0, Math.max(0, lines[lines.length - 1].length - 1)) + '…';
        return lines;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function paintRawMessageCanvas(
  canvas: HTMLCanvasElement,
  summary: SceneBriefSummary,
  dark: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Panel base
  ctx.fillStyle = dark ? '#0a1226' : '#f8fafc';
  drawRoundedRect(ctx, 8, 8, W - 16, H - 16, 26);
  ctx.fill();

  ctx.strokeStyle = dark ? 'rgba(125,211,252,0.55)' : 'rgba(37,99,235,0.4)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Header bar
  ctx.fillStyle = dark ? 'rgba(56,189,248,0.14)' : 'rgba(37,99,235,0.08)';
  drawRoundedRect(ctx, 28, 28, W - 56, 54, 14);
  ctx.fill();

  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = dark ? '#7dd3fc' : '#1d4ed8';
  ctx.fillText('CLIENT MESSAGE · RAW', 48, 62);

  // Preset label on right
  const safePresetLabel = String(summary?.presetLabel ?? '');
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.fillStyle = dark ? '#fbbf24' : '#b45309';
  const lblW = ctx.measureText(safePresetLabel).width;
  ctx.fillText(safePresetLabel, W - 48 - lblW, 62);

  // Raw quote text
  ctx.font = '500 26px "DM Sans", sans-serif';
  ctx.fillStyle = dark ? '#e2e8f0' : '#0f172a';
  const quoted = `“${String(summary?.messageSnippet ?? '')}”`;
  const lines = wrapCanvasText(ctx, quoted, W - 92, 5);
  let y = 132;
  for (const ln of lines) {
    ctx.fillText(ln, 46, y);
    y += 40;
  }

  // Highlighted underline bars representing detected phrases
  ctx.fillStyle = dark ? 'rgba(52,211,153,0.4)' : 'rgba(16,185,129,0.28)';
  ctx.fillRect(46, H - 62, 160, 10);
  ctx.fillStyle = dark ? 'rgba(251,191,36,0.45)' : 'rgba(245,158,11,0.32)';
  ctx.fillRect(220, H - 62, 130, 10);
  ctx.fillStyle = dark ? 'rgba(251,113,133,0.45)' : 'rgba(244,63,94,0.28)';
  ctx.fillRect(364, H - 62, 96, 10);

  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillStyle = dark ? '#94a3b8' : '#475569';
  ctx.fillText('Untrusted input · Sent to Quote Gate', 46, H - 30);
}

function paintStatusCardCanvas(
  canvas: HTMLCanvasElement,
  kind: 'CONFIRMED' | 'UNCLEAR' | 'MISSING',
  count: number,
  preview: string,
  dark: boolean,
  highlighted: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const palette =
    kind === 'CONFIRMED'
      ? { accent: '#34d399', border: dark ? '#34d399' : '#059669', title: 'CONFIRMED', sub: 'Verbatim quote verified' }
      : kind === 'UNCLEAR'
        ? { accent: '#fbbf24', border: dark ? '#fbbf24' : '#d97706', title: 'UNCLEAR', sub: 'Needs clarification' }
        : { accent: '#fb7185', border: dark ? '#fb7185' : '#e11d48', title: 'MISSING', sub: 'To be confirmed' };

  // Card fill
  ctx.fillStyle = dark
    ? highlighted
      ? '#11203d'
      : '#091124'
    : highlighted
      ? '#ffffff'
      : '#f8fafc';
  drawRoundedRect(ctx, 8, 8, W - 16, H - 16, 22);
  ctx.fill();

  ctx.strokeStyle = highlighted ? palette.accent : dark ? `${palette.accent}aa` : `${palette.border}99`;
  ctx.lineWidth = highlighted ? 6 : 3.5;
  ctx.stroke();

  // Status dot (static graphic icon, not CSS pulse)
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(46, 54, 10, 0, Math.PI * 2);
  ctx.fill();

  // Label
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = dark ? palette.accent : palette.border;
  ctx.fillText(palette.title, 68, 62);

  // Count on right
  ctx.font = '700 44px "Oxanium", sans-serif';
  ctx.fillStyle = dark ? '#ffffff' : '#0f172a';
  const countStr = String(count);
  const cw = ctx.measureText(countStr).width;
  ctx.fillText(countStr, W - 40 - cw, 68);

  // Divider line
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)';
  ctx.fillRect(36, 90, W - 72, 2);

  // Preview text
  ctx.font = '600 23px "DM Sans", sans-serif';
  ctx.fillStyle = dark ? '#f1f5f9' : '#0f172a';
  const lines = wrapCanvasText(ctx, preview, W - 76, 2);
  let y = 132;
  for (const ln of lines) {
    ctx.fillText(ln, 38, y);
    y += 32;
  }

  // Footer rule
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillStyle = dark ? '#94a3b8' : '#475569';
  ctx.fillText(palette.sub, 38, H - 30);
}

function paintBlueprintSheetCanvas(canvas: HTMLCanvasElement, dark: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = dark ? '#0e172c' : '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = dark ? 'rgba(125,211,252,0.5)' : 'rgba(37,99,235,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  ctx.fillStyle = dark ? '#7dd3fc' : '#1d4ed8';
  ctx.font = '700 24px "Oxanium", sans-serif';
  ctx.fillText('PROJECT BRIEF · A4 PDF', 36, 56);

  ctx.fillStyle = dark ? 'rgba(226,232,240,0.28)' : 'rgba(15,23,42,0.15)';
  for (let i = 0; i < 8; i++) {
    const w = i % 3 === 0 ? W - 120 : W - 180;
    ctx.fillRect(36, 94 + i * 32, w, 12);
  }
}

function createRadialGlowTexture(innerHex: string, outerRgba: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.28, outerRgba);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlueprintGridTexture(dark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = dark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.09)';
    ctx.lineWidth = 1;
    const minor = size / 8;
    for (let i = 0; i <= 8; i++) {
      const p = i * minor;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.strokeStyle = dark ? 'rgba(125, 211, 252, 0.38)' : 'rgba(37, 99, 235, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(0, 0, size, size);

    // Drafting registration crosshairs
    ctx.fillStyle = dark ? 'rgba(251, 191, 36, 0.85)' : 'rgba(37, 99, 235, 0.5)';
    ctx.fillRect(0, 0, 10, 10);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

function createDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.26, 'rgba(186,230,253,0.88)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const shade = 104 + Math.floor(Math.sin(y * 0.7) * 18 + Math.random() * 26);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
    // Fine anisotropic streaks
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 18 + Math.random() * 64;
      const v = Math.random() > 0.5 ? 168 : 88;
      ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
      ctx.fillRect(x, y, len, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createBeveledSlabGeometry(w: number, h: number, depth: number, radius: number): THREE.ExtrudeGeometry {
  const x = -w / 2;
  const y = -h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + w - radius, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + radius);
  shape.lineTo(x + w, y + h - radius);
  shape.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  shape.lineTo(x + radius, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.024,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function createMessageShardTexture(accentHex: string, dark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 96);
    ctx.fillStyle = dark ? '#0f1b33' : '#ffffff';
    drawRoundedRect(ctx, 4, 4, 120, 88, 14);
    ctx.fill();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 4, 4, 120, 88, 14);
    ctx.stroke();

    // Small header badge dot
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(24, 24, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark ? 'rgba(226,232,240,0.65)' : 'rgba(15,23,42,0.55)';
    ctx.fillRect(40, 20, 56, 8);

    // Mini message text lines
    ctx.fillStyle = dark ? 'rgba(148,163,184,0.55)' : 'rgba(71,85,105,0.45)';
    ctx.fillRect(18, 44, 88, 7);
    ctx.fillRect(18, 58, 72, 7);
    ctx.fillRect(18, 72, 48, 7);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function TechfestScene({
  theme,
  scrollProgress,
  explodeAmount,
  speedMultiplier,
  cameraPreset,
  cameraPresetOverride = false,
  activeChapter = 'hero',
  activePipelineStep = 0,
  compareSplit = 1,
  quoteGuardStatus = 'idle',
  scanPulseKey = 0,
  lightingMood = 'studio',
  xrayMode = false,
  inspectMode = false,
  securityAlert = false,
  demoStage = 5,
  focusedStatus = null,
  paused,
  briefSummary,
  onCoreHoverChange,
  onCardClick,
}: TechfestSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    theme,
    scrollProgress,
    explodeAmount,
    speedMultiplier,
    cameraPreset,
    cameraPresetOverride,
    activeChapter,
    activePipelineStep,
    compareSplit,
    quoteGuardStatus,
    scanPulseKey,
    lightingMood,
    xrayMode,
    inspectMode,
    securityAlert,
    demoStage,
    focusedStatus,
    paused,
    briefSummary,
    onCoreHoverChange,
    onCardClick,
  });
  stateRef.current = {
    theme,
    scrollProgress,
    explodeAmount,
    speedMultiplier,
    cameraPreset,
    cameraPresetOverride,
    activeChapter,
    activePipelineStep,
    compareSplit,
    quoteGuardStatus,
    scanPulseKey,
    lightingMood,
    xrayMode,
    inspectMode,
    securityAlert,
    demoStage,
    focusedStatus,
    paused,
    briefSummary,
    onCoreHoverChange,
    onCardClick,
  };

  // Refs to live procedural canvas textures for zero-rebuild updates
  const texturesRef = useRef<{
    rawCanvas: HTMLCanvasElement;
    rawTex: THREE.CanvasTexture;
    confirmedCanvas: HTMLCanvasElement;
    confirmedTex: THREE.CanvasTexture;
    unclearCanvas: HTMLCanvasElement;
    unclearTex: THREE.CanvasTexture;
    missingCanvas: HTMLCanvasElement;
    missingTex: THREE.CanvasTexture;
    sheetCanvas: HTMLCanvasElement;
    sheetTex: THREE.CanvasTexture;
  } | null>(null);

  // Repaint procedural 3D card faces whenever the live demo preset/text/filter/theme changes
  useEffect(() => {
    const t = texturesRef.current;
    if (!t) return;
    const dark = theme === 'dark';
    paintRawMessageCanvas(t.rawCanvas, briefSummary, dark);
    t.rawTex.needsUpdate = true;

    paintStatusCardCanvas(
      t.confirmedCanvas,
      'CONFIRMED',
      briefSummary.confirmedCount,
      briefSummary.confirmedPreview,
      dark,
      briefSummary.activeFilter === 'CONFIRMED'
    );
    t.confirmedTex.needsUpdate = true;

    paintStatusCardCanvas(
      t.unclearCanvas,
      'UNCLEAR',
      briefSummary.unclearCount,
      briefSummary.unclearPreview,
      dark,
      briefSummary.activeFilter === 'UNCLEAR'
    );
    t.unclearTex.needsUpdate = true;

    paintStatusCardCanvas(
      t.missingCanvas,
      'MISSING',
      briefSummary.missingCount,
      briefSummary.missingPreview,
      dark,
      briefSummary.activeFilter === 'MISSING'
    );
    t.missingTex.needsUpdate = true;

    paintBlueprintSheetCanvas(t.sheetCanvas, dark);
    t.sheetTex.needsUpdate = true;
  }, [briefSummary, theme]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialDark = stateRef.current.theme === 'dark';
    const darkBgColor = new THREE.Color(0x050a18);
    const lightBgColor = new THREE.Color(0xedf2f8);
    const liveBgColor = (initialDark ? darkBgColor : lightBgColor).clone();
    scene.background = liveBgColor;
    scene.fog = new THREE.FogExp2(initialDark ? 0x050a18 : 0xedf2f8, 0.0155);

    // Studio environment reflections for crisp metallic bevels and optical prism glass
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    camera.position.set(1.2, 1.45, 10.6);

    // 3-Point Warm/Cool Studio Rig + Interactive Cursor Probe Light
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, initialDark ? 1.35 : 1.55);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0d4, 3.2);
    keyLight.position.set(7.5, 12.5, 9.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.radius = 3.5;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      const d = 11;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 2.8);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    const backBounceLight = new THREE.DirectionalLight(0x6366f1, initialDark ? 1.25 : 0.65);
    backBounceLight.position.set(4, 3, -12);
    scene.add(backBounceLight);

    const cursorLight = new THREE.PointLight(0xfde68a, 16, 14, 1.8);
    cursorLight.position.set(0, 0.5, 3);
    scene.add(cursorLight);

    const gatePointLight = new THREE.PointLight(0x38bdf8, 18, 18, 2);
    gatePointLight.position.set(0, 0.35, 0);
    scene.add(gatePointLight);

    // Semantic colored accent rim lights echoing Confirmed (emerald) & Unclear/Missing (amber/rose)
    const emeraldFillLight = new THREE.PointLight(0x10b981, initialDark ? 16 : 9, 14, 1.8);
    emeraldFillLight.position.set(4.5, 2.2, 2.5);
    scene.add(emeraldFillLight);

    const warmFillLight = new THREE.PointLight(0xf59e0b, initialDark ? 11 : 6, 13, 1.8);
    warmFillLight.position.set(4.8, -1.6, 2.2);
    scene.add(warmFillLight);

    const roseFillLight = new THREE.PointLight(0xf43f5e, initialDark ? 10 : 5, 12, 1.8);
    roseFillLight.position.set(-4.2, -1.4, -2.5);
    scene.add(roseFillLight);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    // === PROCEDURAL HIGH-RES CARD TEXTURES (Zero external 404s) ===
    const makeCanvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    const makeTex = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      return trackTex(t);
    };

    const rawCanvas = makeCanvas(768, 460);
    const confirmedCanvas = makeCanvas(640, 250);
    const unclearCanvas = makeCanvas(640, 250);
    const missingCanvas = makeCanvas(640, 250);
    const sheetCanvas = makeCanvas(512, 360);

    paintRawMessageCanvas(rawCanvas, stateRef.current.briefSummary, initialDark);
    paintStatusCardCanvas(
      confirmedCanvas,
      'CONFIRMED',
      stateRef.current.briefSummary.confirmedCount,
      stateRef.current.briefSummary.confirmedPreview,
      initialDark,
      stateRef.current.briefSummary.activeFilter === 'CONFIRMED'
    );
    paintStatusCardCanvas(
      unclearCanvas,
      'UNCLEAR',
      stateRef.current.briefSummary.unclearCount,
      stateRef.current.briefSummary.unclearPreview,
      initialDark,
      stateRef.current.briefSummary.activeFilter === 'UNCLEAR'
    );
    paintStatusCardCanvas(
      missingCanvas,
      'MISSING',
      stateRef.current.briefSummary.missingCount,
      stateRef.current.briefSummary.missingPreview,
      initialDark,
      stateRef.current.briefSummary.activeFilter === 'MISSING'
    );
    paintBlueprintSheetCanvas(sheetCanvas, initialDark);

    const rawTex = makeTex(rawCanvas);
    const confirmedTex = makeTex(confirmedCanvas);
    const unclearTex = makeTex(unclearCanvas);
    const missingTex = makeTex(missingCanvas);
    const sheetTex = makeTex(sheetCanvas);

    texturesRef.current = {
      rawCanvas,
      rawTex,
      confirmedCanvas,
      confirmedTex,
      unclearCanvas,
      unclearTex,
      missingCanvas,
      missingTex,
      sheetCanvas,
      sheetTex,
    };

    // === PROCEDURAL BRUSHED METAL SURFACE GRAIN ===
    const brushedTex = trackTex(createBrushedMetalTexture());
    brushedTex.anisotropy = maxAniso;

    // === PBR MATERIALS ===
    const brushedSteelMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialDark ? 0xa3b3c6 : 0x475569,
        metalness: 0.94,
        roughness: 0.28,
        bumpMap: brushedTex,
        bumpScale: 0.015,
        roughnessMap: brushedTex,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
      })
    );
    const goldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf7c97e,
        metalness: 0.96,
        roughness: 0.16,
        bumpMap: brushedTex,
        bumpScale: 0.008,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      })
    );
    const cyanEmitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0ea5e9,
        emissiveIntensity: initialDark ? 1.5 : 0.7,
        metalness: 0.4,
        roughness: 0.18,
      })
    );
    const emeraldEmitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6ee7b7,
        emissive: 0x10b981,
        emissiveIntensity: initialDark ? 1.75 : 0.88,
        metalness: 0.35,
        roughness: 0.18,
      })
    );
    const amberEmitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: initialDark ? 1.75 : 0.88,
        metalness: 0.35,
        roughness: 0.18,
      })
    );
    const roseEmitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfda4af,
        emissive: 0xf43f5e,
        emissiveIntensity: initialDark ? 1.75 : 0.88,
        metalness: 0.35,
        roughness: 0.18,
      })
    );
    const prismGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialDark ? 0xd0f0ff : 0x60a5fa,
        metalness: 0.08,
        roughness: 0.05,
        ior: 1.75,
        thickness: 1.6,
        transmission: isSoftwareGl ? 0 : 0.85,
        transparent: true,
        opacity: isSoftwareGl ? 0.5 : 0.94,
        attenuationColor: new THREE.Color(0x0284c7),
        attenuationDistance: 2.0,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const sharpEdgeMat = trackMat(
      new THREE.LineBasicMaterial({
        color: initialDark ? 0xbae6fd : 0x1d4ed8,
        transparent: true,
        opacity: initialDark ? 0.82 : 0.55,
      })
    );
    const cardBodyMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialDark ? 0x162238 : 0xdbeafe,
        metalness: 0.72,
        roughness: 0.34,
        bumpMap: brushedTex,
        bumpScale: 0.012,
        clearcoat: 0.78,
        clearcoatRoughness: 0.14,
      })
    );

    // Restrained 3D cursor probe orb (subtle glint without glaring over card text)
    const glowTex = trackTex(createRadialGlowTexture('rgba(254,243,199,0.55)', 'rgba(56,189,248,0.18)'));
    const probeMat = trackMat(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: initialDark ? 0.28 : 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const cursorProbeSprite = new THREE.Sprite(probeMat);
    cursorProbeSprite.scale.set(0.75, 0.75, 1);
    scene.add(cursorProbeSprite);

    // Tactile 3D Spatial Cursor Drone (outer brass gimbal, inner reticle ring, spinning crystal core, crosshair ticks)
    const cursorDroneGroup = new THREE.Group();
    const droneGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf7c97e,
        metalness: 0.94,
        roughness: 0.16,
        emissive: 0xd97706,
        emissiveIntensity: initialDark ? 0.25 : 0.08,
      })
    );
    const droneRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: initialDark ? 1.5 : 0.65,
        transparent: true,
        opacity: 0.92,
      })
    );
    const droneOuterRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.42, 0.018, 10, 48)), droneGoldMat);
    const droneInnerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.26, 0.014, 10, 36)), droneRingMat);
    const droneCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.085, 0)), droneRingMat);
    const droneTickGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.016, 0.016));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(droneTickGeo, droneRingMat);
      tick.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0);
      tick.rotation.z = a;
      droneInnerRing.add(tick);
    }
    const droneShockMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
      })
    );
    const droneShockRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.32, 0.39, 40)), droneShockMat);
    cursorDroneGroup.add(droneOuterRing, droneInnerRing, droneCore, droneShockRing);
    scene.add(cursorDroneGroup);

    // Magnetic Targeting Tether linking the 3D Cursor Drone directly to any hovered stage card or prism
    const droneTetherPts = new Float32Array(6);
    const droneTetherGeo = trackGeo(new THREE.BufferGeometry());
    const droneTetherAttr = new THREE.BufferAttribute(droneTetherPts, 3);
    droneTetherGeo.setAttribute('position', droneTetherAttr);
    const droneTetherMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const droneTetherLine = new THREE.Line(droneTetherGeo, droneTetherMat);
    scene.add(droneTetherLine);

    // 12-node 3D Luminous Comet Trail following the Cursor Drone smoothly through space
    const trailCount = 12;
    const trailGeo = trackGeo(new THREE.OctahedronGeometry(0.045, 0));
    const trailNodes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; pos: THREE.Vector3 }> = [];
    for (let i = 0; i < trailCount; i++) {
      const tmat = trackMat(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x38bdf8 : 0xfde68a,
          transparent: true,
          opacity: Math.max(0.04, (1 - i / trailCount) * (initialDark ? 0.55 : 0.3)),
          blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false,
        })
      );
      const tmesh = new THREE.Mesh(trailGeo, tmat);
      const p = new THREE.Vector3(0, 0.5, 3);
      tmesh.position.copy(p);
      scene.add(tmesh);
      trailNodes.push({ mesh: tmesh, mat: tmat, pos: p });
    }
    let droneShockProgress = 1;
    let prevCursorX = 0;
    let prevCursorY = 0.5;

    // === MASTER 3D PIPELINE STAGE GROUP (Offset slightly right on hero desktop so copy stays clear) ===
    const stageGroup = new THREE.Group();
    stageGroup.position.set(1.15, 0.25, 0);
    scene.add(stageGroup);

    const interactiveTargets: Array<{
      object: THREE.Object3D;
      label: string;
      filter?: 'ALL' | 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
    }> = [];

    // Subtle glass specular overlay so cursor & studio lights catch card faces as true 3D objects
    const cardGlassSheenMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.1,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: initialDark ? 0.1 : 0.14,
        depthWrite: false,
      })
    );

    const addCornerBrackets = (parent: THREE.Group, w: number, h: number, z: number, mat: THREE.Material) => {
      const bGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.045, 0.18));
      const vGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.16, 0.18));
      const sx = w / 2 - 0.04;
      const sy = h / 2 - 0.04;
      for (const cx of [-1, 1]) {
        for (const cy of [-1, 1]) {
          const hb = new THREE.Mesh(bGeo, mat);
          hb.position.set(cx * sx, cy * (sy + 0.02), z);
          const vb = new THREE.Mesh(vGeo, mat);
          vb.position.set(cx * (sx + 0.02), cy * sy, z);
          parent.add(hb, vb);
        }
      }
    };

    // 1. LEFT INPUT: RAW CLIENT MESSAGE SLAB (sculpted thicker 3D chassis + gold corner brackets + glass coat)
    const rawGroup = new THREE.Group();
    const rawBasePos = new THREE.Vector3(-2.65, 0.15, -0.45);
    rawGroup.position.copy(rawBasePos);
    rawGroup.rotation.y = 0.42;

    const rawSlabGeo = trackGeo(createBeveledSlabGeometry(2.74, 1.68, 0.11, 0.12));
    const rawSlab = new THREE.Mesh(rawSlabGeo, cardBodyMat);
    rawSlab.castShadow = !isSoftwareGl;
    rawSlab.receiveShadow = !isSoftwareGl;
    rawGroup.add(rawSlab);

    // Side structural frame ribs for unmistakable 3D thickness from angled orbits
    const rawTrimTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.76, 0.045, 0.17)), cyanEmitMat);
    rawTrimTop.position.y = 0.86;
    const rawTrimBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.76, 0.04, 0.17)), brushedSteelMat);
    rawTrimBot.position.y = -0.86;
    rawGroup.add(rawTrimTop, rawTrimBot);
    addCornerBrackets(rawGroup, 2.74, 1.68, 0, goldMat);

    // Physically lit illuminated glass face (reacts to key light, rim light & cursor spotlight!)
    const rawFaceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: rawTex,
        emissive: 0xffffff,
        emissiveMap: rawTex,
        emissiveIntensity: initialDark ? 0.62 : 0.18,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
      })
    );
    const rawFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.64, 1.58)), rawFaceMat);
    rawFace.position.z = 0.084;
    rawGroup.add(rawFace);
    const rawGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.68, 1.62)), cardGlassSheenMat);
    rawGlass.position.z = 0.087;
    rawGroup.add(rawGlass);

    const rawFaceBack = rawFace.clone();
    rawFaceBack.rotation.y = Math.PI;
    rawFaceBack.position.z = -0.084;
    rawGroup.add(rawFaceBack);

    stageGroup.add(rawGroup);
    interactiveTargets.push({ object: rawSlab, label: 'Raw Client Message', filter: 'ALL' });

    // 2. CENTER: VERIFICATION SCANNER GATE + OPTICAL PRISM
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0.2, 0);

    // Twin machined vertical scanner rails
    const railGeo = trackGeo(new THREE.BoxGeometry(0.11, 3.1, 0.22));
    const railLeft = new THREE.Mesh(railGeo, brushedSteelMat);
    railLeft.position.set(-0.95, 0, 0);
    const railRight = new THREE.Mesh(railGeo, brushedSteelMat);
    railRight.position.set(0.95, 0, 0);
    gateGroup.add(railLeft, railRight);

    // Top & bottom gold crossbars
    const crossGeo = trackGeo(new THREE.BoxGeometry(2.08, 0.12, 0.24));
    const crossTop = new THREE.Mesh(crossGeo, goldMat);
    crossTop.position.set(0, 1.56, 0);
    const crossBot = new THREE.Mesh(crossGeo, goldMat);
    crossBot.position.set(0, -1.56, 0);
    gateGroup.add(crossTop, crossBot);

    // Inner glowing laser rails
    const innerRailGeo = trackGeo(new THREE.BoxGeometry(0.032, 2.86, 0.05));
    const innerRailL = new THREE.Mesh(innerRailGeo, cyanEmitMat);
    innerRailL.position.set(-0.87, 0, 0.05);
    const innerRailR = new THREE.Mesh(innerRailGeo, cyanEmitMat);
    innerRailR.position.set(0.87, 0, 0.05);
    gateGroup.add(innerRailL, innerRailR);

    // Sweeping horizontal scanner beam bar (translates Y inside the gate)
    const scanBeamGroup = new THREE.Group();
    const scanBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.045, 0.1)), cyanEmitMat);
    scanBeamGroup.add(scanBar);
    const scanCurtainMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: initialDark ? 0.18 : 0.14,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const scanCurtain = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.72, 0.52)), scanCurtainMat);
    scanCurtain.position.y = -0.26;
    scanBeamGroup.add(scanCurtain);
    gateGroup.add(scanBeamGroup);

    // Central faceted Quote Verification Prism + top/bottom machined bearing collars + volumetric cone
    const prismGeo = trackGeo(new THREE.OctahedronGeometry(0.72, 0));
    const prism = new THREE.Mesh(prismGeo, prismGlassMat);
    prism.renderOrder = 3;
    prism.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(prismGeo)), sharpEdgeMat));
    gateGroup.add(prism);

    const bearingGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.14, 16));
    const bearingTop = new THREE.Mesh(bearingGeo, goldMat);
    bearingTop.position.set(0, 1.42, 0);
    const bearingBot = new THREE.Mesh(bearingGeo, goldMat);
    bearingBot.rotation.x = Math.PI;
    bearingBot.position.set(0, -1.42, 0);
    gateGroup.add(bearingTop, bearingBot);

    const volConeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: initialDark ? 0.08 : 0.055,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const volCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.45, 2.55, 28, 1, true)), volConeMat);
    volCone.position.set(0, -1.2, 0);
    gateGroup.add(volCone);

    const coreNucleus = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.3, 0)),
      cyanEmitMat
    );
    gateGroup.add(coreNucleus);

    // 2B. GYROSCOPIC VERIFICATION RINGS + INSTANCED CALIBRATION TICKS
    const gyroGroup = new THREE.Group();
    const gyroOuterGeo = trackGeo(new THREE.TorusGeometry(1.38, 0.026, 12, 96));
    const gyroOuter = new THREE.Mesh(gyroOuterGeo, brushedSteelMat);
    const tickCount = 36;
    const tickGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.11, 0.032));
    const gyroTicks = new THREE.InstancedMesh(tickGeo, goldMat, tickCount);
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      _dummyObj.position.set(Math.cos(a) * 1.44, Math.sin(a) * 1.44, 0);
      _dummyObj.rotation.set(0, 0, a - Math.PI / 2);
      const isMajor = i % 3 === 0;
      _dummyObj.scale.set(isMajor ? 1.5 : 0.85, isMajor ? 1.35 : 0.72, 1);
      _dummyObj.updateMatrix();
      gyroTicks.setMatrixAt(i, _dummyObj.matrix);
    }
    gyroTicks.instanceMatrix.needsUpdate = true;
    gyroTicks.computeBoundingSphere();
    gyroOuter.add(gyroTicks);
    gyroGroup.add(gyroOuter);

    const gyroMidGeo = trackGeo(new THREE.TorusGeometry(1.12, 0.02, 10, 72));
    const gyroMid = new THREE.Mesh(gyroMidGeo, goldMat);
    gyroMid.rotation.x = Math.PI / 3;
    gyroGroup.add(gyroMid);

    const gyroInnerGeo = trackGeo(new THREE.TorusGeometry(0.88, 0.018, 10, 64, Math.PI * 1.45));
    const gyroInner = new THREE.Mesh(gyroInnerGeo, cyanEmitMat);
    gyroInner.rotation.y = Math.PI / 4;
    gyroGroup.add(gyroInner);

    gateGroup.add(gyroGroup);

    // 2C. FLOATING 3D SECURITY / CONTRADICTION BEACON above Raw Client Message Slab
    const alertBeaconGroup = new THREE.Group();
    alertBeaconGroup.position.set(0, 1.32, 0.08);
    const alertCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.24, 0)), roseEmitMat);
    alertCore.scale.set(0.85, 1.35, 0.85);
    const alertCageGeo = trackGeo(new THREE.OctahedronGeometry(0.36, 0));
    const alertCage = new THREE.LineSegments(
      trackGeo(new THREE.EdgesGeometry(alertCageGeo)),
      trackMat(new THREE.LineBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.9 }))
    );
    const alertRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.42, 0.016, 8, 40)),
      roseEmitMat
    );
    alertRing.rotation.x = Math.PI / 2;
    alertBeaconGroup.add(alertCore, alertCage, alertRing);
    alertBeaconGroup.scale.setScalar(0.001);
    alertBeaconGroup.visible = false;
    rawGroup.add(alertBeaconGroup);
    interactiveTargets.push({ object: alertCore, label: 'Security Override Isolated', filter: 'ALL' });

    // 2D. ARTICULATED TWIN SCANNER CALIPER ARMS (hinged shoulder → upper arm → elbow → sensor jaw)
    const buildCaliperArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 1.02, 0.05, 0.06);

      const jointGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 16));
      jointGeo.rotateX(Math.PI / 2);
      const shoulderJoint = new THREE.Mesh(jointGeo, goldMat);
      shoulder.add(shoulderJoint);

      const upperArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.09, 0.12)), brushedSteelMat);
      upperArm.position.set(side * 0.23, 0, 0);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(side * 0.46, 0, 0);
      const elbowPin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 14)), goldMat);
      elbowPin.rotation.x = Math.PI / 2;
      elbow.add(elbowPin);

      const foreArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.72, 0.1)), brushedSteelMat);
      foreArm.position.set(0, 0.36, 0);
      elbow.add(foreArm);

      const sensorHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.16)), cyanEmitMat);
      sensorHead.position.set(-side * 0.04, 0.72, 0);
      elbow.add(sensorHead);

      shoulder.add(elbow);
      gateGroup.add(shoulder);
      return { shoulder, elbow, sensorHead };
    };
    const leftCaliper = buildCaliperArm(-1);
    const rightCaliper = buildCaliperArm(1);

    // 2E. ARTICULATED 3-AXIS EVIDENCE ROUTING ARM (aims at Raw Slab, Prism, Active Card, or PDF Stack!)
    const routerTurret = new THREE.Group();
    routerTurret.position.set(0, 1.66, -0.14);
    const turretPedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.16, 18)), brushedSteelMat);
    routerTurret.add(turretPedestal);

    const turretYaw = new THREE.Group();
    turretYaw.position.set(0, 0.12, 0);
    const turretHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.18, 0.28)), goldMat);
    turretYaw.add(turretHead);

    const boomShoulder = new THREE.Group();
    boomShoulder.position.set(0, 0.06, 0);
    const upperBoom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.78, 0.1)), brushedSteelMat);
    upperBoom.position.set(0, 0.39, 0);
    boomShoulder.add(upperBoom);

    const boomElbow = new THREE.Group();
    boomElbow.position.set(0, 0.78, 0);
    const elbowJoint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 14, 14)), goldMat);
    const foreBoom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.72, 0.075)), brushedSteelMat);
    foreBoom.position.set(0, 0.36, 0);
    const emitterTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.095, 0.2, 12)), cyanEmitMat);
    emitterTip.position.set(0, 0.78, 0);
    boomElbow.add(elbowJoint, foreBoom, emitterTip);
    boomShoulder.add(boomElbow);
    turretYaw.add(boomShoulder);
    routerTurret.add(turretYaw);
    gateGroup.add(routerTurret);

    stageGroup.add(gateGroup);
    interactiveTargets.push({ object: prism, label: 'Quote Verification Gate', filter: 'ALL' });

    // Shared beveled rounded-rectangle card body & tracker for physically lit card faces
    const sharedStatusBodyGeo = trackGeo(createBeveledSlabGeometry(2.44, 0.98, 0.1, 0.09));
    const cardFaceMats: THREE.MeshPhysicalMaterial[] = [];

    // 3. RIGHT OUTPUT: 3 SORTED 3D REQUIREMENT BRIEF CARDS
    const buildStatusCard = (
      tex: THREE.CanvasTexture,
      accentMat: THREE.Material,
      basePos: THREE.Vector3,
      label: string,
      filter: 'CONFIRMED' | 'UNCLEAR' | 'MISSING'
    ) => {
      const grp = new THREE.Group();
      grp.position.copy(basePos);
      grp.rotation.y = -0.36;

      const body = new THREE.Mesh(sharedStatusBodyGeo, cardBodyMat);
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      grp.add(body);

      // Luminous accent frame strip along top & subtle rear steel keel for true 3D depth
      const bezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.44, 0.044, 0.15)), accentMat);
      bezel.position.y = 0.51;
      grp.add(bezel);
      const bottomRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.44, 0.032, 0.14)), brushedSteelMat);
      bottomRail.position.y = -0.51;
      grp.add(bottomRail);
      const rearSpine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.62, 0.06)), brushedSteelMat);
      rearSpine.position.set(-0.98, 0, -0.1);
      grp.add(rearSpine);
      addCornerBrackets(grp, 2.44, 0.98, 0, goldMat);

      const faceMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          map: tex,
          emissive: 0xffffff,
          emissiveMap: tex,
          emissiveIntensity: initialDark ? 0.62 : 0.18,
          roughness: 0.16,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          transparent: true,
        })
      );
      cardFaceMats.push(faceMat);
      const face = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.36, 0.9)), faceMat);
      face.position.z = 0.079;
      grp.add(face);
      const sheen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.4, 0.94)), cardGlassSheenMat);
      sheen.position.z = 0.082;
      grp.add(sheen);

      const faceBack = face.clone();
      faceBack.rotation.y = Math.PI;
      faceBack.position.z = -0.079;
      grp.add(faceBack);

      // Bespoke semantic floating 3D emblem on each card's outer right corner
      const emblemGrp = new THREE.Group();
      emblemGrp.position.set(1.36, 0.42, 0.14);
      if (filter === 'CONFIRMED') {
        const sealRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 24)), goldMat);
        sealRim.rotation.x = Math.PI / 2;
        const sealCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.064, 20)), emeraldEmitMat);
        sealCore.rotation.x = Math.PI / 2;
        const checkShape = new THREE.Shape();
        checkShape.moveTo(-0.06, -0.005);
        checkShape.lineTo(-0.015, -0.05);
        checkShape.lineTo(0.065, 0.045);
        checkShape.lineTo(0.045, 0.065);
        checkShape.lineTo(-0.015, -0.01);
        checkShape.lineTo(-0.042, 0.015);
        checkShape.closePath();
        const checkMesh = new THREE.Mesh(
          trackGeo(new THREE.ExtrudeGeometry(checkShape, { depth: 0.025, bevelEnabled: false })),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        checkMesh.position.z = 0.025;
        trackMat(checkMesh.material as THREE.Material);
        const checkBack = checkMesh.clone();
        checkBack.rotation.y = Math.PI;
        checkBack.position.z = -0.025;
        emblemGrp.add(sealRim, sealCore, checkMesh, checkBack);
      } else if (filter === 'UNCLEAR') {
        const ringOuter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.17, 0.024, 10, 28, Math.PI * 1.5)), amberEmitMat);
        const orb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.055, 0)), goldMat);
        orb.position.set(0.17, 0, 0);
        const core = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 10, 10)), amberEmitMat);
        emblemGrp.add(ringOuter, orb, core);
      } else {
        const diamondFrame = new THREE.Mesh(
          trackGeo(new THREE.OctahedronGeometry(0.16, 0)),
          trackMat(new THREE.MeshBasicMaterial({ color: 0xfb7185, wireframe: true, transparent: true, opacity: 0.9 }))
        );
        const diamondCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.078, 0)), roseEmitMat);
        emblemGrp.add(diamondFrame, diamondCore);
      }
      grp.add(emblemGrp);

      stageGroup.add(grp);
      interactiveTargets.push({ object: body, label, filter });
      return { grp, basePos, emblemGrp };
    };

    const cardConfirmed = buildStatusCard(
      confirmedTex,
      emeraldEmitMat,
      new THREE.Vector3(2.85, 1.32, -0.15),
      'Confirmed Requirements',
      'CONFIRMED'
    );
    const cardUnclear = buildStatusCard(
      unclearTex,
      amberEmitMat,
      new THREE.Vector3(3.15, 0.12, 0.15),
      'Unclear Items (Click to inspect)',
      'UNCLEAR'
    );
    const cardMissing = buildStatusCard(
      missingTex,
      roseEmitMat,
      new THREE.Vector3(2.85, -1.08, -0.15),
      'Missing Scope Gaps',
      'MISSING'
    );

    // 3B. TELESCOPING ARTICULATED CARD RACK ARMS (physically link the Gate spine to all 3 Cards!)
    const sharedStrutGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1, 10));
    const buildRackArm = (anchorY: number, mat: THREE.Material) => {
      const strut = new THREE.Mesh(sharedStrutGeo, brushedSteelMat);
      const collar = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 10, 10)), mat);
      collar.position.set(0.95, anchorY, -0.05);
      stageGroup.add(strut, collar);
      return { strut, anchorY };
    };
    const rackConfirmed = buildRackArm(0.95, emeraldEmitMat);
    const rackUnclear = buildRackArm(0.18, amberEmitMat);
    const rackMissing = buildRackArm(-0.62, roseEmitMat);

    // 4. FIBER TRACE CONDUITS + COLLAR CLAMPS + MOVING DATA PACKETS (Raw → Gate → 3 Sorted Cards)
    const conduitCurves: Array<{ curve: THREE.CatmullRomCurve3; bead: THREE.Mesh; speed: number; offset: number }> = [];
    const collarGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 10));
    const addConduit = (pts: THREE.Vector3[], mat: THREE.Material, speed: number, offset: number) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 40, 0.028, 10, false)), mat);
      stageGroup.add(tube);
      const startCollar = new THREE.Mesh(collarGeo, goldMat);
      startCollar.position.copy(pts[0]);
      const endCollar = new THREE.Mesh(collarGeo, goldMat);
      endCollar.position.copy(pts[pts.length - 1]);
      stageGroup.add(startCollar, endCollar);
      const bead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.084, 14, 14)), mat);
      stageGroup.add(bead);
      conduitCurves.push({ curve, bead, speed, offset });
    };

    // Input raw message → Gate
    addConduit(
      [
        new THREE.Vector3(-1.35, 0.35, -0.2),
        new THREE.Vector3(-0.7, 0.45, 0.25),
        new THREE.Vector3(-0.1, 0.2, 0),
      ],
      cyanEmitMat,
      0.55,
      0
    );
    addConduit(
      [
        new THREE.Vector3(-1.35, -0.15, -0.2),
        new THREE.Vector3(-0.7, -0.15, -0.15),
        new THREE.Vector3(-0.1, 0.2, 0),
      ],
      cyanEmitMat,
      0.48,
      0.5
    );

    // Gate → Confirmed / Unclear / Missing
    addConduit(
      [
        new THREE.Vector3(0.2, 0.4, 0),
        new THREE.Vector3(1.1, 1.15, 0.15),
        new THREE.Vector3(1.72, 1.32, -0.05),
      ],
      emeraldEmitMat,
      0.44,
      0.1
    );
    addConduit(
      [
        new THREE.Vector3(0.2, 0.2, 0),
        new THREE.Vector3(1.2, 0.18, 0.22),
        new THREE.Vector3(1.98, 0.12, 0.12),
      ],
      amberEmitMat,
      0.52,
      0.35
    );
    addConduit(
      [
        new THREE.Vector3(0.2, 0.0, 0),
        new THREE.Vector3(1.1, -0.82, 0.15),
        new THREE.Vector3(1.72, -1.08, -0.05),
      ],
      roseEmitMat,
      0.4,
      0.7
    );

    // 4B. CHROMATIC PRISM DISPERSION BEAMS (Single cyan beam enters prism → splits into Emerald / Amber / Rose ribbons!)
    const beamBladeGeo = trackGeo(new THREE.PlaneGeometry(1, 0.24));
    const createDispersionMat = (hex: number, baseOpacity: number) =>
      trackMat(
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: baseOpacity,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        })
      );
    const intakeBeamMat = createDispersionMat(0x38bdf8, initialDark ? 0.24 : 0.13);
    const intakeBeam = new THREE.Mesh(beamBladeGeo, intakeBeamMat);
    const dispConfirmedMat = createDispersionMat(0x34d399, initialDark ? 0.26 : 0.14);
    const dispConfirmedBeam = new THREE.Mesh(beamBladeGeo, dispConfirmedMat);
    const dispUnclearMat = createDispersionMat(0xfbbf24, initialDark ? 0.24 : 0.13);
    const dispUnclearBeam = new THREE.Mesh(beamBladeGeo, dispUnclearMat);
    const dispMissingMat = createDispersionMat(0xfb7185, initialDark ? 0.24 : 0.13);
    const dispMissingBeam = new THREE.Mesh(beamBladeGeo, dispMissingMat);
    stageGroup.add(intakeBeam, dispConfirmedBeam, dispUnclearBeam, dispMissingBeam);

    // 4C. "CHAOS-TO-ORDER" ORBITING MESSAGE SHARDS around Raw Client Slab
    const shardAccents = ['#34d399', '#fbbf24', '#fb7185', '#38bdf8', '#a78bfa'];
    const shardTexList = shardAccents.map((hex) => trackTex(createMessageShardTexture(hex, initialDark)));
    const shardGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.3, 0.025));
    const shardMats = shardTexList.map((t) =>
      trackMat(
        new THREE.MeshPhysicalMaterial({
          map: t,
          emissive: 0xffffff,
          emissiveMap: t,
          emissiveIntensity: initialDark ? 0.42 : 0.08,
          roughness: 0.25,
          metalness: 0.1,
          clearcoat: 0.7,
        })
      )
    );
    const shardCount = 12;
    const messageShards: Array<{
      mesh: THREE.Mesh;
      angle: number;
      radius: number;
      yOff: number;
      speed: number;
      phase: number;
    }> = [];
    for (let i = 0; i < shardCount; i++) {
      const m = new THREE.Mesh(shardGeo, shardMats[i % shardMats.length]);
      stageGroup.add(m);
      messageShards.push({
        mesh: m,
        angle: (i / shardCount) * Math.PI * 2,
        radius: 1.55 + (i % 3) * 0.34,
        yOff: ((i % 5) - 2) * 0.36,
        speed: 0.32 + (i % 4) * 0.09,
        phase: i * 0.85,
      });
    }

    // 4D. CELEBRATORY "CLARITY SPARK" BURST POOL (fires from optical prism on click / scan pulse!)
    const sparkCount = 24;
    const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.068, 0));
    const sparkPalette = [0x34d399, 0x38bdf8, 0xfbbf24, 0xfb7185, 0xfde68a];
    const sparkMeshes: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
      rotSpeed: THREE.Vector3;
    }> = [];
    for (let i = 0; i < sparkCount; i++) {
      const smat = trackMat(
        new THREE.MeshBasicMaterial({
          color: sparkPalette[i % sparkPalette.length],
          transparent: true,
          opacity: 0,
          blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false,
        })
      );
      const smesh = new THREE.Mesh(sparkGeo, smat);
      smesh.visible = false;
      stageGroup.add(smesh);
      sparkMeshes.push({
        mesh: smesh,
        mat: smat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        rotSpeed: new THREE.Vector3(),
      });
    }
    const triggerSparkBurst = () => {
      for (let i = 0; i < sparkCount; i++) {
        const sp = sparkMeshes[i];
        const theta = Math.random() * Math.PI * 2;
        const speed = 2.0 + Math.random() * 2.6;
        sp.mesh.position.set(0, 0.22, 0);
        sp.mesh.visible = true;
        sp.vel.set(
          Math.cos(theta) * speed,
          1.4 + Math.random() * 2.8,
          Math.sin(theta) * speed * 0.75
        );
        sp.rotSpeed.set(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9
        );
        sp.maxLife = 0.7 + Math.random() * 0.55;
        sp.life = sp.maxLife;
      }
    };

    // 5. GROUNDED LAYERED A4 BRIEF PDF STACK beneath the Gate
    const sheetStackGroup = new THREE.Group();
    sheetStackGroup.position.set(0, -2.55, 0);
    const sheetLayers: THREE.Mesh[] = [];
    const sheetFaceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: sheetTex,
        emissive: 0xffffff,
        emissiveMap: sheetTex,
        emissiveIntensity: initialDark ? 0.35 : 0.08,
        roughness: 0.38,
        metalness: 0.04,
        clearcoat: 0.4,
      })
    );
    const sheetGeo = trackGeo(new THREE.BoxGeometry(2.55, 0.048, 1.8));
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        sheetGeo,
        i === 3 ? [cardBodyMat, cardBodyMat, sheetFaceMat, cardBodyMat, cardBodyMat, cardBodyMat] : cardBodyMat
      );
      m.position.y = i * 0.11;
      m.rotation.y = (i - 1.5) * 0.06;
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      sheetStackGroup.add(m);
      sheetLayers.push(m);
    }
    stageGroup.add(sheetStackGroup);
    interactiveTargets.push({ object: sheetLayers[3], label: '11-Section A4 Brief PDF', filter: 'ALL' });

    // 5A. ARTICULATED PDF VERIFICATION STAMP PRESS (twin pistons lower when brief finishes verifying!)
    const stampPressGroup = new THREE.Group();
    stampPressGroup.position.set(0, -1.78, 0);
    const pressPlaten = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.06, 0.28)), brushedSteelMat);
    const pressStampSeal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 24)), emeraldEmitMat);
    pressStampSeal.position.y = -0.05;
    const pistonGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.92, 10));
    const pistonL = new THREE.Mesh(pistonGeo, goldMat);
    pistonL.position.set(-0.74, 0.48, 0);
    const pistonR = new THREE.Mesh(pistonGeo, goldMat);
    pistonR.position.set(0.74, 0.48, 0);
    stampPressGroup.add(pressPlaten, pressStampSeal, pistonL, pistonR);
    stageGroup.add(stampPressGroup);

    // 5B. DYNAMIC 3D READINESS PEDESTAL RINGS (visualizes live Confirmed / Unclear / Missing ratios!)
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0, -2.62, 0);
    const pedBaseRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.98, 0.032, 10, 96)),
      brushedSteelMat
    );
    pedBaseRing.rotation.x = Math.PI / 2;
    pedestalGroup.add(pedBaseRing);

    const pedArcConfirmed = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.16, 0.052, 12, 64, Math.PI * 0.65)),
      emeraldEmitMat
    );
    pedArcConfirmed.rotation.x = -Math.PI / 2;
    const pedArcUnclear = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.16, 0.052, 12, 64, Math.PI * 0.65)),
      amberEmitMat
    );
    pedArcUnclear.rotation.x = -Math.PI / 2;
    const pedArcMissing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.16, 0.052, 12, 64, Math.PI * 0.65)),
      roseEmitMat
    );
    pedArcMissing.rotation.x = -Math.PI / 2;
    pedestalGroup.add(pedArcConfirmed, pedArcUnclear, pedArcMissing);
    stageGroup.add(pedestalGroup);

    // 5C. DYNAMIC HOLOGRAPHIC EVIDENCE LASER BEAM (Raw → Prism → Focused Status Card)
    const beamPoints = new Float32Array(9);
    const beamGeo = trackGeo(new THREE.BufferGeometry());
    const beamAttr = new THREE.BufferAttribute(beamPoints, 3);
    beamGeo.setAttribute('position', beamAttr);
    const beamLineMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
      })
    );
    const evidenceBeam = new THREE.Line(beamGeo, beamLineMat);
    evidenceBeam.frustumCulled = false;
    stageGroup.add(evidenceBeam);

    const beamLockRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.42, 0.018, 8, 36)),
      emeraldEmitMat
    );
    beamLockRing.visible = false;
    stageGroup.add(beamLockRing);

    // Expanding Scan Pulse Ring on Floor (triggers on click / app actions)
    const pulseRingGeo = trackGeo(new THREE.RingGeometry(0.9, 1.02, 84));
    const pulseRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.set(1.15, -2.72, 0);
    scene.add(pulseRing);

    // Secondary Click-Location Floor Ripple
    const clickRippleMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const clickRipple = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.28, 0.36, 48)), clickRippleMat);
    clickRipple.rotation.x = -Math.PI / 2;
    clickRipple.position.set(0, -2.71, 0);
    scene.add(clickRipple);

    // Rising Holographic Scan Chamber Rings cycling softly up through the optical prism
    const chamberRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
    const chamberRingGeo = trackGeo(new THREE.TorusGeometry(1.75, 0.018, 8, 64));
    for (let i = 0; i < 3; i++) {
      const cmat = trackMat(
        new THREE.MeshBasicMaterial({
          color: i === 1 ? 0x34d399 : 0x38bdf8,
          transparent: true,
          opacity: initialDark ? 0.28 : 0.14,
          blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false,
        })
      );
      const cmesh = new THREE.Mesh(chamberRingGeo, cmat);
      cmesh.rotation.x = Math.PI / 2;
      stageGroup.add(cmesh);
      chamberRings.push({ mesh: cmesh, mat: cmat, phase: i / 3 });
    }

    // Floating Specular Crystal Bokeh Dust (26 tumbling micro-octahedrons catching studio lights)
    const bokehCount = 26;
    const bokehGeo = trackGeo(new THREE.OctahedronGeometry(0.08, 0));
    const bokehMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialDark ? 0xe0f2fe : 0x60a5fa,
        metalness: 0.35,
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: initialDark ? 0.48 : 0.32,
      })
    );
    const bokehMesh = new THREE.InstancedMesh(bokehGeo, bokehMat, bokehCount);
    const bokehMeta: Array<{ x: number; y: number; z: number; speed: number; phase: number; scale: number }> = [];
    for (let i = 0; i < bokehCount; i++) {
      bokehMeta.push({
        x: (Math.random() - 0.45) * 16,
        y: (Math.random() - 0.35) * 7,
        z: -4.2 + Math.random() * 8.4,
        speed: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        scale: 0.55 + Math.random() * 1.15,
      });
    }
    scene.add(bokehMesh);

    // 5D. INSTANCED ARCHITECTURAL DATA MONOLITHS (28 horizon towers rippling on scan pulses!)
    const monolithCount = 28;
    const monolithGeo = trackGeo(new THREE.BoxGeometry(0.42, 1, 0.42));
    monolithGeo.translate(0, 0.5, 0); // pivot at bottom-center so pillars sit flush on floor
    const monolithMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialDark ? 0x1e293b : 0xcbd5e1,
        metalness: 0.72,
        roughness: 0.34,
        transparent: true,
        opacity: initialDark ? 0.55 : 0.48,
      })
    );
    const monoliths = new THREE.InstancedMesh(monolithGeo, monolithMat, monolithCount);
    const monolithMeta: Array<{ x: number; z: number; baseH: number; phase: number; angle: number }> = [];
    for (let i = 0; i < monolithCount; i++) {
      const angle = (i / monolithCount) * Math.PI * 2;
      const radius = 12.2 + (i % 3) * 2.2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 3.5;
      const baseH = 0.8 + ((i * 37) % 10) * 0.28;
      const phase = i * 0.45;
      monolithMeta.push({ x, z, baseH, phase, angle });

      _dummyObj.position.set(x, -2.8, z);
      _dummyObj.rotation.set(0, -angle, 0);
      _dummyObj.scale.set(1, baseH, 1);
      _dummyObj.updateMatrix();
      monoliths.setMatrixAt(i, _dummyObj.matrix);

      if (i % 3 === 0) _instanceColor.setHex(0x34d399);
      else if (i % 3 === 1) _instanceColor.setHex(0x38bdf8);
      else _instanceColor.setHex(0xfbbf24);
      monoliths.setColorAt(i, _instanceColor);
    }
    monoliths.instanceMatrix.needsUpdate = true;
    if (monoliths.instanceColor) monoliths.instanceColor.needsUpdate = true;
    monoliths.computeBoundingSphere();
    scene.add(monoliths);

    // Tiered Machined Studio Plinth + 4 Angled Spotlight Pylons anchoring the 3D pipeline flush onto the floor
    const plinthGroup = new THREE.Group();
    const plinthMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialDark ? 0x0f1a30 : 0xe2e8f0,
        metalness: 0.78,
        roughness: 0.3,
        bumpMap: brushedTex,
        bumpScale: 0.014,
        clearcoat: 0.8,
        clearcoatRoughness: 0.16,
      })
    );
    const plinthLower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.65, 5.05, 0.16, 8)), plinthMat);
    plinthLower.position.set(0, -2.72, 0);
    plinthLower.receiveShadow = !isSoftwareGl;
    const plinthUpper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.25, 3.55, 0.12, 8)), brushedSteelMat);
    plinthUpper.position.set(0, -2.59, 0);
    plinthUpper.receiveShadow = !isSoftwareGl;
    const plinthRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.46, 0.028, 10, 8)), cyanEmitMat);
    plinthRim.rotation.x = Math.PI / 2;
    plinthRim.position.set(0, -2.53, 0);
    const plinthOuterGlow = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.85, 0.022, 8, 8)), goldMat);
    plinthOuterGlow.rotation.x = Math.PI / 2;
    plinthOuterGlow.position.set(0, -2.65, 0);
    plinthGroup.add(plinthLower, plinthUpper, plinthRim, plinthOuterGlow);

    // 4 machined perimeter spotlight bollards aimed inward toward the optical prism
    const pylonPostGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.095, 0.56, 12));
    const pylonHeadGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.11, 0.22));
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(angle) * 4.15;
      const pz = Math.sin(angle) * 4.15;
      const pylon = new THREE.Group();
      pylon.position.set(px, -2.64, pz);
      pylon.lookAt(0, 0.1, 0);
      const post = new THREE.Mesh(pylonPostGeo, brushedSteelMat);
      post.position.y = 0.28;
      post.castShadow = !isSoftwareGl;
      const head = new THREE.Mesh(pylonHeadGeo, goldMat);
      head.position.set(0, 0.58, 0.04);
      const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.06, 14)), cyanEmitMat);
      lens.position.set(0, 0.58, 0.155);
      pylon.add(post, head, lens);
      plinthGroup.add(pylon);
    }
    stageGroup.add(plinthGroup);

    // Distant floating architectural halo ring behind the stage for strong foreground/background depth parallax
    const depthHaloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialDark ? 0x1e3a5f : 0x93c5fd,
        metalness: 0.82,
        roughness: 0.28,
        emissive: 0x0ea5e9,
        emissiveIntensity: initialDark ? 0.35 : 0.08,
        transparent: true,
        opacity: initialDark ? 0.52 : 0.26,
      })
    );
    const depthHalo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(6.2, 0.06, 14, 96)), depthHaloMat);
    depthHalo.position.set(0.8, 0.3, -5.2);
    scene.add(depthHalo);

    // Architectural Drafting Astrolabe & Constellation Nodes orbiting inside the depth halo
    const astrolabeGroup = new THREE.Group();
    astrolabeGroup.position.set(0.8, 0.3, -5.35);
    const astrolabeRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.9, 0.025, 10, 96)), goldMat);
    astrolabeGroup.add(astrolabeRing);
    const astroTickCount = 24;
    const astroTickGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.28, 0.03));
    const astroTicks = new THREE.InstancedMesh(astroTickGeo, goldMat, astroTickCount);
    for (let i = 0; i < astroTickCount; i++) {
      const a = (i / astroTickCount) * Math.PI * 2;
      _dummyObj.position.set(Math.cos(a) * 5.15, Math.sin(a) * 5.15, 0);
      _dummyObj.rotation.set(0, 0, a - Math.PI / 2);
      _dummyObj.scale.set(1, i % 3 === 0 ? 1.55 : 0.72, 1);
      _dummyObj.updateMatrix();
      astroTicks.setMatrixAt(i, _dummyObj.matrix);
    }
    astroTicks.instanceMatrix.needsUpdate = true;
    astrolabeGroup.add(astroTicks);

    // Faint constellation filaments connecting orbiting diamond nodes
    const nodeCount = 16;
    const nodePositions = new Float32Array(nodeCount * 2 * 3);
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.095, 0));
    const nodeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: initialDark ? 0x7dd3fc : 0x2563eb,
        transparent: true,
        opacity: initialDark ? 0.6 : 0.32,
      })
    );
    const nodeCoords: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const a = (i / nodeCount) * Math.PI * 2;
      const r = i % 2 === 0 ? 5.65 : 6.75;
      const p = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, (i % 3 - 1) * 0.35);
      nodeCoords.push(p);
      const nodeMesh = new THREE.Mesh(nodeGeo, nodeMat);
      nodeMesh.position.copy(p);
      astrolabeGroup.add(nodeMesh);
    }
    for (let i = 0; i < nodeCount; i++) {
      const a = nodeCoords[i];
      const b = nodeCoords[(i + 1) % nodeCount];
      nodePositions[i * 6] = a.x;
      nodePositions[i * 6 + 1] = a.y;
      nodePositions[i * 6 + 2] = a.z;
      nodePositions[i * 6 + 3] = b.x;
      nodePositions[i * 6 + 4] = b.y;
      nodePositions[i * 6 + 5] = b.z;
    }
    const constellationGeo = trackGeo(new THREE.BufferGeometry());
    constellationGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    const constellationMat = trackMat(
      new THREE.LineBasicMaterial({
        color: initialDark ? 0x38bdf8 : 0x3b82f6,
        transparent: true,
        opacity: initialDark ? 0.24 : 0.16,
      })
    );
    astrolabeGroup.add(new THREE.LineSegments(constellationGeo, constellationMat));
    scene.add(astrolabeGroup);

    // Solid Satin Studio Floor Disk receiving crisp shadows directly beneath the drafting grid
    const floorDiskMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialDark ? 0x070d1d : 0xdce6f3,
        metalness: 0.22,
        roughness: 0.42,
        clearcoat: 0.45,
        clearcoatRoughness: 0.35,
      })
    );
    const floorDisk = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(24, 64)), floorDiskMat);
    floorDisk.rotation.x = -Math.PI / 2;
    floorDisk.position.y = -2.81;
    floorDisk.receiveShadow = !isSoftwareGl;
    scene.add(floorDisk);

    // Blueprint Drafting Floor Grid
    const gridTex = trackTex(createBlueprintGridTexture(initialDark));
    gridTex.anisotropy = maxAniso;
    const floorGridMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: gridTex,
        transparent: true,
        opacity: initialDark ? 0.72 : 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const floorGrid = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(124, 124)), floorGridMat);
    floorGrid.rotation.x = -Math.PI / 2;
    floorGrid.position.y = -2.8;
    scene.add(floorGrid);

    // Soft ambient radial shadow under stage
    const shadowTex = trackTex(createRadialGlowTexture('rgba(0,0,0,0.68)', 'rgba(0,0,0,0.18)'));
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: initialDark ? 0.58 : 0.25,
        depthWrite: false,
      })
    );
    const floorShadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14, 11)), shadowMat);
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.set(1.15, -2.78, 0);
    scene.add(floorShadow);

    // Volumetric Atmospheric Sky Dome Shader (smooth zenith -> horizon glow + subtle aurora drift)
    const skyUniforms = {
      uTopColor: { value: new THREE.Color(initialDark ? 0x030714 : 0xdbeafe) },
      uMidColor: { value: new THREE.Color(initialDark ? 0x071329 : 0xeef4fb) },
      uHorizonColor: { value: new THREE.Color(initialDark ? 0x0d2240 : 0xf8fbff) },
      uAccentColor: { value: new THREE.Color(initialDark ? 0x0ea5e9 : 0x60a5fa) },
      uTime: { value: 0 },
      uAurora: { value: initialDark ? 1.0 : 0.22 },
    };
    const skyDomeMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uAccentColor;
          uniform float uTime;
          uniform float uAurora;
          varying vec3 vWorldDir;
          void main() {
            float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
            float horizonMask = smoothstep(0.46, 0.9, 1.0 - abs(vWorldDir.y * 1.45));
            vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.42, 0.68, h));
            col = mix(col, uTopColor, smoothstep(0.62, 0.98, h));
            float waveA = sin(vWorldDir.x * 3.8 + uTime * 0.22) * cos(vWorldDir.z * 2.6 - uTime * 0.16);
            float waveB = sin(vWorldDir.x * 6.5 - vWorldDir.z * 4.2 + uTime * 0.14);
            float auroraBand = smoothstep(0.05, 0.52, vWorldDir.y) * smoothstep(0.82, 0.16, vWorldDir.y);
            float ribbon = pow(clamp(0.5 + 0.5 * (waveA * 0.65 + waveB * 0.35), 0.0, 1.0), 3.0);
            col += uAccentColor * (horizonMask * 0.16 * uAurora + auroraBand * ribbon * 0.14 * uAurora);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(72, 32, 24)), skyDomeMat);
    scene.add(skyDome);

    // Subtle Floor Reflection Pool echoing the active Scanner Gate color
    const poolTex = trackTex(createRadialGlowTexture('rgba(255,255,255,0.45)', 'rgba(255,255,255,0.0)'));
    const reflectionPoolMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: poolTex,
        color: 0x0ea5e9,
        transparent: true,
        opacity: initialDark ? 0.22 : 0.12,
        blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
      })
    );
    const reflectionPool = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(6.8, 64)), reflectionPoolMat);
    reflectionPool.rotation.x = -Math.PI / 2;
    reflectionPool.position.set(0.2, -2.79, 0);
    scene.add(reflectionPool);

    // Sleek 3D Workflow Track Rail & Luminous Step Checkpoints spanning Intake -> Extract -> Verify -> Ready
    const workflowTrackGroup = new THREE.Group();
    workflowTrackGroup.position.set(0, -2.28, 0.08);
    const railLength = 6.9;
    const trackRailGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, railLength, 10));
    trackRailGeo.rotateZ(Math.PI / 2);
    const railFront = new THREE.Mesh(trackRailGeo, brushedSteelMat);
    railFront.position.set(-0.08, 0, 0.14);
    const railBack = new THREE.Mesh(trackRailGeo, brushedSteelMat);
    railBack.position.set(-0.08, 0, -0.14);
    const railBedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialDark ? 0x0b1224 : 0xcbd5e1,
        metalness: 0.65,
        roughness: 0.38,
      })
    );
    const railBed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(railLength + 0.16, 0.04, 0.24)), railBedMat);
    railBed.position.set(-0.08, -0.025, 0);
    const railCoreLineMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: initialDark ? 1.15 : 0.45,
        roughness: 0.2,
      })
    );
    const railCoreLine = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(railLength - 0.1, 0.016, 0.045)),
      railCoreLineMat
    );
    railCoreLine.position.set(-0.08, 0.002, 0);
    workflowTrackGroup.add(railBed, railFront, railBack, railCoreLine);

    const checkpointXs = [-3.05, -1.2, 0.0, 2.75];
    const checkpointBaseGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.06, 16));
    const checkpointRingGeo = trackGeo(new THREE.TorusGeometry(0.17, 0.022, 8, 24));
    checkpointRingGeo.rotateX(Math.PI / 2);
    const checkpointNodes: Array<{
      x: number;
      ring: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
    }> = [];
    for (let i = 0; i < checkpointXs.length; i++) {
      const cx = checkpointXs[i];
      const base = new THREE.Mesh(checkpointBaseGeo, brushedSteelMat);
      base.position.set(cx, 0.01, 0);
      const cHex = i === 3 ? 0x10b981 : i === 2 ? 0xf59e0b : 0x38bdf8;
      const cMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: cHex,
          emissive: cHex,
          emissiveIntensity: initialDark ? 0.85 : 0.35,
          roughness: 0.2,
          metalness: 0.35,
        })
      );
      const ring = new THREE.Mesh(checkpointRingGeo, cMat);
      ring.position.set(cx, 0.055, 0);
      workflowTrackGroup.add(base, ring);
      checkpointNodes.push({ x: cx, ring, mat: cMat });
    }

    // Animated Workflow Energy Shuttle gliding between pipeline checkpoints
    const shuttleGroup = new THREE.Group();
    shuttleGroup.position.set(checkpointXs[0], 0.08, 0);
    const shuttleBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.075, 0.19)), goldMat);
    const shuttleBeaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: initialDark ? 0.9 : 0.65,
        blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const shuttleBeacon = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.085, 0)), shuttleBeaconMat);
    shuttleBeacon.position.y = 0.095;
    shuttleGroup.add(shuttleBody, shuttleBeacon);
    workflowTrackGroup.add(shuttleGroup);
    stageGroup.add(workflowTrackGroup);

    // Cursor-reactive Verification Motes (quiet atmospheric depth)
    const dotTex = trackTex(createDotTexture());
    const moteCount = 140;
    const moteBase = new Float32Array(moteCount * 3);
    const moteCur = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const x = (Math.random() - 0.42) * 14;
      const y = (Math.random() - 0.4) * 6.5;
      const z = (Math.random() - 0.5) * 9;
      moteBase[i * 3] = x;
      moteBase[i * 3 + 1] = y;
      moteBase[i * 3 + 2] = z;
      moteCur[i * 3] = x;
      moteCur[i * 3 + 1] = y;
      moteCur[i * 3 + 2] = z;
    }
    const moteGeo = trackGeo(new THREE.BufferGeometry());
    const moteAttr = new THREE.BufferAttribute(moteCur, 3);
    moteGeo.setAttribute('position', moteAttr);
    const moteMat = trackMat(
      new THREE.PointsMaterial({
        map: dotTex,
        size: 0.16,
        transparent: true,
        opacity: initialDark ? 0.42 : 0.16,
        depthWrite: false,
        blending: initialDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        color: initialDark ? 0xbae6fd : 0x2563eb,
      })
    );
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // === POINTER, RAYCASTING, DRAG-ORBIT & CLICK ACTIONS ===
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const mouseNdc = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    let lastRaycast = 0;
    let hoveredTarget: { label: string; filter?: 'ALL' | 'CONFIRMED' | 'UNCLEAR' | 'MISSING' } | null = null;
    let pulseProgress = 1;
    let clickRippleProgress = 1;
    let burstSpeed = 0;
    let pointerDownAt = 0;
    let pointerMovedDist = 0;

    let isDragging = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let dragYaw = 0;
    let dragPitch = 0;
    let dragYawTarget = 0;
    let dragPitchTarget = 0;
    let zoomOffset = 0;
    let zoomOffsetTarget = 0;

    const isUiElement = (el: EventTarget | null) =>
      el instanceof Element && Boolean(el.closest('button, a, input, textarea, select, [role="button"], label'));

    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
      mouseNdc.set(pointer.tx, -pointer.ty);

      if (isDragging) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        pointerMovedDist += Math.abs(dx) + Math.abs(dy);
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        const maxYaw = stateRef.current.inspectMode ? Math.PI * 2 : 0.95;
        dragYawTarget = stateRef.current.inspectMode
          ? dragYawTarget - dx * 0.007
          : THREE.MathUtils.clamp(dragYawTarget - dx * 0.0055, -maxYaw, maxYaw);
        dragPitchTarget = THREE.MathUtils.clamp(
          dragPitchTarget + dy * 0.0045,
          stateRef.current.inspectMode ? -0.6 : -0.4,
          stateRef.current.inspectMode ? 0.95 : 0.65
        );
      }

      const now = performance.now();
      if (now - lastRaycast > 45 && !isDragging) {
        lastRaycast = now;
        raycaster.setFromCamera(mouseNdc, camera);

        camera.getWorldDirection(_planeNormal).negate();
        _rayOriginPlane.setFromNormalAndCoplanarPoint(_planeNormal, stageGroup.position);
        if (raycaster.ray.intersectPlane(_rayOriginPlane, _cursorTargetWorld)) {
          _cursorTargetWorld.x = THREE.MathUtils.clamp(_cursorTargetWorld.x, -6, 8);
          _cursorTargetWorld.y = THREE.MathUtils.clamp(_cursorTargetWorld.y, -2.4, 4.4);
          _cursorTargetWorld.z = THREE.MathUtils.clamp(_cursorTargetWorld.z, -5, 5);
        }

        let found: { label: string; filter?: 'ALL' | 'CONFIRMED' | 'UNCLEAR' | 'MISSING' } | null = null;
        for (const t of interactiveTargets) {
          if (raycaster.intersectObject(t.object, false).length > 0) {
            found = { label: t.label, filter: t.filter };
            break;
          }
        }
        if ((found?.label ?? null) !== (hoveredTarget?.label ?? null)) {
          hoveredTarget = found;
          stateRef.current.onCoreHoverChange?.(found ? found.label : null);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isUiElement(e.target)) return;
      isDragging = true;
      pointerDownAt = performance.now();
      pointerMovedDist = 0;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      pulseProgress = 0;
      burstSpeed = 2.0;
      droneShockProgress = 0;
      triggerSparkBurst();

      // Spawn a 3D click ripple directly at the ground plane intersection point
      mouseNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(mouseNdc, camera);
      if (raycaster.ray.intersectPlane(_floorPlane, _clickFloorPt)) {
        clickRipple.position.set(
          THREE.MathUtils.clamp(_clickFloorPt.x, -12, 12),
          -2.71,
          THREE.MathUtils.clamp(_clickFloorPt.z, -12, 12)
        );
        clickRippleProgress = 0;
      }
    };

    const onPointerUp = () => {
      if (isDragging && pointerMovedDist < 8 && performance.now() - pointerDownAt < 350 && hoveredTarget?.filter) {
        stateRef.current.onCardClick?.(hoveredTarget.filter);
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (!stateRef.current.inspectMode) return;
      if (isUiElement(e.target)) return;
      zoomOffsetTarget = THREE.MathUtils.clamp(zoomOffsetTarget + e.deltaY * 0.008, -4.8, 5.2);
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (isUiElement(e.target)) return;
      dragYawTarget = 0;
      dragPitchTarget = 0;
      zoomOffsetTarget = 0;
      pulseProgress = 0;
      burstSpeed = 2.2;
      triggerSparkBurst();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('dblclick', onDoubleClick);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Theme & Lighting Mood switching without recreating WebGL context
    let activeTheme = initialDark;
    let activeMood: LightingMood = stateRef.current.lightingMood;
    let activeXray = stateRef.current.xrayMode;

    // Smooth animated mood & lighting targets (melted every frame in tick() instead of hard snapping)
    const _targetBgColor = liveBgColor.clone();
    const _targetKeyColor = keyLight.color.clone();
    const _targetRimColor = rimLight.color.clone();
    const _targetHemiColor = hemiLight.color.clone();
    const _targetBounceColor = backBounceLight.color.clone();
    const _targetFloorDiskColor = floorDiskMat.color.clone();
    const _targetSkyTop = skyUniforms.uTopColor.value.clone();
    const _targetSkyMid = skyUniforms.uMidColor.value.clone();
    const _targetSkyHorizon = skyUniforms.uHorizonColor.value.clone();
    const _targetSkyAccent = skyUniforms.uAccentColor.value.clone();
    let _targetAurora = skyUniforms.uAurora.value;
    let _targetHemiInt = hemiLight.intensity;
    let _targetEmeraldInt = emeraldFillLight.intensity;
    let _targetWarmInt = warmFillLight.intensity;
    let _targetBounceInt = backBounceLight.intensity;
    let _targetRoseInt = roseFillLight.intensity;

    const applyMoodAndTheme = (dark: boolean, mood: LightingMood, snapImmediate = false) => {
      const bgHex =
        mood === 'blueprint'
          ? dark ? 0x041126 : 0xe4eefc
          : mood === 'amber'
            ? dark ? 0x100b06 : 0xf6f0e6
            : dark ? 0x050a18 : 0xedf2f8;
      _targetBgColor.setHex(bgHex);

      if (mood === 'blueprint') {
        _targetKeyColor.setHex(0x93c5fd);
        _targetRimColor.setHex(0x38bdf8);
        _targetHemiColor.setHex(0x60a5fa);
        _targetBounceColor.setHex(0x38bdf8);
        _targetHemiInt = dark ? 1.55 : 1.65;
        _targetEmeraldInt = dark ? 10 : 6;
        _targetWarmInt = dark ? 4 : 3;
        _targetSkyTop.setHex(dark ? 0x020b1f : 0xcfe2fb);
        _targetSkyMid.setHex(dark ? 0x061b3a : 0xe3eefc);
        _targetSkyHorizon.setHex(dark ? 0x0b2d59 : 0xf2f7ff);
        _targetSkyAccent.setHex(dark ? 0x38bdf8 : 0x2563eb);
      } else if (mood === 'amber') {
        _targetKeyColor.setHex(0xfde68a);
        _targetRimColor.setHex(0xf59e0b);
        _targetHemiColor.setHex(0xfcd34d);
        _targetBounceColor.setHex(0xf59e0b);
        _targetHemiInt = dark ? 1.25 : 1.45;
        _targetEmeraldInt = dark ? 12 : 7;
        _targetWarmInt = dark ? 18 : 10;
        _targetSkyTop.setHex(dark ? 0x0c0704 : 0xede2cf);
        _targetSkyMid.setHex(dark ? 0x1c1208 : 0xf5ede0);
        _targetSkyHorizon.setHex(dark ? 0x2f1d0d : 0xfdf8ef);
        _targetSkyAccent.setHex(dark ? 0xf59e0b : 0xd97706);
      } else {
        _targetKeyColor.setHex(0xffe7bd);
        _targetRimColor.setHex(0x38bdf8);
        _targetHemiColor.setHex(0x93c5fd);
        _targetBounceColor.setHex(0x6366f1);
        _targetHemiInt = dark ? 1.3 : 1.5;
        _targetEmeraldInt = dark ? 16 : 9;
        _targetWarmInt = dark ? 11 : 6;
        _targetSkyTop.setHex(dark ? 0x030714 : 0xd5e6fb);
        _targetSkyMid.setHex(dark ? 0x071329 : 0xeaf2fb);
        _targetSkyHorizon.setHex(dark ? 0x0e2342 : 0xf7fbff);
        _targetSkyAccent.setHex(dark ? 0x38bdf8 : 0x3b82f6);
      }
      _targetAurora = dark ? 1.0 : 0.24;
      _targetBounceInt = dark ? 1.25 : 0.65;
      _targetRoseInt = dark ? 10 : 5;
      _targetFloorDiskColor.setHex(
        mood === 'blueprint'
          ? dark ? 0x05142d : 0xd6e6fa
          : mood === 'amber'
            ? dark ? 0x160e07 : 0xeee3d2
            : dark ? 0x070d1d : 0xdce6f3
      );

      if (snapImmediate) {
        liveBgColor.copy(_targetBgColor);
        if (scene.fog instanceof THREE.FogExp2) scene.fog.color.copy(_targetBgColor);
        keyLight.color.copy(_targetKeyColor);
        rimLight.color.copy(_targetRimColor);
        hemiLight.color.copy(_targetHemiColor);
        backBounceLight.color.copy(_targetBounceColor);
        hemiLight.intensity = _targetHemiInt;
        emeraldFillLight.intensity = _targetEmeraldInt;
        warmFillLight.intensity = _targetWarmInt;
        backBounceLight.intensity = _targetBounceInt;
        roseFillLight.intensity = _targetRoseInt;
        floorDiskMat.color.copy(_targetFloorDiskColor);
        skyUniforms.uTopColor.value.copy(_targetSkyTop);
        skyUniforms.uMidColor.value.copy(_targetSkyMid);
        skyUniforms.uHorizonColor.value.copy(_targetSkyHorizon);
        skyUniforms.uAccentColor.value.copy(_targetSkyAccent);
        skyUniforms.uAurora.value = _targetAurora;
      }

      brushedSteelMat.color.setHex(dark ? 0x94a3b8 : 0x475569);
      railBedMat.color.setHex(dark ? 0x0b1224 : 0xcbd5e1);
      cardBodyMat.color.setHex(dark ? 0x111a2e : 0xdbeafe);
      plinthMat.color.setHex(dark ? 0x0d1628 : 0xe2e8f0);
      cardGlassSheenMat.opacity = dark ? 0.1 : 0.14;
      volConeMat.opacity = dark ? 0.08 : 0.05;
      cyanEmitMat.emissiveIntensity = dark ? 1.65 : 0.82;
      emeraldEmitMat.emissiveIntensity = dark ? 1.75 : 0.88;
      amberEmitMat.emissiveIntensity = dark ? 1.75 : 0.88;
      roseEmitMat.emissiveIntensity = dark ? 1.75 : 0.88;
      rawFaceMat.emissiveIntensity = dark ? 0.62 : 0.18;
      for (const fm of cardFaceMats) {
        fm.emissiveIntensity = dark ? 0.62 : 0.18;
      }
      sheetFaceMat.emissiveIntensity = dark ? 0.35 : 0.08;
      const poolBlend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      reflectionPoolMat.blending = poolBlend;
      reflectionPoolMat.opacity = dark ? 0.24 : 0.13;
      reflectionPoolMat.needsUpdate = true;
      shuttleBeaconMat.blending = poolBlend;
      shuttleBeaconMat.opacity = dark ? 0.92 : 0.68;
      shuttleBeaconMat.needsUpdate = true;
      depthHaloMat.color.setHex(
        mood === 'amber'
          ? dark ? 0x78350f : 0xfcd34d
          : dark ? 0x1e3a5f : 0x93c5fd
      );
      depthHaloMat.emissive.setHex(mood === 'amber' ? 0xf59e0b : 0x0ea5e9);
      depthHaloMat.emissiveIntensity = dark ? 0.35 : 0.08;
      depthHaloMat.opacity = dark ? 0.52 : 0.26;
      nodeMat.color.setHex(mood === 'amber' ? (dark ? 0xfde68a : 0xd97706) : (dark ? 0x7dd3fc : 0x2563eb));
      nodeMat.opacity = dark ? 0.6 : 0.32;
      constellationMat.color.setHex(mood === 'amber' ? 0xf59e0b : (dark ? 0x38bdf8 : 0x3b82f6));
      constellationMat.opacity = dark ? 0.24 : 0.16;
      for (const sm of shardMats) {
        sm.emissiveIntensity = dark ? 0.42 : 0.08;
      }
      const dispBlend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      intakeBeamMat.blending = dispBlend;
      dispConfirmedMat.blending = dispBlend;
      dispUnclearMat.blending = dispBlend;
      dispMissingMat.blending = dispBlend;
      intakeBeamMat.needsUpdate = true;
      dispConfirmedMat.needsUpdate = true;
      dispUnclearMat.needsUpdate = true;
      dispMissingMat.needsUpdate = true;
      for (const sp of sparkMeshes) {
        sp.mat.blending = dispBlend;
        sp.mat.needsUpdate = true;
      }
      droneShockMat.blending = dispBlend;
      droneShockMat.needsUpdate = true;
      for (const tn of trailNodes) {
        tn.mat.blending = dispBlend;
        tn.mat.needsUpdate = true;
      }
      for (const cr of chamberRings) {
        cr.mat.blending = dispBlend;
        cr.mat.needsUpdate = true;
      }
      bokehMat.color.setHex(dark ? 0xe0f2fe : 0x3b82f6);
      bokehMat.opacity = dark ? 0.48 : 0.3;
      probeMat.opacity = dark ? 0.28 : 0.14;
      shadowMat.opacity = dark ? 0.58 : 0.25;
      monolithMat.color.setHex(dark ? 0x1e293b : 0xcbd5e1);
      moteMat.color.setHex(mood === 'amber' ? 0xfde68a : dark ? 0xbae6fd : 0x2563eb);
      moteMat.opacity = dark ? 0.42 : 0.16;
      moteMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      moteMat.needsUpdate = true;

      const nextGrid = createBlueprintGridTexture(dark);
      nextGrid.anisotropy = maxAniso;
      floorGridMat.map?.dispose();
      floorGridMat.map = nextGrid;
      floorGridMat.opacity = dark ? 0.72 : 0.62;
      floorGridMat.needsUpdate = true;
    };

    const applyXray = (enabled: boolean) => {
      cardBodyMat.wireframe = enabled;
      brushedSteelMat.wireframe = enabled;
      goldMat.wireframe = enabled;
      prismGlassMat.wireframe = enabled;
      monolithMat.wireframe = enabled;
      plinthMat.wireframe = enabled;
      rawFaceMat.opacity = enabled ? 0.28 : 1;
      for (const fm of cardFaceMats) {
        fm.opacity = enabled ? 0.32 : 1;
        fm.needsUpdate = true;
      }
      sheetFaceMat.opacity = enabled ? 0.3 : 1;
      sheetFaceMat.transparent = enabled;
      cardBodyMat.needsUpdate = true;
      brushedSteelMat.needsUpdate = true;
      goldMat.needsUpdate = true;
      prismGlassMat.needsUpdate = true;
      monolithMat.needsUpdate = true;
      plinthMat.needsUpdate = true;
      rawFaceMat.needsUpdate = true;
      sheetFaceMat.needsUpdate = true;
    };

    applyMoodAndTheme(initialDark, activeMood, true);
    if (activeXray) applyXray(true);

    let dampedExplode = stateRef.current.explodeAmount;
    let dampedSplit = stateRef.current.compareSplit;
    let lastPulseKey = stateRef.current.scanPulseKey;
    let simTime = 0;
    let lastNow = performance.now();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.min((now - lastNow) / 1000, 0.08);
      lastNow = now;

      const st = stateRef.current;
      const isDark = st.theme === 'dark';
      if (isDark !== activeTheme || st.lightingMood !== activeMood) {
        activeTheme = isDark;
        activeMood = st.lightingMood;
        applyMoodAndTheme(isDark, activeMood);
      }
      if (st.xrayMode !== activeXray) {
        activeXray = st.xrayMode;
        applyXray(activeXray);
      }

      // Fire instant verification wave burst whenever the app triggers Replay / Preset / Filter / Quote test
      if (st.scanPulseKey !== lastPulseKey) {
        lastPulseKey = st.scanPulseKey;
        pulseProgress = 0;
        burstSpeed = 2.4;
        triggerSparkBurst();
      }

      burstSpeed = THREE.MathUtils.damp(burstSpeed, 0, 2.5, rawDt);
      if (!st.paused && !prefersReducedMotion) {
        simTime += rawDt * (st.speedMultiplier + burstSpeed);
      }

      // Melt atmospheric sky dome, background, fog, and studio lights smoothly across moods/themes
      const moodLerp = Math.min(1, rawDt * 3.4);
      liveBgColor.lerp(_targetBgColor, moodLerp);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.lerp(_targetBgColor, moodLerp);
      keyLight.color.lerp(_targetKeyColor, moodLerp);
      rimLight.color.lerp(_targetRimColor, moodLerp);
      hemiLight.color.lerp(_targetHemiColor, moodLerp);
      backBounceLight.color.lerp(_targetBounceColor, moodLerp);
      floorDiskMat.color.lerp(_targetFloorDiskColor, moodLerp);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, _targetHemiInt, 3.8, rawDt);
      emeraldFillLight.intensity = THREE.MathUtils.damp(emeraldFillLight.intensity, _targetEmeraldInt, 3.8, rawDt);
      warmFillLight.intensity = THREE.MathUtils.damp(warmFillLight.intensity, _targetWarmInt, 3.8, rawDt);
      backBounceLight.intensity = THREE.MathUtils.damp(backBounceLight.intensity, _targetBounceInt, 3.8, rawDt);
      roseFillLight.intensity = THREE.MathUtils.damp(roseFillLight.intensity, _targetRoseInt, 3.8, rawDt);
      skyUniforms.uTopColor.value.lerp(_targetSkyTop, moodLerp);
      skyUniforms.uMidColor.value.lerp(_targetSkyMid, moodLerp);
      skyUniforms.uHorizonColor.value.lerp(_targetSkyHorizon, moodLerp);
      skyUniforms.uAccentColor.value.lerp(_targetSkyAccent, moodLerp);
      skyUniforms.uAurora.value = THREE.MathUtils.damp(skyUniforms.uAurora.value, _targetAurora, 3.8, rawDt);
      skyUniforms.uTime.value = simTime;

      pointer.x = THREE.MathUtils.damp(pointer.x, pointer.tx, 4.0, rawDt);
      pointer.y = THREE.MathUtils.damp(pointer.y, pointer.ty, 4.0, rawDt);
      dragYaw = THREE.MathUtils.damp(dragYaw, dragYawTarget, 4.6, rawDt);
      dragPitch = THREE.MathUtils.damp(dragPitch, dragPitchTarget, 4.6, rawDt);
      zoomOffset = THREE.MathUtils.damp(zoomOffset, zoomOffsetTarget, 5.0, rawDt);

      // Update live 3D inspection spotlight & velocity-banking 3D Spatial Cursor Drone
      _cursorWorld.x = THREE.MathUtils.damp(_cursorWorld.x, _cursorTargetWorld.x, 7.2, rawDt);
      _cursorWorld.y = THREE.MathUtils.damp(_cursorWorld.y, _cursorTargetWorld.y, 7.2, rawDt);
      _cursorWorld.z = THREE.MathUtils.damp(_cursorWorld.z, _cursorTargetWorld.z, 7.2, rawDt);
      cursorLight.position.copy(_cursorWorld);
      cursorProbeSprite.position.copy(_cursorWorld);

      const cVx = (_cursorWorld.x - prevCursorX) / Math.max(0.008, rawDt);
      const cVy = (_cursorWorld.y - prevCursorY) / Math.max(0.008, rawDt);
      prevCursorX = _cursorWorld.x;
      prevCursorY = _cursorWorld.y;

      cursorDroneGroup.position.copy(_cursorWorld);
      cursorDroneGroup.rotation.y = THREE.MathUtils.damp(
        cursorDroneGroup.rotation.y,
        THREE.MathUtils.clamp(cVx * 0.14, -0.65, 0.65),
        8,
        rawDt
      );
      cursorDroneGroup.rotation.x = THREE.MathUtils.damp(
        cursorDroneGroup.rotation.x,
        THREE.MathUtils.clamp(-cVy * 0.14, -0.65, 0.65),
        8,
        rawDt
      );
      droneOuterRing.rotation.z = simTime * 0.7;
      droneOuterRing.rotation.x = Math.sin(simTime * 1.1) * 0.35;
      droneInnerRing.rotation.z = -simTime * 1.25;
      droneCore.rotation.y = simTime * 2.2;
      droneCore.rotation.x = simTime * 1.4;

      // Sync drone reticle color to hovered 3D object
      const droneHex =
        hoveredTarget?.filter === 'CONFIRMED'
          ? 0x34d399
          : hoveredTarget?.filter === 'UNCLEAR'
            ? 0xfbbf24
            : hoveredTarget?.filter === 'MISSING'
              ? 0xfb7185
              : 0x38bdf8;
      droneRingMat.color.setHex(droneHex);
      droneRingMat.emissive.setHex(droneHex);
      droneShockMat.color.setHex(droneHex);
      const targetDroneScale = hoveredTarget ? 1.28 : 1.0;
      cursorDroneGroup.scale.setScalar(THREE.MathUtils.damp(cursorDroneGroup.scale.x, targetDroneScale, 7, rawDt));

      // Expanding 3D shockwave ring around cursor drone on click
      if (droneShockProgress < 1) {
        droneShockProgress = Math.min(1, droneShockProgress + rawDt * 2.2);
        const ss = 1 + droneShockProgress * 3.4;
        droneShockRing.scale.set(ss, ss, 1);
        droneShockMat.opacity = (1 - droneShockProgress) * (isDark ? 0.75 : 0.45);
      } else {
        droneShockMat.opacity = 0;
      }

      // Smoothly propagate 3D comet trail behind the cursor drone
      for (let i = 0; i < trailCount; i++) {
        const tn = trailNodes[i];
        const leader = i === 0 ? _cursorWorld : trailNodes[i - 1].pos;
        const lag = 1 - Math.exp(-(18 - i * 0.5) * rawDt);
        tn.pos.lerp(leader, Math.max(0.12, lag));
        tn.mesh.position.copy(tn.pos);
        tn.mesh.rotation.y = simTime * 2.0 + i * 0.4;
        tn.mesh.rotation.x = simTime * 1.5;
        const fade = 1 - i / trailCount;
        tn.mesh.scale.setScalar(0.45 + fade * 0.85);
        tn.mat.opacity = fade * (isDark ? 0.42 : 0.24);
      }

      // Rising holographic scan chamber rings drifting smoothly upward around the prism
      for (const cr of chamberRings) {
        const p = (((simTime * 0.24 + cr.phase) % 1) + 1) % 1;
        cr.mesh.position.y = -2.3 + p * 4.5;
        const rs = 0.68 + Math.sin(p * Math.PI) * 0.48;
        cr.mesh.scale.setScalar(rs);
        cr.mat.opacity = Math.sin(p * Math.PI) * (isDark ? 0.26 : 0.14);
      }

      // Magnetic targeting tether from Cursor Drone to hovered 3D object
      if (hoveredTarget) {
        const anchorObj =
          hoveredTarget.filter === 'CONFIRMED'
            ? cardConfirmed.grp
            : hoveredTarget.filter === 'UNCLEAR'
              ? cardUnclear.grp
              : hoveredTarget.filter === 'MISSING'
                ? cardMissing.grp
                : hoveredTarget.label === 'Raw Client Message'
                  ? rawGroup
                  : gateGroup;
        anchorObj.getWorldPosition(_vec3A);
        const tArr = droneTetherAttr.array as Float32Array;
        tArr[0] = _cursorWorld.x; tArr[1] = _cursorWorld.y; tArr[2] = _cursorWorld.z;
        tArr[3] = _vec3A.x; tArr[4] = _vec3A.y; tArr[5] = _vec3A.z;
        droneTetherAttr.needsUpdate = true;
        droneTetherMat.color.setHex(droneHex);
        droneTetherMat.opacity = THREE.MathUtils.damp(droneTetherMat.opacity, isDark ? 0.72 : 0.45, 9, rawDt);
      } else {
        droneTetherMat.opacity = THREE.MathUtils.damp(droneTetherMat.opacity, 0, 9, rawDt);
      }

      // Tumbling specular crystal bokeh micro-octahedrons with 3D cursor repulsion field
      for (let i = 0; i < bokehCount; i++) {
        const b = bokehMeta[i];
        let bx = b.x + Math.sin(simTime * b.speed + b.phase) * 0.45;
        let by = b.y + Math.cos(simTime * b.speed * 0.8 + b.phase) * 0.35;
        let bz = b.z;
        _vec3B.set(bx - _cursorWorld.x, by - _cursorWorld.y, bz - _cursorWorld.z);
        const bDist = _vec3B.length();
        const nearBoost = bDist < 3.4 ? 1 - bDist / 3.4 : 0;
        if (bDist < 3.4 && bDist > 0.001) {
          const push = nearBoost * 1.35;
          bx += (_vec3B.x / bDist) * push;
          by += (_vec3B.y / bDist) * push;
          bz += (_vec3B.z / bDist) * push;
        }
        _dummyObj.position.set(bx, by, bz);
        _dummyObj.rotation.set(simTime * 0.5 + b.phase, simTime * 0.7 + b.phase, simTime * 0.3);
        _dummyObj.scale.setScalar(b.scale * (0.85 + Math.sin(simTime * 2.2 + b.phase) * 0.18 + nearBoost * 0.75));
        _dummyObj.updateMatrix();
        bokehMesh.setMatrixAt(i, _dummyObj.matrix);
      }
      bokehMesh.instanceMatrix.needsUpdate = true;

      // Exploded pipeline separation + smooth Before/After morph factor (0 = raw messy, 1 = verified clear)
      dampedExplode = THREE.MathUtils.damp(dampedExplode, st.explodeAmount, 5.5, rawDt);
      const isVerify = st.activeChapter === 'verify';
      const targetSplit = isVerify ? st.compareSplit : 1;
      dampedSplit = THREE.MathUtils.damp(dampedSplit, targetSplit, 4.8, rawDt);
      const rawClump = 1 - dampedSplit; // 1 when showing "Before BriefReady", 0 when showing "After BriefReady"

      // Dynamic scanner prism / laser accent synced to Quote Guard verdict
      if (isVerify && st.quoteGuardStatus === 'confirmed') {
        _targetGateColor.setHex(0x10b981);
        _targetEdgeColor.setHex(0x6ee7b7);
      } else if (isVerify && st.quoteGuardStatus === 'downgraded') {
        _targetGateColor.setHex(0xf59e0b);
        _targetEdgeColor.setHex(0xfde68a);
      } else {
        _targetGateColor.setHex(0x0ea5e9);
        _targetEdgeColor.setHex(isDark ? 0xbae6fd : 0x1d4ed8);
      }
      cyanEmitMat.emissive.lerp(_targetGateColor, Math.min(1, rawDt * 6));
      scanCurtainMat.color.lerp(_targetGateColor, Math.min(1, rawDt * 6));
      volConeMat.color.lerp(_targetGateColor, Math.min(1, rawDt * 6));
      sharpEdgeMat.color.lerp(_targetEdgeColor, Math.min(1, rawDt * 6));
      gatePointLight.color.lerp(_targetGateColor, Math.min(1, rawDt * 6));

      // Subtle magnetic tilt of the whole pipeline stage following cursor
      stageGroup.rotation.y = THREE.MathUtils.damp(stageGroup.rotation.y, pointer.x * 0.1, 3.8, rawDt);
      stageGroup.rotation.x = THREE.MathUtils.damp(stageGroup.rotation.x, pointer.y * 0.06, 3.8, rawDt);

      // Gentle counter-parallax on the distant architectural depth halo & drafting astrolabe
      depthHalo.rotation.z = simTime * 0.06;
      depthHalo.position.x = THREE.MathUtils.damp(depthHalo.position.x, 0.8 - pointer.x * 0.55, 2.8, rawDt);
      depthHalo.position.y = THREE.MathUtils.damp(depthHalo.position.y, 0.3 + pointer.y * 0.28, 2.8, rawDt);
      astrolabeGroup.rotation.z = -simTime * 0.085;
      astrolabeGroup.position.x = THREE.MathUtils.damp(astrolabeGroup.position.x, 0.8 - pointer.x * 0.42, 2.8, rawDt);
      astrolabeGroup.position.y = THREE.MathUtils.damp(astrolabeGroup.position.y, 0.3 + pointer.y * 0.22, 2.8, rawDt);
      constellationMat.opacity = (isDark ? 0.22 : 0.14) + (pulseProgress < 1 ? (1 - pulseProgress) * 0.32 : 0);

      // Choreographed stage X positioning per chapter (centers cleanly when in Inspect 3D mode!)
      const isDesktop = window.innerWidth >= 1024;
      let targetStageX = 0;
      if (isDesktop && !st.inspectMode) {
        if (st.activeChapter === 'hero') targetStageX = 1.9;
        else if (st.activeChapter === 'demo') targetStageX = 3.2;
        else if (st.activeChapter === 'pipeline') targetStageX = 2.65;
        else if (st.activeChapter === 'verify') targetStageX = -2.45;
        else targetStageX = 0;
      }
      stageGroup.position.x = THREE.MathUtils.damp(stageGroup.position.x, targetStageX, 3.6, rawDt);

      // Highlight active pipeline step (0: Raw slab, 1: Conduits, 2: Scanner gate, 3: PDF stack)
      const pStep = st.activeChapter === 'pipeline' ? st.activePipelineStep : -1;

      // Sync Floor Reflection Pool & Workflow Track Rail shuttle/checkpoints
      reflectionPool.position.x = stageGroup.position.x;
      reflectionPoolMat.color.lerp(_targetGateColor, Math.min(1, rawDt * 4.5));
      reflectionPool.scale.setScalar(1 + Math.sin(simTime * 0.9) * 0.045);
      railCoreLineMat.emissive.lerp(_targetGateColor, Math.min(1, rawDt * 5.0));
      railCoreLineMat.emissiveIntensity = (isDark ? 0.95 : 0.4) + Math.sin(simTime * 2.2) * 0.18;
      const activeRailIdx =
        st.activeChapter === 'pipeline'
          ? Math.max(0, Math.min(3, st.activePipelineStep))
          : st.activeChapter === 'demo' && typeof st.demoStage === 'number'
            ? Math.max(0, Math.min(3, st.demoStage))
            : st.activeChapter === 'verify'
              ? 2
              : -1;
      const shuttleTargetX =
        activeRailIdx >= 0
          ? checkpointXs[activeRailIdx]
          : THREE.MathUtils.lerp(checkpointXs[0], checkpointXs[3], 0.5 + 0.5 * Math.sin(simTime * 0.42));
      shuttleGroup.position.x = THREE.MathUtils.damp(shuttleGroup.position.x, shuttleTargetX, 3.6, rawDt);
      shuttleBeacon.rotation.y = simTime * 2.4;
      shuttleBeaconMat.color.lerp(_targetGateColor, Math.min(1, rawDt * 6.0));
      for (let i = 0; i < checkpointNodes.length; i++) {
        const cn = checkpointNodes[i];
        const nearShuttle = Math.max(0, 1 - Math.abs(shuttleGroup.position.x - cn.x) / 0.95);
        const isCurrent = activeRailIdx === i;
        const targetGlow = (isDark ? 0.65 : 0.25) + nearShuttle * (isDark ? 1.65 : 0.95) + (isCurrent ? 0.6 : 0);
        cn.mat.emissiveIntensity = THREE.MathUtils.damp(cn.mat.emissiveIntensity, targetGlow, 6.0, rawDt);
        const targetScale = 1 + nearShuttle * 0.28 + (isCurrent ? 0.15 + Math.sin(simTime * 3.8) * 0.06 : 0);
        cn.ring.scale.setScalar(THREE.MathUtils.damp(cn.ring.scale.x, targetScale, 6.0, rawDt));
      }

      // Animate Raw Input Slab (pulls forward during step 0 or Before mode)
      const rawTargetX = rawBasePos.x - dampedExplode * 1.1 + rawClump * 0.85;
      const rawTargetZ =
        rawBasePos.z +
        (hoveredTarget?.label === 'Raw Client Message' ? 0.55 : 0) +
        (pStep === 0 ? 0.95 : 0) +
        rawClump * 0.65;
      rawGroup.position.x = THREE.MathUtils.damp(rawGroup.position.x, rawTargetX, 5.2, rawDt);
      rawGroup.position.y = rawBasePos.y + Math.sin(simTime * 1.1) * 0.1;
      rawGroup.position.z = THREE.MathUtils.damp(rawGroup.position.z, rawTargetZ, 5.2, rawDt);
      rawGroup.rotation.y = THREE.MathUtils.damp(rawGroup.rotation.y, pStep === 0 ? 0.14 : 0.42, 4.5, rawDt);
      rawGroup.scale.setScalar(THREE.MathUtils.damp(rawGroup.scale.x, pStep === 0 ? 1.12 : 1.0, 5.0, rawDt));

      // Animate Central Scanner Beam & Prism (intensifies during step 2 or Quote Guard)
      const scanSpeed = pStep === 2 || isVerify ? 2.15 : 1.5;
      scanBeamGroup.position.y = Math.sin(simTime * scanSpeed) * 1.24;
      prism.rotation.y = simTime * (pStep === 1 || pStep === 2 ? 0.95 : 0.45);
      prism.rotation.x = Math.sin(simTime * 0.35) * 0.22;
      coreNucleus.rotation.y = -simTime * (isVerify ? 1.5 : 0.9);
      coreNucleus.rotation.z = simTime * 0.5;
      const gateHover = hoveredTarget?.label === 'Quote Verification Gate' ? 1 : 0;
      const targetPrismScale = 1 + gateHover * 0.12 + (pStep === 2 ? 0.18 : 0) + burstSpeed * 0.04;
      prism.scale.setScalar(THREE.MathUtils.damp(prism.scale.x, targetPrismScale, 5.5, rawDt));

      // Gyroscopic verification rings animate faster during scans & settle smoothly on confirmation
      const gyroRate = isVerify && st.quoteGuardStatus === 'confirmed' ? 0.25 : 0.65 + burstSpeed * 0.65;
      gyroOuter.rotation.z = simTime * gyroRate * 0.45;
      gyroOuter.rotation.y = Math.sin(simTime * 0.4) * 0.24;
      gyroMid.rotation.x = Math.PI / 3 + simTime * gyroRate * 0.68;
      gyroMid.rotation.z = -simTime * gyroRate * 0.35;
      gyroInner.rotation.z = -simTime * gyroRate * 1.15;
      const gyroScale = 1 + dampedExplode * 0.38 + (pStep === 2 ? 0.12 : 0);
      gyroGroup.scale.setScalar(THREE.MathUtils.damp(gyroGroup.scale.x, gyroScale, 5.0, rawDt));

      // Floating 3D Security / Contradiction Beacon above Raw Message slab
      if (st.securityAlert) {
        alertBeaconGroup.visible = true;
        alertBeaconGroup.scale.setScalar(THREE.MathUtils.damp(alertBeaconGroup.scale.x, 1, 6.0, rawDt));
        alertBeaconGroup.position.y = 1.32 + Math.sin(simTime * 3.0) * 0.09;
        alertCore.rotation.y = simTime * 2.1;
        alertCage.rotation.y = -simTime * 1.3;
        alertCage.rotation.x = simTime * 0.7;
        alertRing.rotation.z = simTime * 1.8;
      } else {
        const nextScale = THREE.MathUtils.damp(alertBeaconGroup.scale.x, 0.001, 7.0, rawDt);
        alertBeaconGroup.scale.setScalar(nextScale);
        if (nextScale < 0.02) alertBeaconGroup.visible = false;
      }

      // Articulated Twin Scanner Caliper Jaws respond to live app stage & Quote Guard!
      const isScanning = st.demoStage === 2 || pStep === 2 || burstSpeed > 0.35;
      const isIntake = st.demoStage === 1 || pStep === 0;
      const isGuardAlert = st.securityAlert || (isVerify && st.quoteGuardStatus === 'downgraded');
      const jawShoulderAngle = isScanning
        ? 0.05 // clamp tight on optical prism
        : isGuardAlert
          ? -0.35 // protective guard shield stance
          : isIntake
            ? 0.48 // swing wide for raw intake
            : 0.26 + Math.sin(simTime * 0.9) * 0.04;
      const jawElbowAngle = isScanning
        ? 0.62 // hug prism contour
        : isGuardAlert
          ? -0.25 // brace outward
          : isIntake
            ? -0.38
            : 0.16;

      leftCaliper.shoulder.rotation.z = THREE.MathUtils.damp(leftCaliper.shoulder.rotation.z, -jawShoulderAngle, 5.5, rawDt);
      leftCaliper.elbow.rotation.z = THREE.MathUtils.damp(leftCaliper.elbow.rotation.z, -jawElbowAngle, 5.5, rawDt);
      rightCaliper.shoulder.rotation.z = THREE.MathUtils.damp(rightCaliper.shoulder.rotation.z, jawShoulderAngle, 5.5, rawDt);
      rightCaliper.elbow.rotation.z = THREE.MathUtils.damp(rightCaliper.elbow.rotation.z, jawElbowAngle, 5.5, rawDt);

      // Articulated 3-Axis Evidence Routing Arm aims directly at whichever component the app is using
      const activeFocus =
        hoveredTarget?.filter && hoveredTarget.filter !== 'ALL'
          ? hoveredTarget.filter
          : st.focusedStatus
            ? st.focusedStatus
            : st.briefSummary.activeFilter !== 'ALL'
              ? st.briefSummary.activeFilter
              : null;

      let armYawTarget = 0;
      let armShoulderZTarget = 0.28;
      let armElbowZTarget = -0.65;
      if (isIntake || hoveredTarget?.label === 'Raw Client Message') {
        // Point LEFT toward Raw Client Message slab
        armYawTarget = 0.22;
        armShoulderZTarget = 0.98;
        armElbowZTarget = 0.45;
      } else if (isScanning) {
        // Lock directly onto the central optical scanner prism
        armYawTarget = Math.sin(simTime * 3.0) * 0.25;
        armShoulderZTarget = 1.48;
        armElbowZTarget = 1.15;
      } else if (pStep === 3) {
        // Dip cleanly toward A4 PDF brief export stack
        armYawTarget = 0.08;
        armShoulderZTarget = 0.45;
        armElbowZTarget = 1.38;
      } else if (activeFocus === 'CONFIRMED') {
        // Aim RIGHT-UP at Confirmed card
        armYawTarget = -0.18;
        armShoulderZTarget = -0.68;
        armElbowZTarget = -0.22;
      } else if (activeFocus === 'UNCLEAR') {
        // Aim RIGHT-LEVEL at Unclear card
        armYawTarget = -0.15;
        armShoulderZTarget = -1.05;
        armElbowZTarget = -0.45;
      } else if (activeFocus === 'MISSING') {
        // Aim RIGHT-DOWN at Missing card
        armYawTarget = -0.2;
        armShoulderZTarget = -1.38;
        armElbowZTarget = -0.62;
      } else {
        armYawTarget = Math.sin(simTime * 0.5) * 0.28;
        armShoulderZTarget = -0.18 + Math.sin(simTime * 0.7) * 0.14;
        armElbowZTarget = -0.78 + Math.cos(simTime * 0.7) * 0.14;
      }
      turretYaw.rotation.y = THREE.MathUtils.damp(turretYaw.rotation.y, armYawTarget, 5.0, rawDt);
      boomShoulder.rotation.z = THREE.MathUtils.damp(boomShoulder.rotation.z, armShoulderZTarget, 5.2, rawDt);
      boomElbow.rotation.z = THREE.MathUtils.damp(boomElbow.rotation.z, armElbowZTarget, 5.4, rawDt);

      // Animate the 3 Sorted Brief Cards (with subtle magnetic hover tilt!)
      const activeF = st.briefSummary.activeFilter;
      const animateCard = (
        card: { grp: THREE.Group; basePos: THREE.Vector3 },
        rack: { strut: THREE.Mesh; anchorY: number },
        filter: 'CONFIRMED' | 'UNCLEAR' | 'MISSING',
        phase: number
      ) => {
        const isHovered = hoveredTarget?.filter === filter;
        const isFocused = st.focusedStatus === filter;
        const isHot = activeF === filter || isHovered || isFocused;
        const tx = card.basePos.x + dampedExplode * 1.1 - rawClump * 1.35 + (isHot ? 0.18 : 0);
        const ty =
          card.basePos.y +
          (filter === 'CONFIRMED'
            ? dampedExplode * 0.45 - rawClump * 0.72
            : filter === 'MISSING'
              ? -dampedExplode * 0.45 + rawClump * 0.72
              : 0) +
          Math.sin(simTime * 1.05 + phase) * 0.06;
        const tz = card.basePos.z + (isHot ? 0.78 : 0) - rawClump * 0.95;
        card.grp.position.x = THREE.MathUtils.damp(card.grp.position.x, tx, 5.5, rawDt);
        card.grp.position.y = THREE.MathUtils.damp(card.grp.position.y, ty, 5.5, rawDt);
        card.grp.position.z = THREE.MathUtils.damp(card.grp.position.z, tz, 6.0, rawDt);
        const tiltX = isHovered ? pointer.y * 0.14 : 0;
        const tiltY = -0.36 + (isHovered ? pointer.x * 0.16 : isFocused ? 0.14 : 0);
        card.grp.rotation.x = THREE.MathUtils.damp(card.grp.rotation.x, tiltX, 6.0, rawDt);
        card.grp.rotation.y = THREE.MathUtils.damp(card.grp.rotation.y, tiltY, 6.0, rawDt);
        const targetScale = isHot ? 1.09 : rawClump > 0.5 ? 0.86 : 1.0;
        card.grp.scale.setScalar(THREE.MathUtils.damp(card.grp.scale.x, targetScale, 5.5, rawDt));

        // Update telescoping rack arm dynamically between Gate hinge anchor and card backplate
        _strutAnchor.set(0.95, rack.anchorY, -0.05);
        _strutTarget.set(card.grp.position.x - 1.15, card.grp.position.y, card.grp.position.z - 0.04);
        _strutDir.subVectors(_strutTarget, _strutAnchor);
        const len = Math.max(0.05, _strutDir.length());
        _strutMid.addVectors(_strutAnchor, _strutTarget).multiplyScalar(0.5);
        rack.strut.position.copy(_strutMid);
        rack.strut.scale.set(1, len, 1);
        if (_strutDir.lengthSq() > 1e-6) {
          _strutQuat.setFromUnitVectors(_yAxis, _strutDir.normalize());
          rack.strut.quaternion.copy(_strutQuat);
        }
      };
      animateCard(cardConfirmed, rackConfirmed, 'CONFIRMED', 0.4);
      animateCard(cardUnclear, rackUnclear, 'UNCLEAR', 1.6);
      animateCard(cardMissing, rackMissing, 'MISSING', 2.8);

      // Animate bespoke semantic floating 3D emblems on each status card
      cardConfirmed.emblemGrp.rotation.y = simTime * 1.1;
      cardConfirmed.emblemGrp.position.y = 0.44 + Math.sin(simTime * 2.0) * 0.04;
      cardUnclear.emblemGrp.rotation.z = simTime * 1.45;
      cardUnclear.emblemGrp.rotation.y = Math.sin(simTime * 0.9) * 0.35;
      cardMissing.emblemGrp.rotation.y = -simTime * 1.25;
      cardMissing.emblemGrp.scale.setScalar(1 + Math.sin(simTime * 3.4) * 0.1);

      // Animate glowing verification packet beads gliding along fiber conduits
      const conduitBoost = pStep === 1 ? 1.9 : 1.0;
      for (const c of conduitCurves) {
        const rawT = simTime * c.speed * conduitBoost + c.offset;
        const t = THREE.MathUtils.clamp(((rawT % 1) + 1) % 1, 0, 1);
        c.curve.getPointAt(t, _vec3A);
        c.bead.position.copy(_vec3A);
        c.bead.scale.setScalar(THREE.MathUtils.damp(c.bead.scale.x, pStep === 1 ? 1.45 : 1.0, 5.0, rawDt));
      }

      // Position chromatic prism dispersion light blades dynamically from Raw → Prism → 3 Cards
      const alignBlade = (
        blade: THREE.Mesh,
        mat: THREE.MeshBasicMaterial,
        start: THREE.Vector3,
        end: THREE.Vector3,
        baseAlpha: number,
        pulseMul: number
      ) => {
        _strutDir.subVectors(end, start);
        const dist = Math.max(0.1, _strutDir.length());
        _strutMid.addVectors(start, end).multiplyScalar(0.5);
        blade.position.copy(_strutMid);
        blade.scale.set(dist, 0.72 + pulseMul * 0.55, 1);
        if (_strutDir.lengthSq() > 1e-6) {
          _strutQuat.setFromUnitVectors(_xAxis, _strutDir.normalize());
          blade.quaternion.copy(_strutQuat);
        }
        mat.opacity = baseAlpha * (0.75 + 0.25 * Math.sin(simTime * 3.2)) + pulseMul * 0.18;
      };
      const dispPulse = pulseProgress < 1 ? 1 - pulseProgress : 0;
      _vec3A.copy(rawGroup.position);
      _vec3A.x += 1.28;
      _vec3B.set(0, 0.2, 0);
      alignBlade(intakeBeam, intakeBeamMat, _vec3A, _vec3B, isDark ? 0.22 : 0.11, dispPulse);

      _vec3A.set(0.28, 0.34, -0.02);
      alignBlade(
        dispConfirmedBeam,
        dispConfirmedMat,
        _vec3A,
        _strutAnchor.set(cardConfirmed.grp.position.x - 1.12, cardConfirmed.grp.position.y, cardConfirmed.grp.position.z - 0.04),
        isDark ? 0.22 : 0.11,
        activeFocus === 'CONFIRMED' ? 0.65 : dispPulse
      );
      alignBlade(
        dispUnclearBeam,
        dispUnclearMat,
        _vec3A.set(0.28, 0.2, 0),
        _strutAnchor.set(cardUnclear.grp.position.x - 1.12, cardUnclear.grp.position.y, cardUnclear.grp.position.z - 0.04),
        isDark ? 0.2 : 0.1,
        activeFocus === 'UNCLEAR' ? 0.65 : dispPulse
      );
      alignBlade(
        dispMissingBeam,
        dispMissingMat,
        _vec3A.set(0.28, 0.06, -0.02),
        _strutAnchor.set(cardMissing.grp.position.x - 1.12, cardMissing.grp.position.y, cardMissing.grp.position.z - 0.04),
        isDark ? 0.2 : 0.1,
        activeFocus === 'MISSING' ? 0.65 : dispPulse
      );

      // Animate Chaos-to-Order message shards swirling around Raw slab & snapping into neat flow toward Prism
      const orderMix = THREE.MathUtils.clamp(dampedSplit, 0, 1);
      for (const sh of messageShards) {
        const a = sh.angle + simTime * sh.speed * (1 + rawClump * 0.65);
        const chaosX = rawGroup.position.x + Math.cos(a) * sh.radius;
        const chaosY = rawGroup.position.y + sh.yOff + Math.sin(a * 1.4 + sh.phase) * 0.55;
        const chaosZ = rawGroup.position.z + Math.sin(a) * (sh.radius * 0.65);
        const rawNeat = simTime * 0.22 + sh.phase * 0.14;
        const neatT = THREE.MathUtils.clamp(((rawNeat % 1) + 1) % 1, 0, 1);
        const neatX = THREE.MathUtils.lerp(rawGroup.position.x - 0.8, -0.45, neatT);
        const neatY = rawGroup.position.y + Math.sin(sh.phase) * 0.9 * (1 - neatT * 0.65);
        const neatZ = -0.35 + Math.cos(sh.phase) * 0.45 * (1 - neatT * 0.5);
        sh.mesh.position.set(
          THREE.MathUtils.lerp(chaosX, neatX, orderMix * 0.55),
          THREE.MathUtils.lerp(chaosY, neatY, orderMix * 0.55),
          THREE.MathUtils.lerp(chaosZ, neatZ, orderMix * 0.55)
        );
        sh.mesh.rotation.set(
          THREE.MathUtils.lerp(Math.sin(simTime + sh.phase) * 0.9, 0.08, orderMix * 0.7),
          THREE.MathUtils.lerp(Math.cos(simTime * 0.8 + sh.phase) * 1.1, 0.35, orderMix * 0.7),
          THREE.MathUtils.lerp(Math.sin(simTime * 0.6 + sh.phase) * 0.6, 0, orderMix * 0.75)
        );
        const sScale = 0.82 + Math.sin(simTime * 1.5 + sh.phase) * 0.1 + rawClump * 0.22;
        sh.mesh.scale.setScalar(sScale);
      }

      // Animate celebratory clarity spark bursts emitted from optical prism
      for (const sp of sparkMeshes) {
        if (sp.life > 0) {
          sp.life = Math.max(0, sp.life - rawDt);
          sp.vel.y -= 4.2 * rawDt; // gentle gravity arc
          sp.mesh.position.addScaledVector(sp.vel, rawDt);
          sp.mesh.rotation.x += sp.rotSpeed.x * rawDt;
          sp.mesh.rotation.y += sp.rotSpeed.y * rawDt;
          sp.mesh.rotation.z += sp.rotSpeed.z * rawDt;
          const t = sp.life / sp.maxLife;
          sp.mesh.scale.setScalar(0.35 + t * 0.85);
          sp.mat.opacity = t * (isDark ? 0.95 : 0.75);
          if (sp.life <= 0) sp.mesh.visible = false;
        }
      }

      // Dynamic Evidence Laser Beam linking Raw Message → Prism → Hovered/Filtered Status Card
      const focusedFilter = activeFocus;
      if (focusedFilter) {
        const targetCard =
          focusedFilter === 'CONFIRMED'
            ? cardConfirmed.grp
            : focusedFilter === 'UNCLEAR'
              ? cardUnclear.grp
              : cardMissing.grp;
        const beamHex =
          focusedFilter === 'CONFIRMED' ? 0x34d399 : focusedFilter === 'UNCLEAR' ? 0xfbbf24 : 0xfb7185;
        _beamStart.copy(rawGroup.position).add(_vec3A.set(1.2, 0.1, 0.08));
        _beamMid.copy(gateGroup.position);
        _beamEnd.copy(targetCard.position).add(_vec3B.set(-1.12, 0, 0.06));
        const bArr = beamAttr.array as Float32Array;
        bArr[0] = _beamStart.x; bArr[1] = _beamStart.y; bArr[2] = _beamStart.z;
        bArr[3] = _beamMid.x; bArr[4] = _beamMid.y; bArr[5] = _beamMid.z;
        bArr[6] = _beamEnd.x; bArr[7] = _beamEnd.y; bArr[8] = _beamEnd.z;
        beamAttr.needsUpdate = true;
        beamLineMat.color.setHex(beamHex);
        beamLineMat.opacity = THREE.MathUtils.damp(beamLineMat.opacity, 0.95, 7.0, rawDt);

        beamLockRing.visible = true;
        beamLockRing.position.copy(targetCard.position);
        beamLockRing.position.z += 0.22;
        beamLockRing.rotation.z = simTime * 1.6;
        beamLockRing.material =
          focusedFilter === 'CONFIRMED'
            ? emeraldEmitMat
            : focusedFilter === 'UNCLEAR'
              ? amberEmitMat
              : roseEmitMat;
      } else {
        beamLineMat.opacity = THREE.MathUtils.damp(beamLineMat.opacity, 0, 7.0, rawDt);
        beamLockRing.visible = false;
      }

      // Live 3D Readiness Pedestal Arcs rotate proportionally around PDF stack
      const cVal = Math.max(0.2, st.briefSummary.confirmedCount);
      const uVal = Math.max(0.2, st.briefSummary.unclearCount);
      const mVal = Math.max(0.2, st.briefSummary.missingCount);
      const totalVal = cVal + uVal + mVal;
      pedArcConfirmed.scale.x = THREE.MathUtils.damp(pedArcConfirmed.scale.x, 0.85 + (cVal / totalVal) * 0.3, 5, rawDt);
      pedArcUnclear.rotation.z = -((cVal / totalVal) * Math.PI * 2);
      pedArcMissing.rotation.z = -(((cVal + uVal) / totalVal) * Math.PI * 2);
      pedestalGroup.rotation.y = simTime * 0.18;

      // Explode A4 Brief PDF stack layers + articulated stamp press lowers on verification!
      const pdfSpread = Math.max(dampedExplode, pStep === 3 ? 0.85 : 0);
      for (let i = 0; i < sheetLayers.length; i++) {
        sheetLayers[i].position.y = THREE.MathUtils.damp(
          sheetLayers[i].position.y,
          i * (0.1 + pdfSpread * 0.24),
          5.0,
          rawDt
        );
      }
      const pressDown =
        (st.demoStage === 5 && pulseProgress < 0.45) || (pStep === 3 && Math.sin(simTime * 2.2) > 0.35);
      const stampTargetY = pressDown ? -2.02 - pdfSpread * 0.12 + pdfSpread * 0.72 : -1.72 + pdfSpread * 0.72;
      stampPressGroup.position.y = THREE.MathUtils.damp(stampPressGroup.position.y, stampTargetY, 8.5, rawDt);

      // Ripple background architectural monoliths subtly on scan pulses
      const pulseWave = pulseProgress < 1 ? 1 + (1 - pulseProgress) * 0.55 : 1;
      for (let i = 0; i < monolithCount; i++) {
        const m = monolithMeta[i];
        const h = m.baseH * (0.9 + Math.sin(simTime * 0.9 + m.phase) * 0.12) * pulseWave;
        _dummyObj.position.set(m.x, -2.8, m.z);
        _dummyObj.rotation.set(0, -m.angle, 0);
        _dummyObj.scale.set(1, h, 1);
        _dummyObj.updateMatrix();
        monoliths.setMatrixAt(i, _dummyObj.matrix);
      }
      monoliths.instanceMatrix.needsUpdate = true;

      // Expanding click / app-action scan pulse ring
      if (pulseProgress < 1) {
        pulseProgress = Math.min(1, pulseProgress + rawDt * 1.15);
        pulseRing.scale.set(1 + pulseProgress * 12, 1 + pulseProgress * 12, 1);
        pulseRing.position.x = stageGroup.position.x;
        pulseRingMat.color.copy(_targetGateColor);
        pulseRingMat.opacity = (1 - pulseProgress) * (isDark ? 0.65 : 0.36);
      } else {
        pulseRingMat.opacity = 0;
      }

      // Secondary click-location ripple on drafting floor
      if (clickRippleProgress < 1) {
        clickRippleProgress = Math.min(1, clickRippleProgress + rawDt * 1.5);
        const s = 1 + clickRippleProgress * 7.5;
        clickRipple.scale.set(s, s, 1);
        clickRippleMat.opacity = (1 - clickRippleProgress) * (isDark ? 0.62 : 0.38);
      } else {
        clickRippleMat.opacity = 0;
      }

      // Interactive cursor-reactive verification motes
      const arr = moteAttr.array as Float32Array;
      for (let i = 0; i < moteCount; i++) {
        const ix = i * 3;
        let tx = moteBase[ix] + Math.sin(simTime * 0.35 + i) * 0.35;
        let ty = moteBase[ix + 1] + Math.cos(simTime * 0.28 + i * 0.7) * 0.25;
        let tz = moteBase[ix + 2];

        _vec3B.set(tx - _cursorWorld.x, ty - _cursorWorld.y, tz - _cursorWorld.z);
        const dist = _vec3B.length();
        if (dist < 2.8 && dist > 0.001) {
          const push = (1 - dist / 2.8) * 1.0;
          tx += (_vec3B.x / dist) * push;
          ty += (_vec3B.y / dist) * push;
          tz += (_vec3B.z / dist) * push;
        }

        arr[ix] = THREE.MathUtils.damp(arr[ix], tx, 5.0, rawDt);
        arr[ix + 1] = THREE.MathUtils.damp(arr[ix + 1], ty, 5.0, rawDt);
        arr[ix + 2] = THREE.MathUtils.damp(arr[ix + 2], tz, 5.0, rawDt);
      }
      moteAttr.needsUpdate = true;

      gatePointLight.intensity =
        (isDark ? 18 : 9) + Math.sin(simTime * 2.2) * 3 + gateHover * 10 + (pStep === 2 || isVerify ? 8 : 0);

      // Camera choreography: Inspect free-orbit → manual preset → chapter auto-follow!
      if (st.inspectMode) {
        const radius = THREE.MathUtils.clamp(9.4 + zoomOffset, 4.4, 15.6);
        const az = dragYaw;
        const elev = Math.max(-0.35, Math.min(1.05, 0.22 + dragPitch));
        _targetCamPos.set(
          Math.sin(az) * Math.cos(elev) * radius,
          0.35 + Math.sin(elev) * radius,
          Math.cos(az) * Math.cos(elev) * radius
        );
        _targetLookAt.set(0, 0.1, 0);
      } else if (st.cameraPresetOverride) {
        if (st.cameraPreset === 'scanner') {
          const r = 5.4;
          const az = dragYaw + pointer.x * 0.2;
          _targetCamPos.set(stageGroup.position.x + Math.sin(az) * r, 0.45 + dragPitch * 2 - pointer.y * 0.4, Math.cos(az) * r);
          _targetLookAt.set(stageGroup.position.x, 0.2, 0);
        } else if (st.cameraPreset === 'cards') {
          const az = 0.48 + dragYaw + pointer.x * 0.16;
          _targetCamPos.set(stageGroup.position.x + 1.8 + Math.sin(az) * 5.2, 0.4 + dragPitch * 1.8, Math.cos(az) * 5.2);
          _targetLookAt.set(stageGroup.position.x + 2.2, 0.25, 0);
        } else if (st.cameraPreset === 'overview') {
          const az = dragYaw + pointer.x * 0.2;
          _targetCamPos.set(stageGroup.position.x + Math.sin(az) * 9.8, 5.4 + dragPitch * 2, Math.cos(az) * 9.8);
          _targetLookAt.set(stageGroup.position.x, -0.35, 0);
        } else {
          const az = dragYaw + pointer.x * 0.18;
          _targetCamPos.set(Math.sin(az) * 10.6 + 0.3, 1.3 + dragPitch * 2.0 - pointer.y * 0.4, Math.cos(az) * 10.6);
          _targetLookAt.set(stageGroup.position.x * 0.35, 0.15, 0);
        }
      } else if (st.activeChapter === 'pipeline') {
        const azBase = dragYaw + pointer.x * 0.12;
        if (pStep === 0) {
          // Zoom onto Raw Client Message slab
          _targetCamPos.set(stageGroup.position.x - 1.7 + Math.sin(azBase) * 5.4, 0.55 + dragPitch * 1.5, 5.8);
          _targetLookAt.set(stageGroup.position.x - 2.1, 0.15, 0.25);
        } else if (pStep === 1) {
          // Glide along fiber conduits & optical prism
          _targetCamPos.set(stageGroup.position.x + 0.4 + Math.sin(azBase) * 6.5, 1.45 + dragPitch * 1.6, 6.9);
          _targetLookAt.set(stageGroup.position.x + 0.3, 0.2, 0);
        } else if (pStep === 2) {
          // Close inspection of Quote Verification Scanner Gate
          _targetCamPos.set(stageGroup.position.x + Math.sin(azBase) * 5.2, 0.55 + dragPitch * 1.4, 5.3);
          _targetLookAt.set(stageGroup.position.x, 0.2, 0);
        } else {
          // Sweep downward to frame fanned 4-sheet A4 Brief PDF stack
          _targetCamPos.set(stageGroup.position.x + 0.9 + Math.sin(azBase) * 5.8, -0.35 + dragPitch * 1.5, 6.2);
          _targetLookAt.set(stageGroup.position.x, -1.85, 0);
        }
      } else if (st.activeChapter === 'verify') {
        const az = dragYaw + pointer.x * 0.14;
        _targetCamPos.set(stageGroup.position.x + Math.sin(az) * 7.6, 0.85 + dragPitch * 1.6 - pointer.y * 0.3, 7.6);
        _targetLookAt.set(stageGroup.position.x + 0.2, 0.1, 0);
      } else if (st.activeChapter === 'demo') {
        const az = dragYaw + pointer.x * 0.12 - 0.14;
        _targetCamPos.set(stageGroup.position.x * 0.55 + Math.sin(az) * 10.6, 1.25 + dragPitch * 1.8 - pointer.y * 0.32, Math.cos(az) * 10.6);
        _targetLookAt.set(stageGroup.position.x * 0.65, 0.18, 0);
      } else if (st.activeChapter === 'roadmap') {
        const az = dragYaw + pointer.x * 0.16;
        _targetCamPos.set(Math.sin(az) * 10.6, 4.9 + dragPitch * 1.8, Math.cos(az) * 10.6);
        _targetLookAt.set(0, -0.4, 0);
      } else {
        // Hero establishing shot
        const az = dragYaw + pointer.x * 0.16 - 0.08;
        _targetCamPos.set(Math.sin(az) * 10.6 + 0.42, 1.3 + dragPitch * 2.0 - pointer.y * 0.38, Math.cos(az) * 10.6);
        _targetLookAt.set(isDesktop ? 0.15 : 0, 0.18, 0);
      }

      // Subtle silky idle figure-8 camera breathing when not inspecting/dragging
      const breatheAmt = !st.inspectMode && !prefersReducedMotion && !isDragging ? 1 : 0;
      const breatheX = Math.sin(simTime * 0.34) * 0.14 * breatheAmt;
      const breatheY = Math.cos(simTime * 0.26) * 0.08 * breatheAmt;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x + breatheX, 2.5, rawDt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y + breatheY, 2.5, rawDt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 2.5, rawDt);

      _currentLookAt.x = THREE.MathUtils.damp(_currentLookAt.x, _targetLookAt.x, 2.9, rawDt);
      _currentLookAt.y = THREE.MathUtils.damp(_currentLookAt.y, _targetLookAt.y, 2.9, rawDt);
      _currentLookAt.z = THREE.MathUtils.damp(_currentLookAt.z, _targetLookAt.z, 2.9, rawDt);
      camera.lookAt(_currentLookAt);

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      floorGridMat.map?.dispose();
      envTarget.dispose();
      renderer.dispose();
      texturesRef.current = null;
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, []);

  if (contextLost) {
    return (
      <div
        className={`fixed inset-0 z-0 pointer-events-none ${
          theme === 'dark'
            ? 'bg-[radial-gradient(ellipse_at_60%_38%,#0e2240_0%,#050a18_72%)]'
            : 'bg-[radial-gradient(ellipse_at_60%_38%,#dbeafe_0%,#edf2f8_72%)]'
        }`}
        aria-hidden="true"
      />
    );
  }

  return <div ref={mountRef} className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true" />;
}
