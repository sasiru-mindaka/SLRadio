function required(id) {
    const el = document.getElementById(id);
    if (!el)
        throw new Error(`Missing required element: #${id}`);
    return el;
}
export function getElements() {
    return {
        radioPlayer: required('radio-player'),
        playPauseBtn: required('play-pause-btn'),
        playIcon: required('play-icon'),
        volumeSlider: required('volume-slider'),
        volumeIcon: required('volume-icon'),
        channelGrid: required('channel-grid'),
        playerBar: required('player-bar'),
        playerVisualizer: required('player-visualizer'),
        playerLogo: required('player-logo'),
        currentChannelName: required('current-channel-name'),
        trackStatus: required('track-status'),
        searchInput: required('search-input'),
        currentTrackInfo: required('current-track-info'),
        fullscreenPlayer: required('fullscreen-player'),
        fullscreenSlot: required('fullscreen-player-slot'),
        fullscreenCollapseBtn: required('fullscreen-collapse-btn'),
        messageOverlay: required('message-overlay'),
        messageBox: required('message-box'),
        messageActions: required('message-actions'),
        langFilters: required('lang-filters'),
    };
}
