'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArenaAudioSynth } from '@/lib/arena-audio';
import type { Concept } from '@/lib/types';

interface ThreeStudyArenaProps {
  concepts: Concept[];
  sourceTitle: string;
  onExit: () => void;
}

type WorldThemeId = 'cpu_core' | 'bio_cell' | 'quantum_lattice';
type ArenaMode = 'title' | 'playing' | 'paused' | 'victory' | 'gameover' | 'explore';

interface WorldThemeConfig {
  id: WorldThemeId;
  name: string;
  tagline: string;
  bgHex: number;
  fogHex: number;
  floorBase: string;
  floorGrid: string;
  floorAccent: string;
  keyLightHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  pillarHex: number;
  crystalHex: number;
  ambientHex: number;
}

const WORLD_THEMES: Record<WorldThemeId, WorldThemeConfig> = {
  cpu_core: {
    id: 'cpu_core',
    name: 'CPU Scheduler Core',
    tagline: 'Silicon bus lanes, process pylons & deadlock hunters',
    bgHex: 0x0e1116,
    fogHex: 0x0e1116,
    floorBase: '#141920',
    floorGrid: '#27313d',
    floorAccent: '#b57bff',
    keyLightHex: 0xfff0d9,
    hemiSkyHex: 0x7ea6e0,
    hemiGroundHex: 0x1d232b,
    pillarHex: 0x262d38,
    crystalHex: 0x6fcf97,
    ambientHex: 0xb57bff,
  },
  bio_cell: {
    id: 'bio_cell',
    name: 'Bio-Cell Sanctuary',
    tagline: 'Organelle domes, ATP energy spires & membrane barriers',
    bgHex: 0x0b1615,
    fogHex: 0x0b1615,
    floorBase: '#112220',
    floorGrid: '#1f3f3a',
    floorAccent: '#6fcf97',
    keyLightHex: 0xfff3cc,
    hemiSkyHex: 0x6de3c6,
    hemiGroundHex: 0x172b28,
    pillarHex: 0x1f3a36,
    crystalHex: 0x8ef2b8,
    ambientHex: 0x52e0c4,
  },
  quantum_lattice: {
    id: 'quantum_lattice',
    name: 'Quantum Lattice',
    tagline: 'Harmonic phase rings, qubit nodes & decoherence hazards',
    bgHex: 0x110e1c,
    fogHex: 0x110e1c,
    floorBase: '#181328',
    floorGrid: '#2f254a',
    floorAccent: '#c9a0ff',
    keyLightHex: 0xf7e7ff,
    hemiSkyHex: 0x9b82f3,
    hemiGroundHex: 0x1e1830,
    pillarHex: 0x2b2342,
    crystalHex: 0xc9a0ff,
    ambientHex: 0x6fcf97,
  },
};

interface ArenaConceptItem {
  id: string;
  title: string;
  shortExplanation: string;
  masteryLabel: string;
}

const FALLBACK_CONCEPTS: ArenaConceptItem[] = [
  {
    id: 'os_1',
    title: 'Processes vs. Threads',
    shortExplanation:
      'Threads inside one process share heap and code while keeping private stacks and CPU registers.',
    masteryLabel: 'Core Concept',
  },
  {
    id: 'os_2',
    title: 'Context Switching',
    shortExplanation:
      'Saving and loading register state in the PCB adds kernel overhead and warms up cache misses.',
    masteryLabel: 'Core Concept',
  },
  {
    id: 'os_3',
    title: "Coffman's 4 Conditions",
    shortExplanation:
      'Mutual exclusion, hold-and-wait, no preemption, and circular wait must all hold for deadlock.',
    masteryLabel: 'High Priority',
  },
  {
    id: 'os_4',
    title: 'Starvation & Aging',
    shortExplanation:
      'Aging gradually increases a waiting process priority so low-priority tasks never starve forever.',
    masteryLabel: 'Core Concept',
  },
  {
    id: 'os_5',
    title: "Banker's Safe State",
    shortExplanation:
      'An unsafe state means avoidance is no longer guaranteed, not that deadlock already occurred.',
    masteryLabel: 'High Priority',
  },
  {
    id: 'os_6',
    title: 'Preemptive Scheduling',
    shortExplanation:
      'The OS can interrupt a running process mid-burst when a higher-priority task arrives or a quantum expires.',
    masteryLabel: 'Core Concept',
  },
];

const ARENA_RADIUS = 19;
const BEST_SCORE_STORAGE_KEY = 'weakspot_arena3d_best_v1';

