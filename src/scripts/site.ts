import { SITE } from '../data/site';
import { AmbientEngine } from './ambient-engine';
import { all, isAbortError, required } from './dom';
import { SpotifyWidget } from './spotify';

const motionButton = required<HTMLButtonElement>('#motion');
const motionLabel = required<HTMLElement>('#motion-label');
const quote = required<HTMLElement>('#quote-text');
const quoteProgress = required<HTMLElement>('.quote-progress i');
const video = required<HTMLVideoElement>('#edit-video');
const media = required<HTMLElement>('#work-media');
const engine = new AmbientEngine(
  required<HTMLCanvasElement>('#contours'),
  required<SVGElement>('.field-signature'),
);

let motionOff = false;
let quoteTimer = 0;
let quoteSwapTimer = 0;
let quoteIndex = 0;
let videoVisible = false;
let videoReady = false;
let videoRequested = false;

function showNextQuote(): void {
  window.clearTimeout(quoteSwapTimer);
  const swap = (): void => {
    quoteIndex = (quoteIndex + 1) % SITE.quotes.length;
    quote.textContent = SITE.quotes[quoteIndex] ?? SITE.quotes[0];
    quote.classList.remove('changing');
    quoteSwapTimer = 0;
  };
  if (motionOff) swap();
  else {
    quote.classList.add('changing');
    quoteSwapTimer = window.setTimeout(swap, 340);
  }
}

function scheduleQuotes(): void {
  window.clearInterval(quoteTimer);
  window.clearTimeout(quoteSwapTimer);
  quote.classList.remove('changing');
  quoteProgress.classList.remove('running');
  if (motionOff || document.hidden) return;
  quoteTimer = window.setInterval(showNextQuote, SITE.quoteIntervalMs);
  quoteProgress.getBoundingClientRect();
  quoteProgress.classList.add('running');
}

function syncVideo(): void {
  if (!videoReady || motionOff || document.hidden || !videoVisible) {
    if (!video.paused) video.pause();
    return;
  }
  video.muted = true;
  if (!video.paused) return;
  void video.play().catch(() => undefined);
}

function loadVideoOnce(): void {
  if (videoRequested || !SITE.videoUrl) return;
  videoRequested = true;
  video.preload = 'metadata';
  video.src = SITE.videoUrl;
}

function setupVideo(): void {
  if (!SITE.videoUrl) return;
  video.muted = true;
  video.defaultMuted = true;
  video.controls = false;
  video.addEventListener('play', () => {
    if (motionOff || document.hidden || !videoVisible) video.pause();
  });
  video.addEventListener('loadedmetadata', () => {
    videoReady = true;
    media.classList.add('has-video');
    syncVideo();
  });
  video.addEventListener('error', () => {
    videoReady = false;
    media.classList.remove('has-video');
    video.pause();
  });
  video.addEventListener('volumechange', () => {
    if (!video.muted) video.muted = true;
  });

  if ('IntersectionObserver' in window) {
    const loader = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        loader.disconnect();
        loadVideoOnce();
      },
      { rootMargin: '300px 0px' },
    );
    loader.observe(media.closest('.work') ?? media.parentElement ?? media);
  } else {
    loadVideoOnce();
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([entry]) => {
        videoVisible = entry?.isIntersecting ?? false;
        syncVideo();
      },
      { threshold: 0.15 },
    ).observe(media);
  } else {
    videoVisible = true;
  }
}

function applyMotion(off: boolean): void {
  motionOff = off;
  document.documentElement.classList.toggle('motion-off', motionOff);
  document.body.classList.toggle('motion-off', motionOff);
  motionButton.setAttribute('aria-pressed', String(motionOff));
  motionButton.setAttribute(
    'aria-label',
    motionOff ? 'Motion off — Ativar movimento' : 'Motion on — Pausar movimento',
  );
  motionButton.title = motionOff ? 'Ativar movimento' : 'Pausar movimento';
  motionLabel.textContent = motionOff ? 'Motion off' : 'Motion on';
  engine.setEnabled(!motionOff);
  if (motionOff) {
    window.clearTimeout(quoteSwapTimer);
    quote.classList.remove('changing');
  }
  scheduleQuotes();
  syncVideo();
}

function setupSurfacePointer(): void {
  for (const element of all<HTMLElement>('.surface, .portrait, .button')) {
    let queued = false;
    let clientX = 0;
    let clientY = 0;
    element.addEventListener(
      'pointermove',
      (event) => {
        if (motionOff || event.pointerType === 'touch') return;
        clientX = event.clientX;
        clientY = event.clientY;
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(() => {
          queued = false;
          if (motionOff || document.hidden) return;
          const bounds = element.getBoundingClientRect();
          element.style.setProperty('--mx', `${Math.round(clientX - bounds.left)}px`);
          element.style.setProperty('--my', `${Math.round(clientY - bounds.top)}px`);
        });
      },
      { passive: true },
    );
  }
}

