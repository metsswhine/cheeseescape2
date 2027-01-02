import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createCheeseWedgeGeometry, createSculptedPedestalGeometry } from './geometryCraft';
import { applyPainterlyShading, enhanceGLBMaterials, type PBRLibrary } from './pbrLibrary';
import type { CheeseAttachConfig } from './types';

/**
 * Builds a single standalone cheese mesh (Cheese_v1.glb when loaded,
 * or a richly sculpted Swiss cheese wedge stand-in when absent).
 */
export function createStandaloneCheeseObject(
  cheeseGLTF: GLTF | null,
  cheeseSkinTex: THREE.CanvasTexture,
  targetSize = 0.85,
  pbr?: PBRLibrary,
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = 'cheese_item_instance';

  if (cheeseGLTF) {
    const clone = cheeseGLTF.scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetSize / maxDim;
    clone.scale.setScalar(scale);
    clone.position.set(
      -center.x * scale,
      -box.min.y * scale,
      -center.z * scale,
    );
    if (pbr) {
      enhanceGLBMaterials(clone, pbr);
    }
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    wrapper.add(clone);
    return wrapper;
  }

  // Sculpted Swiss Cheese Wedge with curved rind & generous chamfered bevels
  const extrudeGeo = createCheeseWedgeGeometry(0.46, 6);

  const cheeseB = pbr?.bundles.cheese;
  const cheeseMat = new THREE.MeshPhysicalMaterial({
    color: 0xffce38,
    map: cheeseSkinTex,
    normalMap: cheeseB?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: cheeseB?.roughnessMap ?? null,
    aoMap: cheeseB?.aoMap ?? null,
    aoMapIntensity: 0.52,
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.44,
    sheen: 0.4,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xffe17a),
    emissive: 0x3b2100,
    emissiveIntensity: 0.08,
  });
  applyPainterlyShading(cheeseMat, 'default');

  const wedge = new THREE.Mesh(extrudeGeo, cheeseMat);
  wedge.castShadow = true;
  wedge.receiveShadow = true;
  wedge.position.y = 0.28;
  wedge.scale.setScalar(targetSize);
  wrapper.add(wedge);

  // Subtle recessed sculpted holes on side
  const holeMat = new THREE.MeshStandardMaterial({
    color: 0xb96900,
    normalMap: cheeseB?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.84,
  });
  applyPainterlyShading(holeMat, 'default');
  const holeOffsets: [number, number, number, number][] = [
    [-0.18, 0.26, 0.24, 0.08],
    [0.14, 0.32, 0.22, 0.06],
    [-0.08, 0.22, -0.22, 0.075],
    [0.2, 0.39, -0.02, 0.055],
  ];
  for (const [hx, hy, hz, hr] of holeOffsets) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(hr * targetSize, 16, 12), holeMat);
    h.scale.set(1.0, 0.48, 1.0);
    h.position.set(hx * targetSize, hy * targetSize, hz * targetSize);
    wrapper.add(h);
  }

  return wrapper;
}

/**
 * Manages the Giant Goal Cheese Monument at the end of the outbound run
 * AND the independent carried cheeses attached only after pickup.
 */
export class CheeseSystem {
  private cheeseGLTF: GLTF | null;
  private courseCheeseTemplate: THREE.Group | null = null;
  private cheeseSkinTex: THREE.CanvasTexture;
  private pbr?: PBRLibrary;
  private attached = new Map<string, THREE.Group>();
  public readonly goalMonument: THREE.Group;
  private monumentCheese: THREE.Group;
  private monumentGlowRing: THREE.Mesh;

