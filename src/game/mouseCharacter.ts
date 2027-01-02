import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { COURSE_CONFIG } from './config';
import {
  buildHatMesh,
  buildShoeMesh,
  buildUniformMesh,
  disposeCostumeObject,
} from './costumeBuilder';
import { EMPTY_EQUIPPED, type EquippedCostume } from './costumes';
import { createCurvedWhiskerGeometry, createTaperedTubeGeometry } from './geometryCraft';
import { applyPainterlyShading, enhanceGLBMaterials, type PBRLibrary } from './pbrLibrary';
import type { CheeseAttachConfig, MouseProfile } from './types';

export type MouseAnimState = 'idle' | 'run' | 'jump' | 'carry' | 'celebrate';
export type WardrobePose = 'wave' | 'cheer' | 'shy' | 'cool' | 'spin' | 'hop';

let _sharedBlushTex: THREE.CanvasTexture | null = null;
function getSharedCheekBlushTexture(): THREE.CanvasTexture {
  if (_sharedBlushTex) return _sharedBlushTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(246, 134, 130, 0.78)');
  g.addColorStop(0.45, 'rgba(246, 148, 142, 0.38)');
  g.addColorStop(1.0, 'rgba(246, 148, 142, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedBlushTex = tex;
  return tex;
}

const _eyeIrisTexCache = new Map<string, THREE.CanvasTexture>();
function getSharedEyeIrisTexture(irisHex: string, lowerGlowHex: string): THREE.CanvasTexture {
  const key = `${irisHex}_${lowerGlowHex}`;
  const hit = _eyeIrisTexCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft outer limbal ring & warm-espresso iris base
  const baseGrad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  baseGrad.addColorStop(0.0, '#140c0a');
  baseGrad.addColorStop(0.46, '#1f1210');
  baseGrad.addColorStop(0.76, irisHex);
  baseGrad.addColorStop(0.95, '#1b0f0d');
  baseGrad.addColorStop(1.0, 'rgba(27, 15, 13, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();

  // Warm luminous lower-iris crescent bounce (gives soulful anime depth!)
  const crescentGrad = ctx.createRadialGradient(64, 86, 4, 64, 84, 34);
  crescentGrad.addColorStop(0.0, lowerGlowHex);
  crescentGrad.addColorStop(0.55, `${lowerGlowHex}88`);
  crescentGrad.addColorStop(1.0, `${lowerGlowHex}00`);
  ctx.fillStyle = crescentGrad;
  ctx.beginPath();
  ctx.ellipse(64, 88, 34, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep central pupil for expressive focus
  ctx.fillStyle = '#0e0707';
  ctx.beginPath();
  ctx.ellipse(64, 59, 25, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Primary angled upper window catchlight
  ctx.fillStyle = 'rgba(255, 253, 248, 0.96)';
  ctx.beginPath();
  ctx.ellipse(47, 43, 14, 10.5, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Secondary tiny jewel catchlight (lower right)
  ctx.fillStyle = 'rgba(255, 248, 232, 0.88)';
  ctx.beginPath();
  ctx.arc(82, 79, 5.8, 0, Math.PI * 2);
  ctx.fill();

  // Delicate third micro-glint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(61, 31, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _eyeIrisTexCache.set(key, tex);
  return tex;
}

let _sharedTailTex: THREE.CanvasTexture | null = null;
function getSharedTailGradientTexture(): THREE.CanvasTexture {
  if (_sharedTailTex) return _sharedTailTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, '#efd0cc');
  g.addColorStop(0.45, '#e8b6b4');
  g.addColorStop(1.0, '#d89c9e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  // Subtle organic skin warmth rings (barely perceptible so it feels alive, never striped!)
  ctx.strokeStyle = 'rgba(255, 232, 228, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 8; y < 124; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedTailTex = tex;
  return tex;
}

interface MousePersonalityStyle {
  coatHex: number;
  bellyHex: number;
  earInnerHex: number;
  earShadowHex: number;
  irisHex: string;
  irisGlowHex: string;
  bodyScale: readonly [number, number, number];
  earRollOut: number;
  earPitchBack: number;
  earBobMult: number;
  blinkPeriod: number;
  blinkPhase: number;
  tailWagMult: number;
  whiskerSpread: number;
  lashTilt: number;
}

const MOUSE_PERSONALITIES: Record<string, MousePersonalityStyle> = {
  gray: {
    coatHex: 0x8e99ad,
    bellyHex: 0xf6eedf,
    earInnerHex: 0xf2a4ab,
    earShadowHex: 0x8e6b74,
    irisHex: '#4f3023',
    irisGlowHex: '#c98856',
    bodyScale: [1.0, 1.0, 1.0],
    earRollOut: 0.0,
    earPitchBack: 0.0,
    earBobMult: 1.0,
    blinkPeriod: 3.7,
    blinkPhase: 0.4,
    tailWagMult: 1.0,
    whiskerSpread: 1.0,
    lashTilt: 0.04,
  },
  cream: {
    coatHex: 0xf0d2a2,
    bellyHex: 0xfff8e8,
    earInnerHex: 0xf4aca6,
    earShadowHex: 0xb08474,
    irisHex: '#5c3c22',
    irisGlowHex: '#e0a95c',
    bodyScale: [1.045, 0.975, 1.03],
    earRollOut: 0.13,
    earPitchBack: 0.09,
    earBobMult: 1.15,
    blinkPeriod: 4.5,
    blinkPhase: 1.7,
    tailWagMult: 0.85,
    whiskerSpread: 1.06,
    lashTilt: -0.05,
  },
  brown: {
    coatHex: 0xa3643c,
    bellyHex: 0xf4dfc0,
    earInnerHex: 0xee9c9a,
    earShadowHex: 0x7c4f4c,
    irisHex: '#592d19',
    irisGlowHex: '#e3904c',
    bodyScale: [0.97, 1.03, 1.02],
    earRollOut: -0.05,
    earPitchBack: -0.1,
    earBobMult: 0.92,
    blinkPeriod: 3.2,
    blinkPhase: 2.6,
    tailWagMult: 1.18,
    whiskerSpread: 0.96,
    lashTilt: 0.11,
  },
  white: {
    coatHex: 0xf7f3ed,
    bellyHex: 0xfff9f3,
    earInnerHex: 0xf6adb8,
    earShadowHex: 0xc29aa6,
    irisHex: '#462a2e',
    irisGlowHex: '#dc8f98',
    bodyScale: [0.96, 0.985, 0.96],
    earRollOut: -0.09,
    earPitchBack: 0.04,
    earBobMult: 1.08,
    blinkPeriod: 2.9,
    blinkPhase: 0.9,
    tailWagMult: 1.08,
    whiskerSpread: 0.94,
    lashTilt: -0.09,
  },
};

// Reusable scratch math objects (zero GC allocations inside update loop!)
const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();

interface ProceduralLimbRig {
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  tailGroup: THREE.Group;
  earL: THREE.Mesh;
  earR: THREE.Mesh;
}

/**
 * Character wrapper that supports either:
 *  - Real cloned HeroMouse_v2.glb with independent AnimationMixer & cloned tinted materials
 *  - Composite multi-part Pixar-style procedural mouse preview (used ONLY when GLB is absent)
 *
 * Notice: Cheese is NEVER parented inside the model asset permanently; instead a dedicated
 * cheeseAnchor node tracks the head/hands and hosts the separate Cheese_v1.glb instance
 * only after the pickup event occurs.
 */
export class MouseCharacter {
  public readonly profile: MouseProfile;
  public readonly root: THREE.Group;
  public readonly modelContainer: THREE.Group;
  public readonly cheeseAnchor: THREE.Group;
  public readonly shadowMesh: THREE.Mesh;
  public readonly isUsingGLB: boolean;

  private mixer: THREE.AnimationMixer | null = null;
  private actions: Partial<Record<MouseAnimState, THREE.AnimationAction>> = {};
  private currentAnim: MouseAnimState | null = null;
  private rig: ProceduralLimbRig | null = null;
  private carryBlend = 0;

  // Expressive distressed / sad / pained face overlay (shown when near-captured or eaten)
  private distressGroup: THREE.Group | null = null;
  private tearMeshes: THREE.Mesh[] = [];
  private smileMeshes: THREE.Object3D[] = [];
  private eyeSparkleMeshes: THREE.Object3D[] = [];
  private isDistressed = false;
  private distressTime = 0;

  // Cosmetic costume anchors (bone-tracked on GLB, limb-tracked on procedural fallback)
  private hatAnchor: THREE.Group | null = null;
  private uniformAnchor: THREE.Group | null = null;
  private shoeLAnchor: THREE.Group | null = null;
  private shoeRAnchor: THREE.Group | null = null;
  private equippedCostume: EquippedCostume = { ...EMPTY_EQUIPPED };

  // GLB bone overrides & secondary motion pivots
  private leftArmBone: THREE.Bone | null = null;
  private rightArmBone: THREE.Bone | null = null;
  private leftEarBone: THREE.Bone | null = null;
  private rightEarBone: THREE.Bone | null = null;
  private headBoneRef: THREE.Bone | null = null;
  private bodyBoneRef: THREE.Bone | null = null;
  private carryArmLQuat: THREE.Quaternion | null = null;
  private carryArmRQuat: THREE.Quaternion | null = null;
  // Cute curled replacement tail pivot (replaces creepy long tubular GLB tail)
  private glbTailPivot: THREE.Group | null = null;
  // Blinking upper eyelids (smooth natural blinks staggered per mouse)
  private eyelidMeshes: THREE.Mesh[] = [];
  private personality: MousePersonalityStyle;
  // Secondary motion spring states
  private wasGrounded = true;
  private lastVy = 0;
  private squashY = 1.0;
  private squashVel = 0;
  private smoothLean = 0;
  private earLagX = 0;
  private earLagZ = 0;
  private tailYaw = 0;
  private tailPitch = 0;
  private lifeTime = 0;

  // Dynamic runner state
  public laneIndex = 1;
  public offsetX = 0; // continuous lateral offset relative to track centerX(z)
  public targetOffsetX = 0;
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public grounded = true;
  public progress = 0; // 0 = start, 1 = cheese
  public speed = COURSE_CONFIG.baseOutboundSpeed;
  public hasCheese = false;
  public finishedReturn = false;
  public bumpTimer = 0;
  public bumpCooldown = 0;
  public boostTimer = 0;
  public boostFactor = 1.0;
  public boostCooldown = 0;
  public slowTimer = 0;
  public slowCooldown = 0;
  public laneWanderTimer = 1.5;
  public jumpCooldown = 0;
  public cheeseClaimOrder = 0;
  public finishOrder = 0;
  public eaten = false;
  public eatenTimer = 0;
  public animTime = 0;
  public laneRoll = 0;

  private pbr?: PBRLibrary;

  constructor(
    profile: MouseProfile,
    mouseGLTF: GLTF | null,
    contactShadowTex: THREE.CanvasTexture,
    pbr?: PBRLibrary,
  ) {
    this.profile = profile;
    this.pbr = pbr;
    this.personality = MOUSE_PERSONALITIES[profile.id] ?? MOUSE_PERSONALITIES.gray;
    this.root = new THREE.Group();
    this.root.name = `mouse_${profile.id}`;

    this.modelContainer = new THREE.Group();
    this.root.add(this.modelContainer);

    // Separate anchor for Cheese_v1.glb (always empty until pickup event!)
    this.cheeseAnchor = new THREE.Group();
    this.cheeseAnchor.name = `cheese_anchor_${profile.id}`;
    this.root.add(this.cheeseAnchor);

    // Grounded soft contact shadow (keeps every mouse firmly anchored on wood & tile)
    const shadowGeo = new THREE.PlaneGeometry(2.05, 2.05);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      color: 0x24171a,
      transparent: true,
      depthWrite: false,
      opacity: 0.64,
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.position.y = 0.03;
    this.root.add(this.shadowMesh);

    if (mouseGLTF) {
      this.isUsingGLB = true;
      this.buildFromGLB(mouseGLTF);
    } else {
      this.isUsingGLB = false;
      this.rig = this.buildProceduralPreview();
    }
  }

  private buildFromGLB(gltf: GLTF): void {
    // Use SkeletonUtils so skinned meshes get independent skeletons per mouse
    const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;

    // Normalize scale to match gameplay mouse height (~1.62 units) and ground feet at y=0
    // HeroMouse_v2.glb already faces -Z forward (nose -1.30, tail +1.59) with +Y up!
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxHeight = Math.max(size.y, 0.001);
    const targetHeight = 1.62;
    const targetScale = targetHeight / maxHeight;
    cloned.scale.setScalar(targetScale);
    cloned.position.set(
      -center.x * targetScale,
      -box.min.y * targetScale,
      -center.z * targetScale,
    );

    // Apply high-craft PBR fur/skin/eye/tooth upgrades first (cloned per mouse so no source mutation)
    if (this.pbr) {
      enhanceGLBMaterials(cloned, this.pbr);
    }

    // Apply color tint ONLY on cloned FUR materials for non-player mice
    // (never mutating source GLB materials, and keeping eyes/teeth/nose/paws intact!)
    const tintColor = new THREE.Color(this.profile.tintHex);
    const furKeywords = ['fur', 'ear shadow', 'coat', 'body', 'hair'];
    const preserveKeywords = ['eye', 'tooth', 'teeth', 'mouth', 'nose', 'pad', 'warm pink', 'sparkle'];

    // Differentiate fur softness & coat depth by body region (back, head/limbs, ears, cheeks/muzzle/belly)
    // cached per bucket to keep draw calls & shader compilations minimal!
    const regionMatCache = new Map<string, THREE.Material>();
    const getFurRegionBucket = (meshLower: string, matLower: string): 'body' | 'headLimb' | 'ear' | 'softCream' | null => {
      const isFurMat = furKeywords.some((k) => matLower.includes(k));
      const shouldPreserve = preserveKeywords.some((k) => matLower.includes(k));
      if (!isFurMat || shouldPreserve) return null;
      if (meshLower.includes('ear') && !meshLower.includes('inner') && !meshLower.includes('shadow')) return 'ear';
      if (meshLower.includes('cheek') || meshLower.includes('muzzle') || meshLower.includes('chest') || matLower.includes('cream gray')) {
        return 'softCream';
      }
      if (meshLower.includes('plump body') || meshLower.includes('body')) return 'body';
      if (meshLower.includes('head') || meshLower.includes('arm') || meshLower.includes('leg')) return 'headLimb';
      return null;
    };

    let headBone: THREE.Object3D | null = null;
    let bodyBone: THREE.Object3D | null = null;
    let leftLegBone: THREE.Object3D | null = null;
    let rightLegBone: THREE.Object3D | null = null;
    let furBaseMat: THREE.Material | null = null;
    cloned.traverse((obj) => {
      const lowerName = (obj.name || '').toLowerCase();
      if (lowerName.includes('fur tuft') || lowerName.includes('fur_tuft') || lowerName.includes('furtuft')) {
        // Hide all 105 bumpy Soft Fur Tuft spheres on the mouse surface
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Mesh).isMesh && (lowerName.includes('long curled tail') || lowerName.includes('long_curled_tail') || lowerName === 'tail')) {
        // Hide the long tubular GLB tail so we can mount a cute compact curled tail instead
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Bone).isBone) {
        if (obj.name === 'Head') {
          headBone = obj;
          this.headBoneRef = obj as THREE.Bone;
        } else if (obj.name === 'Body') {
          bodyBone = obj;
          this.bodyBoneRef = obj as THREE.Bone;
        } else if (obj.name === 'LeftLeg') leftLegBone = obj;
        else if (obj.name === 'RightLeg') rightLegBone = obj;
        else if (obj.name === 'LeftArm') this.leftArmBone = obj as THREE.Bone;
        else if (obj.name === 'RightArm') this.rightArmBone = obj as THREE.Bone;
        else if (obj.name === 'LeftEar') this.leftEarBone = obj as THREE.Bone;
        else if (obj.name === 'RightEar') this.rightEarBone = obj as THREE.Bone;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.name.includes('Mouse Smile') || mesh.name.includes('Mouse_Smile')) {
          this.smileMeshes.push(mesh);
        }
        if (mesh.name.includes('Eye Sparkle') || mesh.name.includes('Eye_Sparkle')) {
          // Hide old oversized single sparkle sphere so our multi-layered painted iris + dual catchlights shine cleanly!
          mesh.visible = false;
        }
        if (mesh.material) {
          const adaptMat = (m: THREE.Material): THREE.Material => {
            const matName = (m.name || '').toLowerCase();
            const bucket = this.pbr ? getFurRegionBucket(lowerName, matName) : null;
            const cacheKey = `${m.uuid}:${bucket ?? 'base'}:${this.profile.id}`;
            const hit = regionMatCache.get(cacheKey);
            if (hit) return hit;

            const c = this.pbr && bucket ? m.clone() : !this.profile.isPlayer && !this.pbr ? m.clone() : m;
            const shouldPreserve = preserveKeywords.some((k) => matName.includes(k));
            const isFur = furKeywords.some((k) => matName.includes(k));

            if (!shouldPreserve && isFur && 'color' in c && c.color instanceof THREE.Color) {
              if (matName.includes('cream gray')) {
                c.color.setHex(this.personality.bellyHex);
              } else if (matName.includes('ear shadow')) {
                c.color.setHex(this.personality.earShadowHex);
              } else if (this.profile.isPlayer) {
                c.color.setHex(this.personality.coatHex);
              } else {
                c.color.copy(tintColor).lerp(new THREE.Color(this.personality.coatHex), 0.55);
              }
            } else if (!this.profile.isPlayer && !shouldPreserve && matName === '' && 'color' in c && c.color instanceof THREE.Color) {
              c.color.copy(tintColor);
            }

            if (this.pbr && bucket && c instanceof THREE.MeshStandardMaterial) {
              const softBundle = this.pbr.bundles.furSoft;
              const bodyBundle = this.pbr.bundles.fur;
              if (bucket === 'ear') {
                c.map = softBundle.map;
                c.normalMap = softBundle.normalMap;
                c.roughnessMap = softBundle.roughnessMap;
                c.aoMap = softBundle.aoMap;
                c.aoMapIntensity = 0.05;
                c.normalScale.set(0.05, 0.05);
                c.roughness = 0.96;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.64;
                  c.sheenRoughness = 0.84;
                }
              } else if (bucket === 'softCream') {
                c.map = softBundle.map;
                c.normalMap = softBundle.normalMap;
                c.roughnessMap = softBundle.roughnessMap;
                c.aoMap = softBundle.aoMap;
                c.aoMapIntensity = 0.06;
                c.normalScale.set(0.065, 0.065);
                c.roughness = 0.96;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.72;
                  c.sheenRoughness = 0.78;
                }
              } else if (bucket === 'body') {
                c.map = bodyBundle.map;
                c.normalMap = bodyBundle.normalMap;
                c.roughnessMap = bodyBundle.roughnessMap;
                c.aoMap = bodyBundle.aoMap;
                c.aoMapIntensity = 0.1;
                c.normalScale.set(0.11, 0.11);
                c.roughness = 0.96;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.58;
                  c.sheenRoughness = 0.8;
                }
              } else {
                // head & limbs: shorter velvety fur so eyes/cheeks/smile read crisply!
                c.map = softBundle.map;
                c.normalMap = softBundle.normalMap;
                c.roughnessMap = softBundle.roughnessMap;
                c.aoMap = softBundle.aoMap;
                c.aoMapIntensity = 0.065;
                c.normalScale.set(0.06, 0.06);
                c.roughness = 0.96;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.56;
                  c.sheenRoughness = 0.82;
                }
              }
              c.userData = { ...m.userData, pbrFamily: bucket === 'body' ? 'fur' : 'furSoft' };
            }

            if (c instanceof THREE.MeshPhysicalMaterial && isFur && !shouldPreserve) {
              c.sheenColor.copy(c.color).lerp(new THREE.Color(0xfff4e4), 0.48);
            }

            // Expressive theatrical animated-character face, ear & paw polish!
            if (matName.includes('sparkle')) {
              const sMat = new THREE.MeshBasicMaterial({ color: 0xfffdf8 });
              regionMatCache.set(cacheKey, sMat);
              return sMat;
            }
            if (matName.includes('deep brown eyes') && c instanceof THREE.MeshPhysicalMaterial) {
              c.color.setHex(0x211210);
              c.roughness = 0.04;
              c.clearcoat = 1.0;
              c.clearcoatRoughness = 0.025;
              c.envMapIntensity = 1.65;
            } else if (matName.includes('eye white') && c instanceof THREE.MeshStandardMaterial) {
              c.color.setHex(0xfffbf4);
              c.roughness = 0.16;
            } else if (matName.includes('nose') && c instanceof THREE.MeshStandardMaterial) {
              c.color.setHex(0xe87f86);
              c.roughness = 0.34;
              if (c instanceof THREE.MeshPhysicalMaterial) {
                c.clearcoat = 0.48;
                c.clearcoatRoughness = 0.18;
              }
            } else if (matName.includes('warm pink') && c instanceof THREE.MeshStandardMaterial) {
              // Soft thin translucent peach-sakura inner ears!
              c.color.setHex(this.personality.earInnerHex);
              c.roughness = 0.84;
              c.emissive.setHex(this.personality.earInnerHex);
              c.emissiveIntensity = 0.14;
              if (c instanceof THREE.MeshPhysicalMaterial) {
                c.sheen = 0.66;
                c.sheenRoughness = 0.78;
                c.sheenColor.setHex(0xffe6e2);
              }
            } else if (matName.includes('paw pad') && c instanceof THREE.MeshStandardMaterial) {
              // Adorable soft rosy toe beans visible during jumps & celebrates!
              c.color.setHex(0xf29ca8);
              c.roughness = 0.68;
              if (c instanceof THREE.MeshPhysicalMaterial) {
                c.clearcoat = 0.14;
                c.clearcoatRoughness = 0.4;
                c.sheen = 0.4;
              }
            } else if (matName.includes('mouth') && c instanceof THREE.MeshStandardMaterial) {
              c.color.setHex(0x4a2024);
              c.roughness = 0.78;
            } else if (matName.includes('teeth') && c instanceof THREE.MeshStandardMaterial) {
              c.color.setHex(0xfff9ee);
              c.roughness = 0.28;
            }

            regionMatCache.set(cacheKey, c);
            return c;
          };
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(adaptMat)
            : adaptMat(mesh.material);
        }
        if (!furBaseMat && mesh.material && !Array.isArray(mesh.material)) {
          const mn = (mesh.material.name || '').toLowerCase();
          if (mn.includes('fur') && !mn.includes('ear shadow') && !mn.includes('cream')) {
            furBaseMat = mesh.material;
          }
        }
      }
    });

    this.modelContainer.add(cloned);
    this.buildCuteTailGLB(bodyBone ?? cloned, furBaseMat, new THREE.Color(this.personality.coatHex));
    this.buildExpressiveFaceDetailsGLB(cloned, headBone, furBaseMat);
    this.buildCheekBlushGLB(cloned, headBone);
    this.buildDistressFaceGLB(cloned, headBone);
    this.buildCostumeAnchorsGLB(cloned, headBone, bodyBone, leftLegBone, rightLegBone);

    // Precompute overhead arm-raise quaternions (baked CarryCheese rotated arms backward!)
    if (this.leftArmBone) {
      const restQ = this.leftArmBone.quaternion.clone();
      const restDir = new THREE.Vector3(0, 1, 0).applyQuaternion(restQ).normalize();
      const targetDir = new THREE.Vector3(0.14, 0.95, -0.26).normalize();
      const deltaQ = new THREE.Quaternion().setFromUnitVectors(restDir, targetDir);
      this.carryArmLQuat = deltaQ.multiply(restQ).normalize();
    }
    if (this.rightArmBone) {
      const restQ = this.rightArmBone.quaternion.clone();
      const restDir = new THREE.Vector3(0, 1, 0).applyQuaternion(restQ).normalize();
      const targetDir = new THREE.Vector3(-0.14, 0.95, -0.26).normalize();
      const deltaQ = new THREE.Quaternion().setFromUnitVectors(restDir, targetDir);
      this.carryArmRQuat = deltaQ.multiply(restQ).normalize();
    }

    // Set up AnimationMixer & prefer EXACT clip names first (Idle, Run, Jump, CarryCheese, Celebrate)
    if (gltf.animations && gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(cloned);
      const findClip = (exactNames: string[], fallbackPatterns: string[]) => {
        for (const exact of exactNames) {
          const found = gltf.animations.find((c) => c.name === exact);
          if (found) return found;
        }
        for (const exact of exactNames) {
          const found = gltf.animations.find((c) => c.name.toLowerCase() === exact.toLowerCase());
          if (found) return found;
        }
        return gltf.animations.find((clip) =>
          fallbackPatterns.some((p) => clip.name.toLowerCase().includes(p)),
        );
      };

      const idleClip = findClip(['Idle'], ['idle', 'wait', 'stand', 'breath']);
      const runClip = findClip(['Run'], ['run', 'sprint', 'walk', 'jog']);
      const jumpClip = findClip(['Jump'], ['jump', 'hop', 'leap']);
      const carryClip = findClip(['CarryCheese'], ['carry', 'cheese', 'hold', 'lift']);
      const celebrateClip = findClip(['Celebrate'], ['celebrate', 'win', 'cheer', 'happy', 'dance']);

      const bind = (state: MouseAnimState, clip: THREE.AnimationClip | undefined, loop = true) => {
        if (!clip || !this.mixer) return;
        const action = this.mixer.clipAction(clip);
        action.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
        action.clampWhenFinished = !loop;
        this.actions[state] = action;
      };

      bind('idle', idleClip ?? gltf.animations[0], true);
      bind('run', runClip ?? gltf.animations[0], true);
      bind('jump', jumpClip ?? runClip ?? gltf.animations[0], false);
      bind('carry', carryClip ?? runClip ?? gltf.animations[0], true);
      bind('celebrate', celebrateClip ?? idleClip ?? gltf.animations[0], true);
      this.setAnimState('idle');
    }
  }

  /**
   * High-craft 14-part Pixar-style articulated procedural mouse preview.
   * Only rendered when HeroMouse_v2.glb is not yet provided by the user.
   */
  private buildProceduralPreview(): ProceduralLimbRig {
    const furBundle = this.pbr?.bundles.fur;
    const furSoftBundle = this.pbr?.bundles.furSoft;
    const skinBundle = this.pbr?.bundles.skin;
    const furColor = new THREE.Color(this.profile.tintHex);
    const furMat = new THREE.MeshPhysicalMaterial({
      color: furColor,
      map: furBundle?.map ?? null,
      normalMap: furBundle?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughnessMap: furBundle?.roughnessMap ?? null,
      aoMap: furBundle?.aoMap ?? null,
      aoMapIntensity: 0.14,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.64,
      sheenRoughness: 0.74,
      sheenColor: furColor.clone().lerp(new THREE.Color(0xffffff), 0.42),
      envMapIntensity: 0.52,
    });
    const bellyColor = new THREE.Color(this.profile.tintHex).lerp(new THREE.Color(0xfff6ea), 0.55);
    const bellyMat = new THREE.MeshPhysicalMaterial({
      color: bellyColor,
      map: furSoftBundle?.map ?? furBundle?.map ?? null,
      normalMap: furSoftBundle?.normalMap ?? furBundle?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.08, 0.08),
      roughnessMap: furSoftBundle?.roughnessMap ?? furBundle?.roughnessMap ?? null,
      roughness: 0.96,
      metalness: 0.0,
      sheen: 0.76,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xfdf8f2),
      envMapIntensity: 0.48,
    });
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: this.profile.earHex,
      map: skinBundle?.map ?? null,
      normalMap: skinBundle?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: skinBundle?.roughnessMap ?? null,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
    });
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x161214,
      roughness: 0.06,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.5,
      envMapIntensity: 1.5,
    });
    const gleamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0x2d2623,
      roughness: 0.42,
    });

    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0.56, 0);
    this.modelContainer.add(bodyGroup);

    // 1. Primary plump torso
    const torsoGeo = new THREE.SphereGeometry(0.41, 28, 22);
    torsoGeo.scale(0.92, 1.02, 1.15);
    const torso = new THREE.Mesh(torsoGeo, furMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // 2. Belly patch
    const bellyGeo = new THREE.SphereGeometry(0.32, 22, 16);
    bellyGeo.scale(0.84, 0.92, 0.72);
    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.position.set(0, -0.05, -0.2);
    bodyGroup.add(belly);

    // 3. Cute head group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.42, -0.18);
    bodyGroup.add(headGroup);

    const headGeo = new THREE.SphereGeometry(0.32, 28, 22);
    headGeo.scale(1.06, 0.96, 1.04);
    const head = new THREE.Mesh(headGeo, furMat);
    head.castShadow = true;
    headGroup.add(head);

    // Snout
    const snoutGeo = new THREE.ConeGeometry(0.16, 0.28, 24);
    snoutGeo.rotateX(-Math.PI / 2);
    const snout = new THREE.Mesh(snoutGeo, bellyMat);
    snout.position.set(0, -0.05, -0.34);
    headGroup.add(snout);

    // Pink twitching nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), skinMat);
    nose.scale.set(1.12, 0.88, 0.95);
    nose.position.set(0, -0.02, -0.47);
    headGroup.add(nose);

    // Expressive big ears with rounded outer rim & cupped pink inner lining
    const makeEar = (side: -1 | 1) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.055, 28), furMat);
      ear.rotation.x = Math.PI / 2;
      ear.position.set(side * 0.27, 0.26, 0.04);
      ear.rotation.y = side * -0.22;
      ear.castShadow = true;

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 10, 28), furMat);
      rim.rotation.x = Math.PI / 2;
      ear.add(rim);

      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.068, 24), skinMat);
      inner.position.y = -0.004;
      ear.add(inner);
      return ear;
    };
    const earL = makeEar(-1);
    const earR = makeEar(1);
    headGroup.add(earL, earR);

    // Glossy eyes with specular gleam
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), eyeMat);
      eye.position.set(side * 0.145, 0.05, -0.26);
      headGroup.add(eye);
      const gleam = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), gleamMat);
      gleam.position.set(side * 0.135 + 0.015, 0.07, -0.315);
      headGroup.add(gleam);
    }

    // Delicately drooping tapered whiskers
    const whiskerGeo = createCurvedWhiskerGeometry(0.34, 0.007, 0.04, 0.06);
    for (const side of [-1, 1] as const) {
      for (const tilt of [-0.18, 0.02, 0.22]) {
        const w = new THREE.Mesh(whiskerGeo, whiskerMat);
        w.scale.x = side;
        w.rotation.z = tilt * side * 0.55;
        w.position.set(side * 0.1, -0.055 + tilt * 0.045, -0.34);
        headGroup.add(w);
      }
    }

    // Front Arms (smoothly rotate UP to cradle cheese overhead during CarryCheese!)
    const makeArm = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.3, 0.12, -0.14);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.26, 10, 14), furMat);
      arm.position.set(0, -0.15, 0);
      arm.castShadow = true;
      pivot.add(arm);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), skinMat);
      paw.position.set(0, -0.31, -0.02);
      pivot.add(paw);
      return pivot;
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);
    bodyGroup.add(armL, armR);

    // Hind Legs
    const makeLeg = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.22, -0.26, 0.14);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 10, 14), furMat);
      leg.position.set(0, -0.14, 0);
      leg.castShadow = true;
      pivot.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinMat);
      foot.scale.set(0.85, 0.52, 1.42);
      foot.position.set(0, -0.28, -0.08);
      pivot.add(foot);
      return pivot;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);
    bodyGroup.add(legL, legR);

    // Cute compact curled storybook tail with delicate taper & fluffy base tuft
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, -0.17, 0.38);
    const tuftGeo = new THREE.SphereGeometry(0.055, 12, 10);
    const tuft = new THREE.Mesh(tuftGeo, furMat);
    tuft.scale.set(1.12, 0.92, 0.88);
    tuft.position.set(0, 0, 0.03);
    tailGroup.add(tuft);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.01, 0.11),
      new THREE.Vector3(0.04, 0.07, 0.2),
      new THREE.Vector3(0.085, 0.17, 0.22),
      new THREE.Vector3(0.06, 0.25, 0.16),
      new THREE.Vector3(0.015, 0.26, 0.11),
    ]);
    const tailGeo = createTaperedTubeGeometry(
      curve,
      20,
      10,
      (t) => 0.036 * Math.pow(1 - t, 1.3) + 0.01,
      true,
    );
    const tailMesh = new THREE.Mesh(tailGeo, skinMat);
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);
    bodyGroup.add(tailGroup);

    // Soft hand-painted rosy cheek blush decals on the procedural fallback face
    const procBlushMat = new THREE.MeshBasicMaterial({
      map: getSharedCheekBlushTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const procBlushGeo = new THREE.PlaneGeometry(0.14, 0.095);
    for (const side of [-1, 1] as const) {
      const blush = new THREE.Mesh(procBlushGeo, procBlushMat);
      blush.position.set(side * 0.21, -0.04, -0.275);
      blush.rotation.y = Math.PI + side * -0.45;
      headGroup.add(blush);
    }

    this.buildDistressFaceProcedural(headGroup);

    const makeProcAnchor = (parent: THREE.Object3D, x: number, y: number, z: number, scale: number) => {
      const a = new THREE.Group();
      a.position.set(x, y, z);
      a.scale.setScalar(scale);
      parent.add(a);
      return a;
    };
    this.hatAnchor = makeProcAnchor(headGroup, 0, 0.27, -0.02, 0.44);
    this.uniformAnchor = makeProcAnchor(bodyGroup, 0, -0.02, 0, 0.56);
    this.shoeLAnchor = makeProcAnchor(legL, 0, -0.28, -0.08, 0.42);
    this.shoeRAnchor = makeProcAnchor(legR, 0, -0.28, -0.08, 0.42);

    return { bodyGroup, headGroup, armL, armR, legL, legR, tailGroup, earL, earR };
  }

  /**
   * Replaces HeroMouse_v2.glb's long tubular tail with a cute, compact, delicately curled
   * storybook tail tucked seamlessly into the rump via a small fluffy fur tuft.
   */
  private buildCuteTailGLB(
    parentTarget: THREE.Object3D,
    furBaseMat: THREE.Material | null,
    fallbackTint: THREE.Color,
  ): void {
    const pivot = new THREE.Group();
    pivot.name = 'cute_curled_tail';
    // Body bone sits at rest (0, 0.55, 0); rump surface at y=-0.07 is Z=0.69
    pivot.position.set(0, -0.07, 0.59);

    const furB = this.pbr?.bundles.fur;
    const skinB = this.pbr?.bundles.skin;
    const tuftMat =
      furBaseMat ??
      new THREE.MeshPhysicalMaterial({
        color: fallbackTint.clone(),
        map: furB?.map ?? null,
        normalMap: furB?.normalMap ?? null,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.94,
        sheen: 0.8,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xfff0d4),
      });
    if (!furBaseMat) applyPainterlyShading(tuftMat, 'fur');

    const tailMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: getSharedTailGradientTexture(),
      normalMap: skinB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: skinB?.roughnessMap ?? null,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.62,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xfff0e8),
      envMapIntensity: 0.36,
    });
    applyPainterlyShading(tailMat, 'fur');

    // Soft tiny fur tuft collar hides the tail root seamlessly against the plush body
    const tuftGeo = new THREE.SphereGeometry(0.082, 12, 10);
    const tuft = new THREE.Mesh(tuftGeo, tuftMat);
    tuft.scale.set(1.18, 0.96, 0.92);
    tuft.position.set(0, 0.0, 0.072);
    tuft.castShadow = true;
    pivot.add(tuft);

    // Compact, gracefully tapered little curled tail (peeks only ~0.18 units behind the rump!)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.01, 0.14),
      new THREE.Vector3(0.05, 0.08, 0.245),
      new THREE.Vector3(0.11, 0.195, 0.27),
      new THREE.Vector3(0.08, 0.295, 0.205),
      new THREE.Vector3(0.02, 0.305, 0.135),
    ]);
    const tailGeo = createTaperedTubeGeometry(
      curve,
      20,
      10,
      (t) => 0.044 * Math.pow(1 - t, 1.35) + 0.012,
      true,
    );
    const tailMesh = new THREE.Mesh(tailGeo, tailMat);
    tailMesh.castShadow = true;
    tailMesh.receiveShadow = true;
    pivot.add(tailMesh);

    parentTarget.add(pivot);
    this.glbTailPivot = pivot;
  }

  /**
   * Adds hand-painted multi-layered animated-film facial craft to HeroMouse_v2.glb:
   * - Rich iris + deep pupil + warm lower glow crescent + dual/triple catchlights
   * - Delicate curved dark-brown upper eyelid lash arcs tuned per mouse personality
   * - Smooth fur-matched blinking upper eyelids
   * - Tiny moist specular highlight dot on the rosy nose tip
   * - Graceful slender curved whiskers rooted cleanly at the GLB Whisker Spots
   */
  private buildExpressiveFaceDetailsGLB(
    cloned: THREE.Group,
    headBone: THREE.Object3D | null,
    furBaseMat: THREE.Material | null,
  ): void {
    const parentTarget = headBone ?? this.modelContainer;
    cloned.updateMatrixWorld(true);
    const tempWorld = new THREE.Vector3();
    const toLocal = (gx: number, gy: number, gz: number): THREE.Vector3 => {
      tempWorld.set(gx, gy, gz);
      cloned.localToWorld(tempWorld);
      return parentTarget.worldToLocal(tempWorld.clone());
    };

    // 1. Multi-layered anime iris & catchlight discs hugging each eye's front curve
    const irisTex = getSharedEyeIrisTexture(this.personality.irisHex, this.personality.irisGlowHex);
    const irisMat = new THREE.MeshBasicMaterial({
      map: irisTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const irisGeo = new THREE.PlaneGeometry(0.285, 0.345);

    // 2. Delicate warm dark-brown upper lash arc framing each eye
    const lashMat = new THREE.MeshBasicMaterial({ color: 0x2b1714 });
    const lashGeo = new THREE.TorusGeometry(0.145, 0.017, 6, 16, Math.PI * 0.82);

    // 3. Matching-fur smooth blinking upper eyelid cap (scales vertically during blinks!)
    const lidMat =
      furBaseMat ??
      new THREE.MeshStandardMaterial({
        color: this.personality.coatHex,
        roughness: 0.96,
      });
    const lidGeo = new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);

    for (const side of [-1, 1] as const) {
      // Iris + dual/triple catchlight overlay (hidden automatically when distressed)
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.copy(toLocal(side * 0.295, 1.565, -1.078));
      iris.rotation.y = Math.PI + side * -0.18;
      iris.renderOrder = 2;
      parentTarget.add(iris);
      this.eyeSparkleMeshes.push(iris);

      // Soft curved lash arc along upper rim (slight tilt variation per mouse personality)
      const lash = new THREE.Mesh(lashGeo, lashMat);
      lash.position.copy(toLocal(side * 0.295, 1.585, -1.072));
      lash.rotation.set(0.12, Math.PI + side * -0.18, Math.PI * 0.09 + side * this.personality.lashTilt);
      lash.scale.set(0.96, 1.05, 0.65);
      parentTarget.add(lash);
      this.eyeSparkleMeshes.push(lash);

      // Blinking upper eyelid (rests barely tucked above eye; scales Y up smoothly on blink)
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.position.copy(toLocal(side * 0.29, 1.58, -0.98));
      lid.rotation.x = Math.PI * 0.44;
      lid.scale.set(0.96, 0.04, 0.72);
      parentTarget.add(lid);
      this.eyelidMeshes.push(lid);
    }

    // 4. Tiny delicate highlight glint on the rosy nose tip
    const noseGlint = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff4f2, transparent: true, opacity: 0.72 }),
    );
    noseGlint.scale.set(1.25, 0.8, 0.55);
    noseGlint.position.copy(toLocal(-0.032, 1.24, -1.288));
    parentTarget.add(noseGlint);

    // 5. Graceful slender curved whiskers rooted cleanly at the real Whisker Spots (±0.30, 1.17, -1.08)
    const whiskerGeo = createCurvedWhiskerGeometry(0.36, 0.0085, 0.045, 0.055);
    const whiskerMat = new THREE.MeshBasicMaterial({
      color: this.profile.id === 'white' ? 0x6f5e62 : 0x3b2622,
      transparent: true,
      opacity: 0.62,
    });
    const spread = this.personality.whiskerSpread;
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const tilt = (i - 1) * 0.19 * spread;
        const w = new THREE.Mesh(whiskerGeo, whiskerMat);
        w.position.copy(toLocal(side * 0.30, 1.18 - (i - 1) * 0.038, -1.08));
        w.scale.set(side * (0.95 + (i === 1 ? 0.12 : 0)), 1, 1);
        w.rotation.set(0.06, side * -0.35, tilt * side * 0.85);
        parentTarget.add(w);
      }
    }
  }

  /** Soft hand-painted rosy cheek blush pads for charming theatrical animated-character expression */
  private buildCheekBlushGLB(cloned: THREE.Group, headBone: THREE.Object3D | null): void {
    const parentTarget = headBone ?? this.modelContainer;
    cloned.updateMatrixWorld(true);
    const blushMat = new THREE.MeshBasicMaterial({
      map: getSharedCheekBlushTexture(),
      transparent: true,
      opacity: this.profile.id === 'white' ? 0.78 : 0.7,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const blushGeo = new THREE.PlaneGeometry(0.34, 0.23);
    const tempWorld = new THREE.Vector3();
    for (const side of [-1, 1] as const) {
      tempWorld.set(side * 0.56, 1.32, -1.04);
      cloned.localToWorld(tempWorld);
      const blush = new THREE.Mesh(blushGeo, blushMat);
      blush.position.copy(parentTarget.worldToLocal(tempWorld.clone()));
      blush.rotation.y = Math.PI + side * -0.52;
      parentTarget.add(blush);
    }
  }

  private buildDistressFaceGLB(cloned: THREE.Group, headBone: THREE.Object3D | null): void {
    // Place sad/pained overlay precisely onto the HeroMouse_v2.glb front face
    // Face rest coords (unscaled GLB): Eyes (±0.29, 1.56, -1.08), Smile (0, 1.05, -1.21)
    const parentTarget = headBone ?? this.modelContainer;
    cloned.updateMatrixWorld(true);
    const group = new THREE.Group();
    group.name = 'mouse_distress_face';
    group.visible = false;

    const browMat = new THREE.MeshBasicMaterial({ color: 0x261614 });
    const winceMat = new THREE.MeshBasicMaterial({ color: 0x1e1110 });
    const frownMat = new THREE.MeshBasicMaterial({ color: 0x5c1a24 });
    const tearMat = new THREE.MeshPhysicalMaterial({
      color: 0x9de6ff,
      emissive: 0x4cc3f0,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.9,
      roughness: 0.08,
      clearcoat: 1.0,
    });

    // Helper: add a tiny mesh at GLB-rest coordinates transformed into parentTarget's local frame
    const tempWorld = new THREE.Vector3();
    const toLocal = (gx: number, gy: number, gz: number): THREE.Vector3 => {
      tempWorld.set(gx, gy, gz);
      cloned.localToWorld(tempWorld);
      return parentTarget.worldToLocal(tempWorld.clone());
    };

    // Drooping sorrowful ハの字 eyebrows above each eye
    for (const side of [-1, 1] as const) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.06), browMat);
      brow.position.copy(toLocal(side * 0.28, 1.82, -1.08));
      brow.rotation.z = side * -0.46; // sloped down outward = pleading/sad!
      group.add(brow);

      // Squeezed-shut pained ＞ ＜ eye wince bars
      const wTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.07), winceMat);
      wTop.position.copy(toLocal(side * 0.29, 1.61, -1.11));
      wTop.rotation.z = side * 0.36;
      group.add(wTop);

      const wBot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.07), winceMat);
      wBot.position.copy(toLocal(side * 0.29, 1.50, -1.11));
      wBot.rotation.z = side * -0.36;
      group.add(wBot);

      // Glistening teardrop swelling below each outer eye corner
      const tear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), tearMat);
      tear.scale.set(0.85, 1.38, 0.72);
      tear.position.copy(toLocal(side * 0.42, 1.40, -1.09));
      tear.userData.baseY = tear.position.y;
      group.add(tear);
      this.tearMeshes.push(tear);
    }

    // Downturned trembling sad frown mouth over smile area
    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.036, 8, 16, Math.PI), frownMat);
    frown.position.copy(toLocal(0, 0.99, -1.24));
    group.add(frown);

    // Match scale when attached under a bone vs container
    parentTarget.add(group);
    this.distressGroup = group;
  }

  private buildCostumeAnchorsGLB(
    cloned: THREE.Group,
    headBone: THREE.Object3D | null,
    bodyBone: THREE.Object3D | null,
    leftLegBone: THREE.Object3D | null,
    rightLegBone: THREE.Object3D | null,
  ): void {
    cloned.updateMatrixWorld(true);
    const modelQuat = new THREE.Quaternion();
    cloned.getWorldQuaternion(modelQuat);

    const createAnchor = (
      parentBone: THREE.Object3D | null,
      gx: number,
      gy: number,
      gz: number,
      name: string,
    ): THREE.Group => {
      const target = parentBone ?? this.modelContainer;
      const worldPos = new THREE.Vector3(gx, gy, gz);
      cloned.localToWorld(worldPos);

      const anchor = new THREE.Group();
      anchor.name = name;
      anchor.position.copy(target.worldToLocal(worldPos));

      // Align anchor local axes with cloned model rest axes (+Y up, -Z forward)
      const parentQuat = new THREE.Quaternion();
      target.getWorldQuaternion(parentQuat);
      anchor.quaternion.copy(parentQuat.invert().multiply(modelQuat));

      // Keep scale in GLB rest units regardless of whether parent is bone or normalized root
      if (parentBone) {
        anchor.scale.setScalar(1);
      } else {
        anchor.scale.copy(cloned.scale);
      }
      target.add(anchor);
      return anchor;
    };

    // Anchors tuned from HeroMouse_v2.glb rest bounding boxes:
    // Big Round Head max Y=2.21, ears at ±0.48 -> hat perched neatly on crown
    this.hatAnchor = createAnchor(headBone, 0, 2.08, -0.32, 'costume_anchor_hat');
    // Plump Body Y=0.05..1.59 -> torso wrap around center
    this.uniformAnchor = createAnchor(bodyBone, 0, 0.72, -0.02, 'costume_anchor_uniform');
    // Left/Right Foot Y=-0.01..0.29, X=±0.32, Z=-0.22
    this.shoeLAnchor = createAnchor(leftLegBone, -0.32, 0.11, -0.22, 'costume_anchor_shoeL');
    this.shoeRAnchor = createAnchor(rightLegBone, 0.32, 0.11, -0.22, 'costume_anchor_shoeR');
  }

  public getCostume(): EquippedCostume {
    return { ...this.equippedCostume };
  }

  public setCostume(equipped: EquippedCostume): void {
    const clearAndReplace = (anchor: THREE.Group | null, next: THREE.Group | null) => {
      if (!anchor) {
        disposeCostumeObject(next);
        return;
      }
      while (anchor.children.length > 0) {
        const child = anchor.children[0];
        anchor.remove(child);
        disposeCostumeObject(child);
      }
      if (next) anchor.add(next);
    };

    if (this.equippedCostume.hat !== equipped.hat) {
      this.equippedCostume.hat = equipped.hat;
      clearAndReplace(this.hatAnchor, equipped.hat ? buildHatMesh(equipped.hat) : null);
    }
    if (this.equippedCostume.uniform !== equipped.uniform) {
      this.equippedCostume.uniform = equipped.uniform;
      clearAndReplace(
        this.uniformAnchor,
        equipped.uniform ? buildUniformMesh(equipped.uniform) : null,
      );
    }
    if (this.equippedCostume.shoes !== equipped.shoes) {
      this.equippedCostume.shoes = equipped.shoes;
      clearAndReplace(this.shoeLAnchor, equipped.shoes ? buildShoeMesh(equipped.shoes) : null);
      clearAndReplace(this.shoeRAnchor, equipped.shoes ? buildShoeMesh(equipped.shoes) : null);
    }
  }

  private buildDistressFaceProcedural(headGroup: THREE.Group): void {
    const group = new THREE.Group();
    group.name = 'mouse_distress_face_proc';
    group.visible = false;

    const browMat = new THREE.MeshBasicMaterial({ color: 0x261614 });
    const frownMat = new THREE.MeshBasicMaterial({ color: 0x5c1a24 });
    const tearMat = new THREE.MeshPhysicalMaterial({
      color: 0x9de6ff,
      emissive: 0x4cc3f0,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.9,
      roughness: 0.08,
    });

    for (const side of [-1, 1] as const) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.025), browMat);
      brow.position.set(side * 0.14, 0.14, -0.29);
      brow.rotation.z = side * -0.46;
      group.add(brow);

      const wTop = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.02, 0.025), browMat);
      wTop.position.set(side * 0.145, 0.068, -0.31);
      wTop.rotation.z = side * 0.36;
      group.add(wTop);

      const wBot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.02, 0.025), browMat);
      wBot.position.set(side * 0.145, 0.032, -0.31);
      wBot.rotation.z = side * -0.36;
      group.add(wBot);

      const tear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), tearMat);
      tear.scale.set(0.85, 1.38, 0.72);
      tear.position.set(side * 0.2, 0.0, -0.29);
      tear.userData.baseY = tear.position.y;
      group.add(tear);
      this.tearMeshes.push(tear);
    }

    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12, Math.PI), frownMat);
    frown.position.set(0, -0.13, -0.38);
    group.add(frown);

    headGroup.add(group);
    this.distressGroup = group;
  }

  public setDistressed(active: boolean): void {
    if (this.isDistressed === active) return;
    this.isDistressed = active;
    if (this.distressGroup) {
      this.distressGroup.visible = active;
    }
    for (const s of this.smileMeshes) {
      s.visible = !active;
    }
    for (const sp of this.eyeSparkleMeshes) {
      sp.visible = !active;
    }
  }

  public setAnimState(next: MouseAnimState): void {
    if (this.currentAnim === next) return;
    const prev = this.currentAnim ? this.actions[this.currentAnim] : null;
    this.currentAnim = next;
    if (!this.mixer) return;
    const nextAction = this.actions[next];
    if (!nextAction) return;
    nextAction.reset().fadeIn(0.16).play();
    if (prev && prev !== nextAction) {
      prev.fadeOut(0.16);
    }
  }

  public update(
    dt: number,
    animState: MouseAnimState,
    cheeseConfig: CheeseAttachConfig,
    baseSpeed = COURSE_CONFIG.baseOutboundSpeed,
    facingY = 0,
  ): void {
    const isRunningState = animState === 'run' || animState === 'carry';
    const hustleFreq = animState === 'carry' ? 23.5 : animState === 'run' ? 20.5 : 4.2;
    this.animTime += dt * hustleFreq;
    this.lifeTime += dt;
    if (this.isDistressed) {
      this.distressTime += dt;
    }
    this.setAnimState(animState);

    if (this.mixer) {
      const baseRate = animState === 'carry' ? 2.05 : animState === 'run' ? 1.82 : 1.0;
      const rate = isRunningState
        ? THREE.MathUtils.clamp((this.speed / Math.max(0.5, baseSpeed)) * baseRate, 1.4, 2.65)
        : 1.0;
      this.mixer.timeScale = rate;
      this.mixer.update(dt);
    }

    // Smooth carry pose blend for overhead cheese arms & bob
    const carryTarget = this.hasCheese || animState === 'carry' ? 1 : 0;
    this.carryBlend = THREE.MathUtils.damp(this.carryBlend, carryTarget, 10, dt);

    // Override GLB arm bones after mixer.update so both hands genuinely lift UP to hold cheese!
    if (
      this.leftArmBone &&
      this.rightArmBone &&
      this.carryArmLQuat &&
      this.carryArmRQuat &&
      this.carryBlend > 0.005
    ) {
      this.leftArmBone.quaternion.slerp(this.carryArmLQuat, this.carryBlend);
      this.rightArmBone.quaternion.slerp(this.carryArmRQuat, this.carryBlend);
    }

    // --- Living Secondary Motion (zero changes to physics, positions, or collisions!) ---
    const speedRatio = isRunningState ? THREE.MathUtils.clamp(this.speed / Math.max(0.5, baseSpeed), 0, 1.65) : 0;
    // Detect jump takeoff & landing squash-and-stretch impulses
    if (this.wasGrounded && !this.grounded && this.vy > 2.0) {
      this.squashY = 1.09; // energetic stretch on takeoff
      this.squashVel = 0.0;
    } else if (!this.wasGrounded && this.grounded) {
      const impact = THREE.MathUtils.clamp(Math.abs(this.lastVy) / 16.0, 0.35, 1.0);
      this.squashY = 1.0 - 0.16 * impact; // adorable soft landing squash!
      this.squashVel = 0.0;
    }
    this.wasGrounded = this.grounded;
    this.lastVy = this.vy;

    // Damped spring back to 1.0 (plus tiny soft breathing pulse while idle)
    const breatheY = !isRunningState && animState !== 'jump' ? Math.sin(this.lifeTime * 2.6 + this.personality.blinkPhase) * 0.016 : 0;
    const springK = 140.0;
    const dampC = 14.0;
    const force = (1.0 - this.squashY) * springK - this.squashVel * dampC;
    this.squashVel += force * Math.min(dt, 0.05);
    this.squashY = THREE.MathUtils.clamp(this.squashY + this.squashVel * Math.min(dt, 0.05), 0.78, 1.15);
    const invSqrtS = 1.0 / Math.sqrt(Math.max(0.65, this.squashY));
    const finalSY = this.squashY + breatheY;
    const finalSX = invSqrtS * (1.0 - breatheY * 0.4);
    const [pSX, pSY, pSZ] = this.personality.bodyScale;
    this.modelContainer.scale.set(pSX * finalSX, pSY * finalSY, pSZ * finalSX);

    // Secondary additive ear flop & lag (unique resting angle + springy running bounce per mouse!)
    const targetEarX =
      this.personality.earPitchBack +
      (this.isDistressed
        ? 0.36
        : !this.grounded
          ? THREE.MathUtils.clamp(-this.vy * 0.022, -0.22, 0.24)
          : isRunningState
            ? Math.sin(this.animTime - 0.55) * 0.16 * this.personality.earBobMult + speedRatio * 0.08
            : Math.sin(this.lifeTime * 2.1 + this.personality.blinkPhase) * 0.04);
    const targetEarZ = this.laneRoll * 0.55;
    this.earLagX = THREE.MathUtils.damp(this.earLagX, targetEarX, 11, dt);
    this.earLagZ = THREE.MathUtils.damp(this.earLagZ, targetEarZ, 10, dt);

    if (this.leftEarBone) {
      _tmpEuler.set(this.earLagX, 0, this.personality.earRollOut + this.earLagZ);
      _tmpQuat.setFromEuler(_tmpEuler);
      this.leftEarBone.quaternion.multiply(_tmpQuat);
    }
    if (this.rightEarBone) {
      _tmpEuler.set(
        this.earLagX + (isRunningState ? Math.cos(this.animTime - 0.4) * 0.04 : 0),
        0,
        -this.personality.earRollOut + this.earLagZ,
      );
      _tmpQuat.setFromEuler(_tmpEuler);
      this.rightEarBone.quaternion.multiply(_tmpQuat);
    }

    // Subtle charming head tilt on idle/turn/celebrate
    if (this.headBoneRef) {
      const headTiltZ =
        this.laneRoll * -0.26 +
        (animState === 'celebrate'
          ? Math.sin(this.lifeTime * 5.2) * 0.12
          : !isRunningState
            ? Math.sin(this.lifeTime * 1.45 + this.personality.blinkPhase) * 0.06
            : 0);
      const headNodX = this.isDistressed ? -0.14 : isRunningState ? -speedRatio * 0.04 : 0;
      _tmpEuler.set(headNodX, 0, headTiltZ);
      _tmpQuat.setFromEuler(_tmpEuler);
      this.headBoneRef.quaternion.multiply(_tmpQuat);
    }

    // Gentle inertial sway on the cute curled GLB replacement tail (settles gracefully when stopped!)
    if (this.glbTailPivot) {
      const wagSpeed = isRunningState ? 1.25 * this.personality.tailWagMult : animState === 'celebrate' ? 1.65 : 0.6;
      const wagAmp = isRunningState ? 0.34 : animState === 'celebrate' ? 0.42 : 0.14;
      const targetYaw = Math.sin(this.animTime * wagSpeed - 0.45) * wagAmp - this.laneRoll * 1.25;
      const targetPitch = !this.grounded
        ? THREE.MathUtils.clamp(-this.vy * 0.028, -0.28, 0.25)
        : (1.0 - this.squashY) * 0.8 + Math.cos(this.animTime * wagSpeed) * 0.07;
      this.tailYaw = THREE.MathUtils.damp(this.tailYaw, targetYaw, 9, dt);
      this.tailPitch = THREE.MathUtils.damp(this.tailPitch, targetPitch, 9, dt);
      this.glbTailPivot.rotation.set(this.tailPitch, this.tailYaw, 0);
    }

    // Natural staggered cute eye blink (hidden automatically when distressed)
    if (this.eyelidMeshes.length > 0 && !this.isDistressed) {
      const cycle = (this.lifeTime + this.personality.blinkPhase) % this.personality.blinkPeriod;
      const blinkDur = 0.15;
      const blinkAmt = cycle < blinkDur ? Math.sin((cycle / blinkDur) * Math.PI) : 0;
      const lidScaleY = 0.04 + blinkAmt * 0.96;
      for (const lid of this.eyelidMeshes) {
        lid.visible = blinkAmt > 0.02;
        lid.scale.y = lidScaleY;
      }
    } else if (this.isDistressed) {
      for (const lid of this.eyelidMeshes) lid.visible = false;
    }

    if (this.rig) {
      const s = Math.sin(this.animTime);
      const c = Math.cos(this.animTime);
      const isRunning = isRunningState;

      if (isRunning) {
        this.rig.bodyGroup.position.y = 0.56 + Math.abs(s) * 0.22;
        this.rig.bodyGroup.rotation.x = 0.22 - this.carryBlend * 0.08 + c * 0.08;
        this.rig.bodyGroup.rotation.z = s * 0.07;
        this.rig.legL.rotation.x = s * 1.18;
        this.rig.legR.rotation.x = -s * 1.18;
        this.rig.tailGroup.rotation.y = Math.sin(this.animTime * 1.15) * 0.65;
        this.rig.earL.rotation.x = Math.PI / 2 - 0.26 + Math.abs(s) * 0.24;
        this.rig.earR.rotation.x = Math.PI / 2 - 0.26 + Math.abs(c) * 0.24;
      } else if (animState === 'jump') {
        this.rig.bodyGroup.position.y = 0.62;
        this.rig.bodyGroup.rotation.x = -0.18;
        this.rig.bodyGroup.rotation.z = 0;
        this.rig.legL.rotation.x = 0.65;
        this.rig.legR.rotation.x = -0.45;
        this.rig.tailGroup.rotation.x = -0.35;
      } else if (animState === 'celebrate') {
        this.rig.bodyGroup.position.y = 0.56 + Math.abs(Math.sin(this.animTime * 1.6)) * 0.34;
        this.rig.bodyGroup.rotation.x = -0.08;
        this.rig.bodyGroup.rotation.y = Math.sin(this.animTime * 0.8) * 0.3;
        this.rig.bodyGroup.rotation.z = 0;
        this.rig.legL.rotation.x = Math.sin(this.animTime * 1.6) * 0.4;
        this.rig.legR.rotation.x = -Math.sin(this.animTime * 1.6) * 0.4;
      } else {
        this.rig.bodyGroup.position.y = 0.56 + s * 0.025;
        this.rig.bodyGroup.rotation.x = 0;
        this.rig.bodyGroup.rotation.y = 0;
        this.rig.bodyGroup.rotation.z = 0;
        this.rig.legL.rotation.x = 0;
        this.rig.legR.rotation.x = 0;
        this.rig.tailGroup.rotation.y = Math.sin(this.animTime * 0.55) * 0.25;
      }

      if (this.isDistressed) {
        // Droop ears flat in fear & recoil head slightly back
        this.rig.earL.rotation.x = Math.PI / 2 + 0.45;
        this.rig.earR.rotation.x = Math.PI / 2 + 0.45;
        this.rig.headGroup.rotation.x = -0.22 + Math.sin(this.distressTime * 36) * 0.06;
      } else {
        this.rig.headGroup.rotation.x = 0;
      }

      // Arms smoothly raise overhead to cradle Cheese_v1.glb!
      const runArmL = isRunning ? -s * 1.05 : 0;
      const runArmR = isRunning ? s * 1.05 : 0;
      const carryArmX = Math.PI - 0.36 + (isRunning ? Math.abs(s) * 0.14 : 0);
      const celebrateArmX = Math.PI - 0.2 + Math.sin(this.animTime * 2) * 0.22;

      if (animState === 'celebrate') {
        this.rig.armL.rotation.x = THREE.MathUtils.damp(this.rig.armL.rotation.x, celebrateArmX, 12, dt);
        this.rig.armR.rotation.x = THREE.MathUtils.damp(this.rig.armR.rotation.x, celebrateArmX, 12, dt);
        this.rig.armL.rotation.z = -0.22;
        this.rig.armR.rotation.z = 0.22;
      } else {
        this.rig.armL.rotation.x = THREE.MathUtils.lerp(runArmL, carryArmX, this.carryBlend);
        this.rig.armR.rotation.x = THREE.MathUtils.lerp(runArmR, carryArmX, this.carryBlend);
        this.rig.armL.rotation.z = THREE.MathUtils.lerp(0.18, -0.34, this.carryBlend);
        this.rig.armR.rotation.z = THREE.MathUtils.lerp(-0.18, 0.34, this.carryBlend);
      }
    }

    // Animate trembling tear droplets when distressed
    if (this.isDistressed) {
      const pulse = 1 + Math.sin(this.distressTime * 28) * 0.14;
      for (const tear of this.tearMeshes) {
        const baseY = (tear.userData.baseY as number) ?? tear.position.y;
        const drip = (this.distressTime * 0.18) % 0.16;
        tear.position.y = baseY - drip;
        tear.scale.set(0.85 * pulse, 1.38 * pulse, 0.72);
      }
    }

    // Update position & squash/stretch/lane bank + frantic hustle & distressed shudder!
    this.root.position.set(this.x, this.y, this.z);
    const zSign = Math.cos(facingY) >= 0 ? 1 : -1;
    const trembleX = this.isDistressed ? Math.sin(this.distressTime * 52) * 0.065 : 0;
    this.modelContainer.position.x = trembleX;

    // Smooth damped sprint forward lean & natural stop settle!
    const targetLean = this.isDistressed
      ? -0.2
      : isRunningState
        ? (0.06 + speedRatio * 0.075 - this.carryBlend * 0.03) * zSign
        : animState === 'jump'
          ? THREE.MathUtils.clamp(-this.vy * 0.012, -0.14, 0.14) * zSign
          : 0;
    this.smoothLean = THREE.MathUtils.damp(this.smoothLean, targetLean, 9.5, dt);

    if (animState === 'celebrate') {
      // Triumphant joyful victory hop + proud sway (works vividly for both GLB & procedural mice!)
      const hop = Math.abs(Math.sin(this.animTime * 1.35)) * 0.34;
      this.modelContainer.position.y = hop;
      this.modelContainer.rotation.x = this.smoothLean * 0.25;
      this.modelContainer.rotation.z = Math.sin(this.animTime * 0.9) * 0.085;
      this.modelContainer.rotation.y = facingY + Math.sin(this.animTime * 0.68) * 0.24;
    } else if (isRunningState) {
      // Energetic scurrying vertical bounce + smooth acceleration forward lean + hustle wiggle!
      const bobAmp = animState === 'carry' ? 0.135 : 0.115;
      this.modelContainer.position.y = Math.abs(Math.sin(this.animTime)) * bobAmp * (0.7 + 0.3 * speedRatio);
      this.modelContainer.rotation.x = this.smoothLean;
      this.modelContainer.rotation.z =
        this.laneRoll * zSign + Math.sin(this.animTime * 0.95) * (this.isDistressed ? 0.095 : 0.048);
      if (this.bumpTimer > 0) {
        this.modelContainer.rotation.y = facingY + Math.sin(this.bumpTimer * 32) * 0.28;
      } else {
        this.modelContainer.rotation.y = THREE.MathUtils.damp(this.modelContainer.rotation.y, facingY, 14, dt);
      }
    } else {
      this.modelContainer.position.y = THREE.MathUtils.damp(this.modelContainer.position.y, 0, 12, dt);
      this.modelContainer.rotation.x = this.smoothLean;
      this.modelContainer.rotation.z = this.laneRoll * zSign;
      if (this.bumpTimer > 0) {
        this.modelContainer.rotation.y = facingY + Math.sin(this.bumpTimer * 32) * 0.28;
      } else {
        this.modelContainer.rotation.y = THREE.MathUtils.damp(this.modelContainer.rotation.y, facingY, 12, dt);
      }
    }

    // Physically grounded contact shadow: crisp & dark at y=0, softens & widens smoothly with height
    this.shadowMesh.position.y = 0.03 - this.y;
    const heightRatio = THREE.MathUtils.clamp(this.y / 4.2, 0, 1);
    const shadowScale = 1 + heightRatio * 0.45;
    this.shadowMesh.scale.setScalar(shadowScale);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity =
      0.66 * (1 - heightRatio * 0.72);

    // Position the separate cheese anchor directly above head & raised hands
    const bob = Math.sin(this.animTime) * cheeseConfig.bobAmplitude * (animState === 'run' || animState === 'carry' ? 1 : 0.4);
    this.cheeseAnchor.position.set(
      cheeseConfig.offsetX * zSign,
      cheeseConfig.offsetY + bob,
      cheeseConfig.offsetZ * zSign,
    );
    this.cheeseAnchor.rotation.set(
      cheeseConfig.tiltX * zSign,
      facingY + (this.hasCheese ? Math.sin(this.animTime * 0.35) * 0.08 : 0),
      this.laneRoll * 0.7 * zSign,
    );
  }

  /**
   * Layers charming temporary poses on top of the idle/celebrate rig inside the Dress Room.
   * Zero impact on main race simulation.
   */
  public applyWardrobePose(pose: WardrobePose, progress: number, elapsed: number): void {
    // Smooth bell envelope: eases into pose quickly, holds nicely, eases back out to idle
    const env =
      progress < 0.14
        ? Math.sin((progress / 0.14) * Math.PI * 0.5)
        : progress > 0.82
          ? Math.cos(((progress - 0.82) / 0.18) * Math.PI * 0.5)
          : 1;
    const w = THREE.MathUtils.clamp(env, 0, 1);
    if (w <= 0.001) return;
    const [pSX, pSY, pSZ] = this.personality.bodyScale;

    const mulBoneEuler = (bone: THREE.Bone | null, rx: number, ry: number, rz: number) => {
      if (!bone) return;
      _tmpEuler.set(rx, ry, rz);
      _tmpQuat.setFromEuler(_tmpEuler);
      bone.quaternion.multiply(_tmpQuat);
    };

    if (pose === 'wave') {
      // Raise right paw high and wave cheerfully with a sweet head tilt
      if (this.rightArmBone && this.carryArmRQuat) {
        this.rightArmBone.quaternion.slerp(this.carryArmRQuat, w * 0.96);
        mulBoneEuler(this.rightArmBone, 0, 0, Math.sin(elapsed * 11) * 0.36 * w);
      }
      if (this.leftArmBone) {
        mulBoneEuler(this.leftArmBone, -0.18 * w, 0, 0.22 * w);
      }
      mulBoneEuler(this.headBoneRef, -0.05 * w, 0.08 * w, 0.22 * w + Math.sin(elapsed * 6) * 0.04 * w);
      mulBoneEuler(this.leftEarBone, 0, 0, -0.14 * w);
      mulBoneEuler(this.rightEarBone, 0, 0, 0.18 * w + Math.sin(elapsed * 11) * 0.08 * w);
      this.modelContainer.rotation.z += 0.06 * w;
      if (this.glbTailPivot) this.glbTailPivot.rotation.y += Math.sin(elapsed * 9) * 0.28 * w;
    } else if (pose === 'cheer') {
      // Both paws up in a joyful banzai cheer + buoyant bounce!
      if (this.leftArmBone && this.carryArmLQuat) {
        this.leftArmBone.quaternion.slerp(this.carryArmLQuat, w * 0.98);
        mulBoneEuler(this.leftArmBone, Math.sin(elapsed * 10) * 0.16 * w, 0, -0.14 * w);
      }
      if (this.rightArmBone && this.carryArmRQuat) {
        this.rightArmBone.quaternion.slerp(this.carryArmRQuat, w * 0.98);
        mulBoneEuler(this.rightArmBone, -Math.sin(elapsed * 10) * 0.16 * w, 0, 0.14 * w);
      }
      mulBoneEuler(this.headBoneRef, -0.14 * w, 0, Math.sin(elapsed * 7) * 0.08 * w);
      mulBoneEuler(this.leftEarBone, -0.12 * w, 0, -0.18 * w);
      mulBoneEuler(this.rightEarBone, -0.12 * w, 0, 0.18 * w);
      const bounce = Math.abs(Math.sin(progress * Math.PI * 2)) * 0.22 * w;
      this.modelContainer.position.y += bounce;
      this.modelContainer.scale.set(
        pSX * (1 - bounce * 0.18),
        pSY * (1 + bounce * 0.25),
        pSZ * (1 - bounce * 0.18),
      );
      if (this.glbTailPivot) this.glbTailPivot.rotation.y += Math.sin(elapsed * 13) * 0.35 * w;
    } else if (pose === 'shy') {
      // Cute bashful head tilt, tucked ears & tiny side-to-side wiggle
      if (this.leftArmBone && this.carryArmLQuat) {
        this.leftArmBone.quaternion.slerp(this.carryArmLQuat, w * 0.36);
        mulBoneEuler(this.leftArmBone, 0.22 * w, 0, 0.28 * w);
      }
      if (this.rightArmBone && this.carryArmRQuat) {
        this.rightArmBone.quaternion.slerp(this.carryArmRQuat, w * 0.36);
        mulBoneEuler(this.rightArmBone, 0.22 * w, 0, -0.28 * w);
      }
      const wiggle = Math.sin(elapsed * 6.5) * 0.09 * w;
      mulBoneEuler(this.headBoneRef, 0.16 * w, wiggle * 1.4, -0.26 * w + wiggle * 0.4);
      mulBoneEuler(this.leftEarBone, 0.22 * w, 0, -0.26 * w);
      mulBoneEuler(this.rightEarBone, 0.22 * w, 0, 0.26 * w);
      this.modelContainer.rotation.z += wiggle * 0.7;
      this.modelContainer.position.y -= 0.04 * w;
    } else if (pose === 'cool') {
      // Confident 3/4 fashion hero pose
      if (this.rightArmBone && this.carryArmRQuat) {
        this.rightArmBone.quaternion.slerp(this.carryArmRQuat, w * 0.85);
        mulBoneEuler(this.rightArmBone, 0.18 * w, 0, 0.28 * w);
      }
      if (this.leftArmBone) {
        mulBoneEuler(this.leftArmBone, 0.1 * w, 0, -0.34 * w);
      }
      this.modelContainer.rotation.y += 0.44 * w;
      this.modelContainer.rotation.x -= 0.05 * w;
      mulBoneEuler(this.headBoneRef, -0.1 * w, -0.38 * w, 0.09 * w);
      mulBoneEuler(this.leftEarBone, -0.06 * w, 0, -0.08 * w);
      mulBoneEuler(this.rightEarBone, -0.06 * w, 0, 0.08 * w);
      const tall = 1 + 0.05 * w;
      this.modelContainer.scale.set(
        pSX * (1 - 0.02 * w),
        pSY * tall,
        pSZ * (1 - 0.02 * w),
      );
    } else if (pose === 'spin') {
      // Graceful 360-degree showcase spin with arms slightly flared
      const spinEase = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      this.modelContainer.rotation.y += spinEase * Math.PI * 2;
      if (this.leftArmBone && this.carryArmLQuat) {
        this.leftArmBone.quaternion.slerp(this.carryArmLQuat, w * 0.55);
      }
      if (this.rightArmBone && this.carryArmRQuat) {
        this.rightArmBone.quaternion.slerp(this.carryArmRQuat, w * 0.55);
      }
      mulBoneEuler(this.leftEarBone, 0.14 * w, 0, -0.18 * w);
      mulBoneEuler(this.rightEarBone, 0.14 * w, 0, 0.18 * w);
      this.modelContainer.position.y += Math.sin(progress * Math.PI) * 0.18;
    } else if (pose === 'hop') {
      // Energetic double hop with squash & stretch and bouncy ears!
      const hPhase = Math.abs(Math.sin(progress * Math.PI * 2));
      const jumpY = hPhase * 0.36;
      this.modelContainer.position.y += jumpY;
      const stretch = 1 + (hPhase - 0.3) * 0.16 * w;
      const squash = 1 / Math.sqrt(Math.max(0.75, stretch));
      this.modelContainer.scale.set(
        pSX * squash,
        pSY * stretch,
        pSZ * squash,
      );
      if (this.leftArmBone && this.carryArmLQuat) {
        this.leftArmBone.quaternion.slerp(this.carryArmLQuat, hPhase * 0.78 * w);
      }
      if (this.rightArmBone && this.carryArmRQuat) {
        this.rightArmBone.quaternion.slerp(this.carryArmRQuat, hPhase * 0.78 * w);
      }
      mulBoneEuler(this.leftEarBone, (0.28 - hPhase * 0.5) * w, 0, -0.16 * w);
      mulBoneEuler(this.rightEarBone, (0.28 - hPhase * 0.5) * w, 0, 0.16 * w);
      mulBoneEuler(this.headBoneRef, -hPhase * 0.1 * w, 0, Math.sin(progress * Math.PI * 2) * 0.08 * w);
    }
  }

  public resetForRun(laneIdx: number, z: number): void {
    this.laneIndex = laneIdx;
    this.offsetX = COURSE_CONFIG.laneX[laneIdx];
    this.targetOffsetX = this.offsetX;
    this.x = this.offsetX;
    this.y = 0;
    this.z = z;
    this.vy = 0;
    this.grounded = true;
    this.progress = 0;
    this.speed = COURSE_CONFIG.baseOutboundSpeed * this.profile.baseSpeedFactor;
    this.hasCheese = false;
    this.finishedReturn = false;
    this.bumpTimer = 0;
    this.bumpCooldown = 0;
    this.boostTimer = 0;
    this.boostFactor = 1.0;
    this.boostCooldown = 0;
    this.slowTimer = 0;
    this.slowCooldown = 0;
    this.jumpCooldown = 0;
    this.cheeseClaimOrder = 0;
    this.finishOrder = 0;
    this.eaten = false;
    this.eatenTimer = 0;
    this.distressTime = 0;
    this.setDistressed(false);
    this.laneRoll = 0;
    this.carryBlend = 0;
    this.wasGrounded = true;
    this.lastVy = 0;
    this.squashY = 1.0;
    this.squashVel = 0;
    this.smoothLean = 0;
    this.earLagX = 0;
    this.earLagZ = 0;
    this.tailYaw = 0;
    this.tailPitch = 0;
    this.root.visible = true;
    this.root.scale.setScalar(1);
    this.modelContainer.position.set(0, 0, 0);
    this.modelContainer.rotation.set(0, 0, 0);
    this.root.position.set(this.x, this.y, this.z);
  }
}
