import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowDownToLine,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Crosshair,
  DoorOpen,
  ExternalLink,
  Flame,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Swords,
  Target,
  User,
  Copy,
  Check,
} from 'lucide-react';
import { CharacterProfile, ScopeType, SensitivityConfig, WeaponId } from '../types';
import { formatConfigForClipboard } from '../data/presets';
import { getWeaponById, WEAPONS } from '../data/character';
import {
  DEFAULT_HUD_LAYOUT,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudLayout,
  loadHudLayout,
  saveHudLayout,
} from '../data/hudLayout';
import {
  DEFAULT_MOVEMENT_SETTINGS,
  loadMovementSettings,
  MOVEMENT_PRESETS,
  MovementSettings,
  SAMURAI_MOVEMENT_TIPS,
  saveMovementSettings,
} from '../data/movementSettings';
import { buildVexCharacter, VexCharacterRig } from '../three/buildCharacter';
import { BloodSystem, createBloodSystem } from '../three/bloodEffects';
import {
  buildArenaEnvironment,
  createEnemyTarget3D,
  EnemyTarget3D,
  getOpenWorldZone,
  InteractiveDoor,
  WORLD_BOUND,
} from '../three/buildEnvironment';
import { createWorldLifeSystem, WorldLifeSystem } from '../three/worldLife';
import { playKatanaCut, playPlayerHit, playSamuraiPain, playSamuraiSwing, playShot, playTap } from '../utils/audio';

type Posture = 'stand' | 'crouch' | 'prone';

interface FreeFireArenaProps {
  config: SensitivityConfig;
  character: CharacterProfile;
  muted: boolean;
  onChange: (key: keyof SensitivityConfig, value: number) => void;
  onChangeWeapon: (weapon: WeaponId) => void;
  onOpenTools: () => void;
  onOpenCharacter: () => void;
}

interface DamagePop {
  id: number;
  x: number;
  y: number;
  amount: number;
  isHead: boolean;
  label?: string;
}

interface MinimapDot {
  x: number; // 0..100
  z: number; // 0..100
}

const SCOPE_OPTIONS: {
  id: ScopeType;
  label: string;
  configKey: keyof SensitivityConfig;
  fov: number;
  camDist: number;
  camRight: number;
}[] = [
  { id: 'general', label: 'Sin mira', configKey: 'general', fov: 58, camDist: 5.8, camRight: 0.95 },
  { id: 'redDot', label: 'Punto rojo', configKey: 'redDot', fov: 46, camDist: 4.5, camRight: 0.85 },
  { id: 'scope2x', label: 'Mira 2x', configKey: 'scope2x', fov: 35, camDist: 3.7, camRight: 0.72 },
  { id: 'scope4x', label: 'Mira 4x', configKey: 'scope4x', fov: 25, camDist: 3.1, camRight: 0.6 },
  { id: 'sniper', label: 'AWM', configKey: 'sniper', fov: 15, camDist: 2.2, camRight: 0.35 },
];