function createArenaFloorTexture(theme: WorldThemeConfig): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = theme.floorBase;
    ctx.fillRect(0, 0, size, size);

    // Subtle matte noise speckles
    for (let i = 0; i < 600; i++) {
      const x = (i * 73) % size;
      const y = (i * 139) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 3, 3);
    }

    // Major architectural grid lines
    ctx.strokeStyle = theme.floorGrid;
    ctx.lineWidth = 2;
    const step = 64;
    for (let p = 0; p <= size; p += step) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Corner node ticks
    ctx.fillStyle = theme.floorAccent;
    ctx.globalAlpha = 0.45;
    for (let x = 0; x < size; x += step * 2) {
      for (let y = 0; y < size; y += step * 2) {
        ctx.fillRect(x - 2, y - 2, 5, 5);
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlayerDrone(): {
  root: THREE.Group;
  hullMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  thrusterLeft: THREE.Mesh;
  thrusterRight: THREE.Mesh;
} {
  const root = new THREE.Group();

  // Contact shadow disc grounded at y = 0.02
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Main chassis
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.65,
    emissive: 0x000000,
  });
  const chassis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.84, 0.38, 12),
    hullMat
  );
  chassis.position.y = 0.72;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Canopy visor dome
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x1c1f2e,
      roughness: 0.14,
      metalness: 0.85,
      emissive: 0x3b1d6e,
      emissiveIntensity: 0.6,
    })
  );
  canopy.position.set(0, 0.88, -0.05);
  canopy.castShadow = true;
  root.add(canopy);

  // Forward nose fin (clear orientation cue)
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.75, 4),
    new THREE.MeshStandardMaterial({
      color: 0xb57bff,
      roughness: 0.25,
      metalness: 0.45,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.55,
    })
  );
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.72, -0.95);
  nose.castShadow = true;
  root.add(nose);

  // Hover halo ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.06, 10, 28),
    new THREE.MeshStandardMaterial({
      color: 0xc9a0ff,
      roughness: 0.2,
      metalness: 0.35,
      emissive: 0xb57bff,
      emissiveIntensity: 0.85,
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.54;
  root.add(ring);

  // Dual side thruster pods
  const podMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.75,
  });
  const podGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.68, 10);
  const thrusterLeft = new THREE.Mesh(podGeo, podMat);
  thrusterLeft.rotation.x = Math.PI / 2;
  thrusterLeft.position.set(-0.78, 0.68, 0.22);
  thrusterLeft.castShadow = true;
  root.add(thrusterLeft);

  const thrusterRight = new THREE.Mesh(podGeo, podMat);
  thrusterRight.rotation.x = Math.PI / 2;
  thrusterRight.position.set(0.78, 0.68, 0.22);
  thrusterRight.castShadow = true;
  root.add(thrusterRight);

  return { root, hullMat, ring, thrusterLeft, thrusterRight };
}

function buildConceptPylon(
  accentHex: number,
  concept: ArenaConceptItem
): {
  root: THREE.Group;
  crystal: THREE.Mesh;
  halo: THREE.Mesh;
} {
  const root = new THREE.Group();
  root.userData.concept = concept;

  // Grounded stone/alloy pedestal (pivot at y=0)
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 1.0, 0.34, 8),
    new THREE.MeshStandardMaterial({
      color: 0x262c2e,
      roughness: 0.65,
      metalness: 0.4,
    })
  );
  base.position.y = 0.17;
  base.castShadow = true;
  base.receiveShadow = true;
  base.userData.concept = concept;
  root.add(base);

  // Pedestal trim ring
  const trim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.74, 0.08, 16),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.3,
      metalness: 0.5,
      emissive: accentHex,
      emissiveIntensity: 0.45,
    })
  );
  trim.position.y = 0.37;
  trim.userData.concept = concept;
  root.add(trim);

  // Floating faceted concept crystal
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.16,
      metalness: 0.25,
      emissive: accentHex,
      emissiveIntensity: 0.75,
    })
  );
  crystal.position.y = 1.48;
  crystal.scale.set(0.85, 1.35, 0.85);
  crystal.castShadow = true;
  crystal.userData.concept = concept;
  root.add(crystal);

  // Orbiting telemetry ring
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.045, 8, 24),
    new THREE.MeshStandardMaterial({
      color: 0xc9a0ff,
      roughness: 0.25,
      metalness: 0.45,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.5,
    })
  );
  halo.position.y = 1.48;
  halo.userData.concept = concept;
  root.add(halo);

  return { root, crystal, halo };
}

function buildHazardDrone(): {
  root: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  bladeRing: THREE.Group;
} {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.82, 18),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xb11235,
    roughness: 0.28,
    metalness: 0.55,
    emissive: 0xb11235,
    emissiveIntensity: 0.65,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), coreMat);
  core.position.y = 0.95;
  core.castShadow = true;
  root.add(core);

  const bladeRing = new THREE.Group();
  bladeRing.position.y = 0.95;
  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xff6b81,
    roughness: 0.35,
    metalness: 0.65,
    emissive: 0x991130,
    emissiveIntensity: 0.4,
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.54, 4), spikeMat);
    spike.position.set(Math.cos(angle) * 0.72, 0, Math.sin(angle) * 0.72);
    spike.rotation.z = -Math.PI / 2;
    spike.rotation.y = -angle;
    bladeRing.add(spike);
  }
  root.add(bladeRing);

  return { root, coreMat, bladeRing };
}

function buildArchitecturalPillar(pillarHex: number, accentHex: number): THREE.Group {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.5, 1.7),
    new THREE.MeshStandardMaterial({
      color: pillarHex,
      roughness: 0.75,
      metalness: 0.3,
    })
  );
  base.position.y = 0.25;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.72, 3.6, 6),
    new THREE.MeshStandardMaterial({
      color: pillarHex,
      roughness: 0.58,
      metalness: 0.45,
    })
  );
  shaft.position.y = 2.3;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.2,
      metalness: 0.4,
      emissive: accentHex,
      emissiveIntensity: 0.65,
    })
  );
  beacon.position.y = 4.55;
  group.add(beacon);

  return group;
}

