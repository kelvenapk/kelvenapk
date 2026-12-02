import { required } from './dom';

const REFRESH_INTERVAL_MS = 90_000;
const LOAD_TIMEOUT_MS = 20_000;
const RETRY_INTERVAL_MS = 15_000;

export class SpotifyWidget {
  private image: HTMLImageElement;
  private readonly fallback: HTMLElement;
  private readonly status: HTMLElement;
  private readonly baseUrl: string;
  private visible = false;
  private lastRefresh = Date.now();
  private timer = 0;
  private pending = false;
  private hasValidImage = false;

  constructor(root: HTMLElement) {
    this.image = required<HTMLImageElement>('#spotify-recent', root);
    this.fallback = required<HTMLElement>('#music-fallback', root);
    this.status = required<HTMLElement>('#music-status');
    this.baseUrl = this.image.currentSrc || this.image.src;
    this.bindImage(this.image);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        ([entry]) => {
          this.visible = entry?.isIntersecting ?? false;
          this.schedule();
        },
        { threshold: 0.1 },
      ).observe(root);
    } else {
      this.visible = true;
      this.schedule();
    }

    document.addEventListener('visibilitychange', () => this.schedule());
  }

  private bindImage(image: HTMLImageElement): void {
    image.addEventListener('load', () => this.loaded());
    image.addEventListener('error', () => this.failed());
    if (image.complete) {
      if (image.naturalWidth > 0) this.loaded();
      else this.failed();
    }
  }

  private loaded(): void {
    this.hasValidImage = true;
    this.image.hidden = false;
    this.fallback.hidden = true;
    this.status.textContent = '';
    this.lastRefresh = Date.now();
    this.schedule();
  }

  private failed(): void {
    if (this.hasValidImage) {
      this.status.textContent = 'Última atividade disponível';
      return;
    }
    this.image.removeAttribute('loading');
    this.image.hidden = true;
    this.fallback.hidden = false;
    this.status.textContent = 'Não foi possível carregar agora';
    this.schedule();
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    if (!this.visible || document.hidden || this.pending) return;
    const elapsed = Date.now() - this.lastRefresh;
    const interval = this.hasValidImage ? REFRESH_INTERVAL_MS : RETRY_INTERVAL_MS;
    this.timer = window.setTimeout(() => this.refresh(), Math.max(1_000, interval - elapsed));
  }

  private refresh(): void {
    if (!this.visible || document.hidden || this.pending) return;
    this.pending = true;
    this.lastRefresh = Date.now();
    const next = new Image();
    next.alt = this.image.alt;
    next.referrerPolicy = 'no-referrer';
    next.decoding = 'async';
    let settled = false;

    const finish = (success: boolean): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(deadline);
      next.onload = null;
      next.onerror = null;
      this.pending = false;
      if (success && next.naturalWidth > 0) {
        next.id = 'spotify-recent';
        this.image.replaceWith(next);
        this.image = next;
        this.bindImage(next);
      } else {
        next.removeAttribute('src');
        this.failed();
      }
      this.schedule();
    };

    const deadline = window.setTimeout(() => finish(false), LOAD_TIMEOUT_MS);
    next.onload = () => finish(true);
    next.onerror = () => finish(false);
    const source = new URL(this.baseUrl);
    source.searchParams.set('_', String(Math.floor(this.lastRefresh / REFRESH_INTERVAL_MS)));
    next.src = source.href;
  }
}
