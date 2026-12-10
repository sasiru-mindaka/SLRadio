import { getElements } from './dom.js';
import { loadStations } from './data.js';
import { renderChannelGrid } from './render.js';
import { MessageBox } from './messages.js';
import { RadioPlayer } from './player.js';
import { bindFilters } from './filters.js';
import { Visualizer } from './visualizer.js';

async function bootstrap() {
    const els = getElements();
    const messages = new MessageBox(els, () => player.stopFromUi());
    const visualizer = new Visualizer(els.playerVisualizer, els.radioPlayer);
    const player = new RadioPlayer(els, messages, visualizer);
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
