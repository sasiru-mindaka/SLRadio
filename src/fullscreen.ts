import type { Elements } from './dom.js';

const DRAG_CLOSE_DISTANCE = 120; // px of downward travel that counts as "close"
const FLICK_VELOCITY = 0.5; // px/ms - a quick flick closes even if short

export class FullscreenPlayer {
  private els: Elements;
  private controlsEl: Element;
  private volumeControlEl: Element;

  private dragging = false;
  private ignoringThisTouch = false;
  private startY = 0;
  private lastY = 0;
  private startTime = 0;

  constructor(els: Elements) {
    this.els = els;
    this.controlsEl = els.playerBar.querySelector('.controls')!;
    this.volumeControlEl = els.playerBar.querySelector('.volume-control')!;

    els.fullscreenCollapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.collapse();
    });

    els.playerBar.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('#play-pause-btn') || target.closest('#volume-slider')) return;
      this.expand();
    });

    els.fullscreenPlayer.addEventListener('transitionend', (e) => {
      const te = e as TransitionEvent;
      if (
        te.target === els.fullscreenPlayer &&
        te.propertyName === 'transform' &&
        !els.fullscreenPlayer.classList.contains('visible')
      ) {
        this.returnControlsToMiniBar();
      }
    });

    window.addEventListener('resize', () => {
      if (!this.isMobileView() && els.fullscreenPlayer.classList.contains('visible')) {
        els.fullscreenPlayer.classList.remove('visible');
        document.body.classList.remove('player-fullscreen-open');
        this.returnControlsToMiniBar();
      }
    });

    this.bindSwipeToClose();
  }

  private isMobileView(): boolean {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  private moveControlsToFullscreen(): void {
    const { fullscreenSlot, currentTrackInfo } = this.els;
    fullscreenSlot.appendChild(currentTrackInfo);
    fullscreenSlot.appendChild(this.controlsEl);
    fullscreenSlot.appendChild(this.volumeControlEl);
  }

  private returnControlsToMiniBar(): void {
    const { playerBar, currentTrackInfo } = this.els;
    playerBar.appendChild(currentTrackInfo);
    playerBar.appendChild(this.controlsEl);
    playerBar.appendChild(this.volumeControlEl);
  }

  expand(): void {
    const { playerBar, fullscreenPlayer } = this.els;
    if (!this.isMobileView() || !playerBar.classList.contains('visible')) return;
    if (fullscreenPlayer.classList.contains('visible')) return;

    this.moveControlsToFullscreen();
    document.body.classList.add('player-fullscreen-open');

    // Double rAF so the panel paints at its starting position before the
    // "visible" class triggers the slide transition.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fullscreenPlayer.classList.add('visible');
      });
    });
  }

  collapse(): void {
    const { fullscreenPlayer } = this.els;
    if (!fullscreenPlayer.classList.contains('visible')) return;
    fullscreenPlayer.classList.remove('visible');
    document.body.classList.remove('player-fullscreen-open');
  }

  /** Resets the panel so a dead/errored stream never leaves it stuck open. */
  reset(): void {
    this.els.fullscreenPlayer.classList.remove('visible');
    this.returnControlsToMiniBar();
    document.body.classList.remove('player-fullscreen-open');
  }

  private bindSwipeToClose(): void {
    const { fullscreenPlayer } = this.els;

    const onPointerDown = (e: PointerEvent): void => {
      if (!fullscreenPlayer.classList.contains('visible')) return;
      const target = e.target as HTMLElement;
      if (
        target.closest('#play-pause-btn') ||
        target.closest('#volume-slider') ||
        target.closest('#fullscreen-collapse-btn')
      ) {
        this.ignoringThisTouch = true;
        return;
      }
      this.ignoringThisTouch = false;
      this.dragging = true;
      this.startY = this.lastY = e.clientY;
      this.startTime = performance.now();
      fullscreenPlayer.style.transition = 'none';
      try {
        fullscreenPlayer.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (!this.dragging || this.ignoringThisTouch) return;
      this.lastY = e.clientY;
      const deltaY = Math.max(0, this.lastY - this.startY);
      fullscreenPlayer.style.transform = `translateY(${deltaY}px)`;
    };

    const finishDrag = (): void => {
      if (!this.dragging) return;
      this.dragging = false;

      const deltaY = Math.max(0, this.lastY - this.startY);
      const elapsed = performance.now() - this.startTime || 1;
      const velocity = deltaY / elapsed;

      fullscreenPlayer.style.transition = '';

      if (deltaY > DRAG_CLOSE_DISTANCE || velocity > FLICK_VELOCITY) {
        fullscreenPlayer.style.transform = '';
        this.collapse();
      } else {
        fullscreenPlayer.style.transform = '';
      }
    };

    const onPointerUp = (): void => {
      if (this.ignoringThisTouch) {
        this.ignoringThisTouch = false;
        return;
      }
      finishDrag();
    };

    fullscreenPlayer.addEventListener('pointerdown', onPointerDown);
    fullscreenPlayer.addEventListener('pointermove', onPointerMove);
    fullscreenPlayer.addEventListener('pointerup', onPointerUp);
    fullscreenPlayer.addEventListener('pointercancel', onPointerUp);
  }
}
