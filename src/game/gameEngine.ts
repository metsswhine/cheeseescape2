import * as THREE from 'three';
import { resetRivalBrains, updateRivalAI } from './aiController';
import { SoundEngine } from './audio';
import { CameraRig } from './cameraRig';
import { CatChaser } from './catChaser';
import { CheeseSystem } from './cheeseSystem';
import {
  BEST_TIME_STORAGE_KEY,
  CAT_CONFIG,
  COURSE_CONFIG,
  DEFAULT_CHEESE_ATTACH_CONFIG,
  MOUSE_PROFILES,
  MOUSE_UI_COLORS,
  STAGE_CONFIGS,
} from './config';
import { buildKitchenCourse, switchCourseVisualPhase, type BuiltCourse } from './course';
import { createCheeseWedgeGeometry, createSculptedCoinGeometry } from './geometryCraft';
import { CinematicLightingRig } from './lightingRig';
import {
  buildPresetSettings,
  CinematicPostProcessor,
  loadSavedGraphicsSettings,
  saveGraphicsSettings,
} from './postProcessing';
import { GameModelLoader, type LoadedGLBAssets } from './modelLoader';
import { MouseCharacter, type MouseAnimState } from './mouseCharacter';
import { evaluateObstacleCollisions, updateObstacles } from './obstacles';
import { PlayerInput } from './playerInput';
import type { EquippedCostume } from './costumes';
import {
  computeStageTargetTime,
  getCostumeProgress,
  loadProgress,
  recordRaceStars,
  type RaceStarAward,
} from './progress';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  CheeseAttachConfig,
  EventBanner,
  GameState,
  GraphicsPreset,
  GraphicsQuality,
  GraphicsSettings,
  HudMouseMarker,
  HudSnapshot,
  ModelSlot,
  StageId,
} from './types';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const STAGE_FAILS_STORAGE_KEY = 'cheese_escape_stage_fails_v1';

