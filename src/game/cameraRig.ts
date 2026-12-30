import * as THREE from 'three';
import type { GameState } from './types';

/**
 * Smooth, frame-rate independent damped camera rig tailored for mobile vertical framing.
 * Important: Never flips orientation on the return leg — forward is always -Z away from camera!
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  private currentPos = new THREE.Vector3(0, 5.5, 11);
  private currentLook = new THREE.Vector3(0, 1.4, -10);
  private shakeIntensity = 0;

  private readonly _targetPos = new THREE.Vector3();
  private readonly _targetLook = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(aspect < 0.8 ? 60 : 52, aspect, 0.2, 1600);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(1.2, Math.max(this.shakeIntensity, amount));
  }

  public snapTo(posX: number, posY: number, posZ: number, lookX: number, lookY: number, lookZ: number): void {
    this.currentPos.set(posX, posY, posZ);
    this.currentLook.set(lookX, lookY, lookZ);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public update(
    dt: number,
    elapsed: number,
    state: GameState,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerHasCheese: boolean,
    speedRatio: number,
    catDanger: number,
    catPos: THREE.Vector3,
    isPortrait: boolean,
  ): void {
    const baseFov = isPortrait ? 62 : 52;
    let targetFov = baseFov;

    if (state === 'title') {
      // Gentle hero showcase framing the 4 mice centered at their starting curve position
      const sway = Math.sin(elapsed * 0.42) * 2.8;
      this._targetPos.set(playerX + sway, 4.1 + Math.sin(elapsed * 0.6) * 0.35, 9.6);
      this._targetLook.set(playerX, 1.5, -18);
      targetFov = isPortrait ? 58 : 48;
    } else if (state === 'cheeseWait') {
      // Celebratory low-angle view in front of the player holding Cheese overhead, still looking -Z!
      const sway = Math.sin(elapsed * 0.9) * 1.4;
      this._targetPos.set(playerX + sway, playerY + 2.8, playerZ + 7.2);
      this._targetLook.set(playerX, playerY + 1.45, playerZ - 3.5);
      targetFov = isPortrait ? 56 : 48;
    } else if (state === 'catReveal') {
      // Dramatic reveal: STILL looking -Z! Mice centered in foreground with cheese, giant cat erupting behind!
      this._targetPos.set(playerX, playerY + 4.3, playerZ + 11.2);
      this._targetLook.set(playerX, 3.0, catPos.z);
      targetFov = isPortrait ? 64 : 55;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
    } else if (state === 'clear') {
      // Hero close-up right in front of the celebrating player mouse & golden cheese!
      const sway = Math.sin(elapsed * 0.85) * 0.95;
      const distClose = isPortrait ? 5.6 : 4.8;
      this._targetPos.set(playerX + sway, playerY + 1.85 + Math.sin(elapsed * 1.4) * 0.12, playerZ + distClose);
      this._targetLook.set(playerX, playerY + 0.55, playerZ);
      targetFov = isPortrait ? 50 : 44;
    } else if (state === 'gameover') {
      // Dramatic caught shot still looking -Z toward the looming cat behind the centered player
      this._targetPos.set(playerX, 3.8, playerZ + 9.4);
      this._targetLook.set(playerX, 2.7, catPos.z);
      targetFov = isPortrait ? 60 : 52;
    } else if (state === 'return') {
      // RETURN CHASE CAM (Crash Bandicoot style!):
      // Camera NEVER changes direction (strictly looks -Z into the kitchen!).
      // Player is ALWAYS locked dead-center horizontally even on sweeping S-curves!
      const distFront = isPortrait ? 10.6 : 9.8;
      const heightUp = isPortrait ? 4.9 : 4.35;
      const runBob = Math.sin(elapsed * 12) * 0.07 * Math.min(1, speedRatio);

      this._targetPos.set(
        playerX,
        heightUp + playerY * 0.42 + runBob,
        playerZ + distFront,
      );
      this._targetLook.set(
        playerX,
        1.95 + playerY * 0.28,
        playerZ - 9.5,
      );
      targetFov =
        baseFov +
        Math.max(0, speedRatio - 1) * 12 +
        3.0 +
        catDanger * 6.5;
    } else {
      // OUTBOUND CHASE CAM: behind the mice looking forward (-Z) into the kitchen
      // Player is ALWAYS locked dead-center horizontally even on sweeping S-curves!
      const distBack = isPortrait ? 10.4 : 9.2;
      const heightUp = isPortrait ? 5.3 : 4.6;
      const runBob = Math.sin(elapsed * 12) * 0.07 * Math.min(1, speedRatio);

      this._targetPos.set(
        playerX,
        heightUp + playerY * 0.48 + runBob,
        playerZ + distBack,
      );
      this._targetLook.set(
        playerX,
        1.55 + playerY * 0.38 + (playerHasCheese ? 0.35 : 0),
        playerZ - 14.0,
      );
      targetFov = baseFov + Math.max(0, speedRatio - 1) * 12;
    }

    const isActiveFollow = state === 'outbound' || state === 'return' || state === 'countdown';
    const posDamp = state === 'return' ? 8.5 : 7.0;
    if (isActiveFollow) {
      // Strict center lock on X so curves of any width never pull the player off-center
      this.currentPos.x = this._targetPos.x;
      this.currentLook.x = this._targetLook.x;
    } else {
      this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this._targetPos.x, posDamp, dt);
      this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this._targetLook.x, 9, dt);
    }
    this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, this._targetPos.y, posDamp, dt);
    this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, this._targetPos.z, posDamp + 1.5, dt);

    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this._targetLook.y, 9, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this._targetLook.z, 10, dt);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
    this.camera.updateProjectionMatrix();

    // Subtle procedural shake for bumps & cat proximity tension
    let sx = 0;
    let sy = 0;
    const totalShake = this.shakeIntensity + (state === 'return' ? catDanger * 0.12 : 0);
    if (totalShake > 0.005) {
      sx = (Math.random() - 0.5) * totalShake * 0.65;
      sy = (Math.random() - 0.5) * totalShake * 0.5;
    }
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 5.2, dt);

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.currentLook);
  }
}
