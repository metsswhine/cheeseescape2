import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { EXPECTED_MODELS, STAGE_CONFIGS } from './config';
import type { ModelInspection, ModelSlot } from './types';

export interface LoadedGLBAssets {
  course: GLTF | null;
  courseLiving: GLTF | null;
  courseKitchen2: GLTF | null;
  mouse: GLTF | null;
  cheese: GLTF | null;
  inspections: Record<ModelSlot, ModelInspection>;
  livingInspection: ModelInspection;
  kitchen2Inspection: ModelInspection;
}

const OBSTACLE_KEYWORDS: Record<string, string[]> = {
  spoon: ['spoon', 'スプーン'],
  cup: ['cup', 'mug', 'カップ', 'マグ'],
  tomato: ['tomato', 'トマト'],
  conveyor: ['conveyor', 'belt', 'コンベア'],
  cheeseRoller: ['roller', 'cheese_roller', 'rollingpin', 'ローラー'],
  hammer: ['hammer', 'mallet', 'ハンマー'],
  cheeseRiver: ['river', 'cheese_river', 'fondue', 'チーズの川', '川'],
  platform: ['platform', 'board', 'cookie', '足場', 'まな板'],
  spring: ['spring', 'bounce', 'pad', 'バネ'],
  fan: ['fan', 'vent', 'blower', 'ファン'],
};

function createEmptyInspection(slot: ModelSlot): ModelInspection {
  return {
    slot,
    expectedFilename: EXPECTED_MODELS[slot].filename,
    status: 'loading',
    sourceLabel: '検索中...',
  };
}

/**
 * Inspects a loaded GLTF scene for dimensions, origin offset, orientation,
 * materials, animations, and kitchen obstacle node names.
 */
export function inspectGLTF(slot: ModelSlot, gltf: GLTF, sourceLabel: string): ModelInspection {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let meshCount = 0;
  const matSet = new Set<THREE.Material>();
  const detectedObstacles: Record<string, number> = {};

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      meshCount += 1;
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => matSet.add(m));
      } else if (mesh.material) {
        matSet.add(mesh.material);
      }
    }
    if (slot === 'course' && obj.name) {
      const lower = obj.name.toLowerCase();
      for (const [kind, keys] of Object.entries(OBSTACLE_KEYWORDS)) {
        if (keys.some((k) => lower.includes(k))) {
          detectedObstacles[kind] = (detectedObstacles[kind] ?? 0) + 1;
          break;
        }
      }
    }
  });

  // Determine dominant length axis for course models
  let detectedForwardAxis: string | undefined;
  if (slot === 'course') {
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim === size.y && size.y > size.z * 1.15) {
      detectedForwardAxis = '+Y（Blender標準）→ ゲーム内で -Z に自動補正';
    } else if (maxDim === size.z) {
      const startMarker = root.getObjectByName('START Floor Marker') ?? root.getObjectByName('START_Floor_Marker');
      const cheeseMarker = root.getObjectByName('CHEESE ZONE Floor Marker') ?? root.getObjectByName('Grand Golden Cheese');
      if (startMarker && cheeseMarker && cheeseMarker.position.z < startMarker.position.z) {
        detectedForwardAxis = '-Z（Three.js標準・補正不要）';
      } else {
        detectedForwardAxis = '-Z（Three.js標準）';
      }
    } else {
      detectedForwardAxis = 'X軸最長 → -Z に自動補正';
    }
  }

  return {
    slot,
    expectedFilename: EXPECTED_MODELS[slot].filename,
    status: 'loaded',
    sourceLabel,
    dimensions: [
      Number(size.x.toFixed(2)),
      Number(size.y.toFixed(2)),
      Number(size.z.toFixed(2)),
    ],
    originOffset: [
      Number(center.x.toFixed(2)),
      Number(center.y.toFixed(2)),
      Number(center.z.toFixed(2)),
    ],
    detectedForwardAxis,
    meshCount,
    materialCount: matSet.size,
    animations: gltf.animations.map((a) => a.name || '(unnamed)'),
    detectedObstacles: slot === 'course' ? detectedObstacles : undefined,
  };
}