function loadStageFailCount(stageId: StageId): number {
  try {
    const raw = window.localStorage.getItem(STAGE_FAILS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const val = parsed?.[stageId];
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function saveStageFailCount(stageId: StageId, count: number): void {
  try {
    const raw = window.localStorage.getItem(STAGE_FAILS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    parsed[stageId] = Math.max(0, Math.floor(count));
    window.localStorage.setItem(STAGE_FAILS_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export class CheeseEscapeEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cameraRig: CameraRig;
  private textures: ProceduralTextureSet;
  private sound = new SoundEngine();
  private modelLoader = new GameModelLoader();
  private input: PlayerInput;

  // Cinematic lighting, baked PMREM GI, soft shadows, light shafts & aerial perspective
  private lightingRig: CinematicLightingRig;
  // Post-processing pipeline (DOF, Motion Blur, Bloom, CA, Vignette, Color Grading, Event Flashes)
  private postProcessor: CinematicPostProcessor;
  private isMobile = false;
  private graphicsSettings: GraphicsSettings;
  private fpsSampleSum = 0;
  private fpsSampleCount = 0;
  private autoGovernorCooldown = 0;
  private lastCamX = 0;
  private lastPlayerX = 0;
  private lastFrameDt = 0.016;
  private readonly _focusScratch = new THREE.Vector3();

  // Assets & world actors
  private glbAssets: LoadedGLBAssets | null = null;
  private course: BuiltCourse;
  private coursePivot = new THREE.Group();
  private cheeseSystem: CheeseSystem;
  private mice: MouseCharacter[] = [];
  private cat: CatChaser;
  private equippedCostume: EquippedCostume = getCostumeProgress(loadProgress()).equipped;

  // Instanced particle burst system
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private readonly _dummy = new THREE.Object3D();
  private readonly _catPosScratch = new THREE.Vector3();
  private readonly _mouthPosScratch = new THREE.Vector3();

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private lastHudEmit = 0;

  // Game state
  private stageId: StageId = 'kitchen';
  private heldButtonDir = 0;
  private iceSlideVx: number[] = [0, 0, 0, 0];
  private gameState: GameState = 'title';
  private phase: 'outbound' | 'return' = 'outbound';
  private countdownTimer = 0;
  private countdownLastInt = 0;
  private runElapsedSec = 0;
  private outboundSec = 0;
  private returnSec = 0;
  private cheeseClaimedCount = 0;
  private finishCounter = 0;
  private statusTag: string | null = null;
  private statusTagTimer = 0;
  private banner: EventBanner | null = null;
  private bannerTimer = 0;
  private bannerSeq = 1;
  private catDistance = CAT_CONFIG.startGap;
  private catDanger = 0;
  private bestTimeSec: number | null = null;
  private finalRank = 1;
  private lastRaceStars: RaceStarAward | null = null;
  private caughtDistanceLeft = 0;
  private cheeseConfig: CheeseAttachConfig = { ...DEFAULT_CHEESE_ATTACH_CONFIG };
  private timeScale = 1.0;

  // Return-leg random rare collectibles (1 Golden Coin + 1 Golden Cheese per run)
  private goldenCoinGroup!: THREE.Group;
  private goldenCheeseGroup!: THREE.Group;
  private goldenDisposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  private collectedGoldenCoin = false;
  private collectedGoldenCheese = false;
  private goldenCoinPos = { x: 0, z: -20 };
  private goldenCheesePos = { x: 0, z: -30 };

  // Cheese gauge (3 cheeses -> manual speed boost button) & random secret spirit boss
  private cheeseGaugeCount = 0;
  private cheeseBoostActive = false;
  private cheeseBoostTimer = 0;
  private isSecretBoss = false;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.bestTimeSec = this.readBestTime();

    this.isSoftwareGl = detectSoftwareWebGL();
    const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    this.isMobile = isMobile;
    this.graphicsSettings = loadSavedGraphicsSettings(this.isSoftwareGl, isMobile);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping =
      this.graphicsSettings.toneMapping === 'agx'
        ? THREE.AgXToneMapping
        : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.computeEffectivePixelRatio());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsSettings.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Scene & cinematic lighting / baked multi-bounce PMREM GI / soft shadows / light shafts
    this.scene = new THREE.Scene();
    this.lightingRig = new CinematicLightingRig(this.scene, this.renderer, this.isSoftwareGl, isMobile);
    this.lightingRig.applyShadowQuality(this.graphicsSettings.shadowQuality);
    this.lightingRig.setReflectionMultiplier(
      this.reflectionMultiplierFor(this.graphicsSettings.reflectionQuality),
    );

    this.cameraRig = new CameraRig(width / height);
    this.postProcessor = new CinematicPostProcessor(
      this.renderer,
      this.scene,
      this.cameraRig.camera,
      this.isSoftwareGl,
      this.graphicsSettings,
    );
    this.textures = createProceduralTextures(this.renderer, this.isSoftwareGl);

    // Mount course inside a pivot so Return rotates 180° around Y cleanly while camera stays forward!
    this.scene.add(this.coursePivot);
    this.course = buildKitchenCourse(null, this.textures);
    this.coursePivot.add(this.course.group);
    this.lightingRig.applyStageMood(this.stageId, 'outbound', this.course.dustParticles);
    this.syncStageColorGrade('outbound');

    this.cheeseSystem = new CheeseSystem(null, this.textures.cheeseSkin, this.textures.pbr);
    this.cheeseSystem.goalMonument.position.set(0, 0, COURSE_CONFIG.cheesePedestalZ);
    this.coursePivot.add(this.cheeseSystem.goalMonument);

    // Build initial 4 mice (preview until GLBs finish loading)
    this.rebuildMice(null);

    // Giant procedural cat chaser
    this.cat = new CatChaser(this.textures.contactShadow, this.textures.pbr);
    this.scene.add(this.cat.root);

    // Return-leg rare collectibles: 1 Golden Coin + 1 Golden Cheese
    this.initGoldenItems();

    // Instanced particle bursts (running dust, landings, collisions, luminous pickups, confetti)
    const maxParticles = 240;
    const pGeo = new THREE.OctahedronGeometry(0.18, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffd23f),
      });
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    this.resetPositionsForTitle();

    // Continuous analog input wiring (drag/swipe + held keys + upward swipe jump)
    this.input = new PlayerInput(this.container, {
      onDragMove: (dx) => this.applyDragMove(dx),
      onJump: () => this.jump(),
    });

    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraRig.camera);
    }

    // Attempt to load the 3 exact requested GLB files honestly
    void this.initGLBAssets();

    // Initial HUD emit + start loop
    this.emitHud(true);
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private initGoldenItems(): void {
    const trackDisp = <T extends THREE.BufferGeometry | THREE.Material>(obj: T): T => {
      this.goldenDisposables.push(obj);
      return obj;
    };

    const goldB = this.textures.pbr.bundles.metalAged;
    const goldMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xffd740,
        map: goldB.map,
        normalMap: goldB.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: goldB.roughnessMap,
        aoMap: goldB.aoMap,
        aoMapIntensity: 0.35,
        emissive: 0xd98a00,
        emissiveIntensity: 0.42,
        roughness: 0.22,
        metalness: 0.96,
        envMapIntensity: 1.5,
      }),
    );
    const rimMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xffe885,
        map: goldB.map,
        normalMap: goldB.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: goldB.roughnessMap,
        emissive: 0xffb300,
        emissiveIntensity: 0.32,
        roughness: 0.26,
        metalness: 0.94,
        envMapIntensity: 1.5,
      }),
    );
    const haloMat = trackDisp(
      new THREE.MeshBasicMaterial({
        color: 0xffe45c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      }),
    );

    // 1. Radiant upright sculpted raised-rim Golden Coin
    this.goldenCoinGroup = new THREE.Group();
    this.goldenCoinGroup.name = 'golden_coin_collectible';
    this.goldenCoinGroup.visible = false;
    const coinBodyGeo = trackDisp(createSculptedCoinGeometry(0.64, 0.18, 40));
    const coinBody = new THREE.Mesh(coinBodyGeo, goldMat);
    coinBody.castShadow = true;
    this.goldenCoinGroup.add(coinBody);

    const coinRimGeo = trackDisp(new THREE.TorusGeometry(0.58, 0.065, 14, 36));
    const coinRim = new THREE.Mesh(coinRimGeo, rimMat);
    this.goldenCoinGroup.add(coinRim);

    const starGeo = trackDisp(new THREE.OctahedronGeometry(0.24, 1));
    const starMesh = new THREE.Mesh(starGeo, rimMat);
    starMesh.scale.set(1, 1, 0.45);
    this.goldenCoinGroup.add(starMesh);

    const coinHaloGeo = trackDisp(new THREE.RingGeometry(0.76, 0.9, 36));
    coinHaloGeo.rotateX(-Math.PI / 2);
    const coinHalo = new THREE.Mesh(coinHaloGeo, haloMat);
    coinHalo.position.y = -0.98;
    this.goldenCoinGroup.add(coinHalo);
    this.scene.add(this.goldenCoinGroup);

    // 2. Gleaming Golden Cheese Wedge
    this.goldenCheeseGroup = new THREE.Group();
    this.goldenCheeseGroup.name = 'golden_cheese_collectible';
    this.goldenCheeseGroup.visible = false;
    const cheeseB = this.textures.pbr.bundles.cheese;
    const gCheeseMat = trackDisp(
      new THREE.MeshPhysicalMaterial({
        map: this.textures.cheeseSkin,
        normalMap: cheeseB.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: cheeseB.roughnessMap,
        aoMap: cheeseB.aoMap,
        aoMapIntensity: 0.42,
        color: 0xffdf4a,
        emissive: 0xe69500,
        emissiveIntensity: 0.48,
        roughness: 0.28,
        metalness: 0.56,
        clearcoat: 0.4,
        clearcoatRoughness: 0.22,
      }),
    );
    const wedgeGeo = trackDisp(createCheeseWedgeGeometry(0.42, 5));
    const wedge = new THREE.Mesh(wedgeGeo, gCheeseMat);
    wedge.scale.setScalar(1.22);
    wedge.rotation.z = 0.24;
    wedge.castShadow = true;
    this.goldenCheeseGroup.add(wedge);

    const orbitRingGeo = trackDisp(new THREE.TorusGeometry(0.86, 0.042, 12, 40));
    orbitRingGeo.rotateX(Math.PI / 2 - 0.32);
    const orbitRing = new THREE.Mesh(orbitRingGeo, haloMat);
    this.goldenCheeseGroup.add(orbitRing);

    const cheeseHaloGeo = trackDisp(new THREE.RingGeometry(0.78, 0.94, 24));
    cheeseHaloGeo.rotateX(-Math.PI / 2);
    const cheeseHalo = new THREE.Mesh(cheeseHaloGeo, haloMat);
    cheeseHalo.position.y = -0.98;
    this.goldenCheeseGroup.add(cheeseHalo);
    this.scene.add(this.goldenCheeseGroup);
  }

  private placeRandomGoldenItems(): void {
    this.collectedGoldenCoin = false;
    this.collectedGoldenCheese = false;
    const L = this.activeLength;
    const maxOffset = this.course.wallHalfWidth * 0.62;

    const f1 = 0.22 + Math.random() * 0.58;
    let f2 = 0.22 + Math.random() * 0.58;
    for (let attempt = 0; attempt < 12 && Math.abs(f2 - f1) < 0.16; attempt++) {
      f2 = 0.22 + Math.random() * 0.58;
    }
    if (Math.abs(f2 - f1) < 0.16) {
      f2 = f1 < 0.5 ? Math.min(0.82, f1 + 0.24) : Math.max(0.2, f1 - 0.24);
    }

    const z1 = -L * f1;
    const z2 = -L * f2;
    const x1 = this.course.getCenterX(z1) + (Math.random() * 2 - 1) * maxOffset;
    const x2 = this.course.getCenterX(z2) + (Math.random() * 2 - 1) * maxOffset;

    this.goldenCoinPos = { x: x1, z: z1 };
    this.goldenCheesePos = { x: x2, z: z2 };
    this.goldenCoinGroup.position.set(x1, 1.05, z1);
    this.goldenCheeseGroup.position.set(x2, 1.05, z2);
    // Revealed as soon as the player enters the return escape phase!
    this.goldenCoinGroup.visible = false;
    this.goldenCheeseGroup.visible = false;
  }

  private async initGLBAssets(): Promise<void> {
    const assets = await this.modelLoader.loadInitialAssets();
    if (this.disposed) return;
    this.glbAssets = assets;
    this.applyLoadedAssets(assets);
    this.emitHud(true);
  }

  private applyLoadedAssets(assets: LoadedGLBAssets): void {
    this.rebuildStageCourse();
    // Swap Cheese if loaded
    this.cheeseSystem.swapCheeseGLTF(assets.cheese);
    // Swap Mice if loaded
    if (assets.mouse) {
      this.rebuildMice(assets.mouse);
      this.resetPositionsForTitle();
    }
  }

  private rebuildStageCourse(): void {
    if (
      this.stageId === 'classic' ||
      this.stageId === 'attic' ||
      this.stageId === 'kids' ||
      this.stageId === 'storage' ||
      this.stageId === 'matsuri' ||
      this.stageId === 'bathroom' ||
      this.stageId === 'graveyard' ||
      this.stageId === 'supermarket' ||
      this.stageId === 'amusement' ||
      this.stageId === 'f1' ||
      this.stageId === 'ice' ||
      this.stageId === 'jungle' ||
      this.stageId === 'oldhouse' ||
      this.stageId === 'ofuro' ||
      this.stageId === 'closet' ||
      this.stageId === 'toyroom' ||
      this.stageId === 'bookshelf' ||
      this.stageId === 'walkincloset' ||
      this.stageId === 'garden' ||
      this.stageId === 'aquarium' ||
      this.stageId === 'fireworks'
    ) {
      this.coursePivot.remove(this.course.group);
      this.course.dispose();
      this.course = buildKitchenCourse(null, this.textures, this.stageId);
      this.coursePivot.add(this.course.group);
      this.cheeseSystem.goalMonument.visible = true;
      this.cheeseSystem.goalMonument.position.set(
        this.course.getCenterX(-this.course.courseLength),
        0,
        -this.course.courseLength,
      );
      this.cat.root.scale.setScalar(1.0);
      this.cat.setVariant(
        this.stageId === 'jungle' ? 'tiger' : this.stageId === 'oldhouse' ? 'bakeneko' : 'cat',
      );
      return;
    }

    if (!this.glbAssets) return;
    const gltf =
      this.stageId === 'living'
        ? this.glbAssets.courseLiving
        : this.stageId === 'kitchen2'
          ? this.glbAssets.courseKitchen2
          : this.glbAssets.course;
    if (gltf) {
      this.coursePivot.remove(this.course.group);
      this.course.dispose();
      this.course = buildKitchenCourse(gltf, this.textures, this.stageId);
      this.coursePivot.add(this.course.group);
      this.cheeseSystem.goalMonument.visible = !this.course.isUsingGLB;
      this.cheeseSystem.goalMonument.position.set(
        this.course.getCenterX(-this.course.courseLength),
        0,
        -this.course.courseLength,
      );
      if (this.course.extractedCheeseTemplate) {
        this.cheeseSystem.setCourseCheeseTemplate(this.course.extractedCheeseTemplate);
      }
      this.cat.root.scale.setScalar(
        this.stageId === 'living'
          ? 0.62
          : this.stageId === 'kitchen2'
            ? 0.64
            : this.course.isUsingGLB
              ? 0.68
              : 1.0,
      );
      this.cat.setVariant('cat');
    }
  }

  public selectStage(nextStage: StageId): void {
    if (this.stageId === nextStage) return;
    this.sound.unlock();
    this.stageId = nextStage;
    this.bestTimeSec = this.readBestTime();
    this.rebuildStageCourse();
    this.sound.setBgmMode('off');
    this.gameState = 'title';
    this.resetPositionsForTitle();
    this.emitHud(true);
  }

  /** Exposes loaded HeroMouse_v2.glb and procedural PBR textures so the 3D Mouse Home reuses the exact same 4 race mice. */
  public getMouseHomeAssets(): {
    mouseGLTF: import('three/addons/loaders/GLTFLoader.js').GLTF | null;
    textures: ProceduralTextureSet;
  } {
    return {
      mouseGLTF: this.glbAssets?.mouse ?? null,
      textures: this.textures,
    };
  }

  public setPlayerCostume(equipped: EquippedCostume): void {
    this.equippedCostume = { ...equipped };
    if (this.mice[0]) {
      this.mice[0].setCostume(this.equippedCostume);
    }
  }

  public playGachaCrank(): void {
    this.sound.unlock();
    this.sound.playGachaCrank();
  }

  public playGachaDrop(): void {
    this.sound.unlock();
    this.sound.playGachaDrop();
  }

  public playGachaReveal(rarity: 'N' | 'R' | 'SR' | 'SSR'): void {
    this.sound.unlock();
    this.sound.playGachaReveal(rarity);
  }

  public playEquipPop(): void {
    this.sound.unlock();
    this.sound.playEquipPop();
  }

  private get activeLength(): number {
    return this.course.courseLength;
  }

  private get activeBaseOutboundSpeed(): number {
    if (this.stageId === 'living' && this.course.isUsingGLB) return 8.4;
    if (this.stageId === 'kitchen2' && this.course.isUsingGLB) return 8.6;
    return this.course.isUsingGLB ? 4.2 : COURSE_CONFIG.baseOutboundSpeed;
  }

  private get activeBaseReturnSpeed(): number {
    if (this.stageId === 'living' && this.course.isUsingGLB) return 8.8;
    if (this.stageId === 'kitchen2' && this.course.isUsingGLB) return 9.0;
    return this.course.isUsingGLB ? 4.4 : COURSE_CONFIG.baseReturnSpeed;
  }

  private get activeTargetTimeSec(): number {
    return computeStageTargetTime(
      this.stageId,
      this.course.courseLength,
      this.course.isUsingGLB,
      this.activeBaseOutboundSpeed,
      this.activeBaseReturnSpeed,
    );
  }

  private get activeCatStartGap(): number {
    return this.course.isUsingGLB ? 9.0 : CAT_CONFIG.startGap;
  }

  private get activeCatRevealGap(): number {
    if (this.stageId === 'living') return 3.6;
    if (this.stageId === 'kitchen2') return 4.2;
    return this.course.isUsingGLB ? 4.8 : 7.5;
  }

  private get activeCatDangerRange(): number {
    return this.course.isUsingGLB ? 6.5 : CAT_CONFIG.dangerRange;
  }

  public async loadLocalGLB(slot: ModelSlot, file: File): Promise<string | null> {
    try {
      const { gltf, inspection } = await this.modelLoader.loadFromLocalFile(slot, file);
      if (!this.glbAssets) {
        this.glbAssets = {
          course: null,
          courseLiving: null,
          courseKitchen2: null,
          mouse: null,
          cheese: null,
          inspections: {
            course: { slot: 'course', expectedFilename: 'MouseKitchenCourse_v2.glb', status: 'missing', sourceLabel: '未添付' },
            mouse: { slot: 'mouse', expectedFilename: 'HeroMouse_v2.glb', status: 'missing', sourceLabel: '未添付' },
            cheese: { slot: 'cheese', expectedFilename: 'Cheese_v1.glb', status: 'missing', sourceLabel: '未添付' },
          },
          livingInspection: { slot: 'course', expectedFilename: STAGE_CONFIGS.living.filename, status: 'missing', sourceLabel: '未添付' },
          kitchen2Inspection: { slot: 'course', expectedFilename: STAGE_CONFIGS.kitchen2.filename, status: 'missing', sourceLabel: '未添付' },
        };
      }
      if (slot === 'course') {
        if (this.stageId === 'living') {
          this.glbAssets.courseLiving = gltf;
          this.glbAssets.livingInspection = inspection;
        } else if (this.stageId === 'kitchen2') {
          this.glbAssets.courseKitchen2 = gltf;
          this.glbAssets.kitchen2Inspection = inspection;
        } else {
          this.glbAssets.course = gltf;
          this.glbAssets.inspections.course = inspection;
        }
        this.rebuildStageCourse();
      } else if (slot === 'mouse') {
        this.glbAssets.mouse = gltf;
        this.glbAssets.inspections.mouse = inspection;
        this.rebuildMice(gltf);
      } else if (slot === 'cheese') {
        this.glbAssets.cheese = gltf;
        this.glbAssets.inspections.cheese = inspection;
        this.cheeseSystem.swapCheeseGLTF(gltf);
      }

      if (this.gameState === 'title') {
        this.resetPositionsForTitle();
      } else {
        this.returnToTitle();
      }
      this.emitHud(true);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }

  private rebuildMice(mouseGLTF: LoadedGLBAssets['mouse']): void {
    this.cheeseSystem.clearAllCarried();
    for (const m of this.mice) {
      this.scene.remove(m.root);
    }
    this.mice = MOUSE_PROFILES.map((profile) => {
      const mouse = new MouseCharacter(
        profile,
        mouseGLTF,
        this.textures.contactShadow,
        this.textures.pbr,
      );
      if (profile.isPlayer) {
        mouse.setCostume(this.equippedCostume);
      }
      this.scene.add(mouse.root);
      return mouse;
    });
  }

  private get player(): MouseCharacter {
    return this.mice[0];
  }

  private resetPositionsForTitle(): void {
    this.phase = 'outbound';
    this.coursePivot.rotation.y = 0;
    this.coursePivot.position.set(0, 0, 0);
    this.cheeseSystem.goalMonument.visible = !this.course.isUsingGLB;
    this.cheeseSystem.goalMonument.position.set(0, 0, -this.course.courseLength);
    if (this.course.glbGrandCheese) this.course.glbGrandCheese.visible = true;
    this.cheeseSystem.clearAllCarried();
    switchCourseVisualPhase(this.course, this.textures, false);

    // Reset collectible turbo cheeses
    for (const obs of this.course.obstacles) {
      obs.collectedOutbound = false;
      obs.collectedReturn = false;
      if (obs.kind === 'turboCheese') obs.mesh.visible = true;
    }

    this.lightingRig.applyStageMood(this.stageId, 'outbound', this.course.dustParticles);

    const lanes = [1, 0, 2, 1];
    const zOffsets = [0, -1.6, -1.3, -2.8];
    const cx0 = this.course.getCenterX(0);
    this.mice.forEach((m, i) => {
      m.resetForRun(lanes[i], zOffsets[i]);
      const isCurved = this.stageId === 'living' || this.stageId === 'kitchen2';
      const spread = isCurved ? 0.58 : 1.0;
      const ox = i === 0 ? 0 : i === 3 ? -1.4 * spread : (this.course.laneX[lanes[i]] * 0.85);
      m.offsetX = ox;
      m.targetOffsetX = ox;
      m.x = this.course.getCenterX(m.z) + ox;
    });
    resetRivalBrains(this.mice);
    this.cat.reset();
    this.isSecretBoss = false;
    this.cheeseGaugeCount = 0;
    this.cheeseBoostActive = false;
    this.cheeseBoostTimer = 0;
    this.cat.setVariant(this.resolveStageChaserVariant());
    this.iceSlideVx.fill(0);
    this.catDistance = this.activeCatStartGap;
    this.catDanger = 0;
    this.timeScale = 1.0;
    this.collectedGoldenCoin = false;
    this.collectedGoldenCheese = false;
    this.goldenCoinGroup.visible = false;
    this.goldenCheeseGroup.visible = false;
    this.statusTag = null;
    this.banner = null;
    this.cameraRig.snapTo(cx0 + 2.2, 4.2, 9.8, cx0, 1.4, -18);
    this.lastCamX = this.cameraRig.camera.position.x;
    this.lastPlayerX = this.player.x;
    this.syncStageColorGrade('outbound');
    this.postProcessor.clearTransientEffects();
  }

  public startGame(): void {
    this.sound.unlock();
    this.cheeseSystem.clearAllCarried();
    this.phase = 'outbound';
    this.coursePivot.rotation.y = 0;
    this.coursePivot.position.set(0, 0, 0);
    this.cheeseSystem.goalMonument.visible = !this.course.isUsingGLB;
    this.cheeseSystem.goalMonument.position.set(
      this.course.getCenterX(-this.course.courseLength),
      0,
      -this.course.courseLength,
    );
    if (this.course.glbGrandCheese) this.course.glbGrandCheese.visible = true;
    switchCourseVisualPhase(this.course, this.textures, false);

    // Reset collectible turbo cheeses
    for (const obs of this.course.obstacles) {
      obs.collectedOutbound = false;
      obs.collectedReturn = false;
      if (obs.kind === 'turboCheese') obs.mesh.visible = true;
    }

    this.lightingRig.applyStageMood(this.stageId, 'outbound', this.course.dustParticles);
    this.syncStageColorGrade('outbound');
    this.postProcessor.clearTransientEffects();

    this.runElapsedSec = 0;
    this.outboundSec = 0;
    this.returnSec = 0;
    this.cheeseClaimedCount = 0;
    this.finishCounter = 0;
    this.statusTag = null;
    this.banner = null;
    this.lastRaceStars = null;
    this.catDistance = this.activeCatStartGap;
    this.catDanger = 0;
    this.timeScale = 1.0;
    this.heldButtonDir = 0;
    this.iceSlideVx.fill(0);
    this.cat.reset();
    this.cheeseGaugeCount = 0;
    this.cheeseBoostActive = false;
    this.cheeseBoostTimer = 0;
    this.isSecretBoss = Math.random() < CAT_CONFIG.secretBossChance;
    this.cat.setVariant(this.resolveStageChaserVariant());
    this.placeRandomGoldenItems();

    // Line up all 4 mice neatly at the starting line.
    // Mercy rule on Stage 4 (kitchen2): after 3 failures, place the player at the very front.
    const startLanes = [1, 0, 2, 1];
    const stage4HeadStart = this.stageId === 'kitchen2' && loadStageFailCount('kitchen2') >= 3;
    const startZs = stage4HeadStart ? [-6.0, -1.0, -1.0, -2.6] : [-1.0, -1.0, -1.0, -2.6];
    const cx0 = this.course.getCenterX(-1.0);
    this.mice.forEach((m, idx) => {
      m.resetForRun(startLanes[idx], startZs[idx]);
      const isCurved = this.stageId === 'living' || this.stageId === 'kitchen2';
      const ox = idx === 3 ? (isCurved ? 0.95 : 1.65) : this.course.laneX[startLanes[idx]] * 0.85;
      m.offsetX = ox;
      m.targetOffsetX = ox;
      m.x = this.course.getCenterX(m.z) + ox;
      m.speed = this.activeBaseOutboundSpeed * m.profile.baseSpeedFactor;
    });
    resetRivalBrains(this.mice);

    this.gameState = 'countdown';
    this.countdownTimer = 3.0;
    this.countdownLastInt = 3;
    this.sound.playCountdown(false);
    this.sound.setBgmMode('outbound');
    this.cameraRig.snapTo(cx0, 5.2, 9.0, cx0, 1.6, -14);
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.sound.setBgmMode('off');
    this.heldButtonDir = 0;
    this.gameState = 'title';
    this.resetPositionsForTitle();
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitHud(true);
  }

  public updateCheeseConfig(next: Partial<CheeseAttachConfig>): void {
    this.cheeseConfig = { ...this.cheeseConfig, ...next };
    this.cheeseSystem.applyConfig(this.cheeseConfig);
    this.emitHud(true);
  }

  public setHoldDir(dir: -1 | 0 | 1): void {
    this.sound.unlock();
    this.heldButtonDir = dir;
  }

  public applyDragMove(deltaPxX: number): void {
    this.sound.unlock();
    if (this.gameState !== 'outbound' && this.gameState !== 'return') return;
    const width = Math.max(260, this.container.clientWidth);
    const maxOffset = this.course.wallHalfWidth;
    const worldDelta = (deltaPxX / width) * (maxOffset * 2 * COURSE_CONFIG.dragSensitivity);
    this.player.targetOffsetX = THREE.MathUtils.clamp(
      this.player.targetOffsetX + worldDelta,
      -maxOffset,
      maxOffset,
    );
  }

  public jump(): void {
    this.sound.unlock();
    if (this.gameState !== 'outbound' && this.gameState !== 'return') return;
    if (this.player.grounded) {
      this.player.vy = COURSE_CONFIG.jumpVelocity;
      this.player.grounded = false;
      this.sound.playJump();
      this.spawnBurst(this.player.x, 0.25, this.player.z, 0xfff0cc, 8, 4.5);
    }
  }

  private resolveStageChaserVariant(): import('./catChaser').ChaserVariant {
    if (this.isSecretBoss) return 'spirit';
    return this.stageId === 'jungle' ? 'tiger' : this.stageId === 'oldhouse' ? 'bakeneko' : 'cat';
  }

  private addCheeseGauge(amount = 1): void {
    if (this.cheeseBoostActive || this.cheeseGaugeCount >= COURSE_CONFIG.cheeseGaugeMax) return;
    const prev = this.cheeseGaugeCount;
    this.cheeseGaugeCount = Math.min(COURSE_CONFIG.cheeseGaugeMax, this.cheeseGaugeCount + amount);
    if (prev < COURSE_CONFIG.cheeseGaugeMax && this.cheeseGaugeCount >= COURSE_CONFIG.cheeseGaugeMax) {
      this.sound.playCheeseGaugeReady();
      this.showBanner('チーズゲージMAX！', 'ブーストボタンで一気に加速！', 'cheese', 1.6);
    }
    this.emitHud(true);
  }

  public activateCheeseBoost(): void {
    this.sound.unlock();
    if (this.gameState !== 'outbound' && this.gameState !== 'return') return;
    if (this.player.eaten || this.cheeseBoostActive) return;
    if (this.cheeseGaugeCount < COURSE_CONFIG.cheeseGaugeMax) return;

    this.cheeseGaugeCount = 0;
    this.cheeseBoostActive = true;
    this.cheeseBoostTimer = COURSE_CONFIG.cheeseGaugeBoostDuration;
    this.player.slowTimer = 0;
    this.player.bumpTimer = 0;

    this.sound.playCheeseGaugeBoost();
    this.cameraRig.addShake(0.36);
    this.spawnBurst(this.player.x, this.player.y + 0.9, this.player.z, 0xffd54a, 24, 7.2);
    this.spawnSparkleHalo(this.player.x, this.player.y + 0.85, this.player.z, 0xfff08a, 18);
    this.postProcessor.triggerPickupGlow(0xffd54a, 1.05);
    this.statusTag = 'チーズブースト中！';
    this.statusTagTimer = 1.6;
    this.showBanner('チーズブースト発動！', '一定時間 爆走モード！', 'cheese', 1.35);
    this.emitHud(true);
  }

  private showBanner(title: string, subtitle: string | undefined, tone: EventBanner['tone'], duration = 2.1): void {
    this.banner = { id: this.bannerSeq++, title, subtitle, tone };
    this.bannerTimer = duration;
    this.emitHud(true);
  }

  private scaleParticleCount(count: number): number {
    const s = this.graphicsSettings.particleScale;
    if (count <= 1) return Math.random() <= s ? 1 : 0;
    return Math.max(1, Math.round(count * s));
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
  ): void {
    const targetCount = this.scaleParticleCount(count);
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < targetCount; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.pos.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      p.vel.set(Math.cos(ang) * spd, 2.5 + Math.random() * speed * 0.9, Math.sin(ang) * spd);
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.55;
      p.scale = 0.65 + Math.random() * 0.9;
      p.color.setHex(colorHex);
      this.particleMesh.setColorAt(i, p.color);
      spawned += 1;
    }
    if (spawned > 0 && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  /** Low-hugging soft dust puff for running footsteps and jump landings */
  private spawnDustPuff(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    spread: number,
    rise: number,
  ): void {
    const targetCount = this.scaleParticleCount(count);
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < targetCount; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.pos.set(x + (Math.random() - 0.5) * 0.35, y, z + (Math.random() - 0.5) * 0.35);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * spread;
      p.vel.set(Math.cos(ang) * spd, rise * (0.5 + Math.random() * 0.7), Math.sin(ang) * spd);
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.24;
      p.scale = 0.42 + Math.random() * 0.48;
      p.color.setHex(colorHex);
      this.particleMesh.setColorAt(i, p.color);
      spawned += 1;
    }
    if (spawned > 0 && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  /** Luminous upward-drifting sparkle halo for item pickups */
  private spawnSparkleHalo(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
  ): void {
    const targetCount = this.scaleParticleCount(count);
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < targetCount; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      const ang = (spawned / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.3;
      const rad = 0.25 + Math.random() * 0.45;
      p.pos.set(x + Math.cos(ang) * rad, y + Math.random() * 0.4, z + Math.sin(ang) * rad);
      p.vel.set(Math.cos(ang) * (1.8 + Math.random() * 2.2), 4.8 + Math.random() * 3.8, Math.sin(ang) * (1.8 + Math.random() * 2.2));
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.4;
      p.scale = 0.55 + Math.random() * 0.65;
      p.color.setHex(spawned % 3 === 0 ? 0xfffbe0 : colorHex);
      this.particleMesh.setColorAt(i, p.color);
      spawned += 1;
    }
    if (spawned > 0 && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private syncStageColorGrade(phase: 'outbound' | 'return'): void {
    const isMoody =
      this.stageId === 'graveyard' ||
      this.stageId === 'oldhouse' ||
      this.stageId === 'matsuri' ||
      this.stageId === 'f1' ||
      this.stageId === 'amusement' ||
      this.stageId === 'attic' ||
      this.stageId === 'storage';
    this.postProcessor.setStageGrade(isMoody, phase === 'return');
  }

  private computeEffectivePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const base = Math.min(window.devicePixelRatio, 2);
    return Math.max(0.65, base * this.graphicsSettings.resolutionScale);
  }

  private reflectionMultiplierFor(q: 'high' | 'medium' | 'low'): number {
    if (q === 'high') return 1.0;
    if (q === 'medium') return 0.78;
    return 0.55;
  }

  private syncRendererResolution(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.cameraRig.resize(w, h);
    this.renderer.setPixelRatio(this.computeEffectivePixelRatio());
    this.renderer.setSize(w, h);
    this.postProcessor.resize(w, h);
  }

  public applyGraphicsSettings(next: GraphicsSettings, persist = true): void {
    this.graphicsSettings = this.isSoftwareGl
      ? buildPresetSettings('low', true, this.isMobile)
      : {
          ...next,
          resolutionScale: THREE.MathUtils.clamp(next.resolutionScale, 0.65, 1.0),
          particleScale: THREE.MathUtils.clamp(next.particleScale, 0.35, 1.0),
        };
    if (persist && !this.isSoftwareGl) {
      saveGraphicsSettings(this.graphicsSettings);
      this.fpsSampleSum = 0;
      this.fpsSampleCount = 0;
      this.autoGovernorCooldown = 2.0;
    }

    this.lightingRig.applyShadowQuality(this.graphicsSettings.shadowQuality);
    this.lightingRig.setReflectionMultiplier(
      this.reflectionMultiplierFor(this.graphicsSettings.reflectionQuality),
    );
    this.postProcessor.applySettings(this.graphicsSettings);
    this.syncStageColorGrade(this.phase);
    this.syncRendererResolution();
    this.emitHud(true);
  }

  public setGraphicsPreset(preset: GraphicsPreset): void {
    const next = buildPresetSettings(preset, this.isSoftwareGl, this.isMobile);
    this.applyGraphicsSettings(next, true);
  }

  public updateGraphicsSetting<K extends keyof GraphicsSettings>(
    key: K,
    value: GraphicsSettings[K],
  ): void {
    if (key === 'preset') {
      this.setGraphicsPreset(value as GraphicsPreset);
      return;
    }
    const next: GraphicsSettings = {
      ...this.graphicsSettings,
      [key]: value,
    };
    this.applyGraphicsSettings(next, true);
  }

  public setGraphicsQuality(next: GraphicsQuality): void {
    this.setGraphicsPreset(next);
  }

  public cycleGraphicsQuality(): void {
    const cur = this.postProcessor.getQuality();
    const order: GraphicsQuality[] = ['high', 'medium', 'low'];
    const idx = order.indexOf(cur);
    const next = order[(idx + 1) % order.length];
    this.setGraphicsPreset(next);
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vel.y -= 14 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      this._dummy.position.copy(p.pos);
      this._dummy.rotation.set(p.life * 6, p.life * 4, 0);
      this._dummy.scale.setScalar(p.scale * t);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private handleMouseClaimCheese(mouse: MouseCharacter): void {
    if (mouse.hasCheese) return;
    mouse.hasCheese = true;
    mouse.progress = 1.0;
    this.cheeseClaimedCount += 1;
    mouse.cheeseClaimOrder = this.cheeseClaimedCount;

    // Immediately switch this mouse to return pace & turn back toward start (+Z)!
    mouse.speed = this.activeBaseReturnSpeed * mouse.profile.baseSpeedFactor;
    mouse.bumpTimer = 0;

    // Spawn the SEPARATE cheese instance above this mouse's head!
    this.cheeseSystem.attachCheeseToMouse(mouse.profile.id, mouse.cheeseAnchor, this.cheeseConfig);
    this.spawnBurst(mouse.x, mouse.y + 1.8, mouse.z, 0xffd12a, 18, 6.2);
    if (mouse.profile.isPlayer) {
      this.spawnSparkleHalo(mouse.x, mouse.y + 1.4, mouse.z, 0xffd740, 14);
      this.postProcessor.triggerPickupGlow(0xffd740, 0.85);
    }

    const isLastMouse = this.cheeseClaimedCount >= this.mice.length;

    if (mouse.profile.isPlayer) {
      this.sound.playCheesePickup();
      this.addCheeseGauge(1);
      this.phase = 'return';
      this.gameState = 'return';
      switchCourseVisualPhase(this.course, this.textures, true);
      // Reveal the random Golden Coin & Golden Cheese for the return escape!
      this.goldenCoinGroup.visible = !this.collectedGoldenCoin;
      this.goldenCheeseGroup.visible = !this.collectedGoldenCheese;
      if (!isLastMouse) {
        this.cameraRig.addShake(0.28);
        this.sound.setBgmMode('return');
        this.showBanner('チーズゲット！', 'そのままスタートへ折り返せ！', 'cheese', 1.8);
      }
      this.emitHud(true);
    }

    // The INSTANT the 4th (LAST) mouse grabs cheese and turns around: BOOM! Cat or Secret Boss bursts out immediately!
    if (isLastMouse) {
      this.unleashCatImmediately(mouse);
    }
  }

  private unleashCatImmediately(lastMouse: MouseCharacter): void {
    // Hide the giant goal cheese monument once all 4 mice have claimed their cheese
    this.cheeseSystem.goalMonument.visible = false;
    if (this.course.glbGrandCheese) this.course.glbGrandCheese.visible = false;

    const L = this.activeLength;
    const denSpawnZ = -(L - 1.2) - this.activeCatRevealGap;
    const minSafeGap = this.course.isUsingGLB ? 5.2 : 9.0;
    const spawnZ = Math.min(this.player.z - minSafeGap, denSpawnZ);

    // Dramatic mood shift + screen shake + dust explosion!
    this.lightingRig.applyStageMood(this.stageId, 'return', this.course.dustParticles);
    this.syncStageColorGrade('return');
    this.postProcessor.triggerImpact(0.95);

    if (this.isSecretBoss) {
      this.sound.playSpiritAppear();
    } else {
      this.sound.playCatAppear();
    }
    this.sound.setBgmMode('tension');
    this.cameraRig.addShake(this.isSecretBoss ? 1.15 : 0.95);
    const denX = this.course.getCenterX(spawnZ);
    if (this.isSecretBoss) {
      this.spawnBurst(denX, 2.8, spawnZ + 2.0, 0x62ffe0, 26, 9.2);
      this.spawnBurst(denX, 3.2, spawnZ + 1.4, 0x9b5de5, 22, 8.6);
    } else {
      this.spawnBurst(denX, 2.2, spawnZ + 2.0, 0xff9a3c, 28, 9.0);
    }
    this.spawnBurst(lastMouse.x, 1.8, lastMouse.z, 0xfff0cc, 16, 7.0);

    // Activate & immediately start chasing at relentless constant speed — NO easing or pause!
    const constantCatSpeed = this.activeBaseReturnSpeed * 1.06;
    this.cat.activateAt(spawnZ, this.player.z, constantCatSpeed);
    this.cat.x = denX;
    this.cat.root.position.x = denX;
    this.catDistance = this.cat.distanceBehind;
    this.catDanger = THREE.MathUtils.clamp(
      1 - (this.catDistance - CAT_CONFIG.catchDistance) / this.activeCatDangerRange,
      0,
      1,
    );
    const chaserBanner = this.isSecretBoss
      ? 'シークレット出現！仮面の大鬼！'
      : this.stageId === 'jungle'
        ? 'ドカーン！トラ出現！'
        : this.stageId === 'oldhouse'
          ? 'ドカーン！化け猫出現！'
          : 'ドカーン！ネコ出現！';
    const chaserSub = this.isSecretBoss
      ? '呑み込まれる前に全力で逃げろ！'
      : '全力でスタートへ逃げろ！';
    this.showBanner(chaserBanner, chaserSub, 'cat', this.isSecretBoss ? 2.6 : 2.2);
    this.emitHud(true);
  }

  /** Course pivot stays unflipped (identity transform) throughout both legs */
  private toCourseLocalZ(worldZ: number): number {
    return worldZ;
  }

  /** Course pivot stays unflipped (identity transform) throughout both legs */
  private toCourseLocalX(worldX: number): number {
    return worldX;
  }

  private stepSimulation(rawDt: number): void {
    const dt = rawDt * this.timeScale;
    this.elapsedTotal += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    if (this.statusTagTimer > 0) {
      this.statusTagTimer -= rawDt;
      if (this.statusTagTimer <= 0) this.statusTag = null;
    }

    // Keep dust gently drifting
    this.course.dustParticles.position.y = Math.sin(this.elapsedTotal * 0.45) * 0.6;

    // Update giant cheese monument & animated course gimmicks
    this.cheeseSystem.update(this.elapsedTotal);
    if (this.course.glbGrandCheese && this.course.glbGrandCheese.visible) {
      this.course.glbGrandCheese.rotation.y = this.elapsedTotal * 0.55;
    }
    updateObstacles(this.course.obstacles, this.elapsedTotal, dt, this.phase === 'return');
    this.course.updateStageEffects?.(
      rawDt,
      this.phase === 'return',
      this.player.progress,
      this.player.z,
      this.gameState === 'clear',
      () => this.sound.playFirework(),
    );
    this.updateParticles(dt);

    // Animate & check pickup for Golden Coin / Golden Cheese on return leg
    if (this.goldenCoinGroup.visible) {
      this.goldenCoinGroup.rotation.y += rawDt * 2.8;
      this.goldenCoinGroup.position.y = 1.05 + Math.sin(this.elapsedTotal * 3.4) * 0.16;
      if (this.gameState === 'return' && !this.player.eaten) {
        const dx = this.player.x - this.goldenCoinPos.x;
        const dz = this.player.z - this.goldenCoinPos.z;
        if (Math.hypot(dx, dz) < 1.65 && Math.abs(this.player.y - 0.8) < 2.2) {
          this.collectedGoldenCoin = true;
          this.goldenCoinGroup.visible = false;
          this.sound.playGoldenCollect();
          this.spawnBurst(this.goldenCoinPos.x, 1.25, this.goldenCoinPos.z, 0xffd740, 22, 6.8);
          this.spawnSparkleHalo(this.goldenCoinPos.x, 1.0, this.goldenCoinPos.z, 0xffe46b, 14);
          this.postProcessor.triggerPickupGlow(0xffd740, 0.95);
          this.showBanner('ゴールデンコイン獲得！', undefined, 'cheese', 1.5);
          this.emitHud(true);
        }
      }
    }
    if (this.goldenCheeseGroup.visible) {
      this.goldenCheeseGroup.rotation.y += rawDt * 2.2;
      this.goldenCheeseGroup.position.y = 1.05 + Math.sin(this.elapsedTotal * 3.0 + 1.2) * 0.18;
      if (this.gameState === 'return' && !this.player.eaten) {
        const dx = this.player.x - this.goldenCheesePos.x;
        const dz = this.player.z - this.goldenCheesePos.z;
        if (Math.hypot(dx, dz) < 1.65 && Math.abs(this.player.y - 0.8) < 2.2) {
          this.collectedGoldenCheese = true;
          this.goldenCheeseGroup.visible = false;
          this.sound.playGoldenCollect();
          this.addCheeseGauge(1);
          this.spawnBurst(this.goldenCheesePos.x, 1.25, this.goldenCheesePos.z, 0xffe45c, 24, 7.0);
          this.spawnSparkleHalo(this.goldenCheesePos.x, 1.0, this.goldenCheesePos.z, 0xfff08a, 16);
          this.postProcessor.triggerPickupGlow(0xffe45c, 1.05);
          this.showBanner('ゴールデンチーズ獲得！', undefined, 'cheese', 1.5);
          this.emitHud(true);
        }
      }
    }

    // State-specific updates
    if (this.gameState === 'title') {
      this.timeScale = 1.0;
      this.mice.forEach((m, i) => {
        const anim: MouseAnimState = i === 0 ? 'idle' : 'idle';
        m.update(dt, anim, this.cheeseConfig);
      });
    } else if (this.gameState === 'countdown') {
      this.timeScale = 1.0;
      this.countdownTimer -= rawDt;
      const curInt = Math.ceil(this.countdownTimer);
      if (curInt !== this.countdownLastInt && curInt >= 1 && curInt <= 3) {
        this.countdownLastInt = curInt;
        this.sound.playCountdown(false);
        this.emitHud(true);
      }
      this.mice.forEach((m) => m.update(dt, 'idle', this.cheeseConfig));
      if (this.countdownTimer <= 0) {
        this.gameState = 'outbound';
        this.sound.playCountdown(true);
        this.showBanner('スタート！', '巨大チーズを目指せ！', 'info', 1.4);
        this.emitHud(true);
      }
    } else if (this.gameState === 'outbound' || this.gameState === 'return') {
      this.runElapsedSec += rawDt;
      if (this.gameState === 'outbound') this.outboundSec += rawDt;
      else this.returnSec += rawDt;

      // Active Cheese Gauge Boost countdown & golden trail sparkles
      if (this.cheeseBoostActive) {
        this.cheeseBoostTimer = Math.max(0, this.cheeseBoostTimer - dt);
        if (Math.random() < rawDt * 22 && !this.player.eaten) {
          this.spawnBurst(
            this.player.x + (Math.random() - 0.5) * 0.7,
            this.player.y + 0.55 + Math.random() * 0.4,
            this.player.z + (this.phase === 'return' ? -0.55 : 0.55),
            Math.random() < 0.5 ? 0xffd54a : 0xfff4b8,
            1,
            3.2,
          );
        }
        if (this.cheeseBoostTimer <= 0) {
          this.cheeseBoostActive = false;
          this.cheeseBoostTimer = 0;
        }
      }

      this.stepRaceLeg(dt);
      this.resolveMouseCollisions();

      if (this.cat.active && this.gameState === 'return') {
        const constantCatSpeed = this.activeBaseReturnSpeed * 1.06;
        const catRes = this.cat.update(
          dt,
          this.player.x,
          this.player.z,
          constantCatSpeed,
          false,
          this.course.getCenterX(this.cat.z),
          this.stageId === 'ice',
        );
        if (this.stageId === 'ice' && Math.abs(this.cat.slideVx) > 2.2 && Math.random() < dt * 16) {
          this.spawnBurst(
            this.cat.x + (Math.random() - 0.5) * 2.8,
            0.35,
            this.cat.z + 1.2,
            0xeef9ff,
            2,
            3.8,
          );
        }
        const scaledDanger = THREE.MathUtils.clamp(
          1 - (catRes.distance - CAT_CONFIG.catchDistance) / this.activeCatDangerRange,
          0,
          1,
        );
        this.catDistance = catRes.distance;
        this.catDanger = scaledDanger;

        // Dramatic near-capture slow motion + intense screen shake right before jaws close!
        const nearRange = 2.4;
        const nearDist = CAT_CONFIG.catchDistance + nearRange;
        if (catRes.distance <= nearDist && !catRes.caught) {
          const closeness = 1 - Math.max(0, catRes.distance - CAT_CONFIG.catchDistance) / nearRange;
          this.timeScale = THREE.MathUtils.damp(this.timeScale, 0.36, 9.0, rawDt);
          this.cameraRig.addShake(0.36 + closeness * 0.58);
          this.player.setDistressed(true);
          this.sound.playHeartbeat(1.0);
          this.sound.setBgmMode('tension');
        } else {
          this.timeScale = THREE.MathUtils.damp(this.timeScale, 1.0, 6.5, rawDt);
          if (!this.player.eaten) {
            this.player.setDistressed(false);
          }
          if (scaledDanger > 0.35) {
            this.sound.playHeartbeat(scaledDanger);
            this.sound.setBgmMode('tension');
          } else {
            this.sound.setBgmMode('return');
          }
        }

        // Open jaws WIDE while sprinting whenever closing in on ANY live mouse (player or rival)!
        let minPreyDist = 99;
        for (const m of this.mice) {
          if (m.eaten || m.finishedReturn || !m.hasCheese) continue;
          const dAhead = m.z - this.cat.z;
          if (dAhead >= -0.5 && dAhead < minPreyDist) minPreyDist = dAhead;
        }
        const targetPreOpen = THREE.MathUtils.clamp(
          1 - (minPreyDist - (CAT_CONFIG.catchDistance + 0.6)) / 9.5,
          0,
          1,
        );
        this.cat.preOpenAmount = THREE.MathUtils.damp(this.cat.preOpenAmount, targetPreOpen, 11.0, rawDt);

        // Cat devours ANY rival mouse it catches — WITHOUT slowing down!
        for (const m of this.mice) {
          if (m.profile.isPlayer || m.eaten || m.finishedReturn || !m.hasCheese) continue;
          if (m.z - this.cat.z <= CAT_CONFIG.catchDistance + 0.35) {
            this.eatMouse(m);
            this.cameraRig.addShake(0.28);
            const chaserName = this.isSecretBoss
              ? '仮面の大鬼'
              : this.stageId === 'jungle'
                ? '巨大トラ'
                : this.stageId === 'oldhouse'
                  ? '化け猫'
                  : '黒猫';
            const verb = this.isSecretBoss ? '呑み込まれた' : '食べられた';
            this.showBanner(`${m.profile.nameJa}が${verb}！`, `${chaserName}は止まらない！`, 'cat', 1.5);
          }
        }

        if (catRes.caught && !this.player.eaten) {
          // Start / Escape Hole is at z = 0
          this.caughtDistanceLeft = Math.max(0, Math.round(Math.abs(this.player.z)));
          this.eatMouse(this.player);
          this.gameState = 'gameover';
          if (this.stageId === 'kitchen2') {
            saveStageFailCount('kitchen2', loadStageFailCount('kitchen2') + 1);
          }
          this.timeScale = 1.0;
          this.sound.playGameOver();
          this.cameraRig.addShake(0.95);
          this.emitHud(true);
        }
      } else {
        this.timeScale = THREE.MathUtils.damp(this.timeScale, 1.0, 7.0, rawDt);
        this.catDistance = 99;
        this.catDanger = 0;
      }
    } else if (this.gameState === 'clear') {
      this.timeScale = 1.0;
      this.mice.forEach((m) => {
        if (!m.eaten) m.update(rawDt, 'celebrate', this.cheeseConfig, 16, Math.PI);
      });
      if (Math.random() < rawDt * 12) {
        const colors = [0xffd23f, 0xff6b6b, 0x4ecdc4, 0xffffff];
        this.spawnBurst(
          this.player.x + (Math.random() - 0.5) * 4.5,
          this.player.y + 3.2,
          this.player.z + (Math.random() - 0.5) * 3.0,
          colors[Math.floor(Math.random() * colors.length)],
          5,
          4.4,
        );
      }
    } else if (this.gameState === 'gameover') {
      this.timeScale = THREE.MathUtils.damp(this.timeScale, 1.0, 5.0, rawDt);
      this.cat.update(rawDt, this.player.x, this.player.z, 0, false, this.course.getCenterX(this.cat.z));
    }

    // Animate any mice currently being swallowed into the black cat's jaws
    this.updateEatenMice(rawDt);

    // Keep shadow frustum, bounce lights, volumetric shafts, and sky halo aligned with the player
    this.lightingRig.update(this.elapsedTotal, this.player.x, this.player.z);

    // Update smooth chase camera (uses rawDt so shake & close-up feel crisp even in slow-mo!)
    this._catPosScratch.set(this.cat.x, 2.0, this.cat.z);
    const isPortrait = this.container.clientHeight > this.container.clientWidth;
    const activeBase = this.phase === 'return' ? this.activeBaseReturnSpeed : this.activeBaseOutboundSpeed;
    const speedRatio = this.player.speed / Math.max(0.5, activeBase);
    this.cameraRig.update(
      rawDt,
      this.elapsedTotal,
      this.gameState,
      this.player.x,
      this.player.y,
      this.player.z,
      this.player.hasCheese,
      speedRatio,
      this.catDanger,
      this._catPosScratch,
      isPortrait,
    );
  }

  private stepRaceLeg(dt: number): void {
    const L = this.activeLength;
    const wallW = this.course.wallHalfWidth;
    const holdAxis = this.input.getAxisX() || this.heldButtonDir;

    for (let i = 0; i < this.mice.length; i++) {
      const m = this.mice[i];
      if (m.eaten) continue;
      // Each mouse independently runs outbound (!hasCheese) or return (hasCheese)!
      const isReturn = m.hasCheese;
      const baseSpeed = isReturn ? this.activeBaseReturnSpeed : this.activeBaseOutboundSpeed;
      const facingY = isReturn ? Math.PI : 0;

      // Already finished return leg
      if (isReturn && m.finishedReturn) {
        m.update(dt, 'celebrate', this.cheeseConfig, baseSpeed, Math.PI);
        continue;
      }

      m.bumpTimer = Math.max(0, m.bumpTimer - dt);
      m.bumpCooldown = Math.max(0, m.bumpCooldown - dt);
      m.boostTimer = Math.max(0, m.boostTimer - dt);
      m.boostCooldown = Math.max(0, m.boostCooldown - dt);
      m.slowTimer = Math.max(0, m.slowTimer - dt);
      m.slowCooldown = Math.max(0, m.slowCooldown - dt);
      if (m.boostTimer <= 0) m.boostFactor = 1.0;

      const centerX = this.course.getCenterX(m.z);

      // AI decisions for rivals (smooth continuous steering relative to track centerline!)
      const isIce = this.stageId === 'ice';
      let aiPaceMult = 1.0;
      if (!m.profile.isPlayer) {
        const decision = updateRivalAI(
          m,
          this.course.obstacles,
          isReturn,
          this.catDistance,
          dt,
          this.course.getCenterX,
          wallW,
          this.mice,
        );
        aiPaceMult = decision.paceMult;
        if (isIce) {
          const dx = m.targetOffsetX - m.offsetX;
          this.iceSlideVx[i] += dx * 8.6 * dt;
          this.iceSlideVx[i] = THREE.MathUtils.damp(this.iceSlideVx[i], 0, 2.0, dt);
          this.iceSlideVx[i] = THREE.MathUtils.clamp(this.iceSlideVx[i], -14.0, 14.0);
          m.offsetX += this.iceSlideVx[i] * dt;
          if (m.offsetX < -wallW) {
            m.offsetX = -wallW;
            if (this.iceSlideVx[i] < 0) this.iceSlideVx[i] *= -0.35;
          } else if (m.offsetX > wallW) {
            m.offsetX = wallW;
            if (this.iceSlideVx[i] > 0) this.iceSlideVx[i] *= -0.35;
          }
          m.laneRoll = THREE.MathUtils.damp(
            m.laneRoll,
            THREE.MathUtils.clamp(-this.iceSlideVx[i] * 0.044, -0.44, 0.44),
            12,
            dt,
          );
          if (m.grounded && Math.abs(this.iceSlideVx[i]) > 2.4 && Math.random() < dt * 10) {
            this.spawnBurst(m.x, 0.2, m.z, 0xeef9ff, 1, 2.6);
          }
        } else {
          const prevOffset = m.offsetX;
          m.offsetX = THREE.MathUtils.clamp(
            THREE.MathUtils.damp(
              m.offsetX,
              m.targetOffsetX,
              COURSE_CONFIG.laneSwitchRate * m.profile.laneShiftSpeed * 0.75,
              dt,
            ),
            -wallW,
            wallW,
          );
          const deltaOffset = m.offsetX - prevOffset;
          m.laneRoll = THREE.MathUtils.damp(
            m.laneRoll,
            THREE.MathUtils.clamp(-(deltaOffset / Math.max(0.008, dt)) * 0.04, -0.34, 0.34),
            12,
            dt,
          );
        }
        m.x = centerX + m.offsetX;
        if (decision.wantJump && m.grounded) {
          m.vy = COURSE_CONFIG.jumpVelocity;
          m.grounded = false;
        }
      } else {
        // Player smooth continuous steering (drag + held arrow/WASD/touch button!)
        if (holdAxis !== 0) {
          const isCurved = this.stageId === 'living' || this.stageId === 'kitchen2';
          const lateralSpeed = COURSE_CONFIG.keyMoveSpeed * (isCurved ? 0.78 : isIce ? 1.15 : 1.0);
          m.targetOffsetX = THREE.MathUtils.clamp(
            m.targetOffsetX + holdAxis * lateralSpeed * dt,
            -wallW,
            wallW,
          );
        }
        if (isIce) {
          // Slippery ice drift physics: glide smoothly with inertia & kick up snow spray!
          const dx = m.targetOffsetX - m.offsetX;
          this.iceSlideVx[i] += dx * 11.2 * dt;
          this.iceSlideVx[i] = THREE.MathUtils.damp(this.iceSlideVx[i], 0, 1.85, dt);
          this.iceSlideVx[i] = THREE.MathUtils.clamp(this.iceSlideVx[i], -16.5, 16.5);
          m.offsetX += this.iceSlideVx[i] * dt;
          if (m.offsetX < -wallW) {
            m.offsetX = -wallW;
            if (this.iceSlideVx[i] < 0) this.iceSlideVx[i] *= -0.35;
          } else if (m.offsetX > wallW) {
            m.offsetX = wallW;
            if (this.iceSlideVx[i] > 0) this.iceSlideVx[i] *= -0.35;
          }
          m.x = centerX + m.offsetX;
          m.laneRoll = THREE.MathUtils.damp(
            m.laneRoll,
            THREE.MathUtils.clamp(-this.iceSlideVx[i] * 0.048, -0.46, 0.46),
            12,
            dt,
          );
          if (m.grounded && Math.abs(this.iceSlideVx[i]) > 2.2 && Math.random() < dt * 18) {
            this.spawnBurst(m.x, 0.22, m.z, 0xeef9ff, 1, 3.0);
          }
        } else {
          const prevOffset = m.offsetX;
          m.offsetX = THREE.MathUtils.clamp(
            THREE.MathUtils.damp(m.offsetX, m.targetOffsetX, 16.0, dt),
            -wallW,
            wallW,
          );
          m.x = centerX + m.offsetX;
          const deltaOffset = m.offsetX - prevOffset;
          m.laneRoll = THREE.MathUtils.damp(
            m.laneRoll,
            THREE.MathUtils.clamp(-(deltaOffset / Math.max(0.008, dt)) * 0.04, -0.34, 0.34),
            12,
            dt,
          );
        }
      }

      // Obstacle & gimmick evaluation in course coordinates
      const localX = this.toCourseLocalX(m.x);
      const localZ = this.toCourseLocalZ(m.z);
      const hit = evaluateObstacleCollisions(
        this.course.obstacles,
        localX,
        m.y,
        localZ,
        isReturn,
      );

      if (m.profile.isPlayer && hit.statusTag) {
        this.statusTag = hit.statusTag;
        this.statusTagTimer = 0.85;
      }

      // Fan lateral push (same world X direction since course is unflipped)
      if (hit.fanForceX !== 0) {
        m.targetOffsetX = THREE.MathUtils.clamp(m.targetOffsetX + hit.fanForceX * dt, -wallW, wallW);
        m.offsetX = THREE.MathUtils.clamp(m.offsetX + hit.fanForceX * dt, -wallW, wallW);
        m.x = centerX + m.offsetX;
      }

      // Spring pad joy launch
      if (hit.springLaunch && m.vy <= 2.5) {
        m.vy = COURSE_CONFIG.springVelocity;
        m.grounded = false;
        if (m.profile.isPlayer) {
          this.sound.playSpring();
          this.spawnBurst(m.x, 0.4, m.z, 0x4de09d, 12, 5.5);
        }
      }

      // Speed Boost Pad trigger (outbound only)!
      if (hit.speedBoost && m.boostCooldown <= 0) {
        m.slowTimer = 0;
        m.boostTimer = COURSE_CONFIG.speedBoostDuration;
        m.boostFactor = COURSE_CONFIG.speedBoostFactor;
        m.boostCooldown = 0.65;
        if (m.profile.isPlayer) {
          this.sound.playSpeedBoost();
          this.cameraRig.addShake(0.22);
          this.spawnBurst(m.x, 0.4, m.z, 0xffd23f, 14, 6.5);
          this.spawnSparkleHalo(m.x, 0.5, m.z, 0xffd84d, 10);
          this.postProcessor.triggerPickupGlow(0xffd23f, 0.65);
        }
      }

      // Reverse Slow Trap trigger (return leg speed pads flip into red traps)!
      if (hit.speedSlowTrap && m.slowCooldown <= 0) {
        m.boostTimer = 0;
        m.boostFactor = 1.0;
        m.slowTimer = COURSE_CONFIG.slowTrapDuration;
        m.slowCooldown = 0.85;
        if (m.profile.isPlayer) {
          this.sound.playSlowTrap();
          this.cameraRig.addShake(0.32);
          this.spawnBurst(m.x, 0.45, m.z, 0xff4d4d, 14, 5.5);
          this.postProcessor.triggerImpact(0.55);
        }
      }

      // Mini Turbo Cheese pickup!
      if (hit.turboCheese) {
        m.boostTimer = Math.max(m.boostTimer, COURSE_CONFIG.turboCheeseDuration);
        m.boostFactor = Math.max(m.boostFactor, COURSE_CONFIG.turboCheeseFactor);
        if (m.profile.isPlayer) {
          this.sound.playTurboCheese();
          this.addCheeseGauge(1);
          const p = hit.turboCheesePos;
          this.spawnBurst(p ? p.x : m.x, p ? p.y : m.y + 0.9, p ? p.z : m.z, 0xffe45c, 16, 6.0);
          this.spawnSparkleHalo(p ? p.x : m.x, p ? p.y : m.y + 0.8, p ? p.z : m.z, 0xfff08a, 12);
          this.postProcessor.triggerPickupGlow(0xffe45c, 0.72);
        }
      }

      // Bump hit check
      if (hit.bump && m.bumpCooldown <= 0) {
        m.bumpTimer = COURSE_CONFIG.bumpSlowDuration;
        m.bumpCooldown = COURSE_CONFIG.bumpCooldown;
        m.boostTimer = 0;
        m.boostFactor = 1.0;
        if (m.profile.isPlayer) {
          this.sound.playBump();
          this.cameraRig.addShake(0.45);
          this.spawnBurst(m.x, m.y + 0.9, m.z, 0xff8c52, 12, 5.4);
          this.spawnDustPuff(m.x, Math.max(0.12, m.y + 0.2), m.z, 0xefe0c8, 8, 3.8, 2.2);
          this.postProcessor.triggerImpact(0.85);
        }
      }

      // Target running speed calculation
      let speedFactor = m.profile.baseSpeedFactor * aiPaceMult;
      const isCheeseBoosting = m.profile.isPlayer && this.cheeseBoostActive;
      if (isCheeseBoosting) {
        speedFactor *= COURSE_CONFIG.cheeseGaugeBoostFactor;
      } else {
        if (m.boostTimer > 0) speedFactor *= m.boostFactor;
        if (m.slowTimer > 0) speedFactor *= COURSE_CONFIG.slowTrapFactor;
        if (m.bumpTimer > 0) speedFactor *= COURSE_CONFIG.bumpSlowFactor;
      }
      if (hit.inCheeseRiver) {
        speedFactor *= COURSE_CONFIG.cheeseRiverSpeedFactor;
        if (m.profile.isPlayer && Math.random() < dt * 8) {
          this.sound.playCheeseSplash();
        }
      }
      if (hit.onConveyor === 'boost') speedFactor *= COURSE_CONFIG.conveyorBoostFactor;
      if (hit.onConveyor === 'headwind') speedFactor *= COURSE_CONFIG.conveyorHeadwindFactor;

      // Gentle forward excitement ramp across the run
      const distProgress = isReturn
        ? THREE.MathUtils.clamp(1 + m.z / L, 0, 1)
        : THREE.MathUtils.clamp(Math.abs(m.z) / L, 0, 1);
      speedFactor *= 1 + distProgress * (COURSE_CONFIG.speedRampMax - 1) * 0.5;

      const targetSpeed = baseSpeed * Math.max(COURSE_CONFIG.minSpeedFactor, speedFactor);
      m.speed = THREE.MathUtils.damp(m.speed, targetSpeed, 6.5, dt);

      // Outbound runs toward -Z (away from camera); Return runs toward +Z (TOWARD the camera!)
      if (!isReturn) {
        m.z -= m.speed * dt;
      } else {
        m.z += m.speed * dt;
      }

      // Vertical physics, platform landing & dust puffs
      const wasGrounded = m.grounded;
      const prevVy = m.vy;
      m.vy -= COURSE_CONFIG.gravity * dt;
      m.y += m.vy * dt;
      if (m.y <= hit.supportY) {
        m.y = hit.supportY;
        m.vy = 0;
        m.grounded = true;
        // Landing dust puff scaled by vertical impact speed
        if (!wasGrounded && prevVy < -4.2) {
          const heavy = prevVy < -14;
          const dustCol = isIce ? 0xeaf8ff : 0xeedec2;
          this.spawnDustPuff(
            m.x,
            m.y + 0.14,
            m.z,
            dustCol,
            heavy ? 12 : 6,
            heavy ? 4.4 : 2.6,
            heavy ? 2.8 : 1.7,
          );
          if (m.profile.isPlayer) {
            this.cameraRig.addLandingDip(heavy ? 0.95 : 0.4);
            if (heavy) {
              this.cameraRig.addShake(0.2);
            }
          }
        } else if (m.speed > 4.5 && Math.random() < dt * (m.profile.isPlayer ? 13 : 4.2)) {
          // Fine continuous running dust behind grounded feet
          const dustCol = isIce ? 0xecf8ff : 0xe8d5b8;
          this.spawnDustPuff(
            m.x + (Math.random() - 0.5) * 0.45,
            m.y + 0.12,
            m.z + (isReturn ? -0.45 : 0.45),
            dustCol,
            1,
            1.4,
            1.1,
          );
        }
      } else {
        m.grounded = false;
      }

      // Update race progress (0 = start, 1 = cheese)
      if (!isReturn) {
        m.progress = THREE.MathUtils.clamp(Math.abs(m.z) / L, 0, 1);
      } else {
        m.progress = THREE.MathUtils.clamp(-m.z / L, 0, 1);
      }

      // Check Outbound Cheese Claim
      if (!isReturn && Math.abs(m.z) >= L - 1.2) {
        m.z = -(L - 1.2);
        m.y = 0;
        this.handleMouseClaimCheese(m);
      }

      // Check Return Finish Line (Escape Hole / Start at z = 0!)
      if (isReturn && m.z >= -0.8) {
        m.z = -0.8;
        m.finishedReturn = true;
        this.finishCounter += 1;
        m.finishOrder = this.finishCounter;

        if (m.profile.isPlayer) {
          this.finalRank = m.finishOrder;
          this.gameState = 'clear';
          if (this.stageId === 'kitchen2') {
            saveStageFailCount('kitchen2', 0);
          }
          this.saveBestTime(this.runElapsedSec);
          this.lastRaceStars = recordRaceStars(
            this.stageId,
            this.finalRank,
            this.runElapsedSec,
            this.activeTargetTimeSec,
          );
          this.sound.playClear();
          this.spawnBurst(m.x, 2.5, m.z, 0xffd23f, 28, 7.5);
          this.spawnSparkleHalo(m.x, 1.8, m.z, 0xffe86e, 20);
          this.postProcessor.triggerGoalFlare();
          this.showBanner('脱出成功！', `${this.finalRank}位でゴール！`, 'clear', 4.0);
          this.emitHud(true);
        }
      }

      // Choose animation state
      let anim: MouseAnimState = 'run';
      if (!m.grounded) anim = 'jump';
      else if (m.hasCheese) anim = 'carry';
      m.update(dt, anim, this.cheeseConfig, baseSpeed, facingY);
    }
  }

  /** Triggers cat bite motion and marks a mouse as devoured with a pained sad face */
  private eatMouse(m: MouseCharacter): void {
    if (m.eaten) return;
    m.eaten = true;
    m.eatenTimer = m.profile.isPlayer ? 0.62 : 0.38;
    m.speed = 0;
    m.setDistressed(true);
    this.cheeseSystem.detachCheeseFromMouse(m.profile.id);
    this.cat.triggerChomp();
    if (this.isSecretBoss) {
      this.sound.playSpiritSwallow();
    } else {
      this.sound.playCatChomp();
    }
    this.spawnBurst(m.x, m.y + 0.9, m.z, this.isSecretBoss ? 0x62ffe0 : 0xc92a2a, 14, 6.2);
    this.spawnBurst(m.x, m.y + 1.0, m.z, this.isSecretBoss ? 0x9b5de5 : 0xfff0d6, 8, 5.0);
    this.emitHud(true);
  }

  /** Pulls eaten mice into the cat's snapping jaws while trembling with sad expression */
  private updateEatenMice(dt: number): void {
    for (const m of this.mice) {
      if (!m.eaten || m.eatenTimer <= 0) continue;
      const totalDur = m.profile.isPlayer ? 0.62 : 0.38;
      m.eatenTimer = Math.max(0, m.eatenTimer - dt);
      const t = m.eatenTimer / totalDur; // 1 -> 0
      // Keep sad distressed face & rapid shudder animating while being devoured!
      m.update(dt, 'idle', this.cheeseConfig, 16, Math.PI);
      if (t < 0.72) {
        const pullT = t / 0.72;
        this.cat.getMouthWorldPos(this._mouthPosScratch);
        m.x = THREE.MathUtils.lerp(this._mouthPosScratch.x, m.x, pullT);
        m.y = THREE.MathUtils.lerp(this._mouthPosScratch.y, m.y, pullT);
        m.z = THREE.MathUtils.lerp(this._mouthPosScratch.z, m.z, pullT);
        m.root.position.set(m.x, m.y, m.z);
        m.root.scale.setScalar(Math.max(0.01, pullT));
      }
      if (m.eatenTimer <= 0) {
        m.root.visible = false;
      }
    }
  }

  /** Prevents any two racing mice from overlapping and slows both down on bump */
  private resolveMouseCollisions(): void {
    const wallW = this.course.wallHalfWidth;
    const minSep = 1.12;
    for (let i = 0; i < this.mice.length; i++) {
      const a = this.mice[i];
      if (a.eaten || a.finishedReturn) continue;
      for (let j = i + 1; j < this.mice.length; j++) {
        const b = this.mice[j];
        if (b.eaten || b.finishedReturn) continue;
        // Jumping cleanly over another mouse clears collision
        if (Math.abs(a.y - b.y) >= 1.15) continue;

        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= minSep) continue;

        if (dist < 0.001) {
          dx = i % 2 === 0 ? 1 : -1;
          dz = 0;
        } else {
          dx /= dist;
          dz /= dist;
        }

        const push = (minSep - dist) * 0.52;
        const cxa = this.course.getCenterX(a.z);
        const cxb = this.course.getCenterX(b.z);

        a.offsetX = THREE.MathUtils.clamp(a.offsetX - dx * push, -wallW, wallW);
        a.targetOffsetX = THREE.MathUtils.clamp(a.targetOffsetX - dx * push * 0.65, -wallW, wallW);
        a.x = cxa + a.offsetX;
        a.z -= dz * push;

        b.offsetX = THREE.MathUtils.clamp(b.offsetX + dx * push, -wallW, wallW);
        b.targetOffsetX = THREE.MathUtils.clamp(b.targetOffsetX + dx * push * 0.65, -wallW, wallW);
        b.x = cxb + b.offsetX;
        b.z += dz * push;

        // Slow BOTH mice down on contact (guarded by cooldown so they don't stick-jitter)
        if (a.bumpCooldown <= 0 || b.bumpCooldown <= 0) {
          const hitA = a.bumpCooldown <= 0;
          const hitB = b.bumpCooldown <= 0;
          if (hitA) {
            a.bumpTimer = 0.45;
            a.bumpCooldown = 0.65;
            a.boostTimer = 0;
            a.boostFactor = 1.0;
          }
          if (hitB) {
            b.bumpTimer = 0.45;
            b.bumpCooldown = 0.65;
            b.boostTimer = 0;
            b.boostFactor = 1.0;
          }
          if (a.profile.isPlayer || b.profile.isPlayer) {
            this.sound.playBump();
            this.cameraRig.addShake(0.24);
            this.spawnBurst((a.x + b.x) * 0.5, Math.max(a.y, b.y) + 0.7, (a.z + b.z) * 0.5, 0xffe4b5, 8, 4.2);
            this.statusTag = 'ぶつかった！';
            this.statusTagTimer = 0.7;
          }
        }
      }
    }
  }

  private computePlayerRank(): number {
    const score = (m: MouseCharacter): number => {
      if (m.eaten) return -1;
      if (m.finishedReturn) return 3.0 - m.finishOrder * 0.01;
      if (m.hasCheese) return 1.0 + (1.0 - m.progress);
      return m.progress;
    };
    const pScore = score(this.player);
    let ahead = 0;
    for (const m of this.mice) {
      if (m === this.player) continue;
      if (score(m) > pScore + 0.001) ahead += 1;
    }
    return ahead + 1;
  }

  private readBestTime(): number | null {
    try {
      const key = `${BEST_TIME_STORAGE_KEY}_${this.stageId}`;
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const num = Number(raw);
      return Number.isFinite(num) && num > 0 ? num : null;
    } catch {
      return null;
    }
  }

  private saveBestTime(timeSec: number): void {
    try {
      if (this.bestTimeSec === null || timeSec < this.bestTimeSec) {
        this.bestTimeSec = timeSec;
        window.localStorage.setItem(`${BEST_TIME_STORAGE_KEY}_${this.stageId}`, timeSec.toFixed(2));
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 90) return;
    this.lastHudEmit = now;

    const markers: HudMouseMarker[] = this.mice.map((m) => ({
      id: m.profile.id,
      nameJa: m.profile.nameJa,
      color: MOUSE_UI_COLORS[m.profile.id] ?? '#ffffff',
      progress: m.progress,
      hasCheese: m.hasCheese,
      isPlayer: m.profile.isPlayer,
      finishedReturn: m.finishedReturn,
      eaten: m.eaten,
    }));

    const isBuiltinStage =
      this.stageId === 'classic' ||
      this.stageId === 'attic' ||
      this.stageId === 'kids' ||
      this.stageId === 'storage' ||
      this.stageId === 'matsuri' ||
      this.stageId === 'bathroom' ||
      this.stageId === 'graveyard' ||
      this.stageId === 'supermarket' ||
      this.stageId === 'amusement' ||
      this.stageId === 'f1' ||
      this.stageId === 'ice' ||
      this.stageId === 'jungle' ||
      this.stageId === 'oldhouse' ||
      this.stageId === 'ofuro' ||
      this.stageId === 'closet' ||
      this.stageId === 'toyroom' ||
      this.stageId === 'bookshelf' ||
      this.stageId === 'walkincloset' ||
      this.stageId === 'garden' ||
      this.stageId === 'aquarium' ||
      this.stageId === 'fireworks';
    const builtinCourseInspection = {
      slot: 'course' as ModelSlot,
      expectedFilename: '(内蔵コース)',
      status: 'loaded' as const,
      sourceLabel:
        this.stageId === 'attic'
          ? '内蔵屋根裏コース'
          : this.stageId === 'kids'
            ? '内蔵子ども部屋コース'
            : this.stageId === 'storage'
              ? '内蔵物置コース'
              : this.stageId === 'matsuri'
                ? '内蔵夏祭りコース'
                : this.stageId === 'bathroom'
                  ? '内蔵巨大バスルームコース'
                  : this.stageId === 'graveyard'
                    ? '内蔵ネズミの墓場コース'
                    : this.stageId === 'supermarket'
                      ? '内蔵スーパーマーケットコース'
                      : this.stageId === 'amusement'
                        ? '内蔵遊園地コース'
                        : this.stageId === 'f1'
                          ? '内蔵F1サーキットコース'
                          : this.stageId === 'ice'
                            ? '内蔵氷の世界コース'
                            : this.stageId === 'jungle'
                              ? '内蔵ジャングルコース'
                              : this.stageId === 'oldhouse'
                                ? '内蔵古い日本家屋コース'
                                : this.stageId === 'ofuro'
                                  ? '内蔵お風呂場コース'
                                  : this.stageId === 'closet'
                                    ? '内蔵クローゼットコース'
                                    : this.stageId === 'toyroom'
                                      ? '内蔵おもちゃ部屋コース'
                                      : this.stageId === 'bookshelf'
                                        ? '内蔵本棚コース'
                                        : this.stageId === 'walkincloset'
                                          ? '内蔵クローゼットコース'
                                          : this.stageId === 'garden'
                                            ? '内蔵観葉植物と花壇コース'
                                            : this.stageId === 'aquarium'
                                              ? '内蔵水族館コース'
                                              : this.stageId === 'fireworks'
                                                ? '内蔵花火コース'
                                                : '内蔵ホールウェイコース',
    };
    const models = this.glbAssets
      ? {
          ...this.glbAssets.inspections,
          course: isBuiltinStage
            ? builtinCourseInspection
            : this.stageId === 'living'
              ? this.glbAssets.livingInspection
              : this.stageId === 'kitchen2'
                ? this.glbAssets.kitchen2Inspection
                : this.glbAssets.inspections.course,
        }
      : {
          course: isBuiltinStage
            ? builtinCourseInspection
            : {
                slot: 'course' as ModelSlot,
                expectedFilename: STAGE_CONFIGS[this.stageId].filename,
                status: 'loading' as const,
                sourceLabel: '検索中...',
              },
          mouse: { slot: 'mouse' as ModelSlot, expectedFilename: 'HeroMouse_v2.glb', status: 'loading' as const, sourceLabel: '検索中...' },
          cheese: { slot: 'cheese' as ModelSlot, expectedFilename: 'Cheese_v1.glb', status: 'loading' as const, sourceLabel: '検索中...' },
        };

    const usingFallbackPreview =
      models.course.status !== 'loaded' ||
      models.mouse.status !== 'loaded';

    this.onHudUpdate({
      gameState: this.gameState,
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      elapsedSec: this.runElapsedSec,
      outboundSec: this.outboundSec,
      returnSec: this.returnSec,
      playerProgress:
        this.phase === 'outbound'
          ? this.player.progress
          : 1 - this.player.progress,
      playerRank: this.computePlayerRank(),
      cheeseClaimedCount: this.cheeseClaimedCount,
      totalMice: this.mice.length,
      playerHasCheese: this.player.hasCheese,
      catActive: this.cat.active,
      catDistance: this.catDistance,
      catDanger: this.catDanger,
      speedKmh: Math.round(this.player.speed * 1.35),
      statusTag: this.statusTag,
      markers,
      banner: this.banner,
      muted: this.sound.isMuted(),
      bestTimeSec: this.bestTimeSec,
      finalRank: this.finalRank,
      caughtDistanceLeft: this.caughtDistanceLeft,
      models,
      usingFallbackPreview,
      cheeseConfig: { ...this.cheeseConfig },
      stageId: this.stageId,
      stageNameJa: STAGE_CONFIGS[this.stageId].nameJa,
      boostActive: this.player.boostTimer > 0 || this.cheeseBoostActive,
      cheeseGaugeCount: this.cheeseGaugeCount,
      cheeseGaugeMax: COURSE_CONFIG.cheeseGaugeMax,
      cheeseBoostActive: this.cheeseBoostActive,
      cheeseBoostRemainingSec: this.cheeseBoostTimer,
      cheeseBoostDurationSec: COURSE_CONFIG.cheeseGaugeBoostDuration,
      isSecretBoss: this.isSecretBoss,
      livingCourseReady: !!this.glbAssets?.courseLiving,
      kitchen2CourseReady: !!this.glbAssets?.courseKitchen2,
      collectedGoldenCoin: this.collectedGoldenCoin,
      collectedGoldenCheese: this.collectedGoldenCheese,
      targetTimeSec: this.activeTargetTimeSec,
      lastRaceStars: this.lastRaceStars,
      graphicsQuality: this.postProcessor.getQuality(),
      graphicsSettings: { ...this.graphicsSettings },
    });
  }

  private handleResize = (): void => {
    this.syncRendererResolution();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    this.lastFrameDt = dt;

    this.stepSimulation(dt);

    // Compute separated camera vs. character velocities for natural Motion Blur & DOF focus
    const cam = this.cameraRig.camera;
    const camX = cam.position.x;
    const playerX = this.player.x;
    const cameraPanVel = ((camX - this.lastCamX) / this.lastFrameDt) * 0.085;
    const playerLateralVel = ((playerX - this.lastPlayerX) / this.lastFrameDt) * 0.068;
    this.lastCamX = camX;
    this.lastPlayerX = playerX;

    this._focusScratch.set(this.player.x, this.player.y + 0.85, this.player.z);
    if (this.gameState === 'catReveal' && this.cat.active) {
      this._focusScratch.set(this.cat.x, 2.8, this.cat.z);
    }
    const focusDistance = cam.position.distanceTo(this._focusScratch);
    const activeBase = this.phase === 'return' ? this.activeBaseReturnSpeed : this.activeBaseOutboundSpeed;
    const speedRatio = this.player.speed / Math.max(0.5, activeBase);

    // Gentle auto-FPS governor (only when user keeps preset on 'auto' on real GPU)
    if (!this.isSoftwareGl && this.graphicsSettings.preset === 'auto') {
      if (this.autoGovernorCooldown > 0) {
        this.autoGovernorCooldown -= dt;
      } else if (this.gameState === 'outbound' || this.gameState === 'return') {
        this.fpsSampleSum += dt;
        this.fpsSampleCount += 1;
        if (this.fpsSampleCount >= 45) {
          const avgDt = this.fpsSampleSum / this.fpsSampleCount;
          this.fpsSampleSum = 0;
          this.fpsSampleCount = 0;
          if (avgDt > 0.029) {
            const s = this.graphicsSettings;
            if (s.resolutionScale > 0.86) {
              this.applyGraphicsSettings({ ...s, resolutionScale: 0.84 }, false);
              this.autoGovernorCooldown = 2.5;
            } else if (s.dofEnabled) {
              this.applyGraphicsSettings({ ...s, dofEnabled: false }, false);
              this.autoGovernorCooldown = 2.5;
            } else if (s.ssaoEnabled) {
              this.applyGraphicsSettings({ ...s, ssaoEnabled: false }, false);
              this.autoGovernorCooldown = 2.5;
            } else if (s.resolutionScale > 0.72) {
              this.applyGraphicsSettings({ ...s, resolutionScale: 0.72 }, false);
              this.autoGovernorCooldown = 3.0;
            }
          }
        }
      }
    }

    const fogState = this.lightingRig.getFogState();
    this.postProcessor.render({
      time: this.elapsedTotal,
      dt,
      gameState: this.gameState,
      phase: this.phase,
      speedRatio,
      playerLateralVel,
      cameraPanVel,
      catDanger: this.catDanger,
      boostActive: this.player.boostTimer > 0 || this.cheeseBoostActive,
      focusDistance,
      cameraNear: cam.near,
      cameraFar: cam.far,
      cameraFovDeg: cam.fov,
      fogColor: fogState.color,
      fogDensity: fogState.density,
    });
    this.emitHud(false);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.sound.dispose();
    this.postProcessor.dispose();
    this.lightingRig.dispose();
    this.course.dispose();
    this.textures.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    for (const d of this.goldenDisposables) {
      d.dispose();
    }
    this.goldenDisposables = [];
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
