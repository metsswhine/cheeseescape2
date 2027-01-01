import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  buildHatMesh,
  buildShoeMesh,
  buildUniformMesh,
  disposeCostumeObject,
} from './costumeBuilder';
import {
  COSTUME_BY_ID,
  RARITY_META,
  type CostumeDef,
  type CostumeRarity,
} from './costumes';

export type GachaScenePhase = 'idle' | 'cranking' | 'dropping' | 'opening' | 'result';

interface DomeCapsule {
  group: THREE.Group;
  basePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotAxis: THREE.Vector3;
  rotSpeed: number;
}

interface SparkleParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

function makeNameplateTexture(text: string): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#fff2c2');
  grad.addColorStop(0.5, '#f2be42');
  grad.addColorStop(1, '#c88b12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#5c3104';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#2d1506';
  ctx.font = '900 56px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTwoToneCapsule(
  topHex: string,
  bottomHex: string,
  radius = 0.24,
  emissiveHex?: string,
  emissiveIntensity = 0,
): { group: THREE.Group; topHalf: THREE.Group; bottomHalf: THREE.Group } {
  const group = new THREE.Group();

  const topHalf = new THREE.Group();
  const topMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(topHex),
    emissive: new THREE.Color(emissiveHex ?? '#000000'),
    emissiveIntensity,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const topGeo = new THREE.SphereGeometry(radius, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.castShadow = true;
  topHalf.add(topMesh);

  const rimMat = new THREE.MeshStandardMaterial({
    color: '#fff4d6',
    roughness: 0.28,
    metalness: 0.55,
  });
  const seam = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.99, radius * 0.055, 8, 28), rimMat);
  seam.rotation.x = Math.PI / 2;
  topHalf.add(seam);
  group.add(topHalf);

  const bottomHalf = new THREE.Group();
  const botMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bottomHex),
    emissive: new THREE.Color(emissiveHex ?? '#000000'),
    emissiveIntensity: emissiveIntensity * 0.65,
    roughness: 0.2,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.92,
  });
  const botGeo = new THREE.SphereGeometry(radius, 24, 14, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const botMesh = new THREE.Mesh(botGeo, botMat);
  botMesh.castShadow = true;
  bottomHalf.add(botMesh);

  // Inner golden rim disc so opened capsule looks solid & detailed
  const innerDisc = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius * 0.98, 24),
    new THREE.MeshStandardMaterial({ color: '#e8c468', roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide }),
  );
  innerDisc.rotation.x = -Math.PI / 2;
  bottomHalf.add(innerDisc);
  group.add(bottomHalf);

  return { group, topHalf, bottomHalf };
}

function buildCostumePreviewMesh(def: CostumeDef): THREE.Group | null {
  let mesh: THREE.Group | null = null;
  if (def.slot === 'hat') {
    mesh = buildHatMesh(def.id);
  } else if (def.slot === 'uniform') {
    mesh = buildUniformMesh(def.id);
  } else {
    // Showcase a crisp pair of shoes side-by-side!
    const l = buildShoeMesh(def.id);
    const r = buildShoeMesh(def.id);
    if (l && r) {
      mesh = new THREE.Group();
      l.position.set(-0.34, 0, 0);
      l.rotation.y = 0.25;
      r.position.set(0.34, 0, 0.06);
      r.rotation.y = -0.25;
      mesh.add(l, r);
    }
  }
  if (!mesh) return null;

  // Normalize to clean hero showcase size inside reveal frame (~0.76 units max dimension)
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const s = 0.76 / maxDim;

  const wrapper = new THREE.Group();
  mesh.scale.setScalar(s);
  mesh.position.set(-center.x * s, -center.y * s, -center.z * s);
  wrapper.add(mesh);
  return wrapper;
}

/**
 * Interactive 3D Gachapon Machine & Capsule Reveal Scene.
 * Features a sculpted crimson/brass cabinet, glossy glass dome with 22+ bouncing
 * two-tone 3D capsules, animated crank handle, chute door, hero capsule drop/split,
 * rarity light rays, confetti sparkles, and the actual 3D costume rising from the capsule!
 */
