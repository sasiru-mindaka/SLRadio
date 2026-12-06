import type { Elements } from './dom.js';
import type { LangFilter } from './types.js';

export function bindFilters(els: Elements): void {
  const langButtons = Array.from(
    els.langFilters.querySelectorAll<HTMLButtonElement>('.lang-filter-btn'),
  );
  let currentLang: LangFilter = 'all';

  function apply(): void {
    const term = els.searchInput.value.toLowerCase().trim();
    const items = els.channelGrid.querySelectorAll<HTMLElement>('.channel-item');
    items.forEach((item) => {
      const name = (item.dataset.name ?? '').toLowerCase();
      const lang = (item.dataset.lang ?? 'si') as LangFilter;
      const matchesSearch = name.includes(term);
      const matchesLang = currentLang === 'all' || lang === currentLang;
      item.classList.toggle('hidden', !(matchesSearch && matchesLang));
    });
  }

  els.searchInput.addEventListener('input', apply);

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      langButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentLang = (btn.dataset.lang as LangFilter) ?? 'all';
      apply();
    });
  });
}
