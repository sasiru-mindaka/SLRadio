const DRAG_CLOSE_DISTANCE = 120;
const FLICK_VELOCITY = 0.5;
export class FullscreenPlayer {
    constructor(els) {
        this.dragging = false;
        this.ignoringThisTouch = false;
        this.startY = 0;
        this.lastY = 0;
        this.startTime = 0;
        this.els = els;
        this.controlsEl = els.playerBar.querySelector('.controls');
        this.volumeControlEl = els.playerBar.querySelector('.volume-control');
        els.fullscreenCollapseBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.collapse();
        });
        els.playerBar.addEventListener('click', (e) => {
            const target = e.target;
            if (target.closest('#play-pause-btn') || target.closest('#volume-slider'))
                return;
            this.expand();
        });
        els.fullscreenPlayer.addEventListener('transitionend', (e) => {
            const te = e;
            if (te.target === els.fullscreenPlayer &&
                te.propertyName === 'transform' &&
                !els.fullscreenPlayer.classList.contains('visible')) {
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
    isMobileView() {
        return window.matchMedia('(max-width: 768px)').matches;
    }
    moveControlsToFullscreen() {
        const { fullscreenSlot, currentTrackInfo } = this.els;
        fullscreenSlot.appendChild(currentTrackInfo);
        fullscreenSlot.appendChild(this.controlsEl);
        fullscreenSlot.appendChild(this.volumeControlEl);
    }
    returnControlsToMiniBar() {
        const { playerBar, currentTrackInfo } = this.els;
        playerBar.appendChild(currentTrackInfo);
        playerBar.appendChild(this.controlsEl);
        playerBar.appendChild(this.volumeControlEl);
    }
    expand() {
        const { playerBar, fullscreenPlayer } = this.els;
        if (!this.isMobileView() || !playerBar.classList.contains('visible'))
            return;
        if (fullscreenPlayer.classList.contains('visible'))
            return;
        this.moveControlsToFullscreen();
        document.body.classList.add('player-fullscreen-open');
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                fullscreenPlayer.classList.add('visible');
            });
        });
    }
    collapse() {
        const { fullscreenPlayer } = this.els;
        if (!fullscreenPlayer.classList.contains('visible'))
            return;
        fullscreenPlayer.classList.remove('visible');
        document.body.classList.remove('player-fullscreen-open');
    }
    reset() {
        this.els.fullscreenPlayer.classList.remove('visible');
        this.returnControlsToMiniBar();
        document.body.classList.remove('player-fullscreen-open');
    }
    bindSwipeToClose() {
        const { fullscreenPlayer } = this.els;
        const onPointerDown = (e) => {
            if (!fullscreenPlayer.classList.contains('visible'))
                return;
            const target = e.target;
            if (target.closest('#play-pause-btn') ||
                target.closest('#volume-slider') ||
                target.closest('#fullscreen-collapse-btn')) {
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
            }
            catch {
            }
        };
        const onPointerMove = (e) => {
            if (!this.dragging || this.ignoringThisTouch)
                return;
            this.lastY = e.clientY;
            const deltaY = Math.max(0, this.lastY - this.startY);
            fullscreenPlayer.style.transform = `translateY(${deltaY}px)`;
        };
        const finishDrag = () => {
            if (!this.dragging)
                return;
            this.dragging = false;
            const deltaY = Math.max(0, this.lastY - this.startY);
            const elapsed = performance.now() - this.startTime || 1;
            const velocity = deltaY / elapsed;
            fullscreenPlayer.style.transition = '';
            if (deltaY > DRAG_CLOSE_DISTANCE || velocity > FLICK_VELOCITY) {
                fullscreenPlayer.style.transform = '';
                this.collapse();
            }
            else {
                fullscreenPlayer.style.transform = '';
            }
        };
        const onPointerUp = () => {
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
