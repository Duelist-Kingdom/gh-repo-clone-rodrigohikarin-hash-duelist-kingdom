const sidebar = document.getElementById('accountSidebar');
const toggle = document.getElementById('accountMenuToggle');
const backdrop = document.getElementById('accountMenuBackdrop');
const main = document.getElementById('accountMain') || document.querySelector('[data-menu-main]');
const footer = document.querySelector('body > footer');
const background = [...document.querySelectorAll('[data-menu-background]')];
const mobile = matchMedia('(max-width: 860px)');
const links = [...sidebar.querySelectorAll('nav a')];
function setOpen(open, returnFocus = false) {
  const expanded = mobile.matches && open;
  document.body.classList.toggle('account-menu-open', expanded);
  toggle.setAttribute('aria-expanded', String(expanded));
  backdrop.hidden = !expanded;
  main.inert = expanded;
  if (footer) footer.inert = expanded;
  for (const element of background) element.inert = expanded;
  sidebar.inert = mobile.matches && !expanded;
  if (expanded) (sidebar.querySelector('nav [aria-current]') || sidebar.querySelector('nav .active') || links[0])?.focus();
  else if (returnFocus) toggle.focus();
}
function updateCurrent() {
  for (const link of links) {
    const current = location.hash ? link.getAttribute('href') === location.hash : link.hasAttribute('data-account-overview');
    if (current) link.setAttribute('aria-current', location.hash ? 'location' : 'page');
    else link.removeAttribute('aria-current');
  }
}
toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
backdrop.addEventListener('click', () => setOpen(false, true));
document.getElementById('accountMenuClose').addEventListener('click', () => setOpen(false, true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setOpen(false, true);
});
sidebar.addEventListener('click', event => {
  const link = event.target.closest('a, button[data-view]');
  if (link && mobile.matches) {
    setOpen(false);
    if (link.matches('[data-view]') || link.getAttribute('href')?.startsWith('#')) main.focus({preventScroll:true});
  }
});
sidebar.addEventListener('keydown', event => {
  if (!mobile.matches || toggle.getAttribute('aria-expanded') !== 'true' || event.key !== 'Tab') return;
  const focusable = [...sidebar.querySelectorAll('a,button:not(:disabled)')];
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {event.preventDefault();last.focus();}
  else if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first.focus();}
});
mobile.addEventListener('change', () => setOpen(false));
window.addEventListener('hashchange', updateCurrent);
window.addEventListener('pageshow', () => {setOpen(false);updateCurrent();});
setOpen(false);
updateCurrent();
