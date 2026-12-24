const header = document.querySelector('.site-header');
const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.site-nav');
const progress = document.querySelector('.scroll-progress > div');
const themeSections = [...document.querySelectorAll('[data-theme]')];
const sectionLinks = [...document.querySelectorAll('.site-nav a[href^="#"]')];

function closeMenu() {
  if (!menu || !navigation) return;
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-label', 'Open menu');
  navigation.classList.remove('open');
}

if (menu && navigation) {
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    navigation.classList.toggle('open', open);
  });
  navigation.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });
}

let scheduled = false;
function updatePageState() {
  scheduled = false;
  if (header) {
    header.classList.toggle('scrolled', window.scrollY > 24);
    const position = header.offsetHeight * 0.6;
    const themeSection = themeSections.find(section => {
      const bounds = section.getBoundingClientRect();
      return bounds.top <= position && bounds.bottom > position;
    });
    header.classList.toggle('dark', themeSection?.dataset.theme === 'dark');
    let active = sectionLinks[0];
    sectionLinks.forEach(link => {
      const section = document.querySelector(link.hash);
      if (section && section.getBoundingClientRect().top <= window.innerHeight * 0.35) active = link;
    });
    sectionLinks.forEach(link => {
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  if (progress) {
    const length = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${length > 0 ? Math.min(1, window.scrollY / length) : 0})`;
  }
}

function scheduleUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(updatePageState);
}
window.addEventListener('scroll', scheduleUpdate, { passive: true });
window.addEventListener('resize', scheduleUpdate);
window.addEventListener('load', scheduleUpdate);
updatePageState();

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

document.querySelectorAll('[data-media-rail]').forEach(rail => {
  const track = rail.querySelector('.rail-track');
  const controls = rail.querySelector('[data-rail-controls]');
  const previous = rail.querySelector('[data-rail-prev]');
  const next = rail.querySelector('[data-rail-next]');
  const cards = [...track.children];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function updateControls() {
    const end = track.scrollWidth - track.clientWidth;
    controls.hidden = end <= 2;
    previous.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= end - 2;
  }

  function move(direction) {
    const current = track.scrollLeft;
    const start = cards[0].offsetLeft;
    const positions = cards.map(card => card.offsetLeft - start);
    const target = direction > 0
      ? positions.find(position => position > current + 2)
      : positions.findLast(position => position < current - 2);
    track.scrollTo({ left: target ?? 0, behavior: motion.matches ? 'auto' : 'smooth' });
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  track.addEventListener('scroll', updateControls, { passive: true });
  window.addEventListener('resize', updateControls);
  updateControls();
});
