import { getElements } from './dom.js';
import { loadStations } from './data.js';
import { renderChannelGrid } from './render.js';
import { MessageBox } from './messages.js';
import { RadioPlayer } from './player.js';
import { bindFilters } from './filters.js';
import { Visualizer } from './visualizer.js';

/**
 * Keeps the fixed bottom player bar pinned to the edge of the ACTUAL,
 * currently-visible viewport, not the browser's full/"layout" viewport.
 *
 * Mobile browsers collapse their address bar/toolbar as you scroll, and
 * `position: fixed; bottom: 0` is resolved against the large (toolbar
 * hidden) viewport size by default - so while the toolbar is still shown,
 * the real visible area is shorter than that, and the bar ends up sitting
 * just below the bottom edge of the screen (hidden behind the browser's
 * own chrome) until the toolbar happens to collapse. The VisualViewport
 * API reports the real, currently-visible size/offset, so this nudges the
 * bar up by exactly however much is currently hidden below the fold.
 */
function keepPlayerBarInViewport(playerBar) {
    const vv = window.visualViewport;
    if (!vv)
        return;
    const sync = () => {
        const hiddenBelow = window.innerHeight - (vv.height + vv.offsetTop);
        playerBar.style.bottom = `${Math.max(0, Math.round(hiddenBelow))}px`;
    };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    sync();
}

async function bootstrap() {
    const els = getElements();
    const messages = new MessageBox(els, () => player.stopFromUi());
    const visualizer = new Visualizer(els.playerVisualizer, els.radioPlayer);
    const player = new RadioPlayer(els, messages, visualizer);
    keepPlayerBarInViewport(els.playerBar);
    try {
        const stations = await loadStations();
        renderChannelGrid(els.channelGrid, stations);
        bindFilters(els);
    }
    catch (err) {
        console.error('Could not load station list:', err);
        messages.show('error', 'Could not load the channel list. Please refresh.');
    }
}
document.addEventListener('DOMContentLoaded', () => {
    void bootstrap();
});
