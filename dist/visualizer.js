const FFT_SIZE = 128; // -> 64 frequency bins, a good density for a thin bar
const SIGNAL_THRESHOLD = 6; // sum below this across all bins counts as "no signal"
const SILENCE_GRACE_MS = 1200; // brief real silence still draws as "live"
const BAR_COLOR = '0, 170, 255'; // matches --color-accent (#00aaff)
/**
 * Draws a spectrum bar graph behind the mini player bar, driven by the
 * live radio stream via the Web Audio API.
 *
 * Many shoutcast/icecast streams are served without CORS headers, which
 * means the browser will happily play the audio but refuses to hand back
 * frequency data (the samples read as all-zero). Rather than show a dead
 * canvas in that case, this falls back to a calm, animated "breathing"
 * pattern so the bar never looks broken or frozen.
 */
export class Visualizer {
    constructor(canvas, audioEl) {
        this.audioContext = null;
        this.analyser = null;
        this.sourceNode = null;
        this.dataArray = null;
        this.rafId = null;
        this.lastSignalAt = 0;
        this.fallbackPhase = 0;
        this.canvas = canvas;
        this.audioEl = audioEl;
        this.ctx2d = canvas.getContext('2d');
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }
    resize() {
        const rect = this.canvas.getBoundingClientRect();
        const width = Math.max(1, Math.round(rect.width * this.dpr));
        const height = Math.max(1, Math.round(rect.height * this.dpr));
        if (this.canvas.width !== width)
            this.canvas.width = width;
        if (this.canvas.height !== height)
            this.canvas.height = height;
    }
    /** Builds the Web Audio graph exactly once per audio element. */
    ensureGraph() {
        if (this.audioContext || !this.audioEl)
            return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx)
            return;
        try {
            const audioContext = new AudioCtx();
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = FFT_SIZE;
            analyser.smoothingTimeConstant = 0.8;
            const sourceNode = audioContext.createMediaElementSource(this.audioEl);
            sourceNode.connect(analyser);
            analyser.connect(audioContext.destination);
            this.audioContext = audioContext;
            this.analyser = analyser;
            this.sourceNode = sourceNode;
            this.dataArray = new Uint8Array(analyser.frequencyBinCount);
        }
        catch (err) {
            console.warn('Visualizer: Web Audio graph unavailable, using fallback animation.', err);
            this.audioContext = null;
            this.analyser = null;
        }
    }
    /** Call once playback has (re)started. Safe to call repeatedly. */
    start() {
        this.ensureGraph();
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume().catch(() => { });
        }
        if (this.rafId === null)
            this.loop();
    }
    /** Call when the bar is hidden / the channel is fully stopped. */
    stop() {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.ctx2d.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    loop() {
        this.rafId = requestAnimationFrame(() => this.loop());
        const playing = !this.audioEl.paused && !this.audioEl.ended;
        let useLive = false;
        if (this.analyser && this.dataArray) {
            this.analyser.getByteFrequencyData(this.dataArray);
            let total = 0;
            for (let i = 0; i < this.dataArray.length; i++)
                total += this.dataArray[i];
            if (total > SIGNAL_THRESHOLD)
                this.lastSignalAt = performance.now();
            useLive = playing && performance.now() - this.lastSignalAt < SILENCE_GRACE_MS;
        }
        if (useLive)
            this.drawLive();
        else
            this.drawFallback(playing);
    }
    barGeometry(barCount) {
        const w = this.canvas.width;
        const gap = Math.max(1, Math.round(this.dpr));
        const barWidth = Math.max(1, (w - gap * (barCount - 1)) / barCount);
        return { gap, barWidth };
    }
    drawLive() {
        const { ctx2d, canvas, dataArray } = this;
        if (!dataArray)
            return;
        const w = canvas.width;
        const h = canvas.height;
        const barCount = dataArray.length;
        const { gap, barWidth } = this.barGeometry(barCount);
        ctx2d.clearRect(0, 0, w, h);
        let x = 0;
        for (let i = 0; i < barCount; i++) {
            const value = dataArray[i] / 255;
            const barHeight = Math.max(2, value * h);
            const alpha = 0.1 + value * 0.4;
            ctx2d.fillStyle = `rgba(${BAR_COLOR}, ${alpha.toFixed(3)})`;
            ctx2d.fillRect(x, h - barHeight, barWidth, barHeight);
            x += barWidth + gap;
        }
    }
    drawFallback(playing) {
        const { ctx2d, canvas } = this;
        const w = canvas.width;
        const h = canvas.height;
        const barCount = 48;
        const { gap, barWidth } = this.barGeometry(barCount);
        ctx2d.clearRect(0, 0, w, h);
        this.fallbackPhase += playing ? 0.07 : 0.015;
        let x = 0;
        for (let i = 0; i < barCount; i++) {
            const wobble = Math.sin(this.fallbackPhase + i * 0.4) * 0.5 + 0.5;
            const breathing = Math.sin(this.fallbackPhase * 0.6 + i * 0.15) * 0.5 + 0.5;
            const amp = playing ? 0.22 + wobble * 0.5 * breathing : 0.06 + wobble * 0.04;
            const barHeight = Math.max(2, amp * h);
            const alpha = playing ? 0.1 + amp * 0.3 : 0.08;
            ctx2d.fillStyle = `rgba(${BAR_COLOR}, ${alpha.toFixed(3)})`;
            ctx2d.fillRect(x, h - barHeight, barWidth, barHeight);
            x += barWidth + gap;
        }
    }
}
