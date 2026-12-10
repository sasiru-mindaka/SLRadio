const FFT_SIZE = 2048; // high-res FFT (1024 raw bins) -> sampled into BAR_COUNT bars below
const BAR_COUNT = 48; // how many bars are actually drawn
const SIGNAL_THRESHOLD = 6; // sum below this across all bins counts as "no signal"
const SILENCE_GRACE_MS = 1200; // brief real silence still draws as "live"
const PAUSE_SETTLE_MS = 650; // smoothly ease down from the live bars into the idle pattern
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
 * even carry content much above ~15kHz). Rather than averaging chunks of
 * bins per bar (which, at the low end, can collapse several neighbouring
 * bars onto the exact same one or two raw bins and make them look dull and
 * unresponsive), each bar samples a log-spaced point in the spectrum and
 * linearly interpolates between its two nearest raw bins. That keeps every
 * bar's value genuinely distinct - the low end stays detailed and lively,
 * the high end still gets a fair (if smaller) share of the spectrum, and
 * nothing goes flat just because the stream itself is bass-heavy.
 */
export class Visualizer {
    constructor(canvas, audioEl) {
        this.audioContext = null;
        this.analyser = null;
        this.sourceNode = null;
        this.dataArray = null;
        this.bars = new Float32Array(BAR_COUNT);
        this.lastLiveBars = new Float32Array(BAR_COUNT);
        this.rafId = null;
        this.lastSignalAt = 0;
        this.idlePhase = 0;
        this.wasLive = false;
        this.pausedAt = 0;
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
            analyser.smoothingTimeConstant = 0.65;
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
        this.wasLive = false;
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
        if (useLive) {
            this.drawLive();
            this.wasLive = true;
        }
        else {
            if (this.wasLive) {
                // Remember exactly how the bars looked the instant playback
                // stopped, so the idle animation can ease down from there
                // instead of jump-cutting to a completely different pattern
                // (which is what made pausing look like a frozen/stuck UI).
                this.lastLiveBars.set(this.bars);
                this.pausedAt = performance.now();
            }
            this.wasLive = false;
            this.drawFallback(playing);
        }
    }
    barGeometry(barCount) {
        const w = this.canvas.width;
        const gap = Math.max(1, Math.round(this.dpr));
        const barWidth = Math.max(1, (w - gap * (barCount - 1)) / barCount);
        return { gap, barWidth };
    }
    /**
     * Samples a log-spaced point in the spectrum for bar `i` and linearly
     * interpolates between its two nearest raw FFT bins. Unlike averaging
     * a chunk of bins per bar, this never lets neighbouring bars collapse
     * onto the same one or two low-frequency bins, so the low end (where
     * almost all of a radio stream's energy lives) stays detailed and
     * responsive all the way across, not just in the first few bars.
     */
    mapBinsToBars(dataArray) {
        const n = dataArray.length;
        const bars = this.bars;
        const minBin = 1; // skip bin 0 (DC offset)
        const maxBin = n - 1;
        const ratio = maxBin / minBin;
        for (let i = 0; i < BAR_COUNT; i++) {
            const t = i / (BAR_COUNT - 1);
            const pos = minBin * Math.pow(ratio, t);
            const i0 = Math.min(maxBin, Math.floor(pos));
            const i1 = Math.min(maxBin, i0 + 1);
            const frac = pos - i0;
            const raw = dataArray[i0] * (1 - frac) + dataArray[i1] * frac;
            // Most radio streams carry genuinely less energy in the treble
            // range (low bitrate encoders often roll it off entirely), so
            // the raw value alone leaves the right-hand bars reading as
            // almost flat even though there's real reaction happening.
            // This boosts whatever IS there proportionally to how far
            // right the bar sits - it never invents activity out of true
            // silence (0 * anything is still 0), it just makes the real,
            // smaller signal that's present actually visible.
            const boost = 1 + t * 1.1;
            bars[i] = Math.min(255, raw * boost);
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
    paintBars(values, alphaScale) {
        const { ctx2d, canvas } = this;
        const w = canvas.width;
        const h = canvas.height;
        const { gap, barWidth } = this.barGeometry(BAR_COUNT);
        ctx2d.clearRect(0, 0, w, h);
        let x = 0;
        for (let i = 0; i < BAR_COUNT; i++) {
            const barByte = values[i];
            const value = barByte / 255;
            const barHeight = Math.max(2, value * h);
            const alpha = (0.15 + value * 0.65) * alphaScale;
            ctx2d.fillStyle = `rgba(${this.barColor(i, barByte)}, ${alpha.toFixed(3)})`;
            ctx2d.fillRect(x, h - barHeight, barWidth, barHeight);
            x += barWidth + gap;
        }
    }
    drawLive() {
        if (!this.dataArray)
            return;
        const bars = this.mapBinsToBars(this.dataArray);
        this.paintBars(bars, 1);
    }
    /**
     * A clearly-alive idle animation (a slow travelling wave, not a
     * near-flat flicker) for when the channel is paused, still connecting,
     * or has no usable signal. Right after a live stream stops, it eases
     * down smoothly from the last real bar heights into the idle wave
     * instead of cutting straight to it, so pausing never looks like the
     * UI simply froze.
     */
    drawFallback(playing) {
        const barCount = BAR_COUNT;
        const idleValues = new Float32Array(barCount);
        this.idlePhase += 0.045;
        for (let i = 0; i < barCount; i++) {
            const wave = Math.sin(this.idlePhase + i * 0.35) * 0.5 + 0.5;
            const swell = Math.sin(this.idlePhase * 0.4 + i * 0.12) * 0.5 + 0.5;
            const amp = 0.16 + wave * 0.28 * (0.6 + swell * 0.4);
            idleValues[i] = amp * 255;
        }
        const elapsedSincePause = performance.now() - this.pausedAt;
        if (!playing && elapsedSincePause < PAUSE_SETTLE_MS) {
            // Ease (last live frame) -> (idle wave) over PAUSE_SETTLE_MS.
            const blend = elapsedSincePause / PAUSE_SETTLE_MS;
            const eased = blend * blend * (3 - 2 * blend); // smoothstep
            const values = new Float32Array(barCount);
            for (let i = 0; i < barCount; i++) {
                values[i] = this.lastLiveBars[i] * (1 - eased) + idleValues[i] * eased;
            }
            this.paintBars(values, 1);
            return;
        }
        this.paintBars(idleValues, playing ? 1 : 0.85);
    }
}