export default function ThreeStudyArena({
  concepts,
  sourceTitle,
  onExit,
}: ThreeStudyArenaProps) {
  const [themeId, setThemeId] = useState<WorldThemeId>('cpu_core');
  const [mode, setMode] = useState<ArenaMode>('title');
  const [isMuted, setIsMuted] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [inspectedConcept, setInspectedConcept] = useState<ArenaConceptItem | null>(
    null
  );

  // Live HUD state
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const saved = Number(
        window.localStorage.getItem(BEST_SCORE_STORAGE_KEY) || '0'
      );
      return Number.isFinite(saved) ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [shields, setShields] = useState(3);
  const [combo, setCombo] = useState(0);
  const [capturedCount, setCapturedCount] = useState(0);
  const [wave, setWave] = useState(1);
  const [dashReadyPct, setDashReadyPct] = useState(100);
  const [recentInsight, setRecentInsight] = useState<ArenaConceptItem | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<ArenaAudioSynth | null>(null);
  const modeRef = useRef<ArenaMode>('title');
  const autoOrbitRef = useRef<boolean>(true);
  const isMutedRef = useRef<boolean>(false);
  const resetGameTriggerRef = useRef<(() => void) | null>(null);

  const arenaConcepts = useMemo<ArenaConceptItem[]>(() => {
    if (concepts.length >= 3) {
      return concepts.slice(0, 8).map((c) => ({
        id: c.id,
        title: c.title,
        shortExplanation: c.shortExplanation,
        masteryLabel:
          c.confidenceFlag === 'misconception'
            ? 'Misconception'
            : c.mastery === 'weak'
              ? 'Weak Spot'
              : c.mastery === 'strong'
                ? 'Strong'
                : 'Study Concept',
      }));
    }
    return FALLBACK_CONCEPTS;
  }, [concepts]);

  const totalWaveGoal = Math.min(8, Math.max(5, arenaConcepts.length));

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    isMutedRef.current = isMuted;
    audioRef.current?.setMuted(isMuted);
  }, [isMuted]);

  function startPlaying() {
    audioRef.current?.unlock();
    audioRef.current?.playSelect();
    setInspectedConcept(null);
    resetGameTriggerRef.current?.();
    setMode('playing');
  }

  function startExplore() {
    audioRef.current?.unlock();
    audioRef.current?.playSelect();
    setInspectedConcept(arenaConcepts[0] ?? null);
    setMode('explore');
  }

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const theme = WORLD_THEMES[themeId];
    const audio = new ArenaAudioSynth();
    audio.setMuted(isMutedRef.current);
    audioRef.current = audio;

    // Renderer setup with ACES Filmic Tone Mapping & software WebGL detection
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|Software|llvmpipe|Mesa/i.test(glRenderer);
    if (isSoftwareGl) {
      renderer.setPixelRatio(1);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.bgHex);
    scene.fog = new THREE.FogExp2(theme.fogHex, 0.024);

    // PBR Environment lighting via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(
      52,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      180
    );
    camera.position.set(0, 14, 17);

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.06;
    orbitControls.maxPolarAngle = Math.PI / 2 - 0.08;
    orbitControls.minDistance = 7;
    orbitControls.maxDistance = 32;
    orbitControls.target.set(0, 1.2, 0);

    // Three-point inspired studio + world lighting
    const hemiLight = new THREE.HemisphereLight(
      theme.hemiSkyHex,
      theme.hemiGroundHex,
      0.95
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(theme.keyLightHex, 2.2);
    keyLight.position.set(14, 24, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(isSoftwareGl ? 512 : 1024, isSoftwareGl ? 512 : 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -24;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 24;
    keyLight.shadow.camera.bottom = -24;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(theme.ambientHex, 0.85);
    rimLight.position.set(-16, 12, -14);
    scene.add(rimLight);

    // Grounded Circular Arena Deck + Procedural Grid Texture
    const floorTexture = createArenaFloorTexture(theme);
    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_RADIUS + 0.6, ARENA_RADIUS + 1.4, 0.8, 48),
      new THREE.MeshStandardMaterial({
        map: floorTexture,
        roughness: 0.72,
        metalness: 0.22,
      })
    );
    arenaFloor.position.y = -0.4;
    arenaFloor.receiveShadow = true;
    scene.add(arenaFloor);

    // Perimeter Neon Rim
    const perimeterRim = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_RADIUS + 0.35, 0.14, 12, 64),
      new THREE.MeshStandardMaterial({
        color: theme.ambientHex,
        roughness: 0.25,
        metalness: 0.5,
        emissive: theme.ambientHex,
        emissiveIntensity: 0.65,
      })
    );
    perimeterRim.rotation.x = Math.PI / 2;
    perimeterRim.position.y = 0.08;
    scene.add(perimeterRim);

    // Outer Architectural Pillars (8 symmetrical landmarks)
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const pillar = buildArchitecturalPillar(theme.pillarHex, theme.ambientHex);
      pillar.position.set(
        Math.cos(angle) * (ARENA_RADIUS + 0.4),
        0,
        Math.sin(angle) * (ARENA_RADIUS + 0.4)
      );
      pillar.lookAt(0, 0, 0);
      scene.add(pillar);
    }

    // Instanced Ambient Floating Data Shards (1 draw call for 60 objects)
    const shardCount = 60;
    const shardGeo = new THREE.OctahedronGeometry(0.18, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: theme.ambientHex,
      roughness: 0.25,
      metalness: 0.4,
      emissive: theme.ambientHex,
      emissiveIntensity: 0.6,
    });
    const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    const shardSeeds = Array.from({ length: shardCount }, (_, i) => ({
      angle: (i / shardCount) * Math.PI * 2,
      radius: ARENA_RADIUS + 2.5 + ((i * 19) % 14),
      y: 2.2 + ((i * 7) % 11),
      speed: 0.08 + ((i * 3) % 7) * 0.015,
      phase: i * 0.7,
    }));
    scene.add(shardMesh);

    // Pooled 3D Burst Particles (36 reusable shards, zero runtime allocations)
    const poolSize = 36;
    const particleGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const particles: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
    }> = [];
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(particleGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      particles.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.45,
      });
    }

    function spawnBurst(origin: THREE.Vector3, hexColor: number, count = 12) {
      let spawned = 0;
      for (let i = 0; i < particles.length && spawned < count; i++) {
        const p = particles[i];
        if (p.life <= 0) {
          const theta = (spawned / count) * Math.PI * 2 + Math.random() * 0.4;
          const speed = 4.5 + Math.random() * 4.5;
          p.mesh.position.copy(origin);
          p.mesh.position.y = Math.max(0.6, origin.y);
          p.vel.set(
            Math.cos(theta) * speed,
            2.8 + Math.random() * 3.2,
            Math.sin(theta) * speed
          );
          p.mat.color.setHex(hexColor);
          p.mat.opacity = 1;
          p.life = 0.48;
          p.maxLife = 0.48;
          p.mesh.visible = true;
          p.mesh.scale.setScalar(1);
          spawned++;
        }
      }
    }

    // Player Drone
    const player = buildPlayerDrone();
    scene.add(player.root);

    // Concept Pylons
    interface PylonEntity {
      concept: ArenaConceptItem;
      root: THREE.Group;
      crystal: THREE.Mesh;
      halo: THREE.Mesh;
      collected: boolean;
      respawnTimer: number;
    }
    const pylons: PylonEntity[] = [];
    const clickableMeshes: THREE.Object3D[] = [];

    arenaConcepts.forEach((concept, idx) => {
      const built = buildConceptPylon(theme.crystalHex, concept);
      const angle = (idx / arenaConcepts.length) * Math.PI * 2;
      const dist = 7.5 + (idx % 2) * 4.5;
      built.root.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      scene.add(built.root);
      clickableMeshes.push(built.root);
      pylons.push({
        concept,
        root: built.root,
        crystal: built.crystal,
        halo: built.halo,
        collected: false,
        respawnTimer: 0,
      });
    });

    // Misconception Hazard Drones (3 active patrols with lunge telegraph)
    interface HazardEntity {
      root: THREE.Group;
      coreMat: THREE.MeshStandardMaterial;
      bladeRing: THREE.Group;
      vel: THREE.Vector3;
      state: 'patrol' | 'windup' | 'lunge' | 'respawn';
      stateTimer: number;
      targetDir: THREE.Vector3;
    }
    const hazards: HazardEntity[] = [];
    for (let i = 0; i < 3; i++) {
      const built = buildHazardDrone();
      const angle = (i / 3) * Math.PI * 2 + 0.7;
      built.root.position.set(Math.cos(angle) * 13, 0, Math.sin(angle) * 13);
      scene.add(built.root);
      hazards.push({
        root: built.root,
        coreMat: built.coreMat,
        bladeRing: built.bladeRing,
        vel: new THREE.Vector3(),
        state: 'patrol',
        stateTimer: 1.5 + i * 0.9,
        targetDir: new THREE.Vector3(1, 0, 0),
      });
    }

    // Gameplay runtime state (kept in closure for 60fps zero-re-render simulation)
    const playerVel = new THREE.Vector3();
    const heldKeys = new Set<string>();
    const justPressed = new Set<string>();
    let dashTimer = 0;
    let dashCooldown = 0;
    let invulnTimer = 0;
    let hitstopTimer = 0;
    let shakeIntensity = 0;
    let localScore = 0;
    let localShields = 3;
    let localCombo = 0;
    let localCaptured = 0;
    let localWave = 1;
    let hudSyncAccum = 0;
    const dummyObj = new THREE.Object3D();

    function resetGameState() {
      player.root.position.set(0, 0, 0);
      player.root.rotation.set(0, 0, 0);
      playerVel.set(0, 0, 0);
      dashTimer = 0;
      dashCooldown = 0;
      invulnTimer = 0;
      hitstopTimer = 0;
      shakeIntensity = 0;
      localScore = 0;
      localShields = 3;
      localCombo = 0;
      localCaptured = 0;
      localWave = 1;
      heldKeys.clear();
      justPressed.clear();

      pylons.forEach((p, idx) => {
        const angle = (idx / pylons.length) * Math.PI * 2;
        const dist = 7.5 + (idx % 2) * 4.5;
        p.root.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
        p.root.visible = true;
        p.collected = false;
        p.respawnTimer = 0;
      });

      hazards.forEach((h, idx) => {
        const angle = (idx / hazards.length) * Math.PI * 2 + 0.7;
        h.root.position.set(Math.cos(angle) * 13.5, 0, Math.sin(angle) * 13.5);
        h.root.visible = true;
        h.state = 'patrol';
        h.stateTimer = 1.4 + idx * 0.8;
        h.coreMat.emissive.setHex(0xb11235);
        h.coreMat.emissiveIntensity = 0.65;
      });

      setScore(0);
      setShields(3);
      setCombo(0);
      setCapturedCount(0);
      setWave(1);
      setDashReadyPct(100);
      setRecentInsight(null);
    }

    resetGameTriggerRef.current = resetGameState;

    // Input listeners (clear held keys on window blur so movement never sticks)
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          e.code
        ) &&
        modeRef.current === 'playing'
      ) {
        e.preventDefault();
      }
      if (!heldKeys.has(e.code)) {
        justPressed.add(e.code);
      }
      heldKeys.add(e.code);

      if (e.code === 'Escape') {
        if (modeRef.current === 'playing') {
          heldKeys.clear();
          setMode('paused');
        } else if (modeRef.current === 'paused') {
          setMode('playing');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };

    const onBlur = () => {
      heldKeys.clear();
      justPressed.clear();
    };

    // Raycaster for Explore mode clicking on 3D Concept Monuments
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (modeRef.current !== 'explore') return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, true);
      if (hits.length > 0) {
        const hitConcept = hits[0].object.userData.concept as
          | ArenaConceptItem
          | undefined;
        if (hitConcept) {
          audio.playSelect();
          setInspectedConcept(hitConcept);
          // Smoothly point orbit target toward clicked monument
          const parentPylon = pylons.find((p) => p.concept.id === hitConcept.id);
          if (parentPylon) {
            orbitControls.target.set(
              parentPylon.root.position.x,
              1.4,
              parentPylon.root.position.z
            );
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Main simulation + render loop with software WebGL pacing
    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      if (isSoftwareGl) {
        setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(cb);
        }, 0);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    }

    function commitBestScore(nextScore: number) {
      setBestScore((prev) => {
        const updated = Math.max(prev, nextScore);
        try {
          window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(updated));
        } catch {
          // Ignore storage restrictions
        }
        return updated;
      });
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      elapsed += dt;

      const currentMode = modeRef.current;

      // Animate ambient instanced shards
      for (let i = 0; i < shardCount; i++) {
        const s = shardSeeds[i];
        const a = s.angle + elapsed * s.speed;
        dummyObj.position.set(
          Math.cos(a) * s.radius,
          s.y + Math.sin(elapsed * 1.4 + s.phase) * 0.55,
          Math.sin(a) * s.radius
        );
        dummyObj.rotation.set(elapsed * 0.5 + s.phase, elapsed * 0.7, 0);
        dummyObj.scale.setScalar(1);
        dummyObj.updateMatrix();
        shardMesh.setMatrixAt(i, dummyObj.matrix);
      }
      shardMesh.instanceMatrix.needsUpdate = true;

      // Animate pylons
      pylons.forEach((p, idx) => {
        if (p.collected) return;
        p.crystal.rotation.y += dt * 1.45;
        p.crystal.position.y = 1.48 + Math.sin(elapsed * 2.4 + idx) * 0.16;
        p.halo.rotation.x = Math.sin(elapsed * 1.3 + idx) * 0.55 + Math.PI / 2;
        p.halo.rotation.y += dt * 1.1;
      });

      // Animate burst particles
      for (const p of particles) {
        if (p.life > 0) {
          p.life -= dt;
          p.vel.y -= 9.5 * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          const ratio = Math.max(0, p.life / p.maxLife);
          p.mat.opacity = ratio;
          p.mesh.scale.setScalar(0.4 + ratio * 0.9);
          p.mesh.rotation.x += dt * 5;
          p.mesh.rotation.y += dt * 4;
          if (p.life <= 0) {
            p.mesh.visible = false;
          }
        }
      }

      if (currentMode === 'title' || currentMode === 'victory' || currentMode === 'gameover') {
        orbitControls.enabled = false;
        const camAngle = elapsed * 0.22;
        camera.position.set(
          Math.cos(camAngle) * 19,
          12.5 + Math.sin(elapsed * 0.4) * 1.2,
          Math.sin(camAngle) * 19
        );
        camera.lookAt(0, 1.4, 0);
        player.root.position.y = Math.sin(elapsed * 2.5) * 0.12;
        player.ring.rotation.z += dt * 1.8;
      } else if (currentMode === 'explore') {
        orbitControls.enabled = true;
        orbitControls.autoRotate = autoOrbitRef.current;
        orbitControls.autoRotateSpeed = 0.85;
        orbitControls.update();
        player.root.visible = false;
        hazards.forEach((h) => {
          h.root.visible = false;
        });
        pylons.forEach((p) => {
          p.root.visible = true;
          p.collected = false;
        });
      } else if (currentMode === 'playing') {
        orbitControls.enabled = false;
        player.root.visible = true;

        if (hitstopTimer > 0) {
          hitstopTimer -= dt;
        } else {
          // Movement input
          const moveX =
            (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) -
            (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);
          const moveZ =
            (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0) -
            (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0);

          if (dashCooldown > 0) dashCooldown = Math.max(0, dashCooldown - dt);
          if (dashTimer > 0) dashTimer = Math.max(0, dashTimer - dt);
          if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

          // Space triggers Pulse Dash
          if (justPressed.has('Space') && dashCooldown <= 0) {
            dashTimer = 0.24;
            dashCooldown = 1.6;
            audio.playDash();
            spawnBurst(player.root.position, 0xc9a0ff, 10);
            shakeIntensity = Math.max(shakeIntensity, 0.18);
          }

          const inputVec = new THREE.Vector3(moveX, 0, moveZ);
          if (inputVec.lengthSq() > 0) {
            inputVec.normalize();
            const speed = dashTimer > 0 ? 22 : 11.2;
            playerVel.lerp(inputVec.multiplyScalar(speed), Math.min(1, dt * 14));
            const targetRot = Math.atan2(-playerVel.x, -playerVel.z);
            let diff = targetRot - player.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            player.root.rotation.y += diff * Math.min(1, dt * 12);
          } else {
            playerVel.multiplyScalar(Math.max(0, 1 - dt * 10));
          }

          player.root.position.addScaledVector(playerVel, dt);
          const distFromCenter = Math.hypot(
            player.root.position.x,
            player.root.position.z
          );
          if (distFromCenter > ARENA_RADIUS - 1.1) {
            const scale = (ARENA_RADIUS - 1.1) / distFromCenter;
            player.root.position.x *= scale;
            player.root.position.z *= scale;
          }

          // Hover bob & dash glow
          player.root.position.y = Math.sin(elapsed * 4.5) * 0.08;
          player.ring.rotation.z += dt * (dashTimer > 0 ? 9 : 2.4);
          if (invulnTimer > 0) {
            player.hullMat.emissive.setHex(
              Math.floor(elapsed * 20) % 2 === 0 ? 0xff6b81 : 0x000000
            );
            player.hullMat.emissiveIntensity = 0.7;
          } else if (dashTimer > 0) {
            player.hullMat.emissive.setHex(0xb57bff);
            player.hullMat.emissiveIntensity = 0.85;
          } else {
            player.hullMat.emissive.setHex(0x000000);
            player.hullMat.emissiveIntensity = 0;
          }

          // Check Concept Pylon capture
          for (const p of pylons) {
            if (p.collected) continue;
            const d = player.root.position.distanceTo(p.root.position);
            if (d < 1.85) {
              p.collected = true;
              p.root.visible = false;
              localCombo += 1;
              localCaptured += 1;
              localScore += 100 + localCombo * 25;
              hitstopTimer = 0.045;
              shakeIntensity = Math.max(shakeIntensity, 0.24);
              audio.playCollect(localCombo);
              spawnBurst(p.root.position, theme.crystalHex, 14);
              setRecentInsight(p.concept);
              setScore(localScore);
              setCombo(localCombo);
              setCapturedCount(localCaptured);
              commitBestScore(localScore);

              // Check Wave Completion / Victory
              if (localCaptured >= totalWaveGoal) {
                if (localWave >= 2) {
                  audio.playVictory();
                  commitBestScore(localScore + 250);
                  setScore(localScore + 250);
                  setMode('victory');
                } else {
                  localWave += 1;
                  localCaptured = 0;
                  setWave(localWave);
                  setCapturedCount(0);
                  // Respawn pylons in fresh positions for Wave 2
                  pylons.forEach((rp, rIdx) => {
                    const a = (rIdx / pylons.length) * Math.PI * 2 + 0.55;
                    const r = 6.5 + ((rIdx + 1) % 2) * 5.8;
                    rp.root.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
                    rp.collected = false;
                    rp.root.visible = true;
                  });
                }
              }
            }
          }

          // Update Misconception Hazard Drones (Patrol -> Windup Telegraph -> Lunge)
          const speedScale = 1 + (localWave - 1) * 0.22;
          for (const h of hazards) {
            if (h.state === 'respawn') {
              h.stateTimer -= dt;
              if (h.stateTimer <= 0) {
                const a = Math.random() * Math.PI * 2;
                h.root.position.set(Math.cos(a) * 14.5, 0, Math.sin(a) * 14.5);
                h.root.visible = true;
                h.state = 'patrol';
                h.stateTimer = 1.8;
                h.coreMat.emissive.setHex(0xb11235);
                h.coreMat.emissiveIntensity = 0.65;
              }
              continue;
            }

            h.root.visible = true;
            h.bladeRing.rotation.y += dt * (h.state === 'windup' ? 14 : 4.2);

            const toPlayer = new THREE.Vector3().subVectors(
              player.root.position,
              h.root.position
            );
            toPlayer.y = 0;
            const distToPlayer = toPlayer.length();

            if (h.state === 'patrol') {
              if (distToPlayer > 0.1) {
                toPlayer.normalize();
                h.root.position.addScaledVector(toPlayer, 3.3 * speedScale * dt);
              }
              h.stateTimer -= dt;
              if (h.stateTimer <= 0 && distToPlayer < 12.5) {
                h.state = 'windup';
                h.stateTimer = 0.55; // Clear windup telegraph
                h.targetDir.copy(toPlayer).normalize();
              }
            } else if (h.state === 'windup') {
              // Telegraph flash before lunge
              h.coreMat.emissive.setHex(
                Math.floor(elapsed * 22) % 2 === 0 ? 0xffffff : 0xff6b81
              );
              h.coreMat.emissiveIntensity = 1.4;
              h.stateTimer -= dt;
              if (h.stateTimer <= 0) {
                h.state = 'lunge';
                h.stateTimer = 0.52;
                h.coreMat.emissive.setHex(0xff3b5c);
                h.coreMat.emissiveIntensity = 1.1;
              }
            } else if (h.state === 'lunge') {
              h.root.position.addScaledVector(
                h.targetDir,
                11.8 * speedScale * dt
              );
              h.stateTimer -= dt;
              if (h.stateTimer <= 0) {
                h.state = 'patrol';
                h.stateTimer = 2.0;
                h.coreMat.emissive.setHex(0xb11235);
                h.coreMat.emissiveIntensity = 0.65;
              }
            }

            // Clamp hazard inside arena
            const hDist = Math.hypot(h.root.position.x, h.root.position.z);
            if (hDist > ARENA_RADIUS - 1.2) {
              const s = (ARENA_RADIUS - 1.2) / hDist;
              h.root.position.x *= s;
              h.root.position.z *= s;
            }

            // Collision with player
            if (distToPlayer < 1.55) {
              if (dashTimer > 0) {
                // Pulse-Dash shatters the misconception hazard!
                h.state = 'respawn';
                h.stateTimer = 3.2;
                h.root.visible = false;
                localScore += 150;
                localCombo += 1;
                hitstopTimer = 0.055;
                shakeIntensity = Math.max(shakeIntensity, 0.35);
                audio.playShatter();
                spawnBurst(h.root.position, 0xff6b81, 16);
                setScore(localScore);
                setCombo(localCombo);
                commitBestScore(localScore);
              } else if (invulnTimer <= 0) {
                invulnTimer = 1.35;
                localShields -= 1;
                localCombo = 0;
                hitstopTimer = 0.06;
                shakeIntensity = 0.45;
                audio.playDamage();
                spawnBurst(player.root.position, 0xb11235, 14);
                setShields(localShields);
                setCombo(0);
                if (localShields <= 0) {
                  commitBestScore(localScore);
                  setMode('gameover');
                }
              }
            }
          }
        }

        // Smooth follow camera with decaying shake
        const desiredCamPos = new THREE.Vector3(
          player.root.position.x * 0.72,
          13.5,
          player.root.position.z * 0.72 + 12.5
        );
        camera.position.lerp(desiredCamPos, Math.min(1, dt * 6));
        if (shakeIntensity > 0.005) {
          camera.position.x += (Math.random() - 0.5) * shakeIntensity;
          camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.6;
          shakeIntensity *= Math.pow(0.06, dt);
        } else {
          shakeIntensity = 0;
        }
        camera.lookAt(
          player.root.position.x * 0.55,
          0.9,
          player.root.position.z * 0.55
        );

        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.08) {
          hudSyncAccum = 0;
          setDashReadyPct(
            dashCooldown <= 0
              ? 100
              : Math.round(((1.6 - dashCooldown) / 1.6) * 100)
          );
        }
      }

      justPressed.clear();
      renderer.render(scene, camera);
      afterDraw(tick);
    }

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      orbitControls.dispose();
      audio.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      floorTexture.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
  }, [themeId, arenaConcepts, totalWaveGoal]);

  const activeTheme = WORLD_THEMES[themeId];

  return (
    <div className="fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-[#0e1116] select-none">
      {/* Full-Bleed 3D WebGL Canvas */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Top-Right Compact Utility Controls (always reachable, NO backdrop-filter) */}
      <div className="pointer-events-auto fixed top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsMuted((m) => !m)}
          aria-label={isMuted ? 'Unmute game sound' : 'Mute game sound'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#2E3332] bg-[#121414]/90 text-[#F2F2F2] transition-colors hover:border-[#B57BFF]"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4 text-[#FF6B81]" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#C9A0FF]" />
          )}
        </button>

        {mode === 'playing' && (
          <button
            type="button"
            onClick={() => setMode('paused')}
            aria-label="Pause game"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#2E3332] bg-[#121414]/90 text-[#F2F2F2] transition-colors hover:border-[#B57BFF]"
          >
            <Pause className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#2E3332] bg-[#121414]/90 px-3.5 text-xs font-semibold text-[#F2F2F2] transition-colors hover:border-[#B11235] hover:text-[#FF6B81]"
        >
          <X className="h-4 w-4" />
          <span>Exit 3D</span>
        </button>
      </div>

      {/* PLAYING HUD — Minimal, High Contrast, Zero Clutter */}
      {mode === 'playing' && (
        <>
          <div className="pointer-events-none fixed top-4 left-4 z-20 flex flex-wrap items-center gap-3">
            <div className="rounded-[10px] border border-[#2E3332] bg-[#121414]/90 px-4 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A8B0AD]">
                Score · Wave {wave}/2
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-xl font-bold tabular-nums text-[#F2F2F2]">
                  {score}
                </span>
                {combo > 1 && (
                  <span className="text-xs font-bold text-[#C9A0FF] tabular-nums">
                    {combo}x Combo
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-[10px] border border-[#2E3332] bg-[#121414]/90 px-4 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A8B0AD]">
                Shields
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                {[0, 1, 2].map((idx) => (
                  <Shield
                    key={idx}
                    className={`h-4 w-4 ${
                      idx < shields
                        ? 'fill-[#6FCF97] text-[#6FCF97]'
                        : 'text-[#2E3332]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-[10px] border border-[#2E3332] bg-[#121414]/90 px-4 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A8B0AD]">
                Nodes Secured
              </div>
              <div className="text-sm font-bold tabular-nums text-[#6FCF97]">
                {capturedCount} / {totalWaveGoal}
              </div>
            </div>
          </div>

          {/* Bottom-Center Dash Meter + Captured Concept Insight */}
          <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 flex w-[92vw] max-w-[560px] -translate-x-1/2 flex-col items-center gap-2">
            {recentInsight && (
              <div className="w-full rounded-[10px] border border-[#6FCF97]/50 bg-[#121414]/92 px-4 py-2.5 text-center">
                <div className="text-xs font-bold text-[#6FCF97]">
                  Captured: {recentInsight.title}
                </div>
                <p className="mt-0.5 text-xs text-[#F2F2F2]">
                  {recentInsight.shortExplanation}
                </p>
              </div>
            )}

            <div className="flex items-center gap-4 rounded-[10px] border border-[#2E3332] bg-[#121414]/90 px-4 py-2 text-xs text-[#A8B0AD]">
              <span>
                <strong className="text-[#F2F2F2]">WASD / Arrows</strong> Move
              </span>
              <span className="flex items-center gap-2">
                <strong className="text-[#C9A0FF]">Space</strong> Pulse Dash
                <span className="inline-block h-2 w-16 overflow-hidden rounded-full bg-[#242827]">
                  <span
                    style={{ width: `${dashReadyPct}%` }}
                    className="block h-full bg-[#B57BFF]"
                  />
                </span>
              </span>
              <span>
                <strong className="text-[#F2F2F2]">Esc</strong> Pause
              </span>
            </div>
          </div>
        </>
      )}

      {/* EXPLORE MODE: Clicked Monument Info Card + Collapsible Bottom Dock (<= 15% height) */}
      {mode === 'explore' && (
        <>
          {inspectedConcept && (
            <div className="pointer-events-auto fixed top-4 left-4 z-20 w-[90vw] max-w-[360px] rounded-[12px] border border-[#B57BFF]/55 bg-[#121414]/94 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C9A0FF]">
                    {inspectedConcept.masteryLabel}
                  </span>
                  <h2 className="mt-0.5 text-base font-bold text-[#F2F2F2]">
                    {inspectedConcept.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedConcept(null)}
                  className="text-[#A8B0AD] hover:text-[#F2F2F2]"
                  aria-label="Close monument details"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#A8B0AD]">
                {inspectedConcept.shortExplanation}
              </p>
              <p className="mt-2.5 text-[11px] text-[#6FCF97]">
                Click any floating crystal monument in the 3D world to inspect it.
              </p>
            </div>
          )}

          {/* Collapsible Bottom Control Dock */}
          <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
            <div className="rounded-[12px] border border-[#2E3332] bg-[#121414]/94 px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDockExpanded((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C9A0FF]"
                >
                  <Compass className="h-4 w-4" />
                  <span>{activeTheme.name}</span>
                  {dockExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronUp className="h-3.5 w-3.5" />
                  )}
                </button>

                {dockExpanded && (
                  <div className="flex flex-wrap items-center gap-2">
                    {(Object.values(WORLD_THEMES) as WorldThemeConfig[]).map(
                      (t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setThemeId(t.id)}
                          className={`rounded-[8px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            themeId === t.id
                              ? 'border-[#B57BFF] bg-[#7C3AED]/25 text-[#F2F2F2]'
                              : 'border-[#2E3332] bg-[#1C1F1F] text-[#A8B0AD] hover:text-[#F2F2F2]'
                          }`}
                        >
                          {t.name}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => setAutoOrbit((v) => !v)}
                      className={`rounded-[8px] border px-2.5 py-1 text-xs font-semibold ${
                        autoOrbit
                          ? 'border-[#6FCF97]/60 text-[#6FCF97]'
                          : 'border-[#2E3332] text-[#A8B0AD]'
                      }`}
                    >
                      {autoOrbit ? 'Orbit On' : 'Orbit Off'}
                    </button>

                    <button
                      type="button"
                      onClick={startPlaying}
                      className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1F6F43] px-3 py-1 text-xs font-semibold text-[#F2F2F2] hover:bg-[#268551]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Play Arena</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {mode === 'title' && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-[#0e1116]/68 px-6">
          <div className="w-full max-w-[540px] rounded-[16px] border border-[#2E3332] bg-[#121414]/95 p-7 text-center">
            <div className="mx-auto mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#C9A0FF]">
              <Gamepad2 className="h-4 w-4" />
              <span>Interactive 3D Study World & Arcade</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-[#F2F2F2] sm:text-4xl">
              CONCEPT ARENA <span className="text-[#B57BFF]">3D</span>
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-[#A8B0AD]">
              Pilot your drone across 3D study worlds to capture{' '}
              <span className="font-semibold text-[#6FCF97]">
                {sourceTitle || 'Operating Systems'}
              </span>{' '}
              concept pylons and pulse-dash through crimson misconception hunters.
            </p>

            {/* Selectable Playable World Theme */}
            <div className="mt-5 grid gap-2 sm:grid-cols-3 text-left">
              {(Object.values(WORLD_THEMES) as WorldThemeConfig[]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`rounded-[10px] border p-3 transition-colors ${
                    themeId === t.id
                      ? 'border-[#B57BFF] bg-[#7C3AED]/20'
                      : 'border-[#2E3332] bg-[#1C1F1F] hover:border-[#A8B0AD]/50'
                  }`}
                >
                  <div className="text-xs font-bold text-[#F2F2F2]">{t.name}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[#A8B0AD]">
                    {t.tagline}
                  </div>
                </button>
              ))}
            </div>

            {bestScore > 0 && (
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6FCF97]">
                <Trophy className="h-3.5 w-3.5" />
                <span>Best Arena Score: {bestScore}</span>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startPlaying}
                className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-6 py-3 text-sm font-bold text-[#F2F2F2] transition-colors hover:bg-[#268551]"
              >
                <Play className="h-4 w-4" />
                <span>Play Arena</span>
              </button>

              <button
                type="button"
                onClick={startExplore}
                className="ws-lift inline-flex items-center gap-2 rounded-[12px] border border-[#B57BFF]/55 bg-[#1C1F1F] px-5 py-3 text-sm font-semibold text-[#C9A0FF] transition-colors hover:border-[#B57BFF] hover:bg-[#7C3AED]/15"
              >
                <Compass className="h-4 w-4" />
                <span>Free-Roam 3D Explorer</span>
              </button>
            </div>

            <div className="mt-5 border-t border-[#2E3332] pt-4 text-xs text-[#A8B0AD]">
              <strong className="text-[#F2F2F2]">WASD / Arrow Keys</strong> to fly ·{' '}
              <strong className="text-[#C9A0FF]">Space</strong> to Pulse-Dash &amp; shatter hazards ·{' '}
              <strong className="text-[#F2F2F2]">Drag + Click</strong> in Explorer mode
            </div>
          </div>
        </div>
      )}

      {/* PAUSE / VICTORY / GAME OVER MODAL */}
      {(mode === 'paused' || mode === 'victory' || mode === 'gameover') && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0e1116]/75 px-6">
          <div className="w-full max-w-[420px] rounded-[16px] border border-[#2E3332] bg-[#121414]/96 p-7 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#2E3332] bg-[#1C1F1F]">
              {mode === 'victory' ? (
                <Trophy className="h-6 w-6 text-[#6FCF97]" />
              ) : mode === 'gameover' ? (
                <Sparkles className="h-6 w-6 text-[#FF6B81]" />
              ) : (
                <Pause className="h-6 w-6 text-[#C9A0FF]" />
              )}
            </div>

            <h2 className="text-2xl font-bold text-[#F2F2F2]">
              {mode === 'victory' && 'Mastery Wave Cleared'}
              {mode === 'gameover' && 'Shields Depleted'}
              {mode === 'paused' && 'Arena Paused'}
            </h2>

            <p className="mt-1.5 text-sm text-[#A8B0AD]">
              {mode === 'victory' &&
                'You captured every concept node and shattered the misconception patrols.'}
              {mode === 'gameover' &&
                'Tip: Time your Space Pulse-Dash when a hunter flashes white to shatter it for bonus points.'}
              {mode === 'paused' && 'Take a breather or switch into 3D Explorer mode.'}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-[10px] border border-[#2E3332] bg-[#1C1F1F] p-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#A8B0AD]">
                  Score
                </div>
                <div className="text-xl font-bold tabular-nums text-[#F2F2F2]">
                  {score}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#A8B0AD]">
                  Best
                </div>
                <div className="text-xl font-bold tabular-nums text-[#6FCF97]">
                  {bestScore}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {mode === 'paused' ? (
                <button
                  type="button"
                  onClick={() => setMode('playing')}
                  className="inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-2.5 text-sm font-semibold text-[#F2F2F2] hover:bg-[#268551]"
                >
                  <Play className="h-4 w-4" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startPlaying}
                  className="inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-2.5 text-sm font-semibold text-[#F2F2F2] hover:bg-[#268551]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Play Again</span>
                </button>
              )}

              <button
                type="button"
                onClick={startExplore}
                className="inline-flex items-center gap-2 rounded-[12px] border border-[#B57BFF]/50 bg-[#1C1F1F] px-4 py-2.5 text-sm font-semibold text-[#C9A0FF] hover:border-[#B57BFF]"
              >
                <Compass className="h-4 w-4" />
                <span>Explore World</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