// Reusable math helpers outside render loop (zero GC)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _centerNdc = new THREE.Vector2(0, 0);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function FreeFireArena({
  config,
  character,
  muted,
  onChange,
  onChangeWeapon,
  onOpenTools,
  onOpenCharacter,
}: FreeFireArenaProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<VexCharacterRig | null>(null);
  const bloodRef = useRef<BloodSystem | null>(null);
  const worldLifeRef = useRef<WorldLifeSystem | null>(null);
  const envDoorsRef = useRef<InteractiveDoor[]>([]);
  const mountedHorseIdRef = useRef<number | null>(null);
  const nearbyHorseIdRef = useRef<number | null>(null);
  const mountedCarriageIdRef = useRef<number | null>(null);
  const nearbyCarriageIdRef = useRef<number | null>(null);
  const nearbyDoorRef = useRef<InteractiveDoor | null>(null);
  const combatAlertRef = useRef({ x: 0, z: 0, timer: 0 });
  const enemiesRef = useRef<EnemyTarget3D[]>([]);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  // Mutable simulation refs (keep WebGL mounted without resets on React state changes)
  const keysRef = useRef<Record<string, boolean>>({});
  const joystickVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const playerStateRef = useRef({
    x: 0,
    y: 0,
    z: 6,
    vy: 0,
    grounded: true,
    yaw: 0, // character facing radians, 0 faces -Z
    camYaw: 0, // camera orbit radians (orbits freely while idle!)
    pitch: -0.06,
    posture: 'stand' as Posture,
    walkPhase: 0,
    recoil: 0,
    flashTimer: 0,
    abilityTimer: 0,
    slashTimer: 0,
    slashDidHit: false,
    slashCombo: 0 as 0 | 1 | 2,
    comboResetTimer: 0,
    damageFlashTimer: 0,
    shakeTimer: 0,
    velX: 0,
    velZ: 0,
    landSquash: 0,
  });
  const lastGunRef = useRef<Exclude<WeaponId, 'katana'>>(
    character.weapon === 'katana' ? 'mp40' : character.weapon
  );

  const configRef = useRef(config);
  configRef.current = config;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const characterRef = useRef(character);
  characterRef.current = character;

  const activeWeapon = getWeaponById(character.weapon);
  const activeWeaponRef = useRef(activeWeapon);
  activeWeaponRef.current = activeWeapon;

  const [scope, setScope] = useState<ScopeType>('general');
  const scopeRef = useRef<ScopeType>(scope);
  scopeRef.current = scope;

  const [posture, setPosture] = useState<Posture>('stand');
  const [ammo, setAmmo] = useState<number>(activeWeapon.magSize);
  const ammoRef = useRef(ammo);
  ammoRef.current = ammo;
  const [reloading, setReloading] = useState<boolean>(false);
  const reloadingRef = useRef(reloading);
  reloadingRef.current = reloading;

  const [playerHp, setPlayerHp] = useState<number>(200);
  const playerHpRef = useRef<number>(200);
  playerHpRef.current = playerHp;
  const [damageFlash, setDamageFlash] = useState<number>(0);
  const [defeatedBanner, setDefeatedBanner] = useState<boolean>(false);
  const [abilityTimer, setAbilityTimer] = useState<number>(0);
  const [eliminations, setEliminations] = useState(0);
  const [headshots, setHeadshots] = useState(0);
  const [score, setScore] = useState(0);
  const [shots, setShots] = useState(0);
  const [hits, setHits] = useState(0);
  const [pops, setPops] = useState<DamagePop[]>([]);
  const [dockOpen, setDockOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isFiringDrag, setIsFiringDrag] = useState(false);
  const [minimap, setMinimap] = useState<{
    player: MinimapDot;
    enemies: (MinimapDot & { provoked?: boolean })[];
    zone: string;
  }>({
    player: { x: 50, z: 54 },
    enemies: [],
    zone: 'Santuario Torii',
  });
  const [joyVisual, setJoyVisual] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hudLayout, setHudLayout] = useState<HudLayout>(loadHudLayout);
  const [hudEditMode, setHudEditMode] = useState(false);
  const [configTab, setConfigTab] = useState<'controles' | 'movimientos'>('controles');
  const [movementSettings, setMovementSettings] = useState<MovementSettings>(loadMovementSettings);
  const movementSettingsRef = useRef<MovementSettings>(movementSettings);
  movementSettingsRef.current = movementSettings;
  const [liveTip, setLiveTip] = useState<string>('');
  const lastLiveTipRef = useRef<string>('');
  const [isMounted, setIsMounted] = useState(false);
  const [nearbyHorseId, setNearbyHorseId] = useState<number | null>(null);
  const [isDrivingCarriage, setIsDrivingCarriage] = useState(false);
  const [nearbyCarriageId, setNearbyCarriageId] = useState<number | null>(null);
  const [nearbyDoorState, setNearbyDoorState] = useState<{ id: number; open: boolean } | null>(null);
  const [selectedHudId, setSelectedHudId] = useState<HudControlId>('fire');
  const hudDragRef = useRef<{ id: HudControlId; pointerId: number } | null>(null);

  // Fullscreen & Landscape game mode (auto-rotates on portrait phones!)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 900 && window.innerHeight > window.innerWidth
  );
  const [forceRotate, setForceRotate] = useState<boolean>(true);
  const [isPortrait, setIsPortrait] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth
  );

  useEffect(() => {
    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Active CSS 90° rotation when in fullscreen on a portrait screen
  const isCssRotated = isFullscreen && isPortrait && forceRotate;
  const cssRotatedRef = useRef(isCssRotated);
  cssRotatedRef.current = isCssRotated;

  const toggleFullscreenLandscape = useCallback(async () => {
    playTap(mutedRef.current);
    const next = !isFullscreen;
    setIsFullscreen(next);

    if (next) {
      setForceRotate(true);
      try {
        const el = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void>;
        };
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } catch {
        // Fallback CSS fullscreen stays active
      }
      try {
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient?.lock) {
          await orient.lock('landscape');
        }
      } catch {
        // Fallback CSS 90° rotation handles portrait screens cleanly
      }
    } else {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
      try {
        screen.orientation?.unlock?.();
      } catch {
        // ignore
      }
    }
  }, [isFullscreen]);

  // Trigger Three.js resize smoothly whenever fullscreen or rotation changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const mount = mountRef.current;
      const renderer = rendererRef.current;
      const camera = cameraRef.current;
      if (mount && renderer && camera) {
        const w = Math.max(1, mount.clientWidth);
        const h = Math.max(1, mount.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isFullscreen, isCssRotated]);

  // Ensure exact pointer delta mapping even when CSS-rotated 90° clockwise
  const mapDelta = useCallback((dx: number, dy: number) => {
    return cssRotatedRef.current ? { dx: dy, dy: -dx } : { dx, dy };
  }, []);

  const idCounterRef = useRef(1);
  const reloadTimeoutRef = useRef<number | null>(null);
  const autoFireIntervalRef = useRef<number | null>(null);
  const lastShotAtRef = useRef<number>(0);
  const dragLookRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const joyOriginRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const fireDragRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const activeScopeMeta = SCOPE_OPTIONS.find((s) => s.id === scope) ?? SCOPE_OPTIONS[0];
  const activeSensValue = config[activeScopeMeta.configKey];
  const sensMultiplier =
    (0.32 + (activeSensValue / 200) * 1.98) * (0.72 + ((config.dpi - 320) / 640) * 0.65);

  const getLiveSensMultiplier = useCallback(() => {
    const cfg = configRef.current;
    const sc = SCOPE_OPTIONS.find((s) => s.id === scopeRef.current) ?? SCOPE_OPTIONS[0];
    return (
      (0.32 + (cfg[sc.configKey] / 200) * 1.98) *
      (0.72 + ((cfg.dpi - 320) / 640) * 0.65) *
      movementSettingsRef.current.turnSens
    );
  }, []);

  const coyoteTimerRef = useRef(0);
  const jumpBufferRef = useRef(0);
  const lastAbilityShownRef = useRef(0);

  const syncPosture = useCallback((next: Posture) => {
    playTap(mutedRef.current);
    const st = playerStateRef.current;
    // Fast drop-crouch if player taps crouch/prone mid-air
    if (!st.grounded && next !== 'stand' && st.vy > -11) {
      st.vy = -12.5;
    }
    setPosture(next);
    st.posture = next;
  }, []);

  const triggerJump = useCallback(() => {
    const st = playerStateRef.current;
    if (st.posture !== 'stand') {
      st.posture = 'stand';
      setPosture('stand');
    }
    if (st.grounded || coyoteTimerRef.current > 0) {
      playTap(mutedRef.current);
      st.vy = 9.8 * movementSettingsRef.current.jumpBoost;
      st.grounded = false;
      coyoteTimerRef.current = 0;
      jumpBufferRef.current = 0;
      st.landSquash = 0;
    } else {
      // Short jump buffer so tapping right before landing jumps instantly
      jumpBufferRef.current = 0.14;
    }
  }, []);

  const toggleMountHorse = useCallback(() => {
    const wl = worldLifeRef.current;
    if (!wl) return;
    const st = playerStateRef.current;
    const rig = rigRef.current;

    if (mountedCarriageIdRef.current !== null) {
      const id = mountedCarriageIdRef.current;
      wl.dismountCarriage(id, st.x, st.z, st.yaw);
      st.x = Math.max(-WORLD_BOUND + 1, Math.min(WORLD_BOUND - 1, st.x + Math.cos(st.yaw) * 2.1));
      st.z = Math.max(-WORLD_BOUND + 1, Math.min(WORLD_BOUND - 1, st.z - Math.sin(st.yaw) * 2.1));
      mountedCarriageIdRef.current = null;
      if (rig) {
        rig.leftLegPivot.rotation.set(0, 0, 0);
        rig.rightLegPivot.rotation.set(0, 0, 0);
        rig.leftKneePivot.rotation.x = 0;
        rig.rightKneePivot.rotation.x = 0;
      }
      setIsDrivingCarriage(false);
      playTap(mutedRef.current);
      return;
    }

    if (mountedHorseIdRef.current !== null) {
      const id = mountedHorseIdRef.current;
      wl.dismountHorse(id, st.x + Math.cos(st.yaw) * 1.1, st.z - Math.sin(st.yaw) * 1.1, st.yaw);
      mountedHorseIdRef.current = null;
      if (rig) {
        rig.leftLegPivot.rotation.set(0, 0, 0);
        rig.rightLegPivot.rotation.set(0, 0, 0);
        rig.leftKneePivot.rotation.x = 0;
        rig.rightKneePivot.rotation.x = 0;
      }
      setIsMounted(false);
      playTap(mutedRef.current);
      return;
    }

    const targetHorseId = nearbyHorseIdRef.current;
    if (targetHorseId !== null && wl.mountHorse(targetHorseId)) {
      mountedHorseIdRef.current = targetHorseId;
      st.yaw = st.camYaw;
      st.posture = 'stand';
      setPosture('stand');
      setIsMounted(true);
      playTap(mutedRef.current);
      return;
    }

    const targetCarriageId = nearbyCarriageIdRef.current;
    if (targetCarriageId !== null && wl.mountCarriage(targetCarriageId)) {
      mountedCarriageIdRef.current = targetCarriageId;
      st.yaw = st.camYaw;
      st.posture = 'stand';
      setPosture('stand');
      setIsDrivingCarriage(true);
      playTap(mutedRef.current);
    }
  }, []);

  const toggleNearbyDoor = useCallback(() => {
    const d = nearbyDoorRef.current;
    if (!d) return;
    d.open = !d.open;
    setNearbyDoorState({ id: d.id, open: d.open });
    playTap(mutedRef.current);
  }, []);

  const startReload = useCallback(() => {
    if (activeWeaponRef.current.id === 'katana') return;
    if (reloadingRef.current || ammoRef.current === activeWeaponRef.current.magSize) return;
    playTap(mutedRef.current);
    setReloading(true);
    if (reloadTimeoutRef.current) window.clearTimeout(reloadTimeoutRef.current);
    reloadTimeoutRef.current = window.setTimeout(() => {
      setAmmo(activeWeaponRef.current.magSize);
      setReloading(false);
      reloadTimeoutRef.current = null;
    }, activeWeaponRef.current.reloadMs);
  }, []);

  const cycleWeapon = useCallback(() => {
    playTap(mutedRef.current);
    const idx = WEAPONS.findIndex((w) => w.id === characterRef.current.weapon);
    const next = WEAPONS[(idx + 1) % WEAPONS.length];
    onChangeWeapon(next.id);
  }, [onChangeWeapon]);

  const toggleScope = useCallback(() => {
    playTap(mutedRef.current);
    if (scopeRef.current === 'general') {
      setScope(activeWeaponRef.current.defaultScope === 'general' ? 'redDot' : activeWeaponRef.current.defaultScope);
    } else {
      setScope('general');
    }
  }, []);

  const spawnDamagePop = useCallback(
    (x: number, y: number, amount: number, isHead: boolean, label?: string) => {
      const id = ++idCounterRef.current;
      setPops((prev) => [...prev.slice(-7), { id, x, y, amount, isHead, label }]);
      window.setTimeout(() => {
        setPops((prev) => prev.filter((p) => p.id !== id));
      }, 620);
    },
    []
  );

  // Spawn crisp 3D tracer line from gun muzzle to impact point
  const spawnTracer3D = useCallback((start: THREE.Vector3, end: THREE.Vector3, isHead: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({
      color: isHead ? 0xff3b3b : 0xfef08a,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    window.setTimeout(() => {
      scene.remove(line);
      geo.dispose();
      mat.dispose();
    }, 95);
  }, []);

  const fireShot = useCallback(() => {
    const now = performance.now();
    const w = activeWeaponRef.current;
    if (now - lastShotAtRef.current < w.fireCooldownMs) return;

    const st = playerStateRef.current;
    const camera = cameraRef.current;
    const rig = rigRef.current;
    if (!camera || !rig) return;

    // 3-DIRECTION SAMURAI KATANA COMBO (0: Overhead Shōmen-uchi, 1: Right→Left Kesagiri, 2: Left→Right Yoko-giri)
    if (w.id === 'katana') {
      lastShotAtRef.current = now;
      st.slashCombo = (st.comboResetTimer > 0 ? (st.slashCombo + 1) % 3 : 0) as 0 | 1 | 2;
      st.comboResetTimer = 1.35;
      st.slashTimer = 0.44;
      st.slashDidHit = false;
      st.recoil = 0.35;
      setShots((s) => s + 1);
      // Instant steel air whoosh as the katana winds into position
      playKatanaCut(mutedRef.current, false, false, false);
      return;
    }

    if (reloadingRef.current) return;
    if (ammoRef.current <= 0) {
      startReload();
      return;
    }

    lastShotAtRef.current = now;

    const nextAmmo = ammoRef.current - 1;
    setAmmo(nextAmmo);
    ammoRef.current = nextAmmo;
    if (nextAmmo === 0) window.setTimeout(() => startReload(), 140);

    setShots((s) => s + 1);

    st.recoil = 1;
    st.flashTimer = 0.08;
    // Slight upward muzzle climb mimicking Free Fire drag recoil
    st.pitch = Math.min(0.62, st.pitch + 0.011 * w.recoilLift * (st.posture === 'prone' ? 0.55 : st.posture === 'crouch' ? 0.78 : 1));

    _raycaster.setFromCamera(_centerNdc, camera);

    const hitTargets: THREE.Object3D[] = [];
    for (const enemy of enemiesRef.current) {
      if (enemy.hp > 0) {
        hitTargets.push(enemy.headMesh, enemy.bodyMesh);
      }
    }

    const intersects = _raycaster.intersectObjects(hitTargets, false);

    rig.muzzlePoint.getWorldPosition(_v1);
    const farPoint = _v2.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, 46);

    if (intersects.length > 0) {
      const hit = intersects[0];
      const { targetId, part } = hit.object.userData as { targetId: number; part: 'head' | 'body' };
      const enemy = enemiesRef.current.find((e) => e.id === targetId);

      // Samurai bullet-dodge reflex!
      if (enemy && enemy.hp > 0 && enemy.dodgeCooldown <= 0 && Math.random() < 0.52) {
        const roomLeft = enemy.x - enemy.minX;
        const roomRight = enemy.maxX - enemy.x;
        enemy.dodgeDir = roomRight > roomLeft ? 1 : roomLeft > roomRight ? -1 : Math.random() > 0.5 ? 1 : -1;
        enemy.dodgeTimer = 0.36;
        enemy.dodgeCooldown = 1.45;

        spawnTracer3D(_v1, farPoint, false);
        playTap(mutedRef.current);

        const proj = hit.point.clone().project(camera);
        const sx = (proj.x * 0.5 + 0.5) * 100;
        const sy = (-proj.y * 0.5 + 0.5) * 100;
        spawnDamagePop(sx, sy - 6, 0, false, 'ESQUIVÓ');
        return;
      }

      const isHead = part === 'head';
      const dmg = isHead ? w.headDamage : w.bodyDamage;

      spawnTracer3D(_v1, hit.point, isHead);
      playShot(mutedRef.current, isHead);
      setHits((h) => h + 1);
      setScore((sc) => sc + dmg);

      // Project 3D hit point into viewport percentage for damage popup
      const proj = hit.point.clone().project(camera);
      const sx = (proj.x * 0.5 + 0.5) * 100;
      const sy = (-proj.y * 0.5 + 0.5) * 100;
      spawnDamagePop(sx, sy - 4, dmg, isHead);

      if (isHead) {
        setHeadshots((hs) => hs + 1);
        st.abilityTimer = 6;
        setAbilityTimer(6);
        setPlayerHp((hp) => {
          const next = Math.min(200, hp + 25);
          playerHpRef.current = next;
          return next;
        });
      }

      if (enemy) {
        enemy.hp = Math.max(0, enemy.hp - dmg);
        enemy.flashTimer = 0.16;
        if (enemy.hp <= 0) {
          setEliminations((el) => el + 1);
          window.setTimeout(() => {
            enemy.hp = enemy.maxHp;
            const angle = Math.random() * Math.PI * 2;
            const dist = 16 + Math.random() * 14;
            const lim = WORLD_BOUND - 6;
            enemy.x = Math.max(-lim, Math.min(lim, playerStateRef.current.x + Math.cos(angle) * dist));
            enemy.z = Math.max(-lim, Math.min(lim, playerStateRef.current.z + Math.sin(angle) * dist));
            enemy.vx = (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 2.2);
            enemy.dodgeTimer = 0;
            enemy.dodgeCooldown = 0.5;
            enemy.attackTimer = 0;
            enemy.attackCooldown = 1.2;
            enemy.attackDidHit = false;
          }, 340);
        }
      }
    } else {
      spawnTracer3D(_v1, farPoint, false);
      playShot(mutedRef.current, false);
    }
  }, [spawnDamagePop, spawnTracer3D, startReload]);

  const fireShotRef = useRef(fireShot);
  fireShotRef.current = fireShot;

  const startAutoFire = useCallback(() => {
    fireShotRef.current();
    if (activeWeaponRef.current.automatic && autoFireIntervalRef.current === null) {
      autoFireIntervalRef.current = window.setInterval(() => {
        fireShotRef.current();
      }, activeWeaponRef.current.fireCooldownMs + 5);
    }
  }, []);

  const stopAutoFire = useCallback(() => {
    if (autoFireIntervalRef.current !== null) {
      window.clearInterval(autoFireIntervalRef.current);
      autoFireIntervalRef.current = null;
    }
  }, []);

  // Sync skin & weapon to 3D rig whenever props change
  useEffect(() => {
    rigRef.current?.applySkin(character.skin);
  }, [character.skin]);

  useEffect(() => {
    if (character.weapon !== 'katana') {
      lastGunRef.current = character.weapon;
    } else {
      setScope('general');
    }
    rigRef.current?.setWeapon(character.weapon, lastGunRef.current);
    setAmmo(activeWeapon.magSize);
    setReloading(false);
    if (reloadTimeoutRef.current) {
      window.clearTimeout(reloadTimeoutRef.current);
      reloadTimeoutRef.current = null;
    }
  }, [character.weapon, activeWeapon.magSize]);

  // Mount Three.js 3D Third-Person Shooter Engine once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Studio RoomEnvironment reflection for metallic guns, armor, silk sheen, wet puddles, and Damascus katanas
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environmentIntensity = 1.15;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      58,
      mount.clientWidth / Math.max(1, mount.clientHeight),
      0.15,
      420
    );
    cameraRef.current = camera;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const env = buildArenaEnvironment(scene, maxAniso, isSoftwareGl);

    // Build ultra-realistic normal human Miyamoto Musashi ronin rig
    const rig = buildVexCharacter(
      characterRef.current.skin,
      characterRef.current.weapon,
      env.contactShadowTex,
      env.metalBumpTex,
      maxAniso
    );
    scene.add(rig.root);
    rigRef.current = rig;

    // 10 Roaming Human Samurai guards spread across the expanded Open World
    const enemies: EnemyTarget3D[] = [
      createEnemyTarget3D(1, -6.5, -10.5, 2.2, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(2, 6.5, -12.5, -2.4, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(3, -34, -4, 2.6, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(4, -48, 8, -2.0, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(5, 34, -6, 2.4, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(6, 42, 16, -2.2, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(7, 0, -44, 2.6, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(8, 2, 34, -2.1, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(9, 18, 22, 2.0, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
      createEnemyTarget3D(10, -62, -18, -2.2, -WORLD_BOUND, WORLD_BOUND, env.contactShadowTex, env.metalBumpTex),
    ];
    enemies.forEach((e) => scene.add(e.group));
    enemiesRef.current = enemies;

    // Pooled 3D blood droplets & expanding ground splatters
    const blood = createBloodSystem(scene);
    bloodRef.current = blood;

    // Living open-world horses, moving carriages & ordinary civilian villagers
    const worldLife = createWorldLifeSystem(scene, env.contactShadowTex);
    worldLifeRef.current = worldLife;
    envDoorsRef.current = env.doors;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    let frameId = 0;
    let lastTime = performance.now();
    let minimapTick = 0;
    let abilityDisplayTick = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const st = playerStateRef.current;
      const k = keysRef.current;

      // Movement input (keyboard + touch joystick)
      let inX = joystickVecRef.current.x;
      let inZ = joystickVecRef.current.y;
      if (k['a'] || k['arrowleft']) inX -= 1;
      if (k['d'] || k['arrowright']) inX += 1;
      if (k['w'] || k['arrowup']) inZ -= 1;
      if (k['s'] || k['arrowdown']) inZ += 1;

      const movingMag = Math.min(1, Math.hypot(inX, inZ));
      if (st.abilityTimer > 0) {
        st.abilityTimer = Math.max(0, st.abilityTimer - dt);
      }

      // Compute camera-relative movement vector using camYaw (screen orbits freely while idle!)
      _forward.set(-Math.sin(st.camYaw), 0, -Math.cos(st.camYaw));
      _right.set(Math.cos(st.camYaw), 0, -Math.sin(st.camYaw));

      const mvCfg = movementSettingsRef.current;
      const ridingNow = mountedHorseIdRef.current !== null;
      const drivingNow = mountedCarriageIdRef.current !== null;
      const ridingVehicle = ridingNow || drivingNow;
      const baseSpeed = drivingNow
        ? 12.5 * mvCfg.moveSpeed
        : ridingNow
          ? 16.5 * mvCfg.moveSpeed
          : (st.posture === 'prone' ? 2.8 : st.posture === 'crouch' ? 5.4 : 9.0) * mvCfg.moveSpeed;
      const maxSpeed = baseSpeed * (st.abilityTimer > 0 ? 1.35 : 1);

      let targetVx = 0;
      let targetVz = 0;
      let localRight = 0;
      let localFwd = 0;

      if (movingMag > 0.05) {
        const len = Math.max(1, Math.hypot(inX, inZ));
        const nx = inX / len;
        const nz = inZ / len;
        localRight = nx;
        localFwd = -nz; // +1 forward (W), -1 backward (S)
        targetVx = (_right.x * nx - _forward.x * nz) * maxSpeed;
        targetVz = (_right.z * nx - _forward.z * nz) * maxSpeed;
      }

      // Only rotate the character body with the camera when walking, attacking, or riding/driving
      if (movingMag > 0.05 || st.slashTimer > 0 || ridingVehicle) {
        let diff = st.camYaw - st.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnRate = st.slashTimer > 0 ? 18 : ridingVehicle ? 10 : 14;
        st.yaw += diff * Math.min(1, dt * turnRate);
      }

      const accel = (st.grounded ? (movingMag > 0.05 ? (ridingVehicle ? 14 : 24) : (ridingVehicle ? 11 : 20)) : 12) * mvCfg.agility;
      st.velX = THREE.MathUtils.damp(st.velX, targetVx, accel, dt);
      st.velZ = THREE.MathUtils.damp(st.velZ, targetVz, accel, dt);

      const rawNextX = Math.max(-WORLD_BOUND, Math.min(WORLD_BOUND, st.x + st.velX * dt));
      const rawNextZ = Math.max(-WORLD_BOUND, Math.min(WORLD_BOUND, st.z + st.velZ * dt));
      const resolvedPlayer = env.resolveCollisions(rawNextX, rawNextZ, drivingNow ? 1.5 : ridingNow ? 0.85 : 0.45);
      st.x = resolvedPlayer.x;
      st.z = resolvedPlayer.z;

      const currentSpeed = Math.hypot(st.velX, st.velZ);
      const speedNorm = Math.min(1, currentSpeed / Math.max(0.1, baseSpeed));

      // Project actual velocity onto local right/forward axes for authentic directional lean & strafe banking
      const velLocalRight = st.velX * _right.x + st.velZ * _right.z;
      const velLocalFwd = st.velX * _forward.x + st.velZ * _forward.z;
      const strafeRatio = Math.max(-1, Math.min(1, velLocalRight / Math.max(0.1, baseSpeed)));
      const fwdRatio = Math.max(-1, Math.min(1, velLocalFwd / Math.max(0.1, baseSpeed)));

      if (st.grounded && currentSpeed > 0.25) {
        const strideRate = st.posture === 'prone' ? 2.9 : st.posture === 'crouch' ? 2.5 : 2.05;
        st.walkPhase += dt * currentSpeed * strideRate;
      }

      // Crisp action-game jump physics (dual gravity + coyote time + jump buffer!)
      if (jumpBufferRef.current > 0) jumpBufferRef.current = Math.max(0, jumpBufferRef.current - dt);
      if (st.grounded) {
        coyoteTimerRef.current = 0.1;
      } else {
        coyoteTimerRef.current = Math.max(0, coyoteTimerRef.current - dt);
        const gravity = st.vy > 0 ? 27.5 : 33.5;
        st.vy -= gravity * dt;
        st.y += st.vy * dt;
        if (st.y <= 0) {
          st.y = 0;
          st.vy = 0;
          st.grounded = true;
          if (jumpBufferRef.current > 0) {
            st.vy = 9.8 * movementSettingsRef.current.jumpBoost;
            st.grounded = false;
            jumpBufferRef.current = 0;
            playTap(mutedRef.current);
          } else {
            st.landSquash = 0.72;
          }
        }
      }
      st.landSquash = THREE.MathUtils.damp(st.landSquash, 0, 18, dt);

      // Animate character root transform (seated in saddle or carriage bench!)
      if (drivingNow && mountedCarriageIdRef.current !== null) {
        rig.root.position.set(st.x - Math.sin(st.yaw) * 0.48, st.y + 1.15, st.z - Math.cos(st.yaw) * 0.48);
        rig.root.rotation.y = st.yaw;
        worldLife.updateMountedCarriage(mountedCarriageIdRef.current, dt, st.x, st.z, st.yaw, currentSpeed, mutedRef.current);
      } else {
        rig.root.position.set(st.x, st.y + (ridingNow ? 1.02 : 0), st.z);
        rig.root.rotation.y = st.yaw;
        if (ridingNow && mountedHorseIdRef.current !== null) {
          worldLife.updateMountedHorse(mountedHorseIdRef.current, dt, st.x, st.z, st.yaw, currentSpeed, mutedRef.current);
        }
      }
      env.updateDoors(dt);
      const klx = st.x + 16;
      const klz = st.z - 24;
      if (Math.abs(env.keyLight.position.x - klx) > 0.05 || Math.abs(env.keyLight.position.z - klz) > 0.05) {
        env.keyLight.position.set(klx, 22, klz);
        env.keyLight.target.position.set(st.x, 0, st.z);
        env.keyLight.target.updateMatrixWorld();
      }

      // Subtle samurai breathing & calm gliding footstep bob (suriashi — minimal bounce!)
      const idleBreath = Math.sin(now * 0.0024) * 0.012;
      const footstepBob =
        st.grounded && speedNorm > 0.06
          ? Math.abs(Math.sin(st.walkPhase)) * (st.posture === 'prone' ? 0.02 : 0.036) * speedNorm
          : 0;
      const crouchOffset = st.posture === 'prone' ? -0.62 : st.posture === 'crouch' ? -0.34 : -0.05;
      const targetBodyY = crouchOffset + footstepBob - st.landSquash * 0.16 + (st.grounded ? idleBreath * 0.45 : 0);

      // Disciplined samurai posture: slight forward poise & hanmi angled stance
      const postureLeanX =
        st.posture === 'prone'
          ? -Math.PI / 2 + 0.14
          : st.posture === 'crouch'
            ? -0.24 - fwdRatio * 0.1
            : -0.06 - fwdRatio * 0.15 * speedNorm;
      const strafeRoll = st.posture === 'prone' ? 0 : -strafeRatio * 0.09;
      const hipTurn =
        st.posture === 'prone'
          ? 0
          : -0.18 * (1 - speedNorm * 0.45) - strafeRatio * (fwdRatio < -0.2 ? -0.22 : 0.24) * speedNorm;

      rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetBodyY, 28, dt);
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, postureLeanX, 24, dt);
      rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, strafeRoll, 20, dt);
      rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, hipTurn, 18, dt);

      // Samurai Suriashi / Kamae Footwork (or seated pose on horse / carriage bench!)
      if (drivingNow) {
        const bounce = currentSpeed > 0.8 ? Math.sin(st.walkPhase * 1.1) * 0.035 : 0;
        rig.leftLegPivot.rotation.set(1.18 + bounce, 0, -0.08);
        rig.rightLegPivot.rotation.set(1.18 - bounce, 0, 0.08);
        rig.leftKneePivot.rotation.x = -1.32;
        rig.rightKneePivot.rotation.x = -1.32;
      } else if (ridingNow) {
        const bounce = currentSpeed > 0.8 ? Math.sin(st.walkPhase * 1.4) * 0.06 : 0;
        rig.leftLegPivot.rotation.set(0.32 + bounce, 0, -0.36);
        rig.rightLegPivot.rotation.set(0.32 - bounce, 0, 0.36);
        rig.leftKneePivot.rotation.x = -0.82;
        rig.rightKneePivot.rotation.x = -0.82;
      } else {
        // Always restore legs to normal straight alignment when off the horse/carriage
        rig.leftLegPivot.rotation.z = THREE.MathUtils.damp(rig.leftLegPivot.rotation.z, 0, 26, dt);
        rig.rightLegPivot.rotation.z = THREE.MathUtils.damp(rig.rightLegPivot.rotation.z, 0, 26, dt);
        rig.leftLegPivot.rotation.y = THREE.MathUtils.damp(rig.leftLegPivot.rotation.y, 0, 26, dt);
        rig.rightLegPivot.rotation.y = THREE.MathUtils.damp(rig.rightLegPivot.rotation.y, 0, 26, dt);
      }
      if (ridingVehicle) {
        // legs handled above
      } else if (st.posture === 'prone') {
        const crawl = speedNorm > 0.08 ? Math.sin(st.walkPhase) * 0.22 : 0;
        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, crawl, 24, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, -crawl, 24, dt);
        rig.leftKneePivot.rotation.x = THREE.MathUtils.damp(rig.leftKneePivot.rotation.x, -0.18 - Math.max(0, crawl) * 0.4, 24, dt);
        rig.rightKneePivot.rotation.x = THREE.MathUtils.damp(rig.rightKneePivot.rotation.x, -0.18 - Math.max(0, -crawl) * 0.4, 24, dt);
      } else if (!st.grounded) {
        const rising = st.vy > 0;
        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, rising ? 0.66 : 0.34, 24, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, rising ? -0.22 : 0.56, 24, dt);
        rig.leftKneePivot.rotation.x = THREE.MathUtils.damp(rig.leftKneePivot.rotation.x, rising ? -1.0 : -0.45, 24, dt);
        rig.rightKneePivot.rotation.x = THREE.MathUtils.damp(rig.rightKneePivot.rotation.x, rising ? -0.58 : -0.82, 24, dt);
      } else if (st.posture === 'crouch') {
        const cStride = Math.sin(st.walkPhase) * 0.4 * speedNorm;
        const cKneeL = -0.78 - Math.max(0, Math.sin(st.walkPhase - 0.7)) * 0.36 * speedNorm;
        const cKneeR = -0.78 - Math.max(0, Math.sin(st.walkPhase + Math.PI - 0.7)) * 0.36 * speedNorm;
        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0.58 + cStride, 28, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0.38 - cStride, 28, dt);
        rig.leftKneePivot.rotation.x = THREE.MathUtils.damp(rig.leftKneePivot.rotation.x, cKneeL, 28, dt);
        rig.rightKneePivot.rotation.x = THREE.MathUtils.damp(rig.rightKneePivot.rotation.x, cKneeR, 28, dt);
      } else {
        // Grounded wide-stance samurai glide (one foot forward in idle guard, low sweeping steps in motion!)
        const swingDir = fwdRatio < -0.25 ? -1 : 1;
        const hipAmp = 0.62 * speedNorm;
        const lSin = Math.sin(st.walkPhase) * swingDir;
        const rSin = Math.sin(st.walkPhase + Math.PI) * swingDir;
        const idleLead = 0.22 * (1 - speedNorm * 0.8);

        const targetHipL = idleLead + lSin * hipAmp + st.landSquash * 0.36;
        const targetHipR = -idleLead * 0.85 + rSin * hipAmp + st.landSquash * 0.36;

        const baseKnee = -0.18;
        const kneeFlexL = baseKnee - Math.max(0, Math.sin(st.walkPhase - 0.8)) * 0.72 * speedNorm - st.landSquash * 0.64;
        const kneeFlexR = baseKnee - Math.max(0, Math.sin(st.walkPhase + Math.PI - 0.8)) * 0.72 * speedNorm - st.landSquash * 0.64;

        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, targetHipL, 24, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, targetHipR, 24, dt);
        rig.leftKneePivot.rotation.x = THREE.MathUtils.damp(rig.leftKneePivot.rotation.x, kneeFlexL, 24, dt);
        rig.rightKneePivot.rotation.x = THREE.MathUtils.damp(rig.rightKneePivot.rotation.x, kneeFlexR, 24, dt);
      }

      // Dynamic coat tail inertia reacting to speed, air, and stride sway
      rig.coatTail.rotation.x = THREE.MathUtils.damp(
        rig.coatTail.rotation.x,
        0.16 + Math.max(0, fwdRatio) * 0.45 * speedNorm + (!st.grounded ? 0.34 : 0) + Math.sin(now * 0.0065) * 0.045,
        9,
        dt
      );
      rig.coatTail.rotation.z = THREE.MathUtils.damp(
        rig.coatTail.rotation.z,
        -strafeRatio * 0.22 + Math.sin(st.walkPhase) * 0.05 * speedNorm,
        10,
        dt
      );

      // Musashi fluttering headband ribbons & wild ponytail wind physics!
      const windWave = Math.sin(now * 0.0085 + st.walkPhase * 0.5) * (0.14 + speedNorm * 0.24);
      const windYaw = Math.cos(now * 0.0052) * (0.18 + speedNorm * 0.2) - strafeRatio * 0.35;
      rig.headbandPivot.rotation.x = THREE.MathUtils.damp(
        rig.headbandPivot.rotation.x,
        0.08 + Math.max(0, fwdRatio) * 0.22 * speedNorm + windWave * 0.5,
        10,
        dt
      );
      rig.headbandPivot.rotation.y = THREE.MathUtils.damp(rig.headbandPivot.rotation.y, windYaw, 10, dt);
      rig.ponytailPivot.rotation.x = THREE.MathUtils.damp(
        rig.ponytailPivot.rotation.x,
        Math.max(0, fwdRatio) * 0.28 * speedNorm + (!st.grounded ? 0.25 : 0) + windWave * 0.32,
        10,
        dt
      );
      rig.ponytailPivot.rotation.y = THREE.MathUtils.damp(rig.ponytailPivot.rotation.y, windYaw * 0.65, 10, dt);

      // Upper body poise & authentic Overhead Samurai Strike (Jōdan-no-kamae -> Shōmen-uchi!)
      st.recoil = THREE.MathUtils.damp(st.recoil, 0, 14, dt);
      const runTwist =
        st.grounded && speedNorm > 0.08 && st.posture !== 'prone'
          ? -Math.sin(st.walkPhase) * 0.065 * speedNorm
          : 0;
      const isKatanaHeld = activeWeaponRef.current.id === 'katana';

      // Subtle realistic ambient sheen shimmer on steel/wet fabric
      rig.updateBlood(dt);

      if (st.comboResetTimer > 0 && st.slashTimer <= 0) {
        st.comboResetTimer = Math.max(0, st.comboResetTimer - dt);
      }

      if (st.slashTimer > 0) {
        st.slashTimer = Math.max(0, st.slashTimer - dt);
        const progress = 1 - st.slashTimer / 0.44;
        const combo = st.slashCombo;

        // Trigger actual katana hit, blood spray, realistic samurai scream & cut audio right at strike apex!
        if (!st.slashDidHit && progress >= 0.4) {
          st.slashDidHit = true;
          const w = activeWeaponRef.current;
          const forwardX = -Math.sin(st.yaw);
          const forwardZ = -Math.cos(st.yaw);
          const rightX = Math.cos(st.yaw);
          const rightZ = -Math.sin(st.yaw);
          const dirSign = combo === 1 ? -1 : combo === 2 ? 1 : 0.45;
          let connected = false;
          let anyCrit = false;
          let anyFatal = false;

          for (const enemy of enemiesRef.current) {
            if (enemy.lifeState !== 'alive' || enemy.hp <= 0) continue;
            const dx = enemy.x - st.x;
            const dz = enemy.z - st.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 6.5) continue;

            const invD = dist > 0.001 ? 1 / dist : 1;
            const dot = (dx * invD) * forwardX + (dz * invD) * forwardZ;
            const wideArc = combo === 0 ? 0.14 : -0.05;
            if (dist < 2.4 || dot > wideArc) {
              connected = true;
              const isCrit = dot > 0.72 || st.pitch > 0.08;
              if (isCrit) anyCrit = true;
              const dmg = isCrit ? w.headDamage : w.bodyDamage;
              enemy.hp = Math.max(0, enemy.hp - dmg);
              enemy.flashTimer = 0.16;
              enemy.dodgeTimer = 0;

              // Provoke attacked samurai AND alert nearby police-style samurai comrades within 18m!
              enemy.provoked = true;
              for (const ally of enemiesRef.current) {
                if (ally.lifeState === 'alive' && !ally.provoked) {
                  const ad = Math.hypot(ally.x - enemy.x, ally.z - enemy.z);
                  if (ad <= 18) {
                    ally.provoked = true;
                    ally.patrolPauseTimer = 0;
                  }
                }
              }

              // Realistic human stagger knockback & progressive wound/bleed accumulation
              enemy.staggerTimer = isCrit ? 0.34 : 0.24;
              enemy.hitDirX = dx * invD;
              enemy.hitDirZ = dz * invD;
              if (enemy.attackTimer > 0 && isCrit) {
                enemy.attackTimer = 0;
                enemy.attackCooldown = 0.9;
              }
              enemy.woundsCount += 1;
              enemy.bleedTimer = 14;
              enemy.bleedRate = Math.min(13.5, enemy.bleedRate + (isCrit ? 4.2 : 2.8));
              enemy.bleedTick = 0.25;

              enemy.woundMeshes.forEach((wm, idx) => {
                const mat = wm.material as THREE.MeshStandardMaterial;
                if (idx < enemy.woundsCount) {
                  mat.opacity = Math.min(0.92, 0.55 + (enemy.woundsCount - idx) * 0.14);
                }
              });

              const hitY = isCrit ? 1.72 : combo === 0 ? 1.38 : 1.24;
              const sprayX = enemy.hitDirX * 0.6 + rightX * dirSign * 0.65;
              const sprayZ = enemy.hitDirZ * 0.6 + rightZ * dirSign * 0.65;
              blood.spawnBurst(
                enemy.x - enemy.hitDirX * 0.14,
                hitY,
                enemy.z - enemy.hitDirZ * 0.14,
                sprayX,
                sprayZ,
                enemy.hp <= 0 ? 22 : isCrit ? 15 : 11,
                enemy.hp <= 0 ? 1.25 : isCrit ? 1.05 : 0.88
              );

              setHits((h) => h + 1);
              setScore((sc) => sc + dmg);

              const hitPos = _v1.set(enemy.x, isCrit ? 2.0 : 1.35, enemy.z);
              const proj = hitPos.project(camera);
              const sx = (proj.x * 0.5 + 0.5) * 100;
              const sy = (-proj.y * 0.5 + 0.5) * 100;
              spawnDamagePop(sx, sy - 4, dmg, isCrit);

              if (isCrit) {
                setHeadshots((hs) => hs + 1);
                st.abilityTimer = 5;
                setAbilityTimer(5);
              }

              if (enemy.hp <= 0) {
                anyFatal = true;
                enemy.lifeState = 'dying';
                enemy.deathTimer = 0;
                enemy.deathDir = Math.random() > 0.5 ? 1 : -1;
                enemy.attackTimer = 0;
                enemy.dodgeTimer = 0;
                enemy.deathPoolIdx = blood.spawnPool(enemy.x, enemy.z, 0.78);
                setEliminations((el) => el + 1);
                setPlayerHp((hp) => {
                  const next = Math.min(200, hp + 14);
                  playerHpRef.current = next;
                  return next;
                });
              }
            }
          }

          // Also allow player to slash villagers (they scream, bleed, grab brooms/katanas & fight back!)
          const vRes = worldLife.hitVillagers(
            st.x,
            st.z,
            st.yaw,
            st.pitch,
            combo,
            w.bodyDamage,
            w.headDamage,
            camera,
            blood
          );
          if (vRes.connected) {
            connected = true;
            if (vRes.anyCrit) anyCrit = true;
            if (vRes.anyFatal) anyFatal = true;
            for (const vh of vRes.hits) {
              setHits((h) => h + 1);
              setScore((sc) => sc + vh.dmg);
              if (vh.isCrit) setHeadshots((hs) => hs + 1);
              spawnDamagePop(vh.sx, vh.sy - 4, vh.dmg, vh.isCrit, vh.weaponLabel);
              if (vh.killed) {
                setEliminations((el) => el + 1);
                setPlayerHp((hp) => {
                  const next = Math.min(200, hp + 10);
                  playerHpRef.current = next;
                  return next;
                });
              }
            }
          }

          if (connected) {
            playKatanaCut(mutedRef.current, true, anyCrit, anyFatal);
            playSamuraiPain(mutedRef.current, anyCrit, anyFatal);
            combatAlertRef.current = { x: st.x, z: st.z, timer: 4.0 };
          }
        }

        if (combo === 0) {
          // STRIKE 1: Jōdan → Shōmen-uchi (High overhead raise & vertical downward cleave!)
          if (progress < 0.36) {
            const u = progress / 0.36;
            const ease = 1 - Math.pow(1 - u, 2);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.04, 0.16, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(-hipTurn, 0.08, ease);
            rig.upperBodyPivot.position.y = 1.04 + 0.05 * ease;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.28, -2.28, ease),
              THREE.MathUtils.lerp(-0.22, -0.08, ease),
              THREE.MathUtils.lerp(0, -0.14, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.45, -2.08, ease),
              THREE.MathUtils.lerp(0.28, 0.22, ease),
              THREE.MathUtils.lerp(0.22, 0.18, ease)
            );
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          } else if (progress < 0.72) {
            const d = (progress - 0.36) / 0.36;
            const ease = d * d * (3 - 2 * d);
            const flash = Math.sin(d * Math.PI);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(0.16, -0.28, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(0.08, -0.16 - hipTurn, ease);
            rig.upperBodyPivot.position.y = 1.09 - 0.09 * ease;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-2.28, 0.62, ease),
              THREE.MathUtils.lerp(-0.08, 0.18, ease),
              THREE.MathUtils.lerp(-0.14, 0.16, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-2.08, 0.22, ease),
              THREE.MathUtils.lerp(0.22, 0.15, ease),
              THREE.MathUtils.lerp(0.18, 0.28, ease)
            );
            rig.slashArcMesh.position.set(0.05, 1.52, -0.66);
            rig.slashArcMesh.rotation.set(0.25, Math.PI / 2, 0.6 - d * 2.15);
            rig.slashArcMesh.scale.setScalar(0.95 + flash * 0.28);
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = flash * 0.9;
          } else {
            const r = (progress - 0.72) / 0.28;
            const ease = 1 - Math.pow(1 - r, 2);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.28, -0.04, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(-0.16 - hipTurn, -hipTurn, ease);
            rig.upperBodyPivot.position.y = 1.0 + 0.04 * ease;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(0.62, -0.32, ease),
              THREE.MathUtils.lerp(0.18, -0.22, ease),
              THREE.MathUtils.lerp(0.16, 0, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(0.22, -0.42, ease),
              THREE.MathUtils.lerp(0.15, 0.3, ease),
              THREE.MathUtils.lerp(0.28, 0.22, ease)
            );
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          }
        } else if (combo === 1) {
          // STRIKE 2: Migi-Kesagiri (Right → Left sweeping diagonal side cut!)
          if (progress < 0.32) {
            const u = progress / 0.32;
            const ease = 1 - Math.pow(1 - u, 2);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.04, 0.06, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(-hipTurn, -0.48, ease);
            rig.upperBodyPivot.position.y = 1.04;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.28, -1.25, ease),
              THREE.MathUtils.lerp(-0.22, -1.12, ease),
              THREE.MathUtils.lerp(0, -0.78, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.45, -1.05, ease),
              THREE.MathUtils.lerp(0.28, -0.58, ease),
              THREE.MathUtils.lerp(0.22, -0.22, ease)
            );
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          } else if (progress < 0.68) {
            const d = (progress - 0.32) / 0.36;
            const ease = d * d * (3 - 2 * d);
            const flash = Math.sin(d * Math.PI);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(0.06, -0.18, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(-0.48, 0.56 - hipTurn, ease);
            rig.upperBodyPivot.position.y = 1.04 - 0.06 * flash;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-1.25, -0.28, ease),
              THREE.MathUtils.lerp(-1.12, 1.18, ease),
              THREE.MathUtils.lerp(-0.78, 0.64, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-1.05, -0.35, ease),
              THREE.MathUtils.lerp(-0.58, 0.92, ease),
              THREE.MathUtils.lerp(-0.22, 0.45, ease)
            );
            rig.slashArcMesh.position.set(0, 1.38, -0.72);
            rig.slashArcMesh.rotation.set(-Math.PI / 2 + 0.38, 0.35, 0.85 - d * 2.15);
            rig.slashArcMesh.scale.setScalar(1.0 + flash * 0.32);
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = flash * 0.92;
          } else {
            const r = (progress - 0.68) / 0.32;
            const ease = 1 - Math.pow(1 - r, 2);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.18, -0.04, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(0.56 - hipTurn, -hipTurn, ease);
            rig.upperBodyPivot.position.y = 1.04;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.28, -0.32, ease),
              THREE.MathUtils.lerp(1.18, -0.22, ease),
              THREE.MathUtils.lerp(0.64, 0, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.35, -0.42, ease),
              THREE.MathUtils.lerp(0.92, 0.3, ease),
              THREE.MathUtils.lerp(0.45, 0.22, ease)
            );
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          }
        } else {
          // STRIKE 3: Gyaku-Kesa / Yoko-giri (Left → Right horizontal/diagonal counter cut!)
          if (progress < 0.32) {
            const u = progress / 0.32;
            const ease = 1 - Math.pow(1 - u, 2);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.04, -0.1, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(-hipTurn, 0.48, ease);
            rig.upperBodyPivot.position.y = 1.04;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.28, -0.68, ease),
              THREE.MathUtils.lerp(-0.22, 1.08, ease),
              THREE.MathUtils.lerp(0, 0.62, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.45, -0.58, ease),
              THREE.MathUtils.lerp(0.28, 0.85, ease),
              THREE.MathUtils.lerp(0.22, 0.4, ease)
            );
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          } else if (progress < 0.68) {
            const d = (progress - 0.32) / 0.36;
            const ease = d * d * (3 - 2 * d);
            const flash = Math.sin(d * Math.PI);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.1, -0.06, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(0.48, -0.58 - hipTurn, ease);
            rig.upperBodyPivot.position.y = 1.04 - 0.05 * flash;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.68, -1.08, ease),
              THREE.MathUtils.lerp(1.08, -1.16, ease),
              THREE.MathUtils.lerp(0.62, -0.72, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.58, -0.92, ease),
              THREE.MathUtils.lerp(0.85, -0.62, ease),
              THREE.MathUtils.lerp(0.4, -0.25, ease)
            );
            rig.slashArcMesh.position.set(0, 1.36, -0.74);
            rig.slashArcMesh.rotation.set(-Math.PI / 2 - 0.3, -0.32, -0.9 + d * 2.2);
            rig.slashArcMesh.scale.setScalar(1.02 + flash * 0.3);
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = flash * 0.92;
          } else {
            const r = (progress - 0.68) / 0.32;
            const ease = 1 - Math.pow(1 - r, 2);
            rig.upperBodyPivot.rotation.x = THREE.MathUtils.lerp(-0.06, -0.04, ease);
            rig.upperBodyPivot.rotation.y = THREE.MathUtils.lerp(-0.58 - hipTurn, -hipTurn, ease);
            rig.upperBodyPivot.position.y = 1.04;
            rig.rightArmPivot.rotation.set(
              THREE.MathUtils.lerp(-1.08, -0.32, ease),
              THREE.MathUtils.lerp(-1.16, -0.22, ease),
              THREE.MathUtils.lerp(-0.72, 0, ease)
            );
            rig.leftArmPivot.rotation.set(
              THREE.MathUtils.lerp(-0.92, -0.42, ease),
              THREE.MathUtils.lerp(-0.62, 0.3, ease),
              THREE.MathUtils.lerp(-0.25, 0.22, ease)
            );
            (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          }
        }
      } else {
        // Disciplined Samurai Guard Stance (Chūdan-no-kamae when poised, sleek low-blade run when sprinting!)
        const targetUpperY = -hipTurn + runTwist;
        const targetUpperX = st.posture === 'prone' ? 0.12 : -0.05 * speedNorm + idleBreath * 0.5;
        rig.upperBodyPivot.rotation.y = THREE.MathUtils.damp(rig.upperBodyPivot.rotation.y, targetUpperY, 13, dt);
        rig.upperBodyPivot.rotation.x = THREE.MathUtils.damp(rig.upperBodyPivot.rotation.x, targetUpperX, 12, dt);
        rig.upperBodyPivot.position.y = 1.04 + idleBreath;

        const armBob = st.grounded ? Math.sin(st.walkPhase) * 0.12 * speedNorm : -0.14;
        if (isKatanaHeld) {
          // Two-handed samurai guard while calm/slow; swept low blade alongside body when rushing
          const rush = Math.min(1, Math.max(0, (speedNorm - 0.55) / 0.45));
          rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(
            rig.rightArmPivot.rotation.x,
            st.pitch * 0.4 + THREE.MathUtils.lerp(-0.42, 0.34, rush) + armBob,
            15,
            dt
          );
          rig.rightArmPivot.rotation.y = THREE.MathUtils.damp(
            rig.rightArmPivot.rotation.y,
            THREE.MathUtils.lerp(-0.24, -0.48, rush),
            14,
            dt
          );
          rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(
            rig.rightArmPivot.rotation.z,
            THREE.MathUtils.lerp(-0.08, -0.22, rush),
            14,
            dt
          );

          rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(
            rig.leftArmPivot.rotation.x,
            THREE.MathUtils.lerp(-0.56, -0.12, rush) - armBob * 0.7,
            14,
            dt
          );
          rig.leftArmPivot.rotation.y = THREE.MathUtils.damp(
            rig.leftArmPivot.rotation.y,
            THREE.MathUtils.lerp(0.32, 0.1, rush),
            14,
            dt
          );
          rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(
            rig.leftArmPivot.rotation.z,
            THREE.MathUtils.lerp(0.24, 0.16, rush),
            14,
            dt
          );
        }

        (rig.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      // Head tracks aim pitch gently for natural presence
      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, st.pitch * 0.55, 14, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(
        rig.headGroup.rotation.y,
        (localRight * 0.12) * (1 - Math.abs(localFwd) * 0.5),
        10,
        dt
      );
      rig.weaponAnchor.position.z = THREE.MathUtils.damp(rig.weaponAnchor.position.z, -0.34 + st.recoil * 0.09, 18, dt);

      // Muzzle flash
      if (st.flashTimer > 0) {
        st.flashTimer = Math.max(0, st.flashTimer - dt);
        (rig.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 1;
        rig.muzzleFlashMesh.scale.setScalar(0.8 + Math.random() * 0.7);
        rig.muzzleLight.intensity = 10;
      } else {
        (rig.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
        rig.muzzleLight.intensity = 0;
      }

      // Instinto Carmesí crimson ground ring glow
      (rig.auraRing.material as THREE.MeshBasicMaterial).opacity = st.abilityTimer > 0 ? 0.55 + Math.sin(now * 0.012) * 0.2 : 0;

      // Damage screen flash & camera impact shake timers
      if (st.damageFlashTimer > 0) {
        st.damageFlashTimer = Math.max(0, st.damageFlashTimer - dt);
        setDamageFlash(st.damageFlashTimer / 0.34);
      }
      if (st.shakeTimer > 0) {
        st.shakeTimer = Math.max(0, st.shakeTimer - dt);
      }
      const shakeMag = st.shakeTimer > 0 ? (st.shakeTimer / 0.24) * 0.22 : 0;
      const shakeX = shakeMag ? (Math.random() - 0.5) * shakeMag : 0;
      const shakeY = shakeMag ? (Math.random() - 0.5) * shakeMag : 0;

      // Drift ambient dusk embers slowly upward
      const emberPos = env.embers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < emberPos.count; i++) {
        let ey = emberPos.getY(i) + dt * (0.45 + (i % 5) * 0.14);
        let ex = emberPos.getX(i) + Math.sin(now * 0.0008 + i) * dt * 0.25;
        if (ey > 12) {
          ey = 0.3;
          ex = (Math.random() - 0.5) * 52;
        }
        emberPos.setY(i, ey);
        emberPos.setX(i, ex);
      }
      emberPos.needsUpdate = true;

      // Over-the-shoulder Third-Person Camera (shows FULL 3D character head-to-boots!)
      const activeScope = SCOPE_OPTIONS.find((s) => s.id === scopeRef.current) ?? SCOPE_OPTIONS[0];
      if (Math.abs(camera.fov - activeScope.fov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, activeScope.fov, 16, dt);
        camera.updateProjectionMatrix();
      }

      const camHeightOffset = drivingNow
        ? 3.85
        : ridingNow
          ? 3.15
          : st.posture === 'prone'
            ? 0.78
            : st.posture === 'crouch'
              ? 1.48
              : 2.18;
      const aimShoulderY = drivingNow
        ? 2.45
        : ridingNow
          ? 2.25
          : st.posture === 'prone'
            ? 0.45
            : st.posture === 'crouch'
              ? 1.1
              : 1.55;

      const sinYaw = Math.sin(st.camYaw);
      const cosYaw = Math.cos(st.camYaw);
      const dist = activeScope.camDist + (drivingNow ? 3.8 : ridingNow ? 1.65 : 0);
      const rightOff = activeScope.camRight;

      const desiredCamX = st.x + sinYaw * dist + cosYaw * rightOff + shakeX;
      const desiredCamZ = st.z + cosYaw * dist - sinYaw * rightOff;
      const desiredCamY = Math.max(0.45, st.y + camHeightOffset - Math.sin(st.pitch) * dist * 0.42 + shakeY);

      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamX, 24, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamY, 24, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamZ, 24, dt);

      _camTarget.set(
        st.x - sinYaw * 16 + cosYaw * 0.22,
        st.y + aimShoulderY + Math.sin(st.pitch) * 16,
        st.z - cosYaw * 16 - sinYaw * 0.22
      );
      camera.lookAt(_camTarget);

      // Update pooled 3D blood spray & expanding ground pools
      blood.update(dt);

      // Update horses, moving wooden carriages & villagers (with wall collisions + broom/katana retaliation!)
      if (combatAlertRef.current.timer > 0) {
        combatAlertRef.current.timer = Math.max(0, combatAlertRef.current.timer - dt);
      }
      worldLife.update(
        dt,
        st.x,
        st.z,
        st.y,
        combatAlertRef.current.timer > 0,
        combatAlertRef.current.x,
        combatAlertRef.current.z,
        mutedRef.current,
        blood,
        env.resolveCollisions,
        (dmg, dirX, dirZ) => {
          if (playerHpRef.current <= 0) return;
          const nextHp = Math.max(0, playerHpRef.current - dmg);
          playerHpRef.current = nextHp;
          setPlayerHp(nextHp);
          st.damageFlashTimer = 0.28;
          st.shakeTimer = 0.18;
          playPlayerHit(mutedRef.current);
          blood.spawnBurst(st.x, st.y + 1.25, st.z, dirX, dirZ, 7, 0.72);
          if (nextHp <= 0) {
            setDefeatedBanner(true);
            window.setTimeout(() => {
              playerHpRef.current = 200;
              setPlayerHp(200);
              setDefeatedBanner(false);
            }, 1200);
          }
        }
      );

      // Update human Samurai warriors (wounds, continuous bleeding, stagger, limping, collapse & respawn!)
      for (const e of enemies) {
        if (e.lifeState === 'dead') {
          e.hpBg.visible = false;
          e.hpBarFill.visible = false;
          (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          e.respawnTimer -= dt;
          // Fade/hide fallen body near the end of respawn delay so a new warrior arrives far away
          e.group.visible = e.respawnTimer > 1.0;
          if (e.respawnTimer <= 0) {
            e.lifeState = 'alive';
            e.hp = e.maxHp;
            e.woundsCount = 0;
            e.bleedTimer = 0;
            e.bleedRate = 0;
            e.bleedTick = 0;
            e.staggerTimer = 0;
            e.deathTimer = 0;
            e.deathPoolIdx = -1;
            e.provoked = false;
            e.patrolPauseTimer = 0;
            e.woundMeshes.forEach((wm) => {
              (wm.material as THREE.MeshStandardMaterial).opacity = 0;
            });
            e.bodyPivot.position.set(0, 0, 0);
            e.bodyPivot.rotation.set(0, 0, 0);
            e.upperPivot.rotation.set(0, 0, 0);
            e.leftArmPivot.rotation.set(0, 0, 0);
            e.legLPivot.rotation.set(0, 0, 0);
            e.legRPivot.rotation.set(0, 0, 0);
            const angle = Math.random() * Math.PI * 2;
            const spawnDist = 20 + Math.random() * 14;
            const lim = WORLD_BOUND - 6;
            e.x = Math.max(-lim, Math.min(lim, st.x + Math.cos(angle) * spawnDist));
            e.z = Math.max(-lim, Math.min(lim, st.z + Math.sin(angle) * spawnDist));
            e.homeX = e.x;
            e.homeZ = e.z;
            e.group.position.set(e.x, 0, e.z);
            e.group.visible = true;
            e.hpBg.visible = false;
            e.hpBarFill.visible = false;
          }
          continue;
        }

        if (e.lifeState === 'dying') {
          e.group.visible = true;
          e.hpBg.visible = false;
          e.hpBarFill.visible = false;
          (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          e.deathTimer += dt;
          const p = Math.min(1, e.deathTimer / 1.55);

          // Phase 1 (0..0.42): drops to knees clutching chest, weak blood spurt
          // Phase 2 (0.42..1.0): collapses heavily onto earth while blood pool expands beneath body
          if (p < 0.42) {
            const k = p / 0.42;
            const ease = 1 - Math.pow(1 - k, 2);
            e.bodyPivot.position.y = -0.34 * ease;
            e.bodyPivot.rotation.x = 0.24 * ease;
            e.upperPivot.rotation.x = 0.36 * ease;
            e.upperPivot.rotation.z = e.deathDir * 0.14 * ease;
            e.leftArmPivot.rotation.set(-0.95 * ease, 0.35 * ease, 0.4 * ease);
            e.swordPivot.rotation.set(0.35 * ease, -0.3, -0.45 * ease);
            e.legLPivot.rotation.x = -0.95 * ease;
            e.legRPivot.rotation.x = -0.75 * ease;
          } else {
            const f = (p - 0.42) / 0.58;
            const ease = f * f * (3 - 2 * f);
            e.bodyPivot.position.y = THREE.MathUtils.lerp(-0.34, 0.16, ease);
            e.bodyPivot.rotation.x = THREE.MathUtils.lerp(0.24, -Math.PI / 2 + 0.08, ease);
            e.bodyPivot.rotation.z = e.deathDir * 0.22 * ease;
            e.upperPivot.rotation.x = THREE.MathUtils.lerp(0.36, 0.05, ease);
            e.leftArmPivot.rotation.set(THREE.MathUtils.lerp(-0.95, -0.25, ease), 0.2, 0.55 * ease);
            e.swordPivot.rotation.set(0.65 * ease, -0.4, -0.72 * ease);
            e.legLPivot.rotation.x = THREE.MathUtils.lerp(-0.95, -0.15, ease);
            e.legRPivot.rotation.x = THREE.MathUtils.lerp(-0.75, 0.12, ease);
          }

          if (e.deathTimer < 1.2) {
            e.bleedTick -= dt;
            if (e.bleedTick <= 0) {
              e.bleedTick = 0.18;
              blood.spawnDrip(e.x, Math.max(0.25, 1.0 - p * 0.78), e.z, 3);
            }
          }
          blood.growPool(e.deathPoolIdx, 0.8 + p * 0.78);

          if (e.deathTimer >= 1.55) {
            e.lifeState = 'dead';
            e.respawnTimer = 7.5;
          }
          continue;
        }

        e.group.visible = true;
        // Police-style guard: hide HP bar calmly while peaceful, reveal once attacked/provoked!
        e.hpBg.visible = e.provoked || e.hp < e.maxHp;
        e.hpBarFill.visible = e.provoked || e.hp < e.maxHp;

        // Realistic continuous bleeding out after being cut!
        if (e.bleedTimer > 0) {
          e.bleedTimer = Math.max(0, e.bleedTimer - dt);
          e.hp = Math.max(0, e.hp - e.bleedRate * dt);
          e.bleedTick -= dt;
          if (e.bleedTick <= 0) {
            e.bleedTick = e.hp < 85 ? 0.24 : 0.36;
            blood.spawnDrip(e.x, 1.1 + Math.random() * 0.35, e.z, e.woundsCount >= 3 ? 3 : 2);
            if (Math.random() < 0.38) {
              blood.spawnPool(e.x + (Math.random() - 0.5) * 0.35, e.z + (Math.random() - 0.5) * 0.35, 0.24 + Math.min(0.25, e.woundsCount * 0.05));
            }
          }
          if (e.hp <= 0) {
            e.lifeState = 'dying';
            e.deathTimer = 0;
            e.deathDir = Math.random() > 0.5 ? 1 : -1;
            e.attackTimer = 0;
            e.dodgeTimer = 0;
            e.deathPoolIdx = blood.spawnPool(e.x, e.z, 0.78);
            playSamuraiPain(mutedRef.current, false, true);
            setEliminations((el) => el + 1);
            continue;
          }
        }

        if (e.dodgeCooldown > 0) e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
        if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
        if (e.strafeTimer > 0) {
          e.strafeTimer -= dt;
        } else {
          e.strafeDir = -e.strafeDir;
          e.strafeTimer = 1.2 + Math.random() * 1.4;
        }

        const toX = st.x - e.x;
        const toZ = st.z - e.z;
        const distToPlayer = Math.hypot(toX, toZ) || 0.001;
        const dirX = toX / distToPlayer;
        const dirZ = toZ / distToPlayer;
        const hpRatio = Math.max(0.01, e.hp / e.maxHp);
        const woundSlow = hpRatio < 0.35 ? 0.62 : hpRatio < 0.6 ? 0.8 : 1.0;

        if (e.staggerTimer > 0) {
          // Human impact recoil & pushback when cut by katana
          e.staggerTimer = Math.max(0, e.staggerTimer - dt);
          e.x = Math.max(-WORLD_BOUND + 2, Math.min(WORLD_BOUND - 2, e.x + e.hitDirX * 3.8 * dt));
          e.z = Math.max(-WORLD_BOUND + 2, Math.min(WORLD_BOUND - 2, e.z + e.hitDirZ * 3.8 * dt));
          const stArc = Math.sin((e.staggerTimer / 0.28) * Math.PI);
          e.upperPivot.rotation.x = THREE.MathUtils.damp(e.upperPivot.rotation.x, -0.32 * stArc, 20, dt);
          e.upperPivot.rotation.z = THREE.MathUtils.damp(e.upperPivot.rotation.z, 0.22 * stArc * e.deathDir, 20, dt);
          e.swordPivot.rotation.set(-0.25, -0.55, 0.25);
          e.leftArmPivot.rotation.set(-0.65, 0.35, 0.3);
          (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
        } else if (e.dodgeTimer > 0) {
          e.dodgeTimer = Math.max(0, e.dodgeTimer - dt);
          e.x += e.dodgeDir * 10.5 * woundSlow * dt;
          e.x = Math.max(-WORLD_BOUND + 2, Math.min(WORLD_BOUND - 2, e.x));
          const dodgeArc = Math.sin((e.dodgeTimer / 0.36) * Math.PI);
          e.bodyPivot.rotation.z = THREE.MathUtils.damp(e.bodyPivot.rotation.z, -e.dodgeDir * 0.4, 18, dt);
          e.bodyPivot.position.y = dodgeArc * 0.22;
          e.swordPivot.rotation.set(-1.1, -e.dodgeDir * 0.65, 0.35);
          (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
        } else if (e.attackTimer > 0) {
          // Telegraphed human Samurai attack windup & strike!
          e.attackTimer = Math.max(0, e.attackTimer - dt);
          const p = 1 - e.attackTimer / 0.56;
          if (p < 0.48) {
            e.swordPivot.rotation.set(-1.65 - p * 0.55, 0.35, -0.2);
            e.bodyPivot.rotation.x = THREE.MathUtils.damp(e.bodyPivot.rotation.x, -0.16, 12, dt);
            e.upperPivot.rotation.x = THREE.MathUtils.damp(e.upperPivot.rotation.x, -0.12, 12, dt);
            (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
            (e.visorMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x8a1c14);
            (e.visorMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.65;
          } else {
            const sp = (p - 0.48) / 0.52;
            e.swordPivot.rotation.set(-1.8 + sp * 2.75, -0.95 + sp * 2.1, 0.28);
            e.bodyPivot.rotation.x = THREE.MathUtils.damp(e.bodyPivot.rotation.x, 0.2, 16, dt);
            (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(sp * Math.PI) * 0.72;
            e.slashArcMesh.rotation.z = -0.85 + sp * 1.9;
            (e.visorMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;

            if (!e.attackDidHit && sp >= 0.25) {
              e.attackDidHit = true;
              playSamuraiSwing(mutedRef.current);
              if (distToPlayer <= 3.35 && st.y < 1.65 && playerHpRef.current > 0) {
                const dmg = 18;
                const nextHp = Math.max(0, playerHpRef.current - dmg);
                playerHpRef.current = nextHp;
                setPlayerHp(nextHp);
                st.damageFlashTimer = 0.34;
                st.shakeTimer = 0.24;
                playPlayerHit(mutedRef.current);
                blood.spawnBurst(st.x, st.y + 1.25, st.z, dirX, dirZ, 9, 0.8);

                if (nextHp <= 0) {
                  setDefeatedBanner(true);
                  window.setTimeout(() => {
                    playerHpRef.current = 200;
                    setPlayerHp(200);
                    setDefeatedBanner(false);
                    for (const sm of enemiesRef.current) {
                      const rx = sm.x - playerStateRef.current.x;
                      const rz = sm.z - playerStateRef.current.z;
                      const rd = Math.hypot(rx, rz) || 1;
                      if (rd < 9) {
                        sm.x = Math.max(-WORLD_BOUND + 4, Math.min(WORLD_BOUND - 4, playerStateRef.current.x + (rx / rd) * 12));
                        sm.z = Math.max(-WORLD_BOUND + 4, Math.min(WORLD_BOUND - 4, playerStateRef.current.z + (rz / rd) * 12));
                      }
                      sm.attackTimer = 0;
                      sm.attackCooldown = 1.6;
                      sm.provoked = false;
                    }
                  }, 1200);
                }
              }
            }
          }
          e.legLPivot.rotation.x = THREE.MathUtils.damp(e.legLPivot.rotation.x, -0.35, 12, dt);
          e.legRPivot.rotation.x = THREE.MathUtils.damp(e.legRPivot.rotation.x, 0.35, 12, dt);
        } else {
          // Police-style Samurai AI: calm peaceful patrol until player attacks them or a nearby guard!
          let moveX = 0;
          let moveZ = 0;
          const chaseSpeed = (3.9 + (e.id % 3) * 0.4) * woundSlow;

          if (e.provoked && distToPlayer <= 44) {
            if (distToPlayer > 2.45) {
              moveX += dirX * chaseSpeed;
              moveZ += dirZ * chaseSpeed;
              moveX += -dirZ * e.strafeDir * 1.15 * woundSlow;
              moveZ += dirX * e.strafeDir * 1.15 * woundSlow;
            } else if (e.attackCooldown <= 0 && playerHpRef.current > 0) {
              e.attackTimer = 0.56;
              e.attackCooldown = hpRatio < 0.4 ? 2.1 : 1.65;
              e.attackDidHit = false;
            } else {
              moveX += -dirZ * e.strafeDir * 2.1 * woundSlow;
              moveZ += dirX * e.strafeDir * 2.1 * woundSlow;
            }
          } else {
            // Calm guard patrol around assigned landmark with occasional watchful pauses
            if (e.patrolPauseTimer > 0) {
              e.patrolPauseTimer -= dt;
            } else {
              const hx = e.homeX - e.x;
              const hz = e.homeZ - e.z;
              const hd = Math.hypot(hx, hz);
              if (hd > 11) {
                moveX += (hx / hd) * 1.6 * woundSlow;
                moveZ += (hz / hd) * 1.6 * woundSlow;
              } else {
                moveX += e.strafeDir * 1.25 * woundSlow;
                moveZ += Math.cos(now * 0.0004 + e.id) * 0.85 * woundSlow;
                if (Math.random() < dt * 0.14) {
                  e.patrolPauseTimer = 1.8 + Math.random() * 2.4;
                }
              }
            }
          }

          // Light Samurai separation
          for (const other of enemies) {
            if (other.id === e.id || other.lifeState !== 'alive') continue;
            const ox = e.x - other.x;
            const oz = e.z - other.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.01 && od < 2.2) {
              moveX += (ox / od) * 2.0;
              moveZ += (oz / od) * 2.0;
            }
          }

          const nextEX = Math.max(-WORLD_BOUND + 2, Math.min(WORLD_BOUND - 2, e.x + moveX * dt));
          const nextEZ = Math.max(-WORLD_BOUND + 2, Math.min(WORLD_BOUND - 2, e.z + moveZ * dt));
          const resolvedE = env.resolveCollisions(nextEX, nextEZ, 0.48);
          e.x = resolvedE.x;
          e.z = resolvedE.z;

          const speedMag = Math.hypot(moveX, moveZ);
          if (speedMag > 0.18) {
            e.walkPhase += dt * Math.max(2.6, speedMag * 2.5);
            const legSwing = Math.sin(e.walkPhase) * Math.min(0.55, speedMag * 0.13);
            e.legLPivot.rotation.x = legSwing;
            e.legRPivot.rotation.x = -legSwing;
            e.bodyPivot.position.y = THREE.MathUtils.damp(e.bodyPivot.position.y, Math.abs(Math.sin(e.walkPhase)) * 0.04, 12, dt);
          } else {
            e.legLPivot.rotation.x = THREE.MathUtils.damp(e.legLPivot.rotation.x, 0.06, 10, dt);
            e.legRPivot.rotation.x = THREE.MathUtils.damp(e.legRPivot.rotation.x, -0.06, 10, dt);
            e.bodyPivot.position.y = THREE.MathUtils.damp(e.bodyPivot.position.y, 0, 12, dt);
          }

          const woundHunch = hpRatio < 0.35 ? 0.28 : hpRatio < 0.6 ? 0.14 : 0.04;
          e.bodyPivot.rotation.x = THREE.MathUtils.damp(e.bodyPivot.rotation.x, e.provoked ? 0.05 : 0.0, 10, dt);
          e.bodyPivot.rotation.z = THREE.MathUtils.damp(
            e.bodyPivot.rotation.z,
            speedMag > 0.18 ? Math.sin(e.walkPhase) * (hpRatio < 0.35 ? 0.12 : 0.03) : 0,
            10,
            dt
          );
          e.upperPivot.rotation.x = THREE.MathUtils.damp(e.upperPivot.rotation.x, woundHunch, 10, dt);
          e.upperPivot.rotation.z = THREE.MathUtils.damp(e.upperPivot.rotation.z, 0, 10, dt);

          // Calm lowered sword posture when patrolling like a guard; raised fighting guard once provoked
          if (e.provoked) {
            e.leftArmPivot.rotation.set(
              hpRatio < 0.45 ? -0.82 : -0.25 + Math.sin(e.walkPhase + Math.PI) * 0.16,
              hpRatio < 0.45 ? 0.42 : 0.22,
              hpRatio < 0.45 ? 0.28 : 0.15
            );
            e.swordPivot.rotation.set(-0.42 + Math.sin(e.walkPhase) * 0.08 + (hpRatio < 0.35 ? 0.28 : 0), -0.2, 0);
          } else {
            e.leftArmPivot.rotation.set(0.08, 0.12, 0.14);
            e.swordPivot.rotation.set(0.22, -0.32, -0.18);
          }
          (e.slashArcMesh.material as THREE.MeshBasicMaterial).opacity = 0;
          (e.visorMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;

          // Smooth facing: look at player only when provoked, otherwise face calmly along patrol direction
          if (e.provoked) {
            e.facingYaw = Math.atan2(st.x - e.x, st.z - e.z);
          } else if (speedMag > 0.25) {
            const desired = Math.atan2(moveX, moveZ);
            let diff = desired - e.facingYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            e.facingYaw += diff * Math.min(1, dt * 4.5);
          }
        }

        e.group.position.set(e.x, 0, e.z);
        e.group.rotation.y = e.facingYaw;

        // Overhead HP bar scale
        e.hpBarFill.scale.x = hpRatio;
        e.hpBarFill.position.x = -(1 - hpRatio) * 0.43;

        if (e.flashTimer > 0) {
          e.flashTimer = Math.max(0, e.flashTimer - dt);
          (e.bodyMesh.material as THREE.MeshStandardMaterial).color.setHex(0x8e2426);
        } else {
          (e.bodyMesh.material as THREE.MeshStandardMaterial).color.setHex(e.bloodBaseColor);
        }
      }

      renderer.render(scene, camera);

      // Throttled React HUD syncs (only trigger re-render when data actually changes!)
      minimapTick += dt;
      if (minimapTick >= 0.22) {
        minimapTick = 0;
        const span = WORLD_BOUND * 2;
        setMinimap({
          player: {
            x: ((st.x + WORLD_BOUND) / span) * 100,
            z: ((st.z + WORLD_BOUND) / span) * 100,
          },
          enemies: enemies
            .filter((e) => e.lifeState === 'alive')
            .map((e) => ({
              x: ((e.x + WORLD_BOUND) / span) * 100,
              z: ((e.z + WORLD_BOUND) / span) * 100,
              provoked: e.provoked,
            })),
          zone: getOpenWorldZone(st.x, st.z),
        });

        // Update contextual proximity prompts for rideable horses, drivable carriages & house sliding doors!
        if (mountedHorseIdRef.current === null && mountedCarriageIdRef.current === null) {
          const nearH = worldLife.findNearestMountableHorse(st.x, st.z, 4.4);
          const nextHId = nearH ? nearH.id : null;
          if (nextHId !== nearbyHorseIdRef.current) {
            nearbyHorseIdRef.current = nextHId;
            setNearbyHorseId(nextHId);
          }
          const nearC = worldLife.findNearestCarriage(st.x, st.z, 5.2);
          const nextCId = nearC ? nearC.id : null;
          if (nextCId !== nearbyCarriageIdRef.current) {
            nearbyCarriageIdRef.current = nextCId;
            setNearbyCarriageId(nextCId);
          }
        } else {
          if (nearbyHorseIdRef.current !== null) {
            nearbyHorseIdRef.current = null;
            setNearbyHorseId(null);
          }
          if (nearbyCarriageIdRef.current !== null) {
            nearbyCarriageIdRef.current = null;
            setNearbyCarriageId(null);
          }
        }

        let bestDoor: InteractiveDoor | null = null;
        let bestDoorDist = 4.2;
        for (const d of envDoorsRef.current) {
          const dd = Math.hypot(d.x - st.x, d.z - st.z);
          if (dd <= bestDoorDist) {
            bestDoorDist = dd;
            bestDoor = d;
          }
        }
        const prevD = nearbyDoorRef.current;
        if (bestDoor !== prevD || (bestDoor && prevD && bestDoor.open !== prevD.open)) {
          nearbyDoorRef.current = bestDoor;
          setNearbyDoorState(bestDoor ? { id: bestDoor.id, open: bestDoor.open } : null);
        }

        // Update optional real-time movement coaching tip only when active and changed
        if (movementSettingsRef.current.showLiveTips) {
          let tip = 'Muévete en diagonal para rodear mejor a los guardias.';
          let nearProvoked = false;
          for (const en of enemies) {
            if (en.lifeState === 'alive' && en.provoked) {
              const d = Math.hypot(en.x - st.x, en.z - st.z);
              if (d < 8) {
                nearProvoked = true;
                break;
              }
            }
          }
          if (!st.grounded) {
            tip = 'En el aire: toca Agachar para caer rápido o Katana para atacar.';
          } else if (st.slashTimer > 0) {
            tip = 'Sigue pulsando Katana para encadenar corte arriba, derecha e izquierda.';
          } else if (nearProvoked) {
            tip = 'Combate: aléjate en círculo y corta cuando falle su golpe.';
          } else if (st.posture === 'prone') {
            tip = 'En el suelo: pulsa Saltar para levantarte al instante.';
          } else if (st.posture === 'crouch') {
            tip = 'Agachado: rodéalo en silencio o salta para volver rápido.';
          } else if (speedNorm > 0.7) {
            tip = 'En carrera: usa Saltar + Katana para atacar sin frenar.';
          }
          if (tip !== lastLiveTipRef.current) {
            lastLiveTipRef.current = tip;
            setLiveTip(tip);
          }
        } else if (lastLiveTipRef.current !== '') {
          lastLiveTipRef.current = '';
          setLiveTip('');
        }
      }

      abilityDisplayTick += dt;
      if (abilityDisplayTick >= 0.14) {
        abilityDisplayTick = 0;
        const rounded = st.abilityTimer > 0 ? Math.ceil(st.abilityTimer * 10) / 10 : 0;
        if (rounded !== lastAbilityShownRef.current) {
          lastAbilityShownRef.current = rounded;
          setAbilityTimer(rounded);
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      worldLife.dispose();
      blood.dispose();
      env.dispose();
      rig.dispose();
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  // Keyboard bindings (movement, jump, crouch, prone, reload, weapon switch, scope)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }
      keysRef.current[key] = true;

      if (key === ' ' && !e.repeat) triggerJump();
      else if (key === 'c' && !e.repeat) syncPosture(playerStateRef.current.posture === 'crouch' ? 'stand' : 'crouch');
      else if (key === 'z' && !e.repeat) syncPosture(playerStateRef.current.posture === 'prone' ? 'stand' : 'prone');
      else if (key === 'e' && !e.repeat) toggleMountHorse();
      else if (key === 'f' && !e.repeat) toggleNearbyDoor();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === mountRef.current?.querySelector('canvas'));
    };

    const onMouseMoveLock = (e: MouseEvent) => {
      if (document.pointerLockElement !== mountRef.current?.querySelector('canvas')) return;
      const cfg = configRef.current;
      const sc = SCOPE_OPTIONS.find((s) => s.id === scopeRef.current) ?? SCOPE_OPTIONS[0];
      const mult = (0.32 + (cfg[sc.configKey] / 200) * 1.98) * (0.72 + ((cfg.dpi - 320) / 640) * 0.65);
      const st = playerStateRef.current;
      st.camYaw -= e.movementX * 0.0024 * mult;
      st.pitch = Math.max(-0.55, Math.min(0.62, st.pitch - e.movementY * 0.0021 * mult));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onMouseMoveLock);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMoveLock);
      stopAutoFire();
      if (reloadTimeoutRef.current) window.clearTimeout(reloadTimeoutRef.current);
    };
  }, [onChangeWeapon, startReload, stopAutoFire, syncPosture, toggleMountHorse, toggleNearbyDoor, triggerJump]);

  // Drag-to-aim camera control directly multiplied by active sensitivity + DPI
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hudEditMode) return;
    if (e.button === 2) {
      toggleScope();
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragLookRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse' && e.button === 0) {
      startAutoFire();
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragLookRef.current || dragLookRef.current.id !== e.pointerId) return;
    if (document.pointerLockElement) return;
    const rawDx = e.clientX - dragLookRef.current.x;
    const rawDy = e.clientY - dragLookRef.current.y;
    dragLookRef.current.x = e.clientX;
    dragLookRef.current.y = e.clientY;

    const { dx, dy } = mapDelta(rawDx, rawDy);
    const mult = getLiveSensMultiplier();
    const st = playerStateRef.current;
    st.camYaw -= dx * 0.0044 * mult;
    st.pitch = Math.max(-0.58, Math.min(0.66, st.pitch - dy * 0.0038 * mult));
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragLookRef.current && dragLookRef.current.id === e.pointerId) {
      dragLookRef.current = null;
      stopAutoFire();
    }
  };

  // Virtual Joystick (Free Fire style bottom-left thumb pad)
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      id: e.pointerId,
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    handleJoyMove(e);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current || joyOriginRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    const maxR = 36;
    const rawDx = e.clientX - joyOriginRef.current.x;
    const rawDy = e.clientY - joyOriginRef.current.y;
    const { dx, dy } = mapDelta(rawDx, rawDy);
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    joystickVecRef.current = { x: kx / maxR, y: ky / maxR };
    setJoyVisual({ x: kx, y: ky });
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyOriginRef.current = null;
    joystickVecRef.current = { x: 0, y: 0 };
    setJoyVisual({ x: 0, y: 0 });
  };

  // Scaled Red Fire Button (full horizontal + vertical 360° aiming while shooting!)
  const handleFireBtnDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsFiringDrag(true);
    fireDragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    startAutoFire();
  };

  const handleFireBtnMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!fireDragRef.current || fireDragRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    const rawDx = e.clientX - fireDragRef.current.x;
    const rawDy = e.clientY - fireDragRef.current.y;
    fireDragRef.current.x = e.clientX;
    fireDragRef.current.y = e.clientY;

    const { dx, dy } = mapDelta(rawDx, rawDy);
    const mult = getLiveSensMultiplier();
    const st = playerStateRef.current;
    st.camYaw -= dx * 0.0048 * mult;
    st.pitch = Math.max(-0.58, Math.min(0.66, st.pitch - dy * 0.0042 * mult));
  };

  const handleFireBtnUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (fireDragRef.current && fireDragRef.current.id === e.pointerId) {
      fireDragRef.current = null;
      setIsFiringDrag(false);
      stopAutoFire();
    }
  };

  // Custom HUD Editor drag handlers
  const handleHudDragStart = (id: HudControlId, e: React.PointerEvent<HTMLElement>) => {
    if (!hudEditMode || configTab !== 'controles') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setSelectedHudId(id);
    hudDragRef.current = { id, pointerId: e.pointerId };
  };

  const handleHudDragMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!hudEditMode || !hudDragRef.current || hudDragRef.current.pointerId !== e.pointerId) return;
    if (!viewportRef.current) return;
    e.stopPropagation();

    let xPct: number;
    let yPct: number;
    if (cssRotatedRef.current) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      xPct = Math.max(4, Math.min(96, (e.clientY / vh) * 100));
      yPct = Math.max(10, Math.min(93, ((vw - e.clientX) / vw) * 100));
    } else {
      const rect = viewportRef.current.getBoundingClientRect();
      xPct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
      yPct = Math.max(10, Math.min(93, ((e.clientY - rect.top) / rect.height) * 100));
    }

    const activeId = hudDragRef.current.id;
    setHudLayout((prev) => ({
      ...prev,
      [activeId]: { ...prev[activeId], x: xPct, y: yPct },
    }));
  };

  const handleHudDragEnd = (e: React.PointerEvent<HTMLElement>) => {
    if (!hudDragRef.current || hudDragRef.current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    hudDragRef.current = null;
  };

  const handleSaveHud = () => {
    playTap(muted);
    saveHudLayout(hudLayout);
    saveMovementSettings(movementSettings);
    setHudEditMode(false);
  };

  const handleResetHud = () => {
    playTap(muted);
    if (configTab === 'movimientos') {
      const next = { ...DEFAULT_MOVEMENT_SETTINGS, showLiveTips: movementSettings.showLiveTips };
      setMovementSettings(next);
      saveMovementSettings(next);
    } else {
      const next = { ...DEFAULT_HUD_LAYOUT };
      setHudLayout(next);
      saveHudLayout(next);
    }
  };

  const updateMovementSetting = <K extends keyof MovementSettings>(
    key: K,
    value: MovementSettings[K]
  ) => {
    setMovementSettings((prev) => {
      const next = { ...prev, [key]: value };
      saveMovementSettings(next);
      return next;
    });
  };

  const applyMovementPreset = (values: Omit<MovementSettings, 'showLiveTips'>) => {
    playTap(muted);
    setMovementSettings((prev) => {
      const next = { ...prev, ...values };
      saveMovementSettings(next);
      return next;
    });
  };

  const handleHudScaleChange = (scale: number) => {
    setHudLayout((prev) => ({
      ...prev,
      [selectedHudId]: { ...prev[selectedHudId], scale },
    }));
  };

  const resetMatch = () => {
    playTap(muted);
    setShots(0);
    setHits(0);
    setHeadshots(0);
    setEliminations(0);
    setScore(0);
    setPlayerHp(200);
    playerHpRef.current = 200;
    setDamageFlash(0);
    setDefeatedBanner(false);
    setAmmo(activeWeapon.magSize);
    setReloading(false);
    playerStateRef.current = {
      x: 0,
      y: 0,
      z: 6,
      vy: 0,
      grounded: true,
      yaw: 0,
      camYaw: 0,
      pitch: -0.06,
      posture: 'stand',
      walkPhase: 0,
      recoil: 0,
      flashTimer: 0,
      abilityTimer: 0,
      slashTimer: 0,
      slashDidHit: false,
      slashCombo: 0,
      comboResetTimer: 0,
      damageFlashTimer: 0,
      shakeTimer: 0,
      velX: 0,
      velZ: 0,
      landSquash: 0,
    };
    const starts = [
      [-6.5, -10.5],
      [6.5, -12.5],
      [-34, -4],
      [-48, 8],
      [34, -6],
      [42, 16],
      [0, -44],
      [2, 34],
      [18, 22],
      [-62, -18],
    ];
    combatAlertRef.current.timer = 0;
    mountedHorseIdRef.current = null;
    nearbyHorseIdRef.current = null;
    mountedCarriageIdRef.current = null;
    nearbyCarriageIdRef.current = null;
    setIsMounted(false);
    setNearbyHorseId(null);
    setIsDrivingCarriage(false);
    setNearbyCarriageId(null);
    envDoorsRef.current.forEach((d) => {
      d.open = false;
      d.slideProgress = 0;
      d.doorMesh.position.x = 0;
    });
    setNearbyDoorState(null);
    worldLifeRef.current?.reset();
    bloodRef.current?.reset();
    enemiesRef.current.forEach((e, i) => {
      e.lifeState = 'alive';
      e.hp = e.maxHp;
      e.woundsCount = 0;
      e.bleedTimer = 0;
      e.bleedRate = 0;
      e.bleedTick = 0;
      e.staggerTimer = 0;
      e.deathTimer = 0;
      e.deathPoolIdx = -1;
      e.respawnTimer = 0;
      e.provoked = false;
      e.patrolPauseTimer = 0;
      e.woundMeshes.forEach((wm) => {
        (wm.material as THREE.MeshStandardMaterial).opacity = 0;
      });
      e.bodyPivot.position.set(0, 0, 0);
      e.bodyPivot.rotation.set(0, 0, 0);
      e.upperPivot.rotation.set(0, 0, 0);
      e.leftArmPivot.rotation.set(0, 0, 0);
      e.legLPivot.rotation.set(0, 0, 0);
      e.legRPivot.rotation.set(0, 0, 0);
      e.group.visible = true;
      e.hpBg.visible = false;
      e.hpBarFill.visible = false;
      e.x = starts[i]?.[0] ?? 0;
      e.z = starts[i]?.[1] ?? -12;
      e.homeX = e.x;
      e.homeZ = e.z;
      e.dodgeTimer = 0;
      e.dodgeCooldown = 0;
      e.attackTimer = 0;
      e.attackCooldown = 1.0 + i * 0.25;
      e.attackDidHit = false;
    });
    setPosture('stand');
    setScope('general');
  };

  const handleCopyConfig = async () => {
    playTap(muted);
    try {
      await navigator.clipboard.writeText(formatConfigForClipboard(config));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const accuracy = shots > 0 ? Math.round((hits / shots) * 100) : 0;
  const fireButtonPx = Math.round(58 + ((config.fireButtonSize - 30) / 60) * 44);
  const activeSliderPct = (activeSensValue / 200) * 100;
  const dpiSliderPct = ((config.dpi - 320) / (960 - 320)) * 100;
  const btnSliderPct = ((config.fireButtonSize - 30) / (90 - 30)) * 100;

  return (
    <section className="mx-auto w-full max-w-[1440px] px-2 sm:px-4 pt-3 pb-6 animate-fade-in-up">
      {/* FULL-SCREEN 3D THIRD-PERSON FREE FIRE VIEWPORT (auto-landscape on portrait phones) */}
      <div
        ref={viewportRef}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={
          isCssRotated
            ? {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: '100dvh',
                height: '100dvw',
                transform: 'translate(-50%, -50%) rotate(90deg)',
                zIndex: 60,
              }
            : isFullscreen
              ? {
                  position: 'fixed',
                  inset: 0,
                  width: '100dvw',
                  height: '100dvh',
                  zIndex: 60,
                }
              : undefined
        }
        className={`overflow-hidden bg-[#1b090c] select-none touch-none ${
          isFullscreen
            ? 'rounded-none border-0'
            : 'relative w-full h-[76vh] min-h-[500px] max-h-[820px] rounded-2xl border border-[#341a1f] shadow-2xl shadow-black/80'
        }`}
      >
        {/* Dedicated isolated WebGL canvas mount (no React children inside) */}
        <div ref={mountRef} className="w-full h-full cursor-crosshair" />

        {/* Sniper Scope Vignette Overlay */}
        {scope === 'sniper' ? (
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_50%,transparent_24%,rgba(0,0,0,0.95)_48%)]" />
        ) : null}

        {/* Crimson Hit Damage Vignette when attacked by a Samurai */}
        {damageFlash > 0.02 ? (
          <div
            className="absolute inset-0 pointer-events-none z-20"
            style={{
              opacity: damageFlash,
              background:
                'radial-gradient(circle at 50% 50%, rgba(220,38,38,0) 36%, rgba(185,28,28,0.68) 100%)',
            }}
          />
        ) : null}

        {/* Brief Respawn Notice when defeated */}
        {defeatedBanner ? (
          <div className="absolute inset-0 z-30 pointer-events-none flex items-center justify-center bg-black/45">
            <div className="px-6 py-3 rounded-xl bg-[#2A090E] border border-[#EF4444] text-center shadow-2xl">
              <p className="text-lg font-bold tracking-wide text-white">TE DERROTARON</p>
              <p className="text-xs text-[#FCA5A5] mt-0.5">Reapareciendo...</p>
            </div>
          </div>
        ) : null}

        {/* Center Crosshair (Fixed in middle, Free Fire over-the-shoulder aim) */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10">
          {scope === 'redDot' ? (
            <div className="relative h-8 w-8 flex items-center justify-center">
              <div className="h-2.5 w-2.5 rounded-full bg-[#EF4444] shadow-[0_0_8px_#EF4444]" />
              <div className="absolute inset-0 rounded-full border border-white/50" />
            </div>
          ) : scope === 'scope2x' || scope === 'scope4x' ? (
            <div className="relative h-14 w-14 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-[#EF4444]/85" />
              <div className="h-[1px] w-full bg-white/70" />
              <div className="w-[1px] h-full bg-white/70 absolute" />
              <div className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
            </div>
          ) : scope === 'sniper' ? (
            <div className="relative h-32 w-32 flex items-center justify-center">
              <div className="h-[1.5px] w-full bg-[#EF4444]" />
              <div className="w-[1.5px] h-full bg-[#EF4444] absolute" />
              <div className="h-2 w-2 rounded-full bg-white" />
            </div>
          ) : (
            <div className="relative h-7 w-7 flex items-center justify-center">
              <div className="absolute top-0 h-2 w-[2px] bg-white/95" />
              <div className="absolute bottom-0 h-2 w-[2px] bg-white/95" />
              <div className="absolute left-0 w-2 h-[2px] bg-white/95" />
              <div className="absolute right-0 w-2 h-[2px] bg-white/95" />
              <div className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
            </div>
          )}
        </div>

        {/* Floating Damage / Dodge Popups */}
        {pops.map((p) => (
          <div
            key={p.id}
            className={`absolute pointer-events-none z-20 font-mono tabular-nums font-bold animate-float-damage ${
              p.label
                ? 'text-sm tracking-wide text-[#FBBF24] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
                : p.isHead
                  ? 'text-2xl text-[#EF4444]'
                  : 'text-lg text-white'
            }`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            {p.label ?? p.amount}
          </div>
        ))}

        {/* TOP-LEFT: Authentic Free Fire Minimap Radar */}
        <div
          className="absolute top-3 left-3 z-20 flex items-start gap-2.5 pointer-events-none"
        >
          <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-xl bg-black/70 border border-[#59232B] overflow-hidden">
            {/* Radar grid */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(220,38,38,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(220,38,38,0.12)_1px,transparent_1px)] bg-[size:25%_25%]" />
            {/* Samurai guard dots (amber while calm, red when provoked) */}
            {minimap.enemies.map((e, i) => (
              <div
                key={i}
                className={`absolute h-2 w-2 rounded-full -translate-x-1/2 -translate-y-1/2 ${
                  e.provoked ? 'bg-[#EF4444]' : 'bg-[#D6A656]'
                }`}
                style={{ left: `${Math.max(8, Math.min(92, e.x))}%`, top: `${Math.max(8, Math.min(92, e.z))}%` }}
              />
            ))}
            {/* Player triangle/dot */}
            <div
              className="absolute h-2.5 w-2.5 rounded-full bg-white border border-[#DC2626] -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${Math.max(8, Math.min(92, minimap.player.x))}%`,
                top: `${Math.max(8, Math.min(92, minimap.player.z))}%`,
              }}
            />
            {character.name.trim() ? (
              <span className="absolute bottom-1 right-1.5 text-[9px] font-mono text-[#E6DCDE]/90 max-w-[84px] truncate">
                {character.name.trim()}
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="bg-black/75 border border-[#59232B] px-2.5 py-1 rounded-lg">
              <p className="text-[11px] font-semibold text-[#F5F0F1] leading-none">
                {minimap.zone}
              </p>
              <p className="text-[9px] font-mono text-[#A69B9E] mt-0.5 leading-none">
                Mundo abierto · {minimap.enemies.length} Samuráis
              </p>
            </div>
            {abilityTimer > 0 ? (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#FCA5A5] bg-[#3B0D14]/90 border border-[#DC2626] px-2.5 py-1 rounded-lg">
                <Flame className="h-3.5 w-3.5 text-[#EF4444]" />
                Instinto {abilityTimer.toFixed(1)}s
              </div>
            ) : null}
          </div>
        </div>

        {/* TOP-RIGHT: Free Fire Match Counters & Quick Actions */}
        <div
          className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 bg-black/75 border border-[#3E2429] rounded-xl px-3.5 py-1.5 text-xs font-mono tabular-nums text-white">
            <span>Bajas <strong className="text-[#F87171]">{eliminations}</strong></span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={toggleFullscreenLandscape}
              aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Jugar en pantalla completa horizontal'}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                isFullscreen
                  ? 'bg-[#DC2626] border-white text-white'
                  : 'bg-black/75 hover:bg-[#2A1519] border-[#5A242D] text-[#F5F0F1]'
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{isFullscreen ? 'Salir' : 'Girar grande'}</span>
            </button>
            {isFullscreen && isPortrait ? (
              <button
                type="button"
                onClick={() => {
                  playTap(muted);
                  setForceRotate((r) => !r);
                }}
                aria-label="Cambiar orientación horizontal o vertical"
                className="h-8 w-8 rounded-lg bg-black/75 hover:bg-[#2A1519] border border-[#45282E] text-[#E6DCDE] flex items-center justify-center"
                title="Rotar pantalla"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                playTap(muted);
                const canvas = mountRef.current?.querySelector('canvas');
                if (canvas && !document.pointerLockElement && canvas.requestPointerLock) {
                  canvas.requestPointerLock();
                } else if (document.pointerLockElement && document.exitPointerLock) {
                  document.exitPointerLock();
                }
              }}
              className="hidden md:flex h-8 px-2.5 rounded-lg bg-black/75 hover:bg-[#2A1519] border border-[#45282E] text-[11px] font-medium text-[#E6DCDE] items-center whitespace-nowrap"
            >
              {pointerLocked ? 'Soltar ratón' : 'Bloquear ratón'}
            </button>
            <button
              type="button"
              onClick={() => {
                playTap(muted);
                onOpenCharacter();
              }}
              aria-label="Cambiar personaje"
              className="h-8 w-8 rounded-lg bg-black/75 hover:bg-[#2A1519] border border-[#45282E] text-[#E6DCDE] flex items-center justify-center"
            >
              <User className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetMatch}
              aria-label="Reiniciar partida"
              className="h-8 w-8 rounded-lg bg-black/75 hover:bg-[#2A1519] border border-[#45282E] text-[#E6DCDE] flex items-center justify-center"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                playTap(muted);
                if (document.pointerLockElement && document.exitPointerLock) {
                  document.exitPointerLock();
                }
                stopAutoFire();
                setHudEditMode((prev) => {
                  if (prev) {
                    saveHudLayout(hudLayout);
                    saveMovementSettings(movementSettings);
                  }
                  return !prev;
                });
              }}
              aria-label="Abrir configuración de controles y movimientos"
              title="Configuración"
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                hudEditMode
                  ? 'bg-[#DC2626] border-white text-white'
                  : 'bg-black/75 hover:bg-[#2A1519] border-[#45282E] text-[#F5F0F1]'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{hudEditMode ? 'Cerrando' : 'Configuración'}</span>
            </button>
          </div>
        </div>

        {/* LIVE MOVEMENT COACHING GUIDE (optional, non-blocking, toggled inside Configuración → Movimientos) */}
        {movementSettings.showLiveTips && liveTip && !hudEditMode ? (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[min(62vw,420px)] px-3 py-1.5 rounded-lg bg-black/75 border border-[#7F1D1D] text-center">
            <p className="text-[11px] font-medium text-[#FCA5A5] leading-snug">{liveTip}</p>
          </div>
        ) : null}

        {/* CONFIGURACIÓN PANEL: Controles (HUD drag/resize) + Movimientos (speed/turn/jump/agility + live guide) */}
        {hudEditMode ? (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-14 left-1/2 -translate-x-1/2 z-40 w-[min(94%,560px)] max-h-[78vh] overflow-y-auto rounded-xl bg-[#140B0D]/95 border border-[#DC2626] px-4 py-3 shadow-2xl shadow-black/90"
          >
            {/* Header & Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#3A1E24]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playTap(muted);
                    setConfigTab('controles');
                  }}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    configTab === 'controles'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#221518] text-[#C8BABD] hover:text-white border border-[#45282E]'
                  }`}
                >
                  Controles
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTap(muted);
                    setConfigTab('movimientos');
                  }}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    configTab === 'movimientos'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#221518] text-[#C8BABD] hover:text-white border border-[#45282E]'
                  }`}
                >
                  Movimientos
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetHud}
                  className="h-8 px-3 rounded-lg bg-[#221518] hover:bg-[#311E22] border border-[#45282E] text-[11px] font-medium text-[#E6DCDE] whitespace-nowrap"
                >
                  Restablecer
                </button>
                <button
                  type="button"
                  onClick={handleSaveHud}
                  className="h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[11px] font-semibold text-white flex items-center gap-1 whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  Guardar
                </button>
              </div>
            </div>

            {configTab === 'controles' ? (
              <div>
                <p className="text-xs font-bold text-white mb-0.5">
                  Acomodar controles · <span className="text-[#F87171]">{HUD_CONTROL_LABELS[selectedHudId]}</span>
                </p>
                <p className="text-[11px] text-[#B8A9AD] mb-2.5">
                  Arrastra cualquier botón en pantalla para moverlo y ajusta su tamaño.
                </p>
                <div className="flex items-center gap-3">
                  <label htmlFor="hud-scale-slider" className="text-[11px] font-medium text-[#E6DCDE] shrink-0">
                    Tamaño
                  </label>
                  <input
                    id="hud-scale-slider"
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={hudLayout[selectedHudId].scale}
                    onChange={(e) => handleHudScaleChange(Number(e.target.value))}
                    className="crimson-slider flex-1"
                    style={{
                      ['--slider-pct' as string]: `${((hudLayout[selectedHudId].scale - 0.6) / 0.9) * 100}%`,
                    }}
                  />
                  <span className="text-xs font-mono tabular-nums text-[#F87171] w-10 text-right">
                    {Math.round(hudLayout[selectedHudId].scale * 100)}%
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">Mejorar movimientos</p>
                    <p className="text-[11px] text-[#B8A9AD]">
                      Ajusta velocidad, giro y salto mientras te mueves, o activa la guía en vivo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTap(muted);
                      updateMovementSetting('showLiveTips', !movementSettings.showLiveTips);
                    }}
                    className={`h-8 px-3 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      movementSettings.showLiveTips
                        ? 'bg-[#DC2626] border-white text-white'
                        : 'bg-[#221518] border-[#45282E] text-[#E6DCDE] hover:bg-[#311E22]'
                    }`}
                  >
                    Guía en vivo: {movementSettings.showLiveTips ? 'Sí' : 'No'}
                  </button>
                </div>

                {/* Quick presets */}
                <div className="flex items-center gap-1.5">
                  {MOVEMENT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyMovementPreset(preset.values)}
                      className="h-7 px-2.5 rounded-lg bg-[#221518] hover:bg-[#351B20] border border-[#45282E] text-[11px] font-medium text-[#E6DCDE] whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Live tuning sliders */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <label htmlFor="mv-speed-slider" className="text-[11px] text-[#E6DCDE] w-32 shrink-0">
                      Velocidad
                    </label>
                    <input
                      id="mv-speed-slider"
                      type="range"
                      min={0.7}
                      max={1.4}
                      step={0.05}
                      value={movementSettings.moveSpeed}
                      onChange={(e) => updateMovementSetting('moveSpeed', Number(e.target.value))}
                      className="crimson-slider flex-1"
                      style={{
                        ['--slider-pct' as string]: `${((movementSettings.moveSpeed - 0.7) / 0.7) * 100}%`,
                      }}
                    />
                    <span className="text-xs font-mono tabular-nums text-[#F87171] w-10 text-right">
                      {Math.round(movementSettings.moveSpeed * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <label htmlFor="mv-turn-slider" className="text-[11px] text-[#E6DCDE] w-32 shrink-0">
                      Sensibilidad de giro
                    </label>
                    <input
                      id="mv-turn-slider"
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={movementSettings.turnSens}
                      onChange={(e) => updateMovementSetting('turnSens', Number(e.target.value))}
                      className="crimson-slider flex-1"
                      style={{
                        ['--slider-pct' as string]: `${((movementSettings.turnSens - 0.5) / 1.5) * 100}%`,
                      }}
                    />
                    <span className="text-xs font-mono tabular-nums text-[#F87171] w-10 text-right">
                      {Math.round(movementSettings.turnSens * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <label htmlFor="mv-jump-slider" className="text-[11px] text-[#E6DCDE] w-32 shrink-0">
                      Impulso del salto
                    </label>
                    <input
                      id="mv-jump-slider"
                      type="range"
                      min={0.8}
                      max={1.3}
                      step={0.05}
                      value={movementSettings.jumpBoost}
                      onChange={(e) => updateMovementSetting('jumpBoost', Number(e.target.value))}
                      className="crimson-slider flex-1"
                      style={{
                        ['--slider-pct' as string]: `${((movementSettings.jumpBoost - 0.8) / 0.5) * 100}%`,
                      }}
                    />
                    <span className="text-xs font-mono tabular-nums text-[#F87171] w-10 text-right">
                      {Math.round(movementSettings.jumpBoost * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <label htmlFor="mv-agility-slider" className="text-[11px] text-[#E6DCDE] w-32 shrink-0">
                      Reacción al girar
                    </label>
                    <input
                      id="mv-agility-slider"
                      type="range"
                      min={0.8}
                      max={1.5}
                      step={0.05}
                      value={movementSettings.agility}
                      onChange={(e) => updateMovementSetting('agility', Number(e.target.value))}
                      className="crimson-slider flex-1"
                      style={{
                        ['--slider-pct' as string]: `${((movementSettings.agility - 0.8) / 0.7) * 100}%`,
                      }}
                    />
                    <span className="text-xs font-mono tabular-nums text-[#F87171] w-10 text-right">
                      {Math.round(movementSettings.agility * 100)}%
                    </span>
                  </div>
                </div>

                {/* Actionable tips list */}
                <div className="pt-2 border-t border-[#3A1E24] space-y-1">
                  <p className="text-[11px] font-semibold text-[#F87171]">Consejos para moverte mejor</p>
                  {SAMURAI_MOVEMENT_TIPS.map((tip, idx) => (
                    <p key={idx} className="text-[11px] text-[#C8BABD] leading-snug">
                      • {tip}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* MOVABLE: Virtual Joystick */}
        <div
          onPointerDown={(e) => (hudEditMode ? handleHudDragStart('joystick', e) : handleJoyDown(e))}
          onPointerMove={(e) => (hudEditMode ? handleHudDragMove(e) : handleJoyMove(e))}
          onPointerUp={(e) => (hudEditMode ? handleHudDragEnd(e) : handleJoyUp(e))}
          onPointerCancel={(e) => (hudEditMode ? handleHudDragEnd(e) : handleJoyUp(e))}
          aria-label="Joystick de movimiento"
          style={{
            left: `${hudLayout.joystick.x}%`,
            top: `${hudLayout.joystick.y}%`,
            transform: `translate(-50%, -50%) scale(${hudLayout.joystick.scale})`,
          }}
          className={`absolute z-30 h-28 w-28 rounded-full bg-black/45 border-2 flex items-center justify-center touch-none ${
            hudEditMode
              ? selectedHudId === 'joystick'
                ? 'border-dashed border-[#EF4444] ring-2 ring-[#EF4444]/60 cursor-move'
                : 'border-dashed border-white/70 cursor-move'
              : 'border-white/25 cursor-grab active:cursor-grabbing'
          }`}
        >
          <div
            className="h-12 w-12 rounded-full bg-white/80 border-2 border-[#DC2626] shadow-lg transition-transform duration-75 pointer-events-none"
            style={{ transform: `translate(${joyVisual.x}px, ${joyVisual.y}px)` }}
          />
          {hudEditMode ? (
            <span className="absolute -top-5 text-[10px] font-semibold text-white bg-black/80 px-1.5 py-0.5 rounded whitespace-nowrap pointer-events-none">
              Joystick
            </span>
          ) : null}
        </div>

        {/* CONTEXTUAL ACTION PROMPTS: Montar/Bajar Caballo o Carruaje (E) & Abrir/Cerrar Puerta (F) */}
        {!hudEditMode && (isMounted || isDrivingCarriage || nearbyHorseId !== null || nearbyCarriageId !== null || nearbyDoorState !== null) ? (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5"
          >
            {isDrivingCarriage || isMounted || nearbyHorseId !== null || nearbyCarriageId !== null ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  toggleMountHorse();
                }}
                className="h-11 px-4 rounded-xl bg-[#7C2D12]/95 hover:bg-[#9A3412] border-2 border-[#FDBA74] text-white text-xs font-bold flex items-center gap-2 shadow-xl whitespace-nowrap"
              >
                <span>
                  {isDrivingCarriage
                    ? 'Bajar del carruaje (E)'
                    : isMounted
                      ? 'Bajar del caballo (E)'
                      : nearbyHorseId !== null
                        ? 'Montar caballo (E)'
                        : 'Montar carruaje (E)'}
                </span>
              </button>
            ) : null}
            {nearbyDoorState !== null ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  toggleNearbyDoor();
                }}
                className="h-11 px-4 rounded-xl bg-[#1F2937]/95 hover:bg-[#374151] border-2 border-[#FCA5A5] text-white text-xs font-bold flex items-center gap-2 shadow-xl whitespace-nowrap"
              >
                <DoorOpen className="h-4 w-4 text-[#F87171]" />
                <span>{nearbyDoorState.open ? 'Cerrar puerta (F)' : 'Abrir puerta (F)'}</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* MOVABLE: HP Bar + Weapon Slots */}
        <div
          onPointerDown={(e) => {
            if (hudEditMode) handleHudDragStart('statusBar', e);
            else e.stopPropagation();
          }}
          onPointerMove={handleHudDragMove}
          onPointerUp={handleHudDragEnd}
          onPointerCancel={handleHudDragEnd}
          style={{
            left: `${hudLayout.statusBar.x}%`,
            top: `${hudLayout.statusBar.y}%`,
            transform: `translate(-50%, -50%) scale(${hudLayout.statusBar.scale})`,
          }}
          className={`absolute z-20 flex flex-col items-center gap-2 max-w-[92vw] ${
            hudEditMode
              ? selectedHudId === 'statusBar'
                ? 'p-1.5 rounded-xl border-2 border-dashed border-[#EF4444] bg-black/35 cursor-move'
                : 'p-1.5 rounded-xl border-2 border-dashed border-white/60 cursor-move'
              : ''
          }`}
        >
          <div className="flex items-center gap-2 bg-[#2C0F14]/90 border border-[#DC2626] rounded-lg px-3 py-1 text-white pointer-events-none">
            <Swords className="h-3.5 w-3.5 text-[#EF4444]" />
            <span className="text-[11px] font-semibold">Katana</span>
          </div>

          <div className="w-48 sm:w-64 bg-black/75 border border-[#3E2429] rounded-full h-4 p-0.5 flex items-center relative overflow-hidden pointer-events-none">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#B91C1C] to-[#EF4444] transition-all duration-150"
              style={{ width: `${(playerHp / 200) * 100}%` }}
            />
            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono tabular-nums font-bold text-white">
              HP {playerHp} / 200 · {posture === 'stand' ? 'De pie' : posture === 'crouch' ? 'Agachado' : 'Acostado'}
            </span>
          </div>
        </div>

        {/* MOVABLE: Saltar (instant multi-touch response while shooting/slashing!) */}
        <button
          type="button"
          onPointerDown={(e) => {
            if (hudEditMode) handleHudDragStart('jump', e);
            else {
              e.stopPropagation();
              triggerJump();
            }
          }}
          onPointerMove={handleHudDragMove}
          onPointerUp={handleHudDragEnd}
          onPointerCancel={handleHudDragEnd}
          aria-label="Saltar"
          style={{
            left: `${hudLayout.jump.x}%`,
            top: `${hudLayout.jump.y}%`,
            transform: `translate(-50%, -50%) scale(${hudLayout.jump.scale})`,
          }}
          className={`absolute z-30 h-12 w-12 rounded-full border-2 text-white flex flex-col items-center justify-center ${
            hudEditMode
              ? selectedHudId === 'jump'
                ? 'border-dashed border-[#EF4444] ring-2 ring-[#EF4444]/60 bg-black/75 cursor-move'
                : 'border-dashed border-white/75 bg-black/70 cursor-move'
              : 'bg-black/70 hover:bg-black/90 active:bg-[#DC2626] border-white/40'
          }`}
        >
          <ArrowUp className="h-4 w-4 pointer-events-none" />
          <span className="text-[8px] font-medium leading-none mt-0.5 pointer-events-none">Saltar</span>
        </button>

        {/* MOVABLE: Agacharse */}
        <button
          type="button"
          onPointerDown={(e) => {
            if (hudEditMode) handleHudDragStart('crouch', e);
            else {
              e.stopPropagation();
              syncPosture(posture === 'crouch' ? 'stand' : 'crouch');
            }
          }}
          onPointerMove={handleHudDragMove}
          onPointerUp={handleHudDragEnd}
          onPointerCancel={handleHudDragEnd}
          aria-label="Agacharse"
          style={{
            left: `${hudLayout.crouch.x}%`,
            top: `${hudLayout.crouch.y}%`,
            transform: `translate(-50%, -50%) scale(${hudLayout.crouch.scale})`,
          }}
          className={`absolute z-30 h-12 w-12 rounded-full border-2 flex flex-col items-center justify-center transition-colors ${
            hudEditMode
              ? selectedHudId === 'crouch'
                ? 'border-dashed border-[#EF4444] ring-2 ring-[#EF4444]/60 bg-black/75 text-white cursor-move'
                : 'border-dashed border-white/75 bg-black/70 text-white cursor-move'
              : posture === 'crouch'
                ? 'bg-[#DC2626] border-white text-white'
                : 'bg-black/70 hover:bg-black/90 border-white/40 text-white'
          }`}
        >
          <ChevronDown className="h-4 w-4 pointer-events-none" />
          <span className="text-[8px] font-medium leading-none pointer-events-none">Agachar</span>
        </button>

        {/* MOVABLE: Acostarse en el piso */}
        <button
          type="button"
          onPointerDown={(e) => {
            if (hudEditMode) handleHudDragStart('prone', e);
            else {
              e.stopPropagation();
              syncPosture(posture === 'prone' ? 'stand' : 'prone');
            }
          }}
          onPointerMove={handleHudDragMove}
          onPointerUp={handleHudDragEnd}
          onPointerCancel={handleHudDragEnd}
          aria-label="Acostarse en el piso"
          style={{
            left: `${hudLayout.prone.x}%`,
            top: `${hudLayout.prone.y}%`,
            transform: `translate(-50%, -50%) scale(${hudLayout.prone.scale})`,
          }}
          className={`absolute z-30 h-11 w-11 rounded-full border-2 flex flex-col items-center justify-center transition-colors ${
            hudEditMode
              ? selectedHudId === 'prone'
                ? 'border-dashed border-[#EF4444] ring-2 ring-[#EF4444]/60 bg-black/75 text-white cursor-move'
                : 'border-dashed border-white/75 bg-black/70 text-white cursor-move'
              : posture === 'prone'
                ? 'bg-[#DC2626] border-white text-white'
                : 'bg-black/70 hover:bg-black/90 border-white/40 text-white'
          }`}
        >
          <ArrowDownToLine className="h-3.5 w-3.5 pointer-events-none" />
          <span className="text-[8px] font-medium leading-none mt-0.5 pointer-events-none">Suelo</span>
        </button>

        {/* MOVABLE: Botón Rojo de Disparo (escalado por fireButtonSize + custom scale, mueve mira X/Y al arrastrar) */}
        <button
          type="button"
          onPointerDown={(e) => (hudEditMode ? handleHudDragStart('fire', e) : handleFireBtnDown(e))}
          onPointerMove={(e) => (hudEditMode ? handleHudDragMove(e) : handleFireBtnMove(e))}
          onPointerUp={(e) => (hudEditMode ? handleHudDragEnd(e) : handleFireBtnUp(e))}
          onPointerCancel={(e) => (hudEditMode ? handleHudDragEnd(e) : handleFireBtnUp(e))}
          aria-label="Botón de disparo"
          style={{
            left: `${hudLayout.fire.x}%`,
            top: `${hudLayout.fire.y}%`,
            width: `${fireButtonPx}px`,
            height: `${fireButtonPx}px`,
            transform: `translate(-50%, -50%) scale(${hudLayout.fire.scale * (isFiringDrag && !hudEditMode ? 0.94 : 1)})`,
          }}
          className={`absolute z-30 rounded-full border-2 flex items-center justify-center shadow-xl shadow-black/80 transition-colors duration-75 touch-none ${
            hudEditMode
              ? selectedHudId === 'fire'
                ? 'border-dashed border-white ring-2 ring-[#EF4444] bg-[#DC2626]/90 cursor-move'
                : 'border-dashed border-white/80 bg-[#DC2626]/75 cursor-move'
              : isFiringDrag
                ? 'bg-[#DC2626] border-white'
                : 'bg-[#DC2626]/85 hover:bg-[#DC2626] border-[#FCA5A5]'
          }`}
        >
          <Swords className="h-1/2 w-1/2 text-white pointer-events-none" />
        </button>
      </div>
    </section>
  );
}
