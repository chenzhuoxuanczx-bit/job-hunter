// router.js — hash-based tab routing with keyboard-friendly focus management.
const ROUTES = ['summary', 'postings', 'history', 'resume', 'company'];
const DEFAULT_ROUTE = 'summary';

function currentRoute() {
  const hash = location.hash.replace(/^#\//, '');
  return ROUTES.includes(hash) ? hash : DEFAULT_ROUTE;
}

export function initRouter(onRouteChange) {
  const navItems = [...document.querySelectorAll('.nav-item')];
  const views = [...document.querySelectorAll('.view')];

  function apply(route, moveFocus = true) {
    views.forEach((v) => { v.hidden = v.dataset.view !== route; });
    navItems.forEach((b) => {
      const active = b.dataset.route === route;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (moveFocus) {
      const heading = document.querySelector('#view-' + route + ' h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: false });
      }
    }
    onRouteChange?.(route);
  }

  navItems.forEach((b) => b.addEventListener('click', () => {
    const route = b.dataset.route;
    if (currentRoute() !== route) location.hash = '#/' + route;
  }));

  window.addEventListener('hashchange', () => apply(currentRoute()));
  apply(currentRoute(), false);
}