/**
 * Checks whether a path actually serves binary GLB data rather than a SPA index.html fallback.
 */
async function fetchGLBIfPresent(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url, { method: 'GET', cache: 'no-cache' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) return null;
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength < 12) return null;
    // Check GLB magic header "glTF" (0x46546C67 little-endian)
    const view = new DataView(buffer);
    const magic = view.getUint32(0, true);
    if (magic !== 0x46546c67) return null;
    return buffer;
  } catch {
    return null;
  }
}

export class GameModelLoader {
  private loader = new GLTFLoader();

  private parseArrayBuffer(buffer: ArrayBuffer, resourcePath = ''): Promise<GLTF> {
    return new Promise((resolve, reject) => {
      this.loader.parse(
        buffer,
        resourcePath,
        (gltf) => resolve(gltf),
        (err) => reject(err instanceof Error ? err : new Error(String(err))),
      );
    });
  }

  public async loadInitialAssets(): Promise<LoadedGLBAssets> {
    const result: LoadedGLBAssets = {
      course: null,
      courseLiving: null,
      courseKitchen2: null,
      mouse: null,
      cheese: null,
      inspections: {
        course: createEmptyInspection('course'),
        mouse: createEmptyInspection('mouse'),
        cheese: {
          slot: 'cheese',
          expectedFilename: EXPECTED_MODELS.cheese.filename,
          status: 'loaded',
          sourceLabel: '内蔵モデル使用中',
        },
      },
      livingInspection: {
        slot: 'course',
        expectedFilename: STAGE_CONFIGS.living.filename,
        status: 'loading',
        sourceLabel: '検索中...',
      },
      kitchen2Inspection: {
        slot: 'course',
        expectedFilename: STAGE_CONFIGS.kitchen2.filename,
        status: 'loading',
        sourceLabel: '検索中...',
      },
    };

    const slots: ModelSlot[] = ['course', 'mouse'];
    await Promise.all([
      ...slots.map(async (slot) => {
        const spec = EXPECTED_MODELS[slot];
        for (const candidateUrl of spec.paths) {
          const buf = await fetchGLBIfPresent(candidateUrl);
          if (!buf) continue;
          try {
            const gltf = await this.parseArrayBuffer(buf, '');
            const inspection = inspectGLTF(slot, gltf, candidateUrl);
            if (!inspection.meshCount || inspection.meshCount === 0) {
              result.inspections[slot] = {
                ...inspection,
                status: 'error',
                errorMessage: `${spec.filename} の中身が空です（${buf.byteLength} bytes / メッシュ0個）。Blenderでオブジェクトを選択してGLBを再書き出ししてください。`,
              };
              console.warn(`[CHEESE ESCAPE] Empty GLB detected for ${spec.filename} (${buf.byteLength} bytes, 0 meshes).`);
              return;
            }
            gltf.scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.castShadow = slot !== 'course';
                obj.receiveShadow = true;
              }
            });
            result[slot] = gltf;
            result.inspections[slot] = inspection;
            console.info(`[CHEESE ESCAPE] Loaded ${spec.filename} from ${candidateUrl}`, inspection);
            return;
          } catch (err) {
            result.inspections[slot] = {
              slot,
              expectedFilename: spec.filename,
              status: 'error',
              sourceLabel: candidateUrl,
              errorMessage: `GLB解析に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
            };
            return;
          }
        }
        // Honestly report missing GLB — never pretend a fallback is the loaded GLB!
        result.inspections[slot] = {
          slot,
          expectedFilename: spec.filename,
          status: 'missing',
          sourceLabel: '未添付',
          errorMessage: `${spec.filename} がプロジェクトに見つかりません（/public/models/ に配置するか、3Dモデル設定から読み込めます）`,
        };
      }),
      // Also load Stage 2 (Living Room GLB) in parallel!
      (async () => {
        const spec = STAGE_CONFIGS.living;
        for (const candidateUrl of spec.paths) {
          const buf = await fetchGLBIfPresent(candidateUrl);
          if (!buf) continue;
          try {
            const gltf = await this.parseArrayBuffer(buf, '');
            const inspection = {
              ...inspectGLTF('course', gltf, candidateUrl),
              expectedFilename: spec.filename,
            };
            if (!inspection.meshCount || inspection.meshCount === 0) {
              result.livingInspection = {
                ...inspection,
                status: 'error',
                errorMessage: `${spec.filename} の中身が空です`,
              };
              return;
            }
            gltf.scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.castShadow = false;
                obj.receiveShadow = true;
              }
            });
            result.courseLiving = gltf;
            result.livingInspection = inspection;
            console.info(`[CHEESE ESCAPE] Loaded Stage 2 ${spec.filename} from ${candidateUrl}`, inspection);
            return;
          } catch (err) {
            result.livingInspection = {
              slot: 'course',
              expectedFilename: spec.filename,
              status: 'error',
              sourceLabel: candidateUrl,
              errorMessage: `GLB解析に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
            };
            return;
          }
        }
        result.livingInspection = {
          slot: 'course',
          expectedFilename: spec.filename,
          status: 'missing',
          sourceLabel: '未添付',
          errorMessage: `${spec.filename} が見つかりません`,
        };
      })(),
      // Also load Stage 4 (Kitchen Race Detailed GLB) in parallel!
      (async () => {
        const spec = STAGE_CONFIGS.kitchen2;
        for (const candidateUrl of spec.paths) {
          const buf = await fetchGLBIfPresent(candidateUrl);
          if (!buf) continue;
          try {
            const gltf = await this.parseArrayBuffer(buf, '');
            const inspection = {
              ...inspectGLTF('course', gltf, candidateUrl),
              expectedFilename: spec.filename,
            };
            if (!inspection.meshCount || inspection.meshCount === 0) {
              result.kitchen2Inspection = {
                ...inspection,
                status: 'error',
                errorMessage: `${spec.filename} の中身が空です`,
              };
              return;
            }
            gltf.scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.castShadow = false;
                obj.receiveShadow = true;
              }
            });
            result.courseKitchen2 = gltf;
            result.kitchen2Inspection = inspection;
            console.info(`[CHEESE ESCAPE] Loaded Stage 4 ${spec.filename} from ${candidateUrl}`, inspection);
            return;
          } catch (err) {
            result.kitchen2Inspection = {
              slot: 'course',
              expectedFilename: spec.filename,
              status: 'error',
              sourceLabel: candidateUrl,
              errorMessage: `GLB解析に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
            };
            return;
          }
        }
        result.kitchen2Inspection = {
          slot: 'course',
          expectedFilename: spec.filename,
          status: 'missing',
          sourceLabel: '未添付',
          errorMessage: `${spec.filename} が見つかりません`,
        };
      })(),
    ]);

    return result;
  }

  public async loadFromLocalFile(
    slot: ModelSlot,
    file: File,
  ): Promise<{ gltf: GLTF; inspection: ModelInspection }> {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength < 12) {
      throw new Error('ファイルが空か、GLB形式ではありません');
    }
    const view = new DataView(buffer);
    const magic = view.getUint32(0, true);
    if (magic !== 0x46546c67) {
      throw new Error('有効なバイナリGLBファイルではありません（先頭ヘッダーが glTF と一致しません）');
    }
    const gltf = await this.parseArrayBuffer(buffer, '');
    const inspection = inspectGLTF(slot, gltf, `ローカル読込: ${file.name}`);
    if (!inspection.meshCount || inspection.meshCount === 0) {
      throw new Error(
        `${file.name} の中身が空です（${buffer.byteLength} bytes / メッシュ0個）。Blenderでオブジェクトを選択して再書き出ししてください。`,
      );
    }
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = slot !== 'course';
        obj.receiveShadow = true;
      }
    });
    console.info(`[CHEESE ESCAPE] Local GLB loaded for ${slot}:`, inspection);
    return { gltf, inspection };
  }
}
