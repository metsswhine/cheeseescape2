import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DEFAULT_CHEESE_ATTACH_CONFIG, MOUSE_PROFILES } from './config';
import type { CostumeSlot, EquippedCostume } from './costumes';
import { MouseCharacter, type WardrobePose } from './mouseCharacter';
import type { ProceduralTextureSet } from './textures';

export type WardrobeFocus = 'all' | CostumeSlot;
export const WARDROBE_POSES: readonly { id: WardrobePose; labelJa: string }[] = [
  { id: 'wave', labelJa: 'てをふる！' },
  { id: 'cheer', labelJa: 'ばんざい！' },
  { id: 'shy', labelJa: 'てれちゃう…' },
  { id: 'cool', labelJa: 'きめポーズ！' },
  { id: 'spin', labelJa: 'くるっとターン！' },
  { id: 'hop', labelJa: 'ぴょこぴょこ！' },
];

interface Sparkle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

/**
 * Dedicated close-up 3D studio dressing room scene for a single hero mouse.
 * Supports:
 *  - Horizontal drag to inspect the outfit 360 degrees
 *  - Tap/click directly on the mouse to trigger a hop + sparkle + costume swap callback
 *  - Smooth camera framing for full body / hat / uniform / shoes
 */
export class WardrobeScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mouse: MouseCharacter;
  private turntable: THREE.Group;
  private hitMesh: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private orbitYaw = 0.22; // slight charming 3/4 hero angle facing camera
  private targetYaw = 0.22;
  private focusMode: WardrobeFocus = 'all';
  private curCamY = 1.48;
  private curCamZ = 4.55;
  private curLookY = 0.92;

  private hopTimer = 0;
  private spinBoost = 0;
  private poseElapsed = 0;
  private activePose: WardrobePose | null = null;
  private poseTimer = 0;
  private poseDuration = 1.35;
  private lastPoseIdx = -1;
  private sparkles: Sparkle[] = [];
  private sparkleGeo: THREE.OctahedronGeometry;
  private sparkleMats: THREE.MeshBasicMaterial[] = [];

  // Pointer drag vs tap tracking
  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private draggedDist = 0;

  private onTapMouse: () => void;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    mouseGLTF: GLTF | null,
    textures: ProceduralTextureSet,
    initialEquipped: EquippedCostume,
    onTapMouse: () => void,
  ) {
    this.container = container;
    this.onTapMouse = onTapMouse;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#231812');
    this.scene.fog = new THREE.Fog('#231812', 8.5, 19);

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    this.camera.position.set(0, this.curCamY, this.curCamZ);
    this.camera.lookAt(0, this.curLookY, 0);

    // Warm boutique three-point lighting
    const hemi = new THREE.HemisphereLight(0xfff1d6, 0x3b261b, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe9c2, 2.25);
    key.position.set(2.8, 4.6, 3.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 2.6;
    key.shadow.camera.bottom = -1.2;
    key.shadow.bias = -0.0008;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xffcb78, 1.35);
    rim.position.set(-2.9, 2.8, -2.5);
    this.scene.add(rim);

    const fill = new THREE.PointLight(0xd9ecff, 0.85, 9);
    fill.position.set(-2.6, 1.4, 2.8);
    this.scene.add(fill);

    // Subtle boutique backdrop cyclorama dome
    const roomGeo = new THREE.CylinderGeometry(8.5, 8.5, 8, 36, 1, true);
    const roomMat = new THREE.MeshStandardMaterial({
      color: '#2e2018',
      roughness: 0.92,
      side: THREE.BackSide,
    });
    const room = new THREE.Mesh(roomGeo, roomMat);
    room.position.y = 3.2;
    this.scene.add(room);

    // Turntable group holding pedestal & player mouse
    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    // Walnut & brass dressing pedestal
    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.30, 0.22, 40),
      new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.42, metalness: 0.08 }),
    );
    pedBase.position.y = -0.11;
    pedBase.receiveShadow = true;
    this.turntable.add(pedBase);

    const brassTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.028, 12, 48),
      new THREE.MeshStandardMaterial({ color: '#e6b848', roughness: 0.22, metalness: 0.92 }),
    );
    brassTrim.rotation.x = Math.PI / 2;
    brassTrim.position.y = 0.0;
    this.turntable.add(brassTrim);

    const velvetTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.10, 1.10, 0.02, 40),
      new THREE.MeshPhysicalMaterial({
        color: '#6b1d2e',
        roughness: 0.88,
        sheen: 0.72,
        sheenColor: new THREE.Color('#d97a90'),
      }),
    );
    velvetTop.position.y = 0.0;
    velvetTop.receiveShadow = true;
    this.turntable.add(velvetTop);

    // Subtle glowing floor halo around pedestal
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.24, 1.65, 48),
      new THREE.MeshBasicMaterial({
        color: '#ffd86b',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.21;
    this.scene.add(halo);

    // Single close-up player mouse (facing camera = Math.PI since GLB faces -Z)
    const playerProfile = MOUSE_PROFILES[0];
    this.mouse = new MouseCharacter(playerProfile, mouseGLTF, textures.contactShadow, textures.pbr);
    this.mouse.root.position.set(0, 0.01, 0);
    this.mouse.setCostume(initialEquipped);
    this.mouse.setAnimState('idle');
    this.turntable.add(this.mouse.root);

    // Generous invisible tap target covering the mouse silhouette
    this.hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.78, 1.95, 16),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitMesh.position.y = 0.92;
    this.turntable.add(this.hitMesh);

    this.sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.sparkleMats = [
      new THREE.MeshBasicMaterial({ color: '#ffe57f' }),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      new THREE.MeshBasicMaterial({ color: '#ff9de6' }),
    ];

    // Attach pointer events for drag-rotate + tap-to-change
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'pointer';
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.loop();
  }

  public setCostume(equipped: EquippedCostume, celebrate = false): void {
    this.mouse.setCostume(equipped);
    if (celebrate) {
      this.triggerChangeEffect();
    }
  }

  public setFocus(mode: WardrobeFocus): void {
    this.focusMode = mode;
  }

  public triggerChangeEffect(): void {
    this.hopTimer = 0.48;
    this.spinBoost = 0.45;
    this.spawnSparkles(18);
  }

  /** Plays the next cute random pose (never repeating the immediately previous pose). */
  public triggerRandomPose(): { id: WardrobePose; labelJa: string } {
    let idx = Math.floor(Math.random() * WARDROBE_POSES.length);
    if (WARDROBE_POSES.length > 1 && idx === this.lastPoseIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (WARDROBE_POSES.length - 1))) % WARDROBE_POSES.length;
    }
    this.lastPoseIdx = idx;
    const pose = WARDROBE_POSES[idx];
    this.activePose = pose.id;
    this.poseDuration = pose.id === 'spin' ? 0.95 : pose.id === 'hop' ? 1.05 : 1.55;
    this.poseTimer = this.poseDuration;
    this.spawnSparkles(14);
    return pose;
  }

  private spawnSparkles(count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = this.sparkleMats[i % this.sparkleMats.length];
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const radius = 0.35 + Math.random() * 0.45;
      mesh.position.set(
        Math.cos(angle) * radius,
        0.5 + Math.random() * 1.1,
        Math.sin(angle) * radius,
      );
      const vel = new THREE.Vector3(
        Math.cos(angle) * (0.9 + Math.random() * 1.1),
        1.1 + Math.random() * 1.8,
        Math.sin(angle) * (0.9 + Math.random() * 1.1),
      );
      this.scene.add(mesh);
      this.sparkles.push({
        mesh,
        vel,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        rotSpeed: 4 + Math.random() * 6,
      });
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.activePointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.lastX = e.clientX;
    this.draggedDist = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.startY;
    this.lastX = e.clientX;
    this.draggedDist += Math.hypot(dx, Math.abs(dy) * 0.02);
    this.targetYaw += dx * 0.012;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    const totalDist = Math.hypot(e.clientX - this.startX, e.clientY - this.startY);
    this.activePointerId = null;

    if (totalDist < 12 && this.draggedDist < 12) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObject(this.hitMesh, false);
      if (hits.length > 0) {
        this.onTapMouse();
      }
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.frameId = window.requestAnimationFrame(this.loop);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.poseElapsed += dt;

    // Gentle idle spin boost on costume change
    if (this.spinBoost > 0) {
      this.spinBoost = Math.max(0, this.spinBoost - dt);
      this.targetYaw += dt * 4.4 * (this.spinBoost / 0.45);
    }

    this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetYaw, 10, dt);
    this.turntable.rotation.y = this.orbitYaw;

    // Comfortable pulled-back studio framing so the whole mouse & tall hats breathe cleanly
    let wantY = 1.48;
    let wantZ = 4.55;
    let wantLookY = 0.92;
    if (this.focusMode === 'hat') {
      wantY = 1.85;
      wantZ = 3.45;
      wantLookY = 1.28;
    } else if (this.focusMode === 'uniform') {
      wantY = 1.22;
      wantZ = 3.65;
      wantLookY = 0.82;
    } else if (this.focusMode === 'shoes') {
      wantY = 0.92;
      wantZ = 3.3;
      wantLookY = 0.36;
    }

    this.curCamY = THREE.MathUtils.damp(this.curCamY, wantY, 7, dt);
    this.curCamZ = THREE.MathUtils.damp(this.curCamZ, wantZ, 7, dt);
    this.curLookY = THREE.MathUtils.damp(this.curLookY, wantLookY, 7, dt);
    this.camera.position.set(0, this.curCamY, this.curCamZ);
    this.camera.lookAt(0, this.curLookY, 0);

    // Joyful hop reaction when changing outfit
    let hopOffset = 0;
    let scalePop = 1;
    if (this.hopTimer > 0) {
      this.hopTimer = Math.max(0, this.hopTimer - dt);
      const t = 1 - this.hopTimer / 0.48;
      hopOffset = Math.sin(t * Math.PI) * 0.28;
      scalePop = 1 + Math.sin(t * Math.PI) * 0.06;
    }
    this.mouse.y = 0.01 + hopOffset;
    this.mouse.root.scale.setScalar(scalePop);
    this.mouse.update(
      dt,
      this.hopTimer > 0 ? 'celebrate' : 'idle',
      DEFAULT_CHEESE_ATTACH_CONFIG,
      4.0,
      Math.PI, // face camera (+Z)
    );

    if (this.activePose && this.poseTimer > 0) {
      this.poseTimer = Math.max(0, this.poseTimer - dt);
      const progress = 1 - this.poseTimer / Math.max(0.01, this.poseDuration);
      this.mouse.applyWardrobePose(this.activePose, progress, this.poseElapsed);
      if (this.poseTimer <= 0) {
        this.activePose = null;
      }
    }

    // Update sparkles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.scene.remove(sp.mesh);
        this.sparkles.splice(i, 1);
        continue;
      }
      const p = sp.life / sp.maxLife;
      sp.vel.y -= 3.2 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += sp.rotSpeed * dt;
      sp.mesh.rotation.y += sp.rotSpeed * 0.8 * dt;
      sp.mesh.scale.setScalar(Math.max(0.01, (1 - p) * 1.2));
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    this.sparkles.forEach((sp) => this.scene.remove(sp.mesh));
    this.sparkles = [];
    this.sparkleGeo.dispose();
    this.sparkleMats.forEach((m) => m.dispose());

    this.mouse.setCostume({ hat: null, uniform: null, shoes: null });
    this.renderer.dispose();
  }
}
