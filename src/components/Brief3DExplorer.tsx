import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { BriefRecord, RequirementItem, RequirementStatus } from '../types/brief';

interface Brief3DExplorerProps {
  brief: BriefRecord;
  theme: 'dark' | 'light';
  onSelectEvidence?: (reqId: string) => void;
  onUpdateStatus?: (reqId: string, nextStatus: RequirementStatus) => void;
}

const STATUS_HEX: Record<RequirementStatus, number> = {
  CONFIRMED: 0x10b981,
  UNCLEAR: 0xf59e0b,
  MISSING: 0xf43f5e,
};

function createLabelSprite(text: string, status: RequirementStatus | 'CORE', dark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const accent =
      status === 'CONFIRMED'
        ? '#34d399'
        : status === 'UNCLEAR'
          ? '#fbbf24'
          : status === 'MISSING'
            ? '#fb7185'
            : '#38bdf8';

    ctx.fillStyle = dark ? 'rgba(7, 12, 27, 0.92)' : 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;

    const r = 18;
    const x = 10;
    const y = 12;
    const w = canvas.width - 20;
    const h = canvas.height - 24;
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
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(40, 48, 9, 0, Math.PI * 2);
    ctx.fill();

    const safeText = String(text ?? '').trim() || (status === 'CORE' ? 'Brief Core' : 'Requirement');
    ctx.font = '600 28px "DM Sans", sans-serif';
    ctx.fillStyle = dark ? '#f8fafc' : '#0f172a';
    const trimmed = safeText.length > 26 ? `${safeText.slice(0, 25)}…` : safeText;
    ctx.fillText(trimmed, 62, 58);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorGridTex(dark: boolean): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = dark ? 'rgba(56,189,248,0.14)' : 'rgba(15,23,42,0.09)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const p = (i / 4) * size;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }
    ctx.strokeStyle = dark ? 'rgba(125,211,252,0.3)' : 'rgba(37,99,235,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

export function Brief3DExplorer({
  brief,
  theme,
  onSelectEvidence,
  onUpdateStatus,
}: Brief3DExplorerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<'ALL' | RequirementStatus>('ALL');
  const [autoRotate, setAutoRotate] = useState(true);
  const [explode, setExplode] = useState(0.25);
  const [xray, setXray] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const resetCamRef = useRef<(() => void) | null>(null);

  const safeRequirements = useMemo(() => brief.requirements ?? [], [brief.requirements]);
  const safeContradictions = useMemo(() => brief.contradictions ?? [], [brief.contradictions]);

  const stateRef = useRef({ filter, autoRotate, explode, xray, selectedId });
  stateRef.current = { filter, autoRotate, explode, xray, selectedId };

  const selectedReq: RequirementItem | null = useMemo(
    () => safeRequirements.find((r) => r.id === selectedId) ?? null,
    [safeRequirements, selectedId]
  );

  const counts = useMemo(() => {
    const confirmed = safeRequirements.filter((r) => r.status === 'CONFIRMED').length;
    const unclear = safeRequirements.filter((r) => r.status === 'UNCLEAR').length;
    const missing = safeRequirements.filter((r) => r.status === 'MISSING').length;
    return { confirmed, unclear, missing, total: safeRequirements.length };
  }, [safeRequirements]);

  const contradictionsCount = safeContradictions.length;

  // Rebuild geometry cleanly when the brief's requirements, contradictions, or theme change
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isDark = theme === 'dark';
    setContextLost(false);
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

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
    const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };
    const trackTex = <T extends THREE.Texture>(t: T): T => { textures.push(t); return t; };

    let renderer: THREE.WebGLRenderer | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    let controls: OrbitControls | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let frameId = 0;
    let disposed = false;

    const cleanup = () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resetCamRef.current = null;
      resizeObserver?.disconnect();
      controls?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget?.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    const r = renderer;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };

    try {
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.22;
      r.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      r.shadowMap.enabled = !isSoftwareGl;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      const w = Math.max(1, container.clientWidth || 800);
      const h = Math.max(1, container.clientHeight || 520);
      r.setSize(w, h);
      r.domElement.style.display = 'block';
      r.domElement.style.width = '100%';
      r.domElement.style.height = '100%';
      container.appendChild(r.domElement);

      r.domElement.addEventListener('webglcontextlost', onContextLost);
      r.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const scene = new THREE.Scene();
      const bgHex = isDark ? 0x050a18 : 0xeef3fa;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, 0.026);

      const pmrem = new THREE.PMREMGenerator(r);
      envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      const maxAniso = r.capabilities.getMaxAnisotropy();

      const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
      camera.position.set(0, 6.2, 11.4);

      controls = new OrbitControls(camera, r.domElement);
      const orbit = controls;
      orbit.enableDamping = !isSoftwareGl;
      orbit.dampingFactor = 0.05;
      orbit.minDistance = 4.5;
      orbit.maxDistance = 22;
      orbit.maxPolarAngle = Math.PI * 0.48;
      orbit.target.set(0, 0.4, 0);

      resetCamRef.current = () => {
        camera.position.set(0, 6.2, 11.4);
        orbit.target.set(0, 0.4, 0);
        orbit.update();
      };

    // 3-point warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, isDark ? 0x0f172a : 0xcbd5e1, isDark ? 1.3 : 1.5);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe7bd, 2.5);
    key.position.set(7, 11, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.9);
    rim.position.set(-9, 6, -7);
    scene.add(rim);
    const coreLight = new THREE.PointLight(0x38bdf8, isDark ? 18 : 10, 14, 1.8);
    coreLight.position.set(0, 1.2, 0);
    scene.add(coreLight);

      // Tracked resource lists declared at top of effect for guaranteed disposal on errors/unmount

    // Ground drafting grid
    const gridTex = trackTex(createFloorGridTex(isDark));
    gridTex.anisotropy = maxAniso;
    const gridPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(54, 54)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: gridTex,
          transparent: true,
          opacity: isDark ? 0.85 : 0.72,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      )
    );
    gridPlane.rotation.x = -Math.PI / 2;
    gridPlane.position.y = -1.35;
    scene.add(gridPlane);

    // Matching Volumetric Atmospheric Sky Dome (zenith -> horizon glow + gentle shimmer)
    const skyUniforms = {
      uTopColor: { value: new THREE.Color(isDark ? 0x030714 : 0xd5e6fb) },
      uMidColor: { value: new THREE.Color(isDark ? 0x07142b : 0xeaf2fb) },
      uHorizonColor: { value: new THREE.Color(isDark ? 0x0e2547 : 0xf7fbff) },
      uAccentColor: { value: new THREE.Color(isDark ? 0x0ea5e9 : 0x3b82f6) },
      uTime: { value: 0 },
      uAurora: { value: isDark ? 0.9 : 0.2 },
    };
    const skyDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(48, 28, 20)),
      trackMat(
        new THREE.ShaderMaterial({
          uniforms: skyUniforms,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          vertexShader: `
            varying vec3 vDir;
            void main() {
              vDir = normalize(position);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uTopColor;
            uniform vec3 uMidColor;
            uniform vec3 uHorizonColor;
            uniform vec3 uAccentColor;
            uniform float uTime;
            uniform float uAurora;
            varying vec3 vDir;
            void main() {
              float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
              vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.42, 0.68, h));
              col = mix(col, uTopColor, smoothstep(0.62, 0.98, h));
              float wave = sin(vDir.x * 4.2 + uTime * 0.25) * cos(vDir.z * 3.1 - uTime * 0.18);
              float band = smoothstep(0.02, 0.45, vDir.y) * smoothstep(0.78, 0.14, vDir.y);
              col += uAccentColor * (band * pow(clamp(0.5 + 0.5 * wave, 0.0, 1.0), 3.0) * 0.16 * uAurora);
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        })
      )
    );
    scene.add(skyDome);

    // Subtle ambient inner ground reflection ring around the studio pedestal
    const innerReflRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(2.15, 3.15, 48)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: isDark ? 0.12 : 0.08,
          blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    innerReflRing.rotation.x = -Math.PI / 2;
    innerReflRing.position.y = -1.335;
    scene.add(innerReflRing);

    // Rotating Ground Radar Sweep Sector & leading scanner arm
    const radarSweepGroup = new THREE.Group();
    radarSweepGroup.position.y = -1.33;
    const sweepMesh = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(7.25, 32, 0, Math.PI / 5)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: isDark ? 0x38bdf8 : 0x2563eb,
          transparent: true,
          opacity: isDark ? 0.11 : 0.06,
          blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    sweepMesh.rotation.x = -Math.PI / 2;
    const radarArmGeo = trackGeo(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(7.25, 0.01, 0),
    ]));
    const radarArm = new THREE.Line(
      radarArmGeo,
      trackMat(
        new THREE.LineBasicMaterial({
          color: isDark ? 0x7dd3fc : 0x1d4ed8,
          transparent: true,
          opacity: isDark ? 0.45 : 0.25,
        })
      )
    );
    radarSweepGroup.add(sweepMesh, radarArm);
    scene.add(radarSweepGroup);

    // Tiered studio pedestal grounding the central brief core
    const pedestalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isDark ? 0x0d1628 : 0xdbeafe,
        metalness: 0.72,
        roughness: 0.3,
        clearcoat: 0.65,
      })
    );
    const pedestalBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.35, 0.16, 8)), pedestalMat);
    pedestalBase.position.y = -1.27;
    const pedestalTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.45, 1.65, 0.12, 8)), pedestalMat);
    pedestalTop.position.y = -1.14;
    const pedestalRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.62, 0.024, 8, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: isDark ? 1.4 : 0.6 }))
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = -1.08;
    scene.add(pedestalBase, pedestalTop, pedestalRing);

    // 3 concentric orbital tracks for Confirmed / Unclear / Missing
    const ringConfigs: Array<{ status: RequirementStatus; radius: number }> = [
      { status: 'CONFIRMED', radius: 2.9 },
      { status: 'UNCLEAR', radius: 4.8 },
      { status: 'MISSING', radius: 6.7 },
    ];
    const ringMeshes: Record<RequirementStatus, THREE.Mesh> = {} as Record<RequirementStatus, THREE.Mesh>;
    for (const rc of ringConfigs) {
      const m = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(rc.radius, 0.025, 10, 96)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: STATUS_HEX[rc.status],
            emissive: STATUS_HEX[rc.status],
            emissiveIntensity: isDark ? 0.9 : 0.35,
            transparent: true,
            opacity: 0.72,
          })
        )
      );
      m.rotation.x = Math.PI / 2;
      m.position.y = -0.35;
      scene.add(m);
      ringMeshes[rc.status] = m;
    }

    // Central Brief Core (Optical Prism + Gimbal Ring + Readiness Label)
    const coreGroup = new THREE.Group();
    coreGroup.position.y = 0.65;

    const steelMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isDark ? 0x94a3b8 : 0x475569,
        metalness: 0.92,
        roughness: 0.22,
        clearcoat: 0.9,
      })
    );
    const goldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf7c97e,
        metalness: 0.95,
        roughness: 0.16,
      })
    );
    const coreGlassGeo = trackGeo(new THREE.OctahedronGeometry(0.92, 0));
    const coreGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        metalness: 0.22,
        roughness: 0.08,
        transmission: 0,
        transparent: true,
        opacity: isSoftwareGl ? 0.56 : 0.64,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        depthWrite: false,
      })
    );
    const coreCrystal = new THREE.Mesh(coreGlassGeo, coreGlassMat);
    coreCrystal.add(
      new THREE.LineSegments(
        trackGeo(new THREE.EdgesGeometry(coreGlassGeo)),
        trackMat(new THREE.LineBasicMaterial({ color: isDark ? 0xbae6fd : 0x1d4ed8, opacity: 0.85, transparent: true }))
      )
    );
    const coreNucleus = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(0.36, 0)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.5 }))
    );
    const coreGimbalA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.22, 0.032, 10, 72)), steelMat);
    const coreGimbalB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.022, 10, 72)), goldMat);
    coreGimbalB.rotation.x = Math.PI / 3;

    const readiness = counts.total > 0 ? Math.round((counts.confirmed / counts.total) * 100) : 0;
    const coreLabelTex = trackTex(createLabelSprite(`${readiness}% Verified · ${counts.total} reqs`, 'CORE', isDark));
    coreLabelTex.anisotropy = maxAniso;
    const coreSprite = new THREE.Sprite(
      trackMat(new THREE.SpriteMaterial({ map: coreLabelTex, transparent: true, depthTest: false }))
    );
    coreSprite.scale.set(2.9, 0.54, 1);
    coreSprite.position.set(0, 1.55, 0);

    // Articulated Twin Core Calipers (open wide on high readiness, tighten when gaps exist!)
    const buildCoreCaliper = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 1.18, 0, 0);
      const pin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12)), goldMat);
      pin.rotation.x = Math.PI / 2;
      const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.07, 0.08)), steelMat);
      arm.position.set(side * 0.16, 0, 0);
      const elbow = new THREE.Group();
      elbow.position.set(side * 0.32, 0, 0);
      const tip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.54, 0.08)), steelMat);
      tip.position.set(0, 0.27, 0);
      elbow.add(tip);
      shoulder.add(pin, arm, elbow);
      coreGroup.add(shoulder);
      return { shoulder, elbow };
    };
    const coreCalL = buildCoreCaliper(-1);
    const coreCalR = buildCoreCaliper(1);

    // Articulated Aiming Boom atop Core (physically rotates & points toward selected requirement!)
    const aimTurret = new THREE.Group();
    aimTurret.position.set(0, 0.92, 0);
    const aimBoom = new THREE.Group();
    const boomBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.06, 0.95)), goldMat);
    boomBar.position.set(0, 0, 0.48);
    const boomTip = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.08, 0.22, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.6 }))
    );
    boomTip.rotation.x = Math.PI / 2;
    boomTip.position.set(0, 0, 1.02);
    aimBoom.add(boomBar, boomTip);
    aimTurret.add(aimBoom);
    coreGroup.add(aimTurret);

    coreGroup.add(coreCrystal, coreNucleus, coreGimbalA, coreGimbalB, coreSprite);
    scene.add(coreGroup);

    // Articulated Hydraulic Telescoping Struts anchoring each ring tier to the floor grid!
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.05, 1, 10));
    const footGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 12));
    const ringStruts: Array<{ status: RequirementStatus; mesh: THREE.Mesh; radius: number; angle: number }> = [];
    for (const rc of ringConfigs) {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + (rc.status === 'CONFIRMED' ? 0.2 : rc.status === 'UNCLEAR' ? 0.75 : 1.2);
        const x = Math.cos(a) * rc.radius;
        const z = Math.sin(a) * rc.radius;
        const strut = new THREE.Mesh(strutGeo, steelMat);
        strut.position.set(x, -0.85, z);
        const foot = new THREE.Mesh(footGeo, goldMat);
        foot.position.set(x, -1.31, z);
        scene.add(strut, foot);
        ringStruts.push({ status: rc.status, mesh: strut, radius: rc.radius, angle: a });
      }
    }

    // Requirement Node Meshes + Curved Evidence Conduits + Sprites
    type NodeEntry = {
      req: RequirementItem;
      group: THREE.Group;
      hitMesh: THREE.Mesh;
      mat: THREE.MeshPhysicalMaterial;
      edgeMat: THREE.LineBasicMaterial;
      label: THREE.Sprite;
      tether: THREE.Mesh;
      tetherCurve: THREE.CatmullRomCurve3;
      bead: THREE.Mesh;
      tetherMat: THREE.MeshBasicMaterial;
      basePos: THREE.Vector3;
      phase: number;
      tierIndex: number;
    };

    const grouped: Record<RequirementStatus, RequirementItem[]> = {
      CONFIRMED: safeRequirements.filter((r) => r.status === 'CONFIRMED'),
      UNCLEAR: safeRequirements.filter((r) => r.status === 'UNCLEAR'),
      MISSING: safeRequirements.filter((r) => r.status === 'MISSING'),
    };

    const nodes: NodeEntry[] = [];
    const wireableMats: THREE.MeshStandardMaterial[] = [steelMat, goldMat, coreGlassMat];

    const tierList: Array<{ status: RequirementStatus; radius: number; tierIndex: number }> = [
      { status: 'CONFIRMED', radius: 2.9, tierIndex: 1 },
      { status: 'UNCLEAR', radius: 4.8, tierIndex: 0 },
      { status: 'MISSING', radius: 6.7, tierIndex: -1 },
    ];

    const sharedNodeGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 1));
    const sharedMissingGeo = trackGeo(new THREE.TetrahedronGeometry(0.44, 0));
    const sharedUnclearGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.62, 0.62));

    for (const tier of tierList) {
      const list = grouped[tier.status];
      list.forEach((req, idx) => {
        const angle = (idx / Math.max(1, list.length)) * Math.PI * 2 + tier.tierIndex * 0.6;
        const x = Math.cos(angle) * tier.radius;
        const z = Math.sin(angle) * tier.radius;
        const baseY = 0.25;
        const basePos = new THREE.Vector3(x, baseY, z);

        const grp = new THREE.Group();
        grp.position.copy(basePos);

        const geo =
          tier.status === 'CONFIRMED'
            ? sharedNodeGeo
            : tier.status === 'UNCLEAR'
              ? sharedUnclearGeo
              : sharedMissingGeo;

        const mat = trackMat(
          new THREE.MeshPhysicalMaterial({
            color: STATUS_HEX[tier.status],
            emissive: STATUS_HEX[tier.status],
            emissiveIntensity: isDark ? 0.55 : 0.25,
            metalness: 0.45,
            roughness: 0.22,
            clearcoat: 0.85,
          })
        );
        wireableMats.push(mat);

        const hitMesh = new THREE.Mesh(geo, mat);
        grp.add(hitMesh);

        const edgeMat = trackMat(
          new THREE.LineBasicMaterial({
            color: isDark ? 0xffffff : STATUS_HEX[tier.status],
            transparent: true,
            opacity: 0.55,
          })
        );
        hitMesh.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(geo)), edgeMat));

        const lblTex = trackTex(createLabelSprite(req.title, req.status, isDark));
        lblTex.anisotropy = maxAniso;
        const label = new THREE.Sprite(
          trackMat(new THREE.SpriteMaterial({ map: lblTex, transparent: true, opacity: 0.92 }))
        );
        label.scale.set(2.35, 0.44, 1);
        label.position.set(0, 0.78, 0);
        grp.add(label);

        scene.add(grp);

        // Curved conduit from Core → Node
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.65, 0),
          new THREE.Vector3(x * 0.5, 1.35 + tier.tierIndex * 0.35, z * 0.5),
          basePos.clone(),
        ]);
        const tetherMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: STATUS_HEX[tier.status],
            transparent: true,
            opacity: isDark ? 0.42 : 0.34,
          })
        );
        const tether = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 28, 0.028, 8, false)), tetherMat);
        scene.add(tether);

        const bead = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.085, 12, 12)),
          trackMat(
            new THREE.MeshStandardMaterial({
              color: 0xffffff,
              emissive: STATUS_HEX[tier.status],
              emissiveIntensity: 1.9,
            })
          )
        );
        scene.add(bead);

        nodes.push({
          req,
          group: grp,
          hitMesh,
          mat,
          edgeMat,
          label,
          tether,
          tetherCurve: curve,
          bead,
          tetherMat,
          basePos,
          phase: idx * 0.9 + (tier.tierIndex + 2),
          tierIndex: tier.tierIndex,
        });
      });
    }

    // 3D Selection Beacon Column & Orbiting Target Halo highlighting the active node in space
    const selectionBeacon = new THREE.Group();
    const beaconColMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
      })
    );
    const beaconCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.55, 6.2, 20, 1, true)), beaconColMat);
    beaconCol.position.y = 1.6;
    const beaconHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
      })
    );
    const beaconHalo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.78, 0.025, 10, 48)), beaconHaloMat);
    beaconHalo.rotation.x = Math.PI / 2;
    selectionBeacon.add(beaconCol, beaconHalo);
    selectionBeacon.visible = false;
    scene.add(selectionBeacon);
    const _defaultTarget = new THREE.Vector3(0, 0.4, 0);

    // Contradiction Alert Arcs (floating rose beacons + curved bridge linking conflicting requirements!)
    const contradictionGroups: THREE.Group[] = [];
    const contradictions = safeContradictions;
    for (let i = 0; i < contradictions.length; i++) {
      const cg = new THREE.Group();
      const angle = (i / Math.max(1, contradictions.length)) * Math.PI * 2 + 0.4;
      const r = 3.85;
      cg.position.set(Math.cos(angle) * r, 2.35, Math.sin(angle) * r);
      const beacon = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.28, 0)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xfda4af, emissive: 0xf43f5e, emissiveIntensity: 1.8 }))
      );
      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.45, 0.02, 8, 32)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xfb7185 }))
      );
      ring.rotation.x = Math.PI / 2;
      const lblTex = trackTex(createLabelSprite(`Conflict: ${contradictions[i].topic}`, 'MISSING', isDark));
      const lbl = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({ map: lblTex, transparent: true })));
      lbl.scale.set(2.4, 0.45, 1);
      lbl.position.y = 0.65;
      cg.add(beacon, ring, lbl);
      scene.add(cg);
      contradictionGroups.push(cg);

      const bridgeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.8, 0),
        new THREE.Vector3(cg.position.x * 0.55, 2.8, cg.position.z * 0.55),
        cg.position.clone(),
      ]);
      scene.add(
        new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(bridgeCurve, 22, 0.025, 6, false)),
          trackMat(new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.72 }))
        )
      );
    }

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let localHovered: string | null = null;
    let lastCast = 0;

    let pointerDownX = 0;
    let pointerDownY = 0;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastCast < 40) return;
      lastCast = now;
      const rect = r.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hitMeshes = nodes.filter((n) => n.group.visible).map((n) => n.hitMesh);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      const found = hits.length > 0 ? nodes.find((n) => n.hitMesh === hits[0].object) : null;
      const nextId = found?.req.id ?? null;
      r.domElement.style.cursor = found ? 'pointer' : 'grab';
      if (nextId !== localHovered) {
        localHovered = nextId;
        setHoveredId(nextId);
      }
    };

    const onClick = (e: MouseEvent) => {
      // Ignore orbit drag releases so orbiting never accidentally opens the node drawer
      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 6) return;
      const rect = r.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hitMeshes = nodes.filter((n) => n.group.visible).map((n) => n.hitMesh);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const found = nodes.find((n) => n.hitMesh === hits[0].object);
        if (found) setSelectedId(found.req.id);
      }
    };

    r.domElement.addEventListener('pointerdown', onPointerDown, { passive: true });
    r.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    r.domElement.addEventListener('click', onClick);

    const onResize = () => {
      if (!container || disposed) return;
      const nw = Math.max(1, container.clientWidth || 800);
      const nh = Math.max(1, container.clientHeight || 520);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      r.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => onResize());
      resizeObserver.observe(container);
    }

    let lastNow = performance.now();
    let simTime = 0;
    let dampedExplode = stateRef.current.explode;
    let lastXray = false;
    const _beadPos = new THREE.Vector3();

    const afterDraw = (cb: () => void) => {
      const gl = r.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) frameId = window.setTimeout(poll, 6);
          else {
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
      const dt = Math.min((now - lastNow) / 1000, 0.08);
      lastNow = now;
      simTime += dt;

      const st = stateRef.current;
      orbit.autoRotate = st.autoRotate && !isSoftwareGl;
      orbit.autoRotateSpeed = 0.7;
      orbit.update();

      if (st.xray !== lastXray) {
        lastXray = st.xray;
        wireableMats.forEach((m) => {
          m.wireframe = st.xray;
          m.needsUpdate = true;
        });
      }

      dampedExplode = THREE.MathUtils.damp(dampedExplode, st.explode, 5.5, dt);

      // Animate atmospheric sky dome & rotating ground verification radar sweep
      skyUniforms.uTime.value = simTime;
      radarSweepGroup.rotation.y = -simTime * 0.42;
      innerReflRing.scale.setScalar(1 + Math.sin(simTime * 1.1) * 0.04);

      // Animate core prism & gimbals
      coreCrystal.rotation.y = simTime * 0.45;
      coreNucleus.rotation.y = -simTime * 0.9;
      coreGimbalA.rotation.z = simTime * 0.4;
      coreGimbalB.rotation.x = Math.PI / 3 + simTime * 0.55;
      coreGimbalB.rotation.y = -simTime * 0.35;

      // Vertical explode separates orbital tiers cleanly + stretches hydraulic struts
      ringMeshes.CONFIRMED.position.y = -0.35 + dampedExplode * 1.45;
      ringMeshes.UNCLEAR.position.y = -0.35;
      ringMeshes.MISSING.position.y = -0.35 - dampedExplode * 1.25;

      const floorY = -1.35;
      for (const s of ringStruts) {
        const ringY = ringMeshes[s.status].position.y;
        const height = Math.max(0.08, ringY - floorY);
        s.mesh.scale.set(1, height, 1);
        s.mesh.position.y = floorY + height / 2;
      }

      // Articulated Core Calipers open proportionally to verified readiness
      const openFactor = counts.total > 0 ? counts.confirmed / counts.total : 0.4;
      const calAngle = THREE.MathUtils.lerp(0.18, 0.62, openFactor) + Math.sin(simTime * 0.9) * 0.04;
      coreCalL.shoulder.rotation.z = THREE.MathUtils.damp(coreCalL.shoulder.rotation.z, -calAngle, 5.0, dt);
      coreCalL.elbow.rotation.z = THREE.MathUtils.damp(coreCalL.elbow.rotation.z, -calAngle * 0.5, 5.0, dt);
      coreCalR.shoulder.rotation.z = THREE.MathUtils.damp(coreCalR.shoulder.rotation.z, calAngle, 5.0, dt);
      coreCalR.elbow.rotation.z = THREE.MathUtils.damp(coreCalR.elbow.rotation.z, calAngle * 0.5, 5.0, dt);

      // Articulated Aiming Boom smoothly points straight toward the selected requirement node
      const selNode = st.selectedId ? nodes.find((item) => item.req.id === st.selectedId) : null;
      const aimTargetYaw = selNode
        ? Math.atan2(selNode.group.position.x, selNode.group.position.z)
        : simTime * 0.45;
      let yawDiff = aimTargetYaw - aimTurret.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      aimTurret.rotation.y += yawDiff * Math.min(1, dt * 5.0);
      const aimPitchTarget = selNode
        ? Math.atan2(
            0.92 + coreGroup.position.y - selNode.group.position.y,
            Math.max(0.05, Math.hypot(selNode.group.position.x, selNode.group.position.z))
          )
        : 0.12;
      aimBoom.rotation.x = THREE.MathUtils.damp(aimBoom.rotation.x, aimPitchTarget, 5.0, dt);

      // Move 3D Selection Beacon & gently fly orbit target toward the selected requirement node
      if (selNode && selNode.group.visible) {
        selectionBeacon.visible = true;
        selectionBeacon.position.copy(selNode.group.position);
        const bHex = STATUS_HEX[selNode.req.status];
        beaconColMat.color.setHex(bHex);
        beaconHaloMat.color.setHex(bHex);
        beaconHalo.rotation.z = simTime * 1.4;
        beaconHalo.scale.setScalar(1 + Math.sin(simTime * 3.0) * 0.08);
        orbit.autoRotate = false;
        orbit.target.lerp(selNode.group.position, Math.min(1, dt * 4.2));
      } else {
        selectionBeacon.visible = false;
        orbit.target.lerp(_defaultTarget, Math.min(1, dt * 3.2));
      }

      for (const n of nodes) {
        const visible = st.filter === 'ALL' || n.req.status === st.filter;
        n.group.visible = visible;
        n.tether.visible = visible;
        n.bead.visible = visible;
        if (!visible) continue;

        const isSelected = st.selectedId === n.req.id;
        const isHovered = localHovered === n.req.id;
        const targetY =
          n.basePos.y + n.tierIndex * dampedExplode * 1.35 + Math.sin(simTime * 1.4 + n.phase) * 0.14;
        n.group.position.y = THREE.MathUtils.damp(n.group.position.y, targetY, 6.0, dt);
        n.hitMesh.rotation.y = simTime * (isSelected ? 1.8 : 0.65) + n.phase;
        const s = isSelected ? 1.42 : isHovered ? 1.24 : 1.0;
        n.hitMesh.scale.setScalar(THREE.MathUtils.damp(n.hitMesh.scale.x, s, 6.5, dt));
        n.mat.emissiveIntensity = isSelected ? 1.6 : isHovered ? 1.15 : isDark ? 0.5 : 0.22;
        n.tetherMat.opacity = isSelected ? 0.95 : isHovered ? 0.72 : isDark ? 0.34 : 0.24;

        // Safe positive modulo in [0, 1] so CatmullRomCurve3.getPointAt never receives negative u
        const rawT = simTime * (isSelected ? 0.62 : 0.34) + n.phase * 0.17;
        const t = THREE.MathUtils.clamp(((rawT % 1) + 1) % 1, 0, 1);
        n.tetherCurve.getPointAt(t, _beadPos);
        n.bead.position.copy(_beadPos);
      }

      for (let i = 0; i < contradictionGroups.length; i++) {
        const cg = contradictionGroups[i];
        cg.position.y = 2.35 + Math.sin(simTime * 2.2 + i) * 0.18;
        cg.children[0].rotation.y = simTime * 2.0;
        cg.children[1].rotation.z = -simTime * 1.4;
      }

      r.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

      tick();

      return () => {
        r.domElement.removeEventListener('pointerdown', onPointerDown);
        r.domElement.removeEventListener('pointermove', onPointerMove);
        r.domElement.removeEventListener('click', onClick);
        r.domElement.removeEventListener('webglcontextlost', onContextLost);
        r.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        window.removeEventListener('resize', onResize);
        cleanup();
      };
    } catch (err) {
      console.error('Brief3DExplorer WebGL error:', err);
      r.domElement.removeEventListener('webglcontextlost', onContextLost);
      r.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      cleanup();
      setContextLost(true);
      return undefined;
    }
  }, [safeRequirements, safeContradictions, theme, resetKey]);

  if (contextLost) {
    return (
      <div className="rounded-xl border border-slate-300/70 dark:border-white/10 p-10 text-center space-y-3 text-sm text-slate-600 dark:text-slate-300 bg-white/90 dark:bg-[#070C1B]/90">
        <p>The 3D Requirement Map could not be initialized on this graphics context.</p>
        <button
          type="button"
          onClick={() => {
            setContextLost(false);
            setResetKey((k) => k + 1);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry 3D Map
        </button>
      </div>
    );
  }

  return (
    <div className="relative rounded-xl border border-slate-300/80 dark:border-white/[0.1] overflow-hidden bg-[#EEF3FA] dark:bg-[#050A18] h-[560px]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Minimal Spec Header */}
      <div className="pointer-events-none absolute top-4 left-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/92 dark:bg-[#070C1B]/92 border border-slate-300/80 dark:border-white/15 text-xs font-medium text-[#0F172A] dark:text-white">
          <Box className="h-3.5 w-3.5 text-sky-500" />
          <span>3D Requirement Constellation</span>
        </div>
        {contradictionsCount > 0 && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs font-semibold text-rose-700 dark:text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{contradictionsCount} Conflict{contradictionsCount > 1 ? 's' : ''}</span>
          </div>
        )}
        {hoveredId && !selectedReq && (
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/35 text-xs text-sky-800 dark:text-sky-200">
            Click node to inspect
          </div>
        )}
      </div>

      {/* Selected Node Inspector Drawer (only visible when user clicks a 3D node) */}
      {selectedReq && (
        <div className="absolute top-4 right-4 w-[280px] rounded-xl bg-white/95 dark:bg-[#070C1B]/95 border border-slate-300 dark:border-white/15 shadow-2xl p-4 space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {selectedReq.status === 'CONFIRMED' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              ) : selectedReq.status === 'UNCLEAR' ? (
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
              ) : (
                <HelpCircle className="h-4 w-4 text-rose-500 shrink-0" />
              )}
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {selectedReq.category}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close node inspector"
              className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="text-sm font-semibold text-[#0F172A] dark:text-white leading-snug">
            {selectedReq.title}
          </p>

          {selectedReq.sourceQuote ? (
            <blockquote className="p-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] border-l-2 border-emerald-400 font-mono text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
              “{selectedReq.sourceQuote}”
            </blockquote>
          ) : (
            <p className="text-[11px] text-rose-600 dark:text-rose-300 italic">
              No verbatim quote found in client message.
            </p>
          )}

          {onUpdateStatus && (
            <div className="grid grid-cols-3 gap-1 pt-1">
              {(['CONFIRMED', 'UNCLEAR', 'MISSING'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onUpdateStatus(selectedReq.id, s)}
                  className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors ${
                    selectedReq.status === s
                      ? s === 'CONFIRMED'
                        ? 'bg-emerald-600 text-white'
                        : s === 'UNCLEAR'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-rose-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {s === 'CONFIRMED' ? 'Confirmed' : s === 'UNCLEAR' ? 'Unclear' : 'Missing'}
                </button>
              ))}
            </div>
          )}

          {onSelectEvidence && (
            <button
              type="button"
              onClick={() => onSelectEvidence(selectedReq.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold transition-colors"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Open in Evidence tab</span>
            </button>
          )}
        </div>
      )}

      {/* Unified Collapsible-Style Bottom Control Dock (zero side-panel clutter) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 max-w-[94%] flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/94 dark:bg-[#070C1B]/94 border border-slate-300/80 dark:border-white/15 shadow-lg text-xs">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'ALL', label: `All ${counts.total}`, active: 'bg-sky-600 text-white' },
              { id: 'CONFIRMED', label: `${counts.confirmed}`, active: 'bg-emerald-600 text-white' },
              { id: 'UNCLEAR', label: `${counts.unclear}`, active: 'bg-amber-500 text-slate-950' },
              { id: 'MISSING', label: `${counts.missing}`, active: 'bg-rose-600 text-white' },
            ] as const
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setFilter(b.id)}
              className={`px-2 py-1 rounded font-mono text-[11px] font-semibold transition-colors ${
                filter === b.id
                  ? b.active
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <span className="hidden sm:block h-4 w-px bg-slate-300 dark:bg-white/15" aria-hidden="true" />

        <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
          <span>Layers</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={explode}
            onChange={(e) => setExplode(Number(e.target.value))}
            aria-label="Separate 3D status ring heights"
            className="w-20 accent-sky-500 cursor-pointer"
          />
        </label>

        <button
          type="button"
          onClick={() => setXray((v) => !v)}
          className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
            xray
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
          }`}
        >
          X-Ray
        </button>

        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]"
          aria-label={autoRotate ? 'Pause auto-rotation' : 'Resume auto-rotation'}
        >
          {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        </button>

        <button
          type="button"
          onClick={() => {
            if (resetCamRef.current) resetCamRef.current();
            else setResetKey((k) => k + 1);
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]"
          title="Reset camera view"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
