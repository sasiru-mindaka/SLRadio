const CONNECT_TIMEOUT_MS = 15000;
const MAX_AUTO_RETRIES = 2; // a couple of quiet retries before we call a channel offline
const AUTO_RETRY_DELAY_MS = 1200;
export class RadioPlayer {
    constructor(els, messages, visualizer) {
        this.currentPlayingItem = null;
        this.isPlaying = false;
        this.currentUrl = '';
        this.currentName = '';
        this.connectTimeoutId = null;
        this.autoRetryTimeoutId = null;
        this.corsRetried = false;
        this.corsRetryUrl = '';
        this.autoRetryCount = 0;
        // Bumped on every new channel selection. Every async callback
        // (play().then/catch, the connect watchdog) captures the token
        // that was current when it was scheduled and checks it against
        // this before touching shared state. Without this, switching
        // channels quickly let a stale callback from the PREVIOUS
        // channel fire after the new one was already connecting -
        // wiping the "Connecting..." UI back to idle (looked like the
        // click did nothing) or leaving isPlaying stuck true from the
        // old channel, which silently disabled the new attempt's own
        // timeout check and left its spinner running forever.
        this.attemptId = 0;
        this.els = els;
        this.messages = messages;
        this.visualizer = visualizer;
        this.setupMediaSession();
        this.defaultLogoUrl = els.playerLogo.src;
        els.radioPlayer.volume = Number(els.volumeSlider.value) / 100;
        this.updateVolumeIcon(Number(els.volumeSlider.value));
        this.bindEvents();
    }
    bindEvents() {
        const { radioPlayer, playPauseBtn, volumeSlider, channelGrid } = this.els;
        channelGrid.addEventListener('click', (e) => {
            const item = e.target.closest('.channel-item');
            if (!item)
                return;
            this.activateItem(item);
        });
        channelGrid.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ')
                return;
            const item = e.target.closest('.channel-item');
            if (!item)
                return;
            e.preventDefault();
            this.activateItem(item);
        });
        playPauseBtn.addEventListener('click', () => this.togglePlayPause());
        volumeSlider.addEventListener('input', () => {
            const level = Number(volumeSlider.value);
            radioPlayer.volume = level / 100;
            this.updateVolumeIcon(level);
        });
        radioPlayer.addEventListener('error', () => {
            if (!radioPlayer.getAttribute('src'))
                return;
            // Many shoutcast/icecast stations don't send CORS headers. We
            // optimistically request the stream with crossOrigin="anonymous"
            // so the analyser can read real frequency data when a station
            // DOES support it. If that very request is what failed, drop
            // crossOrigin and reconnect once in plain mode so playback still
            // works (the visualizer just falls back to its idle animation).
            // This doesn't count against the auto-retry budget below - it's
            // an expected, instant fallback, not a real connection failure.
            if (radioPlayer.crossOrigin && !this.corsRetried) {
                this.corsRetried = true;
                radioPlayer.crossOrigin = null;
                this.startPlayback(this.corsRetryUrl ?? this.currentUrl, { isRetry: true });
                return;
            }
            this.handleConnectFailure(this.attemptId);
        });
        radioPlayer.addEventListener('ended', () => {
            if (this.currentUrl && this.isPlaying) {
                setTimeout(() => this.playFreshStream(), 1000);
            }
        });
        window.addEventListener('online', () => {
            this.messages.show('online', 'Internet connection available.');
            playPauseBtn.disabled = false;
            if (this.currentUrl && this.isPlaying) {
                setTimeout(() => this.playFreshStream(), 2000);
            }
        });
        window.addEventListener('offline', () => {
            this.stopStreamAttempt();
            this.messages.show('offline', 'The internet connection was disconnected.');
        });
        if (!navigator.onLine) {
            this.messages.show('offline', 'Please check the internet connection.');
            playPauseBtn.disabled = true;
        }
    }
    stopFromUi() {
        this.stopStreamAttempt();
    }
    activateItem(item) {
        const url = item.dataset.streamUrl;
        const name = item.dataset.name;
        const logo = item.dataset.logo ?? '';
        if (url && name)
            this.playStream(url, name, logo, item);
    }
    updateVolumeIcon(volume) {
        const { volumeIcon } = this.els;
        if (volume === 0)
            volumeIcon.className = 'fas fa-volume-mute';
        else if (volume < 50)
            volumeIcon.className = 'fas fa-volume-down';
        else
            volumeIcon.className = 'fas fa-volume-up';
    }
    /**
     * Wires the OS-level media controls (Android/iOS lock-screen and
     * notification-shade players, media keys, etc.) to this player, and
     * gives them real per-station info - station name as the title, "SL
     * Radio Live" as the artist/app name, and the station's own logo as
     * the artwork - instead of the bare domain name a plain <audio>
     * element shows by default. Note: the colour/background of that
     * system media panel itself is drawn by the OS, not by the page, so
     * it can't be themed directly from here; the artwork is the one
     * thing we can hand it that actually shows up inside that panel.
     */
    setupMediaSession() {
        if (!('mediaSession' in navigator))
            return;
        navigator.mediaSession.setActionHandler('play', () => this.togglePlayPause());
        navigator.mediaSession.setActionHandler('pause', () => this.togglePlayPause());
        navigator.mediaSession.setActionHandler('stop', () => this.stopFromUi());
    }
    updateMediaSession() {
        if (!('mediaSession' in navigator))
            return;
        const artwork = this.currentLogo
            ? [{ src: this.currentLogo, sizes: '512x512', type: 'image/png' }]
            : [];
        navigator.mediaSession.metadata = new MediaMetadata({
            title: this.currentName || 'SL Radio Live',
            artist: 'SL Radio Live',
            artwork,
        });
        navigator.mediaSession.playbackState = 'playing';
    }
    clearMediaSession() {
        if (!('mediaSession' in navigator))
            return;
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
    }
    clearConnectTimeout() {
        if (this.connectTimeoutId !== null) {
            clearTimeout(this.connectTimeoutId);
            this.connectTimeoutId = null;
        }
    }
    clearAutoRetryTimeout() {
        if (this.autoRetryTimeoutId !== null) {
            clearTimeout(this.autoRetryTimeoutId);
            this.autoRetryTimeoutId = null;
        }
    }
    resetPlayerUI() {
        this.messages.hide();
        this.els.playPauseBtn.disabled = true;
        this.els.trackStatus.textContent = 'Select a channel...';
        if (this.currentPlayingItem) {
            this.currentPlayingItem.classList.remove('playing');
            this.currentPlayingItem = null;
        }
        this.isPlaying = false;
        this.els.playIcon.classList.replace('fa-pause', 'fa-play');
        this.els.playerLogo.src = this.defaultLogoUrl;
        this.els.currentChannelName.textContent = 'SL Radio';
        this.els.playerBar.classList.remove('visible');
        this.clearMediaSession();
    }
    stopStreamAttempt() {
        // Bump the token here too, not just when a new attempt STARTS.
        // radioPlayer.load() below aborts whatever play() request was
        // still pending (e.g. the final retry's), which rejects that
        // promise with AbortError a moment later. That promise captured
        // the token from when IT started, which - without this bump -
        // would still match and let its catch handler call
        // resetPlayerUI() right after we've just shown the "channel is
        // offline" message, silently hiding it again straight away.
        this.attemptId++;
        this.clearConnectTimeout();
        this.clearAutoRetryTimeout();
        const { radioPlayer } = this.els;
        radioPlayer.pause();
        radioPlayer.removeAttribute('src');
        radioPlayer.load();
        this.visualizer?.stop();
        this.resetPlayerUI();
    }
    /**
     * Called whenever a connection attempt definitively fails (a real
     * media error, after any CORS fallback - or a watchdog timeout).
     * Shoutcast/Icecast servers quite often refuse the very first
     * connection (listener-limit hiccups, a slow DNS/TLS handshake) and
     * then work fine a second later, so this quietly retries a couple of
     * times before telling the user the channel looks offline - instead
     * of giving up on the first blip.
     */
    handleConnectFailure(token) {
        if (token !== this.attemptId)
            return; // a newer channel selection has already superseded this attempt
        if (this.autoRetryCount < MAX_AUTO_RETRIES) {
            this.autoRetryCount++;
            this.messages.show('loading', `${this.currentName} Reconnecting (${this.autoRetryCount}/${MAX_AUTO_RETRIES})...`);
            this.clearConnectTimeout();
            this.autoRetryTimeoutId = setTimeout(() => {
                this.autoRetryTimeoutId = null;
                if (token !== this.attemptId || !this.currentUrl)
                    return;
                const retryUrl = this.currentUrl + (this.currentUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                this.startPlayback(retryUrl, { isRetry: true });
            }, AUTO_RETRY_DELAY_MS);
            return;
        }
        this.stopStreamAttempt();
        this.messages.show('error', `${this.currentName} cannot be retrieved. The channel may be offline.`);
    }
    playStream(url, name, logo, item) {
        if (!navigator.onLine) {
            this.messages.show('offline', 'No internet connection.');
            return;
        }
        this.messages.show('loading', `${name} Connecting...`);
        if (this.currentPlayingItem)
            this.currentPlayingItem.classList.remove('playing');
        if (item) {
            item.classList.add('playing');
            this.currentPlayingItem = item;
        }
        this.els.currentChannelName.textContent = name;
        this.els.playerLogo.src = logo;
        this.currentLogo = logo;
        this.els.playerBar.classList.add('visible');
        this.els.trackStatus.textContent = 'Connecting...';
        this.currentUrl = url;
        this.currentName = name;
        this.corsRetried = false;
        this.corsRetryUrl = url;
        this.autoRetryCount = 0;
        // A fresh channel selection always starts "not yet playing", even
        // if another channel was mid-playback a moment ago - otherwise the
        // new attempt's own watchdog sees isPlaying still true (left over
        // from the previous channel) and wrongly assumes it already
        // succeeded, so it never fires a failure if this one just hangs.
        this.isPlaying = false;
        this.els.radioPlayer.crossOrigin = 'anonymous';
        this.startPlayback(url, { isRetry: false });
    }
    togglePlayPause() {
        if (!this.currentUrl)
            return;
        if (this.isPlaying) {
            this.els.radioPlayer.pause();
            this.isPlaying = false;
            this.els.playIcon.classList.replace('fa-pause', 'fa-play');
            this.els.trackStatus.textContent = 'Paused';
            if (this.currentPlayingItem)
                this.currentPlayingItem.classList.remove('playing');
            if ('mediaSession' in navigator)
                navigator.mediaSession.playbackState = 'paused';
            return;
        }
        this.autoRetryCount = 0;
        this.messages.show('loading', `${this.currentName} Reconnecting...`);
        this.playFreshStream();
    }
    playFreshStream() {
        if (!this.currentUrl)
            return;
        const cacheBustUrl = this.currentUrl + (this.currentUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
        this.startPlayback(cacheBustUrl, { isRetry: true });
    }
    startPlayback(url, opts) {
        const { radioPlayer } = this.els;
        // Every call gets its OWN fresh token - not just new channel
        // clicks, but every retry too. Calling .load() on the audio
        // element aborts whatever play() request was still pending from
        // the previous attempt, which rejects that OLD promise with
        // AbortError a moment later. If retries shared one token with
        // the attempt they're replacing, that stale rejection would pass
        // the token check and wipe the UI right as the retry was getting
        // underway - which is exactly what caused the reconnect message
        // to vanish and the UI to snap back to "Select a channel..."
        // mid-retry instead of actually retrying.
        this.attemptId++;
        const token = this.attemptId;
        this.clearConnectTimeout();
        radioPlayer.src = url;
        radioPlayer.load();
        // Every attempt - including CORS-fallback and auto-retries - gets
        // its own watchdog. Skipping it on retries previously meant a
        // retry that silently hung (no 'error', no 'canplay') would spin
        // its loading indicator forever with nothing to catch it.
        this.connectTimeoutId = setTimeout(() => {
            if (token === this.attemptId && !this.isPlaying) {
                this.handleConnectFailure(token);
            }
        }, CONNECT_TIMEOUT_MS);
        const playPromise = radioPlayer.play();
        if (playPromise === undefined)
            return;
        playPromise
            .then(() => {
            if (token !== this.attemptId)
                return; // superseded by a newer channel selection - ignore
            this.clearConnectTimeout();
            this.isPlaying = true;
            this.els.playIcon.classList.replace('fa-play', 'fa-pause');
            this.els.playPauseBtn.disabled = false;
            this.visualizer?.start();
            this.messages.hide();
            this.els.trackStatus.textContent = 'Broadcasting live...';
            this.updateMediaSession();
            if (opts.isRetry && this.currentPlayingItem) {
                this.currentPlayingItem.classList.add('playing');
            }
        })
            .catch((error) => {
            if (token !== this.attemptId)
                return; // a newer attempt is already in flight - don't reset its UI
            this.clearConnectTimeout();
            if (error.name === 'AbortError' || error.message.includes('interrupted')) {
                this.resetPlayerUI();
                return;
            }
            this.handleConnectFailure(token);
        });
    }
}