function setupScrollState(): void {
  const sections = all<HTMLElement>('.section[id]');
  const links = all<HTMLAnchorElement>('.nav-links a');
  const header = required<HTMLElement>('.header');
  const progress = required<HTMLElement>('#progress');
  let queued = false;
  let previousSection: string | undefined;
  let previousOffset = '';
  let previousProgress = '';

  const update = (): void => {
    queued = false;
    const range = document.documentElement.scrollHeight - window.innerHeight;
    const position = Math.max(0, window.scrollY);
    const offset = header.getBoundingClientRect().height + window.innerHeight * 0.17;
    let current = '';
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= offset) current = section.id;
    }
    const last = sections.at(-1);
    if (last && range > 0 && position >= range - 5) current = last.id;
    document.body.classList.toggle('scrolled', position > 28);
    const scrollOffset = `${Math.min(position, 1_200) * 0.035}px`;
    if (scrollOffset !== previousOffset) {
      document.documentElement.style.setProperty('--scroll-offset', scrollOffset);
      previousOffset = scrollOffset;
    }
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
  };
  const queueUpdate = (): void => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  };
  window.addEventListener('scroll', queueUpdate, { passive: true });
  window.addEventListener('resize', queueUpdate, { passive: true });
  update();

  const filters = all<HTMLButtonElement>('.filter');
  const cases = all<HTMLElement>('.case');
  const status = document.querySelector<HTMLElement>('#filter-status');
  for (const button of filters) {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter;
      const visibleCards: HTMLElement[] = [];
      for (const candidate of filters) candidate.setAttribute('aria-pressed', String(candidate === button));
      for (const card of cases) {
        const visible = filter === 'all' || card.dataset.category === filter;
        card.hidden = !visible;
        if (visible) visibleCards.push(card);
      }
      if (!motionOff && visibleCards.length > 0) {
        for (const card of visibleCards) card.classList.remove('case-enter');
        // Flush once so all visible cards can restart the same entrance animation.
        visibleCards[0]?.getBoundingClientRect();
        for (const card of visibleCards) card.classList.add('case-enter');
      }
      if (status) status.textContent = `${visibleCards.length} projetos exibidos`;
      queueUpdate();
    });
  }
}

function setupReveal(): void {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!motionOff) {
          entry.target.classList.add('scroll-in');
          all<HTMLElement>('.surface', entry.target).forEach((card, index) => {
            card.style.setProperty('--stagger', `${index * 65}ms`);
            card.classList.add('child-in');
          });
        }
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.1 },
  );
  for (const element of all<HTMLElement>('[data-reveal]')) observer.observe(element);
}

function setupAvatar(): void {
  const avatar = required<HTMLImageElement>('#avatar');
  const failed = (): void => avatar.classList.add('failed');
  avatar.addEventListener('error', failed);
  avatar.addEventListener('load', () => avatar.classList.remove('failed'));
  if (avatar.complete && avatar.naturalWidth === 0) failed();
}

function setupShare(): void {
  const toast = required<HTMLElement>('#toast');
  let toastTimer = 0;
  const notify = (message: string): void => {
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2_600);
  };

  required<HTMLButtonElement>('#share').addEventListener('click', () => void sharePage());

  async function sharePage(): Promise<void> {
    const canonical = required<HTMLLinkElement>('link[rel="canonical"]');
    const url = new URL(canonical.href);
    url.hash = '';
    url.search = '';
    try {
      const capabilities = navigator as unknown as {
        share?: (data: ShareData) => Promise<void>;
        clipboard?: { writeText: (value: string) => Promise<void> };
      };
      if (capabilities.share) {
        await capabilities.share({ title: document.title, url: url.href });
        return;
      }
      if (capabilities.clipboard) {
        await capabilities.clipboard.writeText(url.href);
        notify('Link copiado.');
        return;
      }
    } catch (error) {
      if (isAbortError(error)) return;
    }
    window.prompt('Copie o link:', url.href);
  }
}

function setupPrivacyDialog(): void {
  const dialog = required<HTMLDialogElement>('#privacy');
  const open = required<HTMLAnchorElement>('#privacy-open');
  open.addEventListener('click', (event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      typeof dialog.showModal !== 'function'
    )
      return;
    event.preventDefault();
    dialog.showModal();
  });
  required<HTMLButtonElement>('#privacy-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => open.focus());
}

function setupImageFallbacks(): void {
  for (const image of all<HTMLImageElement>('.stack-card .skill img, .achievement-mark img')) {
    const fail = (): void => {
      image.hidden = true;
    };
    image.addEventListener('error', fail);
    if (image.complete && image.naturalWidth === 0) fail();
  }
}

engine.setVisible(!document.hidden);
engine.bind();
setupVideo();
setupSurfacePointer();
setupScrollState();
setupReveal();
setupAvatar();
setupShare();
setupPrivacyDialog();
setupImageFallbacks();
new SpotifyWidget(required<HTMLElement>('#music-widget'));

motionButton.addEventListener('click', () => applyMotion(!motionOff));
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('page-hidden', document.hidden);
  engine.setVisible(!document.hidden);
  scheduleQuotes();
  syncVideo();
});

const year = document.querySelector<HTMLElement>('#year');
if (year) year.textContent = String(new Date().getFullYear());
document.body.classList.toggle('page-hidden', document.hidden);
applyMotion(false);
