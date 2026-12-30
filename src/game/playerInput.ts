export interface InputCallbacks {
  onDragMove: (deltaPxX: number) => void;
  onJump: () => void;
}

/**
 * Continuous analog mobile swipe/drag + PC keyboard hold controller.
 * - Dragging horizontally nudges the mouse smoothly bit by bit (no fixed 3-lane snapping).
 * - Swiping sharply upward (or pressing W / ArrowUp / Space) triggers Jump.
 * - Holding A/D or ArrowLeft/ArrowRight glides continuously left/right.
 */
export class PlayerInput {
  private target: HTMLElement;
  private cb: InputCallbacks;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private tracking = false;
  private lockedAxis: 'none' | 'x' | 'y' = 'none';
  private jumpTriggered = false;
  private keys = new Set<string>();

  private readonly lockXThresholdPx = 7;
  private readonly jumpThresholdPx = 28;

  constructor(target: HTMLElement, cb: InputCallbacks) {
    this.target = target;
    this.cb = cb;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.target.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.target.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    this.target.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    this.target.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
    this.target.addEventListener('pointerdown', this.handlePointerDown);
    this.target.addEventListener('pointermove', this.handlePointerMove);
    this.target.addEventListener('pointerup', this.handlePointerUp);
    this.target.addEventListener('pointercancel', this.handlePointerUp);
  }

  public getAxisX(): number {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0;
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0;
    return right - left;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (
      e.code === 'ArrowLeft' ||
      e.code === 'KeyA' ||
      e.code === 'ArrowRight' ||
      e.code === 'KeyD'
    ) {
      e.preventDefault();
      this.keys.add(e.code);
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.cb.onJump();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.end();
  };

  private begin(x: number, y: number): void {
    this.startX = x;
    this.startY = y;
    this.lastX = x;
    this.tracking = true;
    this.lockedAxis = 'none';
    this.jumpTriggered = false;
  }

  private move(x: number, y: number): void {
    if (!this.tracking) return;
    const totalDx = x - this.startX;
    const totalDy = y - this.startY;
    const absX = Math.abs(totalDx);
    const absY = Math.abs(totalDy);

    if (this.lockedAxis === 'none') {
      if (absY >= this.jumpThresholdPx && absY > absX * 1.35) {
        this.lockedAxis = 'y';
        if (totalDy < 0 && !this.jumpTriggered) {
          this.jumpTriggered = true;
          this.cb.onJump();
        }
        return;
      }
      if (absX >= this.lockXThresholdPx) {
        this.lockedAxis = 'x';
        // Apply accumulated motion from drag start smoothly
        this.cb.onDragMove(x - this.lastX);
        this.lastX = x;
        return;
      }
      return;
    }

    if (this.lockedAxis === 'x') {
      const dx = x - this.lastX;
      this.lastX = x;
      if (dx !== 0) {
        this.cb.onDragMove(dx);
      }
      // Allow a quick upward flick even mid-drag to jump!
      if (!this.jumpTriggered && totalDy < -this.jumpThresholdPx * 1.8 && Math.abs(dx) < 12) {
        this.jumpTriggered = true;
        this.cb.onJump();
      }
    }
  }

  private end(): void {
    this.tracking = false;
    this.lockedAxis = 'none';
    this.jumpTriggered = false;
  }

  private handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length === 0) return;
    this.begin(e.touches[0].clientX, e.touches[0].clientY);
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (e.touches.length === 0) return;
    this.move(e.touches[0].clientX, e.touches[0].clientY);
  };

  private handleTouchEnd = (): void => {
    this.end();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    this.begin(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    this.move(e.clientX, e.clientY);
  };

  private handlePointerUp = (): void => {
    this.end();
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.target.removeEventListener('touchstart', this.handleTouchStart);
    this.target.removeEventListener('touchmove', this.handleTouchMove);
    this.target.removeEventListener('touchend', this.handleTouchEnd);
    this.target.removeEventListener('touchcancel', this.handleTouchEnd);
    this.target.removeEventListener('pointerdown', this.handlePointerDown);
    this.target.removeEventListener('pointermove', this.handlePointerMove);
    this.target.removeEventListener('pointerup', this.handlePointerUp);
    this.target.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
