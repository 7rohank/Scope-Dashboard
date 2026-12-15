// Tabs: Keyword Rankings (built-in dashboard), Search Visibility and Traffic Report (live Data Studio pages).
// The URL hash (#keywords, #search, #traffic) picks the tab, so each tab can be linked to directly.
(() => {
  const TABS = ['keywords', 'search', 'traffic'];
  const TITLES = { keywords: 'Keyword Rankings', search: 'Search Visibility', traffic: 'Traffic Report' };
  const links = [...document.querySelectorAll('.top-nav [data-tab]')];
  const panels = [...document.querySelectorAll('[data-panel]')];

  const show = (tab, scroll) => {
    if (!TABS.includes(tab)) tab = 'keywords';
    panels.forEach((p) => { p.hidden = p.dataset.panel !== tab; });
    links.forEach((a) => {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    // Load a report only the first time its tab is opened.
    const frame = document.querySelector(`[data-panel="${tab}"] iframe[data-src]`);
    if (frame && !frame.getAttribute('src')) frame.setAttribute('src', frame.dataset.src);
    document.title = `${TITLES[tab]} · Scope`;
    if (scroll) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    // Charts drawn while hidden need a resize once visible again.
    if (tab === 'keywords') window.dispatchEvent(new Event('resize'));
  };

  links.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const tab = a.dataset.tab;
    history.replaceState(null, '', `#${tab}`);
    show(tab, true);
  }));
  window.addEventListener('hashchange', () => show(location.hash.slice(1), true));
  show(location.hash.slice(1), false);
})();
