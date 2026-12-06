function required<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element: #${id}`);
  return el as unknown as T;
}

export function getElements() {
  return {
    radioPlayer: required<HTMLAudioElement>('radio-player'),
    playPauseBtn: required<HTMLButtonElement>('play-pause-btn'),
    playIcon: required<HTMLElement>('play-icon'),
    volumeSlider: required<HTMLInputElement>('volume-slider'),
    volumeIcon: required<HTMLElement>('volume-icon'),
    channelGrid: required<HTMLElement>('channel-grid'),
    playerBar: required<HTMLElement>('player-bar'),
    playerLogo: required<HTMLImageElement>('player-logo'),
    currentChannelName: required<HTMLElement>('current-channel-name'),
    trackStatus: required<HTMLElement>('track-status'),
    searchInput: required<HTMLInputElement>('search-input'),
    currentTrackInfo: required<HTMLElement>('current-track-info'),
    fullscreenPlayer: required<HTMLElement>('fullscreen-player'),
    fullscreenSlot: required<HTMLElement>('fullscreen-player-slot'),
    fullscreenCollapseBtn: required<HTMLButtonElement>('fullscreen-collapse-btn'),
    messageOverlay: required<HTMLElement>('message-overlay'),
    messageBox: required<HTMLElement>('message-box'),
    messageActions: required<HTMLElement>('message-actions'),
    langFilters: required<HTMLElement>('lang-filters'),
  };
}

export type Elements = ReturnType<typeof getElements>;