export class GachaScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private machineRoot: THREE.Group;
  private crankGroup: THREE.Group;
  private flapPivot: THREE.Group;
  private domeCapsules: DomeCapsule[] = [];

  // Hero dropping & opening capsule
  private heroCapsule: THREE.Group | null = null;
  private heroTopHalf: THREE.Group | null = null;
  private heroBottomHalf: THREE.Group | null = null;
  private heroGlowLight: THREE.PointLight;
  private haloRing: THREE.Mesh;
  private revealGroup: THREE.Group;
  private currentCostumeMesh: THREE.Group | null = null;
  private currentCostumeId: string | null = null;

  // Sparkle burst pool
  private sparkles: SparkleParticle[] = [];
  private sparkleGeo: THREE.OctahedronGeometry;
  private sparkleMats: THREE.MeshBasicMaterial[] = [];

  // State & timers
  private phase: GachaScenePhase = 'idle';
  private phaseTime = 0;
  private activeRarity: CostumeRarity = 'SR';
  private orbitYaw = 0.16;
  private targetYaw = 0.16;
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private movedDist = 0;

  // Camera spring targets
  private camX = 0;
  private camY = 2.05;
  private camZ = 6.2;
  private lookY = 1.68;

  private onTapMachine?: () => void;
  private resizeObserver: ResizeObserver;
  private nameplateTex: THREE.CanvasTexture;

  constructor(
    container: HTMLElement,
    onTapMachine?: () => void,
  ) {
    this.container = container;
    this.onTapMachine = onTapMachine;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1c130e');
    this.scene.fog = new THREE.Fog('#1c130e', 10, 24);

    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 40);
    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(0, this.lookY, 0);

    // Warm boutique studio lighting
    const hemi = new THREE.HemisphereLight(0xfff1d4, 0x3b2318, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe9c2, 2.5);
    key.position.set(4.0, 6.2, 5.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 18;
    key.shadow.camera.left = -3.4;
    key.shadow.camera.right = 3.4;
    key.shadow.camera.top = 4.8;
    key.shadow.camera.bottom = -1.2;
    key.shadow.bias = -0.0006;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xffcb78, 1.45);
    rim.position.set(-4.2, 4.0, -3.5);
    this.scene.add(rim);

    const frontFill = new THREE.PointLight(0xe4f1ff, 1.25, 11);
    frontFill.position.set(-2.6, 2.3, 4.5);
    this.scene.add(frontFill);

    // Hero reveal point light (tinted to rolled rarity)
    this.heroGlowLight = new THREE.PointLight(0xffd854, 0, 5.5);
    this.heroGlowLight.position.set(0, 1.35, 2.45);
    this.scene.add(this.heroGlowLight);

    // Boutique curved backdrop wall
    const backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 9.5, 10, 40, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#2a1c14',
        roughness: 0.92,
        side: THREE.BackSide,
      }),
    );
    backdrop.position.y = 4;
    this.scene.add(backdrop);

    // Walnut counter / floor pedestal
    const counter = new THREE.Mesh(
      new THREE.CylinderGeometry(3.1, 3.3, 0.28, 48),
      new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.44, metalness: 0.08 }),
    );
    counter.position.y = -0.14;
    counter.receiveShadow = true;
    this.scene.add(counter);

    const counterTrim = new THREE.Mesh(
      new THREE.TorusGeometry(3.1, 0.04, 12, 56),
      new THREE.MeshStandardMaterial({ color: '#e6b848', roughness: 0.22, metalness: 0.92 }),
    );
    counterTrim.rotation.x = Math.PI / 2;
    counterTrim.position.y = 0.0;
    this.scene.add(counterTrim);

    // Subtle glowing gold floor ring
    const floorHalo = new THREE.Mesh(
      new THREE.RingGeometry(1.38, 2.25, 48),
      new THREE.MeshBasicMaterial({
        color: '#ffd86b',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
      }),
    );
    floorHalo.rotation.x = -Math.PI / 2;
    floorHalo.position.y = 0.01;
    this.scene.add(floorHalo);

    // Build the 3D Gachapon Machine!
    this.machineRoot = new THREE.Group();
    this.scene.add(this.machineRoot);

    const crimsonLacquer = new THREE.MeshPhysicalMaterial({
      color: '#a91c2b',
      roughness: 0.22,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const darkCrimson = new THREE.MeshStandardMaterial({
      color: '#6e101a',
      roughness: 0.35,
      metalness: 0.18,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: '#e9be4d',
      roughness: 0.22,
      metalness: 0.92,
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      color: '#171210',
      roughness: 0.45,
      metalness: 0.72,
    });

    // Stepped cabinet base foot
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(2.18, 0.24, 1.92, 4, 0.08), darkCrimson);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.machineRoot.add(plinth);

    const plinthTrim = new THREE.Mesh(new RoundedBoxGeometry(2.22, 0.06, 1.96, 3, 0.025), brass);
    plinthTrim.position.y = 0.24;
    this.machineRoot.add(plinthTrim);

    // Main lower cabinet body
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.94, 1.62, 1.66, 5, 0.14), crimsonLacquer);
    body.position.y = 1.06;
    body.castShadow = true;
    body.receiveShadow = true;
    this.machineRoot.add(body);

    // Brass vertical corner pilasters
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.56, 14), brass);
        post.position.set(sx * 0.92, 1.06, sz * 0.78);
        this.machineRoot.add(post);
      }
    }

    // Vintage brass nameplate plaque on front upper cabinet
    this.nameplateTex = makeNameplateTexture('CHEESE GACHA');
    const plaqueFrame = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.34, 0.06, 3, 0.025), brass);
    plaqueFrame.position.set(0, 1.62, 0.84);
    this.machineRoot.add(plaqueFrame);

    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.26),
      new THREE.MeshStandardMaterial({ map: this.nameplateTex, roughness: 0.32, metalness: 0.35 }),
    );
    plaqueFace.position.set(0, 1.62, 0.875);
    this.machineRoot.add(plaqueFace);

    // === Brass Crank Mechanism ===
    const crankHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.14, 28), brass);
    crankHousing.rotation.x = Math.PI / 2;
    crankHousing.position.set(0, 1.12, 0.86);
    crankHousing.castShadow = true;
    this.machineRoot.add(crankHousing);

    const crankRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 24), darkMetal);
    crankRecess.rotation.x = Math.PI / 2;
    crankRecess.position.set(0, 1.12, 0.91);
    this.machineRoot.add(crankRecess);

    this.crankGroup = new THREE.Group();
    this.crankGroup.position.set(0, 1.12, 0.95);
    const crankHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 20), brass);
    crankHub.rotation.x = Math.PI / 2;
    this.crankGroup.add(crankHub);
    const crankBar = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.11, 0.09, 4, 0.04), brass);
    crankBar.position.z = 0.06;
    crankBar.castShadow = true;
    this.crankGroup.add(crankBar);
    const crankCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), crimsonLacquer);
    crankCap.position.z = 0.105;
    this.crankGroup.add(crankCap);
    this.machineRoot.add(this.crankGroup);

    // === Dispensing Chute Tray & Hinged Flap ===
    const chuteFrame = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.56, 0.24, 3, 0.05), brass);
    chuteFrame.position.set(0, 0.50, 0.84);
    this.machineRoot.add(chuteFrame);

    const chuteInterior = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.40, 0.24), darkMetal);
    chuteInterior.position.set(0, 0.50, 0.82);
    this.machineRoot.add(chuteInterior);

    // Lower front lip tray catching capsules
    const trayLip = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.10, 0.34, 3, 0.03), brass);
    trayLip.position.set(0, 0.26, 0.98);
    trayLip.receiveShadow = true;
    this.machineRoot.add(trayLip);

    this.flapPivot = new THREE.Group();
    this.flapPivot.position.set(0, 0.68, 0.93);
    const flapMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.32, 0.03),
      new THREE.MeshPhysicalMaterial({
        color: '#fff6e0',
        roughness: 0.18,
        transparent: true,
        opacity: 0.42,
        clearcoat: 1.0,
      }),
    );
    flapMesh.position.y = -0.16;
    this.flapPivot.add(flapMesh);
    this.machineRoot.add(this.flapPivot);

    // === Brass Collar Supporting Glass Dome ===
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.02, 0.16, 36), brass);
    collar.position.y = 1.92;
    collar.castShadow = true;
    this.machineRoot.add(collar);

    // Inner white floor of dome so capsules rest brightly
    const domeFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.04, 36),
      new THREE.MeshStandardMaterial({ color: '#ede4d3', roughness: 0.65 }),
    );
    domeFloor.position.y = 2.0;
    domeFloor.receiveShadow = true;
    this.machineRoot.add(domeFloor);

    // Center agitator spindle visible through capsules
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.72, 16), brass);
    spindle.position.y = 2.34;
    this.machineRoot.add(spindle);

    // === 22 Colorful Two-Tone 3D Capsules Inside Glass Dome ===
    const palette: [string, string][] = [
      ['#e2e8f0', '#94a3b8'], // N
      ['#67c8ff', '#1f6fd1'], // R
      ['#ffe678', '#d98a00'], // SR
      ['#ff96e6', '#6d5cff'], // SSR
      ['#ff7b6b', '#b82520'],
      ['#6ee7b7', '#0f766e'],
    ];

    let idx = 0;
    const layers = [
      { y: 2.20, ringR: 0.62, count: 9 },
      { y: 2.54, ringR: 0.56, count: 8 },
      { y: 2.86, ringR: 0.36, count: 5 },
    ];
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const a = (i / layer.count) * Math.PI * 2 + layer.y * 1.4;
        const jitterR = layer.ringR * (0.86 + Math.random() * 0.18);
        const [topHex, botHex] = palette[idx % palette.length];
        const { group } = createTwoToneCapsule(topHex, botHex, 0.215);
        const basePos = new THREE.Vector3(
          Math.cos(a) * jitterR,
          layer.y + (Math.random() - 0.5) * 0.08,
          Math.sin(a) * jitterR,
        );
        group.position.copy(basePos);
        group.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        this.machineRoot.add(group);
        this.domeCapsules.push({
          group,
          basePos,
          pos: basePos.clone(),
          vel: new THREE.Vector3(),
          rotAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          rotSpeed: 4 + Math.random() * 6,
        });
        idx += 1;
      }
    }

    // === Clear Glossy Spherical-Cylinder Glass Dome ===
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#fff8ec',
      roughness: 0.06,
      metalness: 0.02,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.95,
      depthWrite: false,
    });
    const domeGeo = new THREE.SphereGeometry(1.06, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.64);
    const domeMesh = new THREE.Mesh(domeGeo, glassMat);
    domeMesh.scale.set(1.0, 1.08, 1.0);
    domeMesh.position.y = 2.48;
    this.machineRoot.add(domeMesh);

    const glassLower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.02, 0.54, 40, 1, true),
      glassMat,
    );
    glassLower.position.y = 2.25;
    this.machineRoot.add(glassLower);

    // Subtle specular highlight arcs on glass
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 10, 36), brass);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 3.44;
    this.machineRoot.add(topRim);

    // Crimson top dome lid + brass finial knob
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.72, 0.26, 36),
      crimsonLacquer,
    );
    lid.position.y = 3.57;
    lid.castShadow = true;
    this.machineRoot.add(lid);

    const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.12, 24), brass);
    finialBase.position.y = 3.74;
    this.machineRoot.add(finialBase);

    const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), brass);
    finialBall.position.y = 3.88;
    finialBall.castShadow = true;
    this.machineRoot.add(finialBall);

    // === Hero Reveal Floating Costume Group & Radiant Ring ===
    this.revealGroup = new THREE.Group();
    this.revealGroup.position.set(0, 1.50, 2.35);
    this.revealGroup.visible = false;
    this.scene.add(this.revealGroup);

    this.haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.024, 10, 48),
      new THREE.MeshBasicMaterial({
        color: '#ffe57f',
        transparent: true,
        opacity: 0.75,
      }),
    );
    this.haloRing.position.set(0, 1.50, 2.30);
    this.haloRing.visible = false;
    this.scene.add(this.haloRing);

    this.sparkleGeo = new THREE.OctahedronGeometry(0.065, 0);
    this.sparkleMats = [
      new THREE.MeshBasicMaterial({ color: '#ffe57f' }),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      new THREE.MeshBasicMaterial({ color: '#ff9de6' }),
      new THREE.MeshBasicMaterial({ color: '#76d1ff' }),
    ];

    // Pointer interaction for 360 drag & tap-to-pull
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.loop();
  }

  private clearHeroCapsule(): void {
    if (this.heroCapsule) {
      this.scene.remove(this.heroCapsule);
      disposeCostumeObject(this.heroCapsule);
      this.heroCapsule = null;
      this.heroTopHalf = null;
      this.heroBottomHalf = null;
    }
  }

  private setRevealCostume(costumeId: string | null): void {
    if (this.currentCostumeId === costumeId) return;
    this.currentCostumeId = costumeId;
    if (this.currentCostumeMesh) {
      this.revealGroup.remove(this.currentCostumeMesh);
      disposeCostumeObject(this.currentCostumeMesh);
      this.currentCostumeMesh = null;
    }
    if (!costumeId) return;
    const def = COSTUME_BY_ID[costumeId];
    if (!def) return;
    const built = buildCostumePreviewMesh(def);
    if (built) {
      this.currentCostumeMesh = built;
      this.revealGroup.add(built);
    }
  }

  public setState(phase: GachaScenePhase, item: CostumeDef | null): void {
    const prevPhase = this.phase;
    this.phase = phase;
    this.phaseTime = 0;

    if (item) {
      this.activeRarity = item.rarity;
      this.setRevealCostume(item.id);
    } else if (phase === 'idle') {
      this.setRevealCostume(null);
    }

    const rMeta = RARITY_META[this.activeRarity];
    this.heroGlowLight.color.set(rMeta.glowHex);
    (this.haloRing.material as THREE.MeshBasicMaterial).color.set(rMeta.colorHex);

    if (phase === 'idle') {
      this.clearHeroCapsule();
      this.revealGroup.visible = false;
      this.haloRing.visible = false;
      this.heroGlowLight.intensity = 0;
      this.targetYaw = 0.16;
      // Reset dome capsules nicely
      for (const c of this.domeCapsules) {
        c.pos.copy(c.basePos);
        c.vel.set(0, 0, 0);
        c.group.position.copy(c.basePos);
      }
    } else if (phase === 'cranking') {
      this.clearHeroCapsule();
      this.revealGroup.visible = false;
      this.haloRing.visible = false;
      this.targetYaw = 0.0;
    } else if (phase === 'dropping') {
      this.clearHeroCapsule();
      const { group, topHalf, bottomHalf } = createTwoToneCapsule(
        rMeta.capsuleTopHex,
        rMeta.capsuleBottomHex,
        0.34,
        rMeta.glowHex,
        0.35,
      );
      group.position.set(0, 0.56, 0.90);
      this.scene.add(group);
      this.heroCapsule = group;
      this.heroTopHalf = topHalf;
      this.heroBottomHalf = bottomHalf;
      this.revealGroup.visible = false;
      this.haloRing.visible = false;
      this.targetYaw = 0.0;
    } else if (phase === 'opening') {
      if (!this.heroCapsule) {
        const { group, topHalf, bottomHalf } = createTwoToneCapsule(
          rMeta.capsuleTopHex,
          rMeta.capsuleBottomHex,
          0.34,
          rMeta.glowHex,
          0.55,
        );
        group.position.set(0, 1.38, 2.35);
        this.scene.add(group);
        this.heroCapsule = group;
        this.heroTopHalf = topHalf;
        this.heroBottomHalf = bottomHalf;
      }
      this.spawnSparkles(28, new THREE.Vector3(0, 1.38, 2.35));
      this.haloRing.visible = true;
      this.revealGroup.visible = true;
      this.revealGroup.scale.setScalar(0.1);
    } else if (phase === 'result') {
      // Ensure hero opened capsule & 3D costume showcase are visible even on re-entry
      if (prevPhase !== 'opening' && !this.heroCapsule && item) {
        const { group, topHalf, bottomHalf } = createTwoToneCapsule(
          rMeta.capsuleTopHex,
          rMeta.capsuleBottomHex,
          0.34,
          rMeta.glowHex,
          0.4,
        );
        group.position.set(0, 1.12, 2.35);
        topHalf.position.set(0, 0.65, -0.45);
        topHalf.rotation.x = -1.15;
        bottomHalf.position.set(0, -0.08, 0.08);
        this.scene.add(group);
        this.heroCapsule = group;
        this.heroTopHalf = topHalf;
        this.heroBottomHalf = bottomHalf;
      }
      this.revealGroup.visible = true;
      this.haloRing.visible = true;
      if (prevPhase === 'opening') {
        this.spawnSparkles(36, new THREE.Vector3(0, 1.55, 2.35));
      }
    }
  }

  private spawnSparkles(count: number, origin: THREE.Vector3): void {
    for (let i = 0; i < count; i++) {
      const mat = this.sparkleMats[i % this.sparkleMats.length];
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      mesh.position.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.72;
      const spd = 1.6 + Math.random() * 2.6;
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd + 0.8,
        Math.sin(phi) * Math.sin(theta) * spd,
      );
      this.scene.add(mesh);
      this.sparkles.push({
        mesh,
        vel,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        rotSpeed: 5 + Math.random() * 8,
      });
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.lastX = e.clientX;
    this.movedDist = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.pointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.movedDist += Math.abs(dx);
    this.targetYaw += dx * 0.011;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.pointerId !== e.pointerId) return;
    const total = Math.hypot(e.clientX - this.startX, e.clientY - this.startY);
    this.pointerId = null;
    if (total < 10 && this.movedDist < 10 && this.phase === 'idle' && this.onTapMachine) {
      this.onTapMachine();
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.frameId = window.requestAnimationFrame(this.loop);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.phaseTime += dt;
    const t = this.clock.elapsedTime;

    // Gentle orbit smoothing
    this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetYaw, 8, dt);

    // Camera framing smoothly shifts during drop / reveal!
    let wantCamY = 2.08;
    let wantCamZ = 6.25;
    let wantLookY = 1.72;
    if (this.phase === 'cranking') {
      wantCamY = 1.92;
      wantCamZ = 5.45;
      wantLookY = 1.62;
    } else if (this.phase === 'dropping') {
      wantCamY = 1.25;
      wantCamZ = 4.65;
      wantLookY = 0.88;
    } else if (this.phase === 'opening' || this.phase === 'result') {
      wantCamY = 1.68;
      wantCamZ = 4.35;
      wantLookY = 1.48;
    }

    this.camX = THREE.MathUtils.damp(this.camX, 0, 5, dt);
    this.camY = THREE.MathUtils.damp(this.camY, wantCamY, 5, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, wantCamZ, 5, dt);
    this.lookY = THREE.MathUtils.damp(this.lookY, wantLookY, 5, dt);
    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(0, this.lookY, 0);

    // Rotate machine cabinet during idle/crank, hold reveal item centered during result
    if (this.phase === 'opening' || this.phase === 'result') {
      this.machineRoot.rotation.y = THREE.MathUtils.damp(this.machineRoot.rotation.y, 0, 6, dt);
      this.revealGroup.rotation.y = this.orbitYaw + t * 0.75;
    } else {
      this.machineRoot.rotation.y = this.orbitYaw;
    }

    // Machine shake & crank handle spin during cranking
    if (this.phase === 'cranking') {
      const p = Math.min(1, this.phaseTime / 1.15);
      this.machineRoot.rotation.z = Math.sin(t * 36) * 0.025 * (1 - p * 0.35);
      this.machineRoot.position.y = Math.abs(Math.sin(t * 28)) * 0.04;
      this.crankGroup.rotation.z = -p * Math.PI * 4;
      // Swirl & bounce 3D capsules inside the glass dome!
      for (const c of this.domeCapsules) {
        c.vel.y += Math.sin(t * 19 + c.basePos.x * 5) * 4.5 * dt;
        const angle = dt * 3.8;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const nx = c.pos.x * cos - c.pos.z * sin;
        const nz = c.pos.x * sin + c.pos.z * cos;
        c.pos.x = nx;
        c.pos.z = nz;
        c.pos.y = THREE.MathUtils.clamp(
          c.basePos.y + Math.sin(t * 15 + c.basePos.z * 7) * 0.24,
          2.16,
          3.12,
        );
        c.group.position.copy(c.pos);
        c.group.rotateOnAxis(c.rotAxis, c.rotSpeed * dt);
      }
    } else {
      this.machineRoot.rotation.z = THREE.MathUtils.damp(this.machineRoot.rotation.z, 0, 12, dt);
      this.machineRoot.position.y = THREE.MathUtils.damp(this.machineRoot.position.y, 0, 12, dt);
      this.crankGroup.rotation.z = THREE.MathUtils.damp(this.crankGroup.rotation.z, 0, 8, dt);
    }

    // Hinged chute flap swings open during drop
    const wantFlap = this.phase === 'dropping' && this.phaseTime < 0.45 ? -0.95 : 0;
    this.flapPivot.rotation.x = THREE.MathUtils.damp(this.flapPivot.rotation.x, wantFlap, 14, dt);

    // Hero capsule trajectory & split reveal
    if (this.heroCapsule && this.heroTopHalf && this.heroBottomHalf) {
      if (this.phase === 'dropping') {
        const p = Math.min(1, this.phaseTime / 0.72);
        const ease = 1 - Math.pow(1 - p, 3);
        const bounce = p < 0.65 ? Math.abs(Math.sin(p * Math.PI * 2.4)) * 0.26 * (1 - p) : 0;
        const y = THREE.MathUtils.lerp(0.62, 1.38, ease) + bounce;
        const z = THREE.MathUtils.lerp(0.88, 2.35, ease);
        this.heroCapsule.position.set(0, y, z);
        this.heroCapsule.rotation.x = (1 - ease) * Math.PI * 3.0;
        this.heroCapsule.rotation.y = Math.sin(p * Math.PI) * 0.6;
        this.heroGlowLight.intensity = ease * 1.4;
      } else if (this.phase === 'opening') {
        const p = Math.min(1, this.phaseTime / 0.56);
        const easeOut = 1 - Math.pow(1 - p, 3);
        // Subtle rattle at very start then dramatic split pop!
        const jitter = p < 0.25 ? Math.sin(t * 70) * 0.045 : 0;
        this.heroCapsule.position.set(jitter, THREE.MathUtils.lerp(1.38, 1.12, easeOut), 2.35);
        this.heroCapsule.rotation.x = 0;
        this.heroTopHalf.position.set(0, easeOut * 0.78, -easeOut * 0.48);
        this.heroTopHalf.rotation.x = -easeOut * 1.25;
        this.heroBottomHalf.position.set(0, -easeOut * 0.08, easeOut * 0.08);
        this.heroGlowLight.intensity = 2.6 + Math.sin(p * Math.PI) * 2.2;

        // Rising 3D costume emerges out of the capsule!
        this.revealGroup.position.set(0, THREE.MathUtils.lerp(1.18, 1.56, easeOut), 2.35);
        this.revealGroup.scale.setScalar(0.18 + easeOut * 0.92);
        this.haloRing.position.set(0, 1.56, 2.28);
        this.haloRing.scale.setScalar(0.35 + easeOut * 0.72);
        this.haloRing.rotation.z = t * 1.8;
      } else if (this.phase === 'result') {
        const floatY = Math.sin(t * 2.2) * 0.06;
        this.heroCapsule.position.set(0, 1.12, 2.35);
        this.heroTopHalf.position.set(0, 0.78, -0.48);
        this.heroTopHalf.rotation.x = -1.25;
        this.heroBottomHalf.position.set(0, -0.08, 0.08);
        this.revealGroup.position.set(0, 1.56 + floatY, 2.35);
        this.revealGroup.scale.setScalar(1.06);
        this.haloRing.position.set(0, 1.56 + floatY, 2.28);
        this.haloRing.rotation.z = t * 0.9;
        this.haloRing.scale.setScalar(1.05 + Math.sin(t * 3.0) * 0.04);
        this.heroGlowLight.intensity = 2.1 + Math.sin(t * 3.4) * 0.35;
      }
    }

    // Update 3D burst sparkles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.scene.remove(sp.mesh);
        this.sparkles.splice(i, 1);
        continue;
      }
      const p = sp.life / sp.maxLife;
      sp.vel.y -= 3.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += sp.rotSpeed * dt;
      sp.mesh.rotation.y += sp.rotSpeed * 0.7 * dt;
      sp.mesh.scale.setScalar(Math.max(0.01, (1 - p) * 1.25));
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

    this.clearHeroCapsule();
    this.setRevealCostume(null);
    this.sparkles.forEach((sp) => this.scene.remove(sp.mesh));
    this.sparkles = [];
    this.sparkleGeo.dispose();
    this.sparkleMats.forEach((m) => m.dispose());
    this.nameplateTex.dispose();
    this.renderer.dispose();
  }
}
