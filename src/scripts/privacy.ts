import { AmbientEngine } from './ambient-engine';
import { all, required } from './dom';

const motionButton = required<HTMLButtonElement>('#motion');
const motionLabel = required<HTMLElement>('#motion-label');
const progress = required<HTMLElement>('#progress');
const header = required<HTMLElement>('header');
const sections = all<HTMLElement>('.policy-card[id]');
const links = all<HTMLAnchorElement>('.toc a');
const engine = new AmbientEngine(
  required<HTMLCanvasElement>('#contours'),
  required<SVGElement>('.field-signature'),
);

let motionOff = false;
let scrollQueued = false;
let previousSection: string | undefined;
let previousProgress = '';

function applyMotion(off: boolean): void {
  motionOff = off;
  document.documentElement.classList.toggle('motion-off', off);
  document.body.classList.toggle('motion-off', off);
  motionButton.setAttribute('aria-pressed', String(off));
  motionButton.setAttribute(
    'aria-label',
    off ? 'Motion off — Ativar movimento' : 'Motion on — Pausar movimento',
  );
  motionButton.title = off ? 'Ativar movimento' : 'Pausar movimento';
  motionLabel.textContent = off ? 'Motion off' : 'Motion on';
  engine.setEnabled(!off);
}

function updateScroll(): void {
  scrollQueued = false;
  const position = Math.max(0, window.scrollY);
  const range = document.documentElement.scrollHeight - window.innerHeight;
  const offset = header.getBoundingClientRect().bottom + window.innerHeight * 0.17;
  let current = sections[0]?.id ?? '';
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= offset) current = section.id;
  }
  const last = sections.at(-1);
  if (last && range > 0 && position >= range - 5) current = last.id;
  const progressValue = `scaleX(${range > 0 ? Math.min(1, position / range) : 0})`;
  if (progressValue !== previousProgress) {
    progress.style.transform = progressValue;
    previousProgress = progressValue;
  }
  if (current !== previousSection) {
    for (const link of links) {
      if (link.hash === `#${current}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    previousSection = current;
  }
}

function queueScroll(): void {
  if (scrollQueued) return;
  scrollQueued = true;
  window.requestAnimationFrame(updateScroll);
}

function syncVisibility(): void {
  document.body.classList.toggle('page-hidden', document.hidden);
  engine.setVisible(!document.hidden);
}

syncVisibility();
engine.bind();
applyMotion(false);
document.body.classList.add('motion-ready');
motionButton.addEventListener('click', () => applyMotion(!motionOff));
document.addEventListener('visibilitychange', syncVisibility);
window.addEventListener('scroll', queueScroll, { passive: true });
window.addEventListener('resize', queueScroll, { passive: true });
updateScroll();

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!motionOff) entry.target.classList.add('scroll-in');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.15 },
  );
  for (const element of all<HTMLElement>('.policy-card, .signature-lockup')) observer.observe(element);
}
