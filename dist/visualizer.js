const FFT_SIZE = 2048; // high-res FFT (1024 raw bins) -> grouped into BAR_COUNT bars below
const BAR_COUNT = 48; // how many bars are actually drawn
const SIGNAL_THRESHOLD = 6; // sum below this across all bins counts as "no signal"
const SILENCE_GRACE_MS = 1200; // brief real silence still draws as "live"
/**
 * Draws a spectrum bar graph behind the mini player bar, driven by the
 * live radio stream via the Web Audio API.
 *
 * Many shoutcast/icecast streams are served without CORS headers, which
 * means the browser will happily play the audio but refuses to hand back
 * frequency data (the samples read as all-zero). Rather than show a dead
 * canvas in that case, this falls back to a calm, animated "breathing"
 * pattern so the bar never looks broken or frozen.
 *
 * Raw FFT bins are linear in frequency, so with a typical compressed radio
 * stream almost all of the audible energy sits in the low/low-mid bins and
 * the upper half of the spectrum is close to silent (most streams don't
 * even carry content much above ~15kHz). Drawing one bar per raw bin would
 * leave the right half of the bar looking dead. Instead, bins are grouped
 * onto bars logarithmically (see mapBinsToBars), the same approach real
 * equalizer displays use, so each bar gets a fair, musically-even share of
 * the spectrum and the whole bar stays active.
 */
export class Visualizer {
    constructor(canvas, audioEl) {
        this.audioContext = null;
        this.analyser = null;
        this.sourceNode = null;
        this.dataArray = null;
        this.bars = new Float32Array(BAR_COUNT);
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
    /**
     * Groups the raw linear FFT bins onto BAR_COUNT bars using a log-scale
     * split, so low frequencies (where almost all the energy in a
     * compressed radio stream actually lives) get spread across most of
     * the bars instead of being crammed into the first few, and the upper
     * bars still get a (smaller, but real) slice of the spectrum instead
     * of reading flat silence.
     */
    mapBinsToBars(dataArray) {
        const n = dataArray.length;
        const bars = this.bars;
        const minBin = 1; // skip bin 0 (DC offset)
        const maxBin = n - 1;
        const ratio = maxBin / minBin;
        for (let i = 0; i < BAR_COUNT; i++) {
            const start = Math.floor(minBin * Math.pow(ratio, i / BAR_COUNT));
            const end = Math.max(start + 1, Math.floor(minBin * Math.pow(ratio, (i + 1) / BAR_COUNT)));
            let sum = 0;
            let count = 0;
            for (let k = start; k < end && k < n; k++) {
                sum += dataArray[k];
                count++;
            }
            bars[i] = count > 0 ? sum / count : dataArray[Math.min(start, n - 1)];
        }
        return bars;
    }
    /** Same red -> orange gradient across the bars, index 0 = reddest. */
    barColor(i, barValue) {
        const t = i / BAR_COUNT;
        const r = Math.min(255, barValue + 25 * t);
        const g = Math.min(255, 250 * t);
        const b = 50;
        return `${r.toFixed(0)}, ${g.toFixed(0)}, ${b}`;
    }
    drawLive() {
        const { ctx2d, canvas, dataArray } = this;
        if (!dataArray)
            return;
        const w = canvas.width;
        const h = canvas.height;
        const bars = this.mapBinsToBars(dataArray);
        const { gap, barWidth } = this.barGeometry(BAR_COUNT);
        ctx2d.clearRect(0, 0, w, h);
        let x = 0;
        for (let i = 0; i < BAR_COUNT; i++) {
            const barByte = bars[i];
            const value = barByte / 255;
            const barHeight = Math.max(2, value * h);
            const alpha = 0.15 + value * 0.65;
            ctx2d.fillStyle = `rgba(${this.barColor(i, barByte)}, ${alpha.toFixed(3)})`;
            ctx2d.fillRect(x, h - barHeight, barWidth, barHeight);
            x += barWidth + gap;
        }
    }
    drawFallback(playing) {
        const { ctx2d, canvas } = this;
        const w = canvas.width;
        const h = canvas.height;
        const barCount = BAR_COUNT;
        const { gap, barWidth } = this.barGeometry(barCount);
        ctx2d.clearRect(0, 0, w, h);
        this.fallbackPhase += playing ? 0.07 : 0.015;
        let x = 0;
        for (let i = 0; i < barCount; i++) {
            const wobble = Math.sin(this.fallbackPhase + i * 0.4) * 0.5 + 0.5;
            const breathing = Math.sin(this.fallbackPhase * 0.6 + i * 0.15) * 0.5 + 0.5;
            const amp = playing ? 0.22 + wobble * 0.5 * breathing : 0.06 + wobble * 0.04;
            const barHeight = Math.max(2, amp * h);
            const barByte = amp * 255;
            const alpha = playing ? 0.15 + amp * 0.5 : 0.12;
            ctx2d.fillStyle = `rgba(${this.barColor(i, barByte)}, ${alpha.toFixed(3)})`;
            ctx2d.fillRect(x, h - barHeight, barWidth, barHeight);
            x += barWidth + gap;
        }
    }
}
