export function bindFilters(els) {
    const langButtons = Array.from(els.langFilters.querySelectorAll('.lang-filter-btn'));
    let currentLang = 'all';
    function apply() {
        const term = els.searchInput.value.toLowerCase().trim();
        const items = els.channelGrid.querySelectorAll('.channel-item');
        items.forEach((item) => {
            const name = (item.dataset.name ?? '').toLowerCase();
            const lang = (item.dataset.lang ?? 'si');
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
            currentLang = btn.dataset.lang ?? 'all';
            apply();
        });
    });
}
