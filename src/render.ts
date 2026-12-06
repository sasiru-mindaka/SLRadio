import type { Station } from './types.js';

/** Creates one channel tile. Uses DOM APIs (not innerHTML) so no station
 *  field can ever be interpreted as markup. */
export function createChannelItem(station: Station): HTMLDivElement {
  const item = document.createElement('div');
  item.className = 'channel-item';
  item.dataset.name = station.name;
  item.dataset.lang = station.lang;
  item.dataset.logo = station.logo;
  item.dataset.streamUrl = station.stream;
  item.setAttribute('role', 'button');
  item.setAttribute('tabindex', '0');
  item.setAttribute('aria-label', `${station.name} play`);

  const img = document.createElement('img');
  img.src = station.img;
  img.alt = `${station.name} Logo`;
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => item.classList.add('logo-fallback'), { once: true });

  item.appendChild(img);
  return item;
}

export function renderChannelGrid(grid: HTMLElement, stations: Station[]): void {
  const fragment = document.createDocumentFragment();
  for (const station of stations) {
    fragment.appendChild(createChannelItem(station));
  }
  grid.replaceChildren(fragment);
}