  constructor(cheeseGLTF: GLTF | null, cheeseSkinTex: THREE.CanvasTexture, pbr?: PBRLibrary) {
    this.cheeseGLTF = cheeseGLTF;
    this.cheeseSkinTex = cheeseSkinTex;
    this.pbr = pbr;

    this.goalMonument = new THREE.Group();
    this.goalMonument.name = 'giant_goal_cheese';

    // Veined Carrara marble & brushed aged brass pedestal
    const marbleB = pbr?.bundles.marble;
    const brassB = pbr?.bundles.metalAged;
    const pedestalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0e5d2,
      map: marbleB?.map ?? null,
      normalMap: marbleB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: marbleB?.roughnessMap ?? null,
      aoMap: marbleB?.aoMap ?? null,
      aoMapIntensity: 0.4,
      roughness: 0.38,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a134,
      map: brassB?.map ?? null,
      normalMap: brassB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: brassB?.roughnessMap ?? null,
      aoMap: brassB?.aoMap ?? null,
      aoMapIntensity: 0.4,
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 1.28,
    });
    applyPainterlyShading(pedestalMat, 'default');
    applyPainterlyShading(brassMat, 'metal');
    const base = new THREE.Mesh(createSculptedPedestalGeometry(4.6, 5.38, 0.85, 48), pedestalMat);
    base.position.y = 0;
    base.castShadow = true;
    base.receiveShadow = true;
    this.goalMonument.add(base);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(4.78, 0.12, 16, 56), brassMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.78;
    this.goalMonument.add(trim);

    const lowerTrim = new THREE.Mesh(new THREE.TorusGeometry(5.16, 0.09, 14, 56), brassMat);
    lowerTrim.rotation.x = Math.PI / 2;
    lowerTrim.position.y = 0.2;
    this.goalMonument.add(lowerTrim);

    this.monumentCheese = createStandaloneCheeseObject(cheeseGLTF, cheeseSkinTex, 4.4, pbr);
    this.monumentCheese.position.y = 1.45;
    this.goalMonument.add(this.monumentCheese);

    // Warm golden floor halo
    const ringGeo = new THREE.RingGeometry(4.9, 5.55, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd24d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    this.monumentGlowRing = new THREE.Mesh(ringGeo, ringMat);
    this.monumentGlowRing.position.y = 0.06;
    this.goalMonument.add(this.monumentGlowRing);
  }

  public setCourseCheeseTemplate(template: THREE.Group | undefined): void {
    this.courseCheeseTemplate = template ?? null;
  }

  public swapCheeseGLTF(nextGLTF: GLTF | null): void {
    this.cheeseGLTF = nextGLTF;
    // Rebuild monument cheese
    this.goalMonument.remove(this.monumentCheese);
    this.monumentCheese = createStandaloneCheeseObject(this.cheeseGLTF, this.cheeseSkinTex, 4.4, this.pbr);
    this.monumentCheese.position.y = 1.45;
    this.goalMonument.add(this.monumentCheese);
  }

  public attachCheeseToMouse(
    mouseId: string,
    anchor: THREE.Group,
    config: CheeseAttachConfig,
  ): void {
    if (this.attached.has(mouseId)) return;
    let cheese: THREE.Group;
    if (this.cheeseGLTF) {
      cheese = createStandaloneCheeseObject(this.cheeseGLTF, this.cheeseSkinTex, 1.0, this.pbr);
    } else if (this.courseCheeseTemplate) {
      // Reuse the Blender Grand Golden Cheese mesh from MouseKitchenCourse_v2.glb
      // normalized to 1.0 width while Cheese_v1.glb is empty/pending re-export!
      const clone = this.courseCheeseTemplate.clone(true);
      clone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(clone);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const s = 1.05 / maxDim;
      clone.scale.setScalar(s);
      if (this.pbr) {
        enhanceGLBMaterials(clone, this.pbr);
      }
      cheese = new THREE.Group();
      cheese.add(clone);
    } else {
      cheese = createStandaloneCheeseObject(null, this.cheeseSkinTex, 1.0, this.pbr);
    }
    cheese.scale.setScalar(config.scale);
    anchor.add(cheese);
    this.attached.set(mouseId, cheese);
  }

  public applyConfig(config: CheeseAttachConfig): void {
    this.attached.forEach((cheese) => {
      cheese.scale.setScalar(config.scale);
    });
  }

  public detachCheeseFromMouse(mouseId: string): void {
    const cheese = this.attached.get(mouseId);
    if (!cheese) return;
    if (cheese.parent) cheese.parent.remove(cheese);
    this.attached.delete(mouseId);
  }

  public clearAllCarried(): void {
    this.attached.forEach((cheese) => {
      if (cheese.parent) cheese.parent.remove(cheese);
    });
    this.attached.clear();
  }

  public update(elapsed: number): void {
    this.monumentCheese.rotation.y = elapsed * 0.65;
    this.monumentCheese.position.y = 1.55 + Math.sin(elapsed * 2.2) * 0.3;
    const pulse = 1 + Math.sin(elapsed * 3.1) * 0.06;
    this.monumentGlowRing.scale.setScalar(pulse);
  }
}
