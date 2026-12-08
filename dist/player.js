const CONNECT_TIMEOUT_MS = 15000;
export class RadioPlayer {
    constructor(els, messages, fullscreen, visualizer) {
        this.currentPlayingItem = null;
        this.isPlaying = false;
        this.currentUrl = '';
        this.currentName = '';
        this.connectTimeoutId = null;
        this.corsRetried = false;
        this.corsRetryUrl = '';
        this.els = els;
        this.messages = messages;
        this.fullscreen = fullscreen;
        this.visualizer = visualizer;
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
            if (radioPlayer.crossOrigin && !this.corsRetried) {
                this.corsRetried = true;
                radioPlayer.crossOrigin = null;
                this.startPlayback(this.corsRetryUrl ?? this.currentUrl, { isRetry: true });
                return;
            }
            this.stopStreamAttempt();
            this.messages.show('error', 'The stream cannot be retrieved. The channel may be offline.');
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
    clearConnectTimeout() {
        if (this.connectTimeoutId !== null) {
            clearTimeout(this.connectTimeoutId);
            this.connectTimeoutId = null;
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
        this.fullscreen.reset();
    }
    stopStreamAttempt() {
        this.clearConnectTimeout();
        const { radioPlayer } = this.els;
        radioPlayer.pause();
        radioPlayer.removeAttribute('src');
        radioPlayer.load();
        this.visualizer?.stop();
        this.resetPlayerUI();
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
        this.els.playerBar.classList.add('visible');
        this.els.trackStatus.textContent = 'Connecting...';
        this.currentUrl = url;
        this.currentName = name;
        this.corsRetried = false;
        this.corsRetryUrl = url;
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
            return;
        }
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
        this.clearConnectTimeout();
        radioPlayer.src = url;
        radioPlayer.load();
        if (!opts.isRetry) {
            this.connectTimeoutId = setTimeout(() => {
                if (!this.isPlaying) {
                    this.stopStreamAttempt();
                    this.messages.show('error', `${this.currentName} connection timed out. Can be offline.`);
                }
            }, CONNECT_TIMEOUT_MS);
        }
        const playPromise = radioPlayer.play();
        if (playPromise === undefined)
            return;
        playPromise
            .then(() => {
            this.clearConnectTimeout();
            this.isPlaying = true;
            this.els.playIcon.classList.replace('fa-play', 'fa-pause');
            this.els.playPauseBtn.disabled = false;
            this.visualizer?.start();
            this.messages.hide();
            this.els.trackStatus.textContent = 'Broadcasting live...';
            if (opts.isRetry && this.currentPlayingItem) {
                this.currentPlayingItem.classList.add('playing');
            }
        })
            .catch((error) => {
            this.clearConnectTimeout();
            if (error.name === 'AbortError' || error.message.includes('interrupted')) {
                this.resetPlayerUI();
                return;
            }
            this.stopStreamAttempt();
            const label = opts.isRetry
                ? 'Unable to re-stream. Channel may be offline.'
                : `The stream cannot be played.${this.currentName} Can be offline.`;
            this.messages.show('error', label);
        });
    }
}
