import type {
  EngineStatusState,
  LanguageId,
} from '../../utils/protocol';

const READY_DWELL_MS = 4_000;
const FADE_MS = 200;

type StatusDocument = Pick<Document, 'createElement'>;

export class LspStatusPill {
  private element: HTMLElement | undefined;
  private target: HTMLElement | undefined;
  private state: EngineStatusState = 'off';
  private dwellTimer: ReturnType<typeof setTimeout> | undefined;
  private fadeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly document: StatusDocument,
    private readonly readBackground: (target: HTMLElement) => string,
  ) {}

  render(
    target: HTMLElement,
    language: LanguageId,
    state: EngineStatusState,
    detail?: string,
  ): void {
    this.cancelTimers();
    this.state = state;
    if (state === 'off') {
      this.remove();
      return;
    }

    const element = this.element ?? this.createElement();
    this.element = element;
    this.target = target;
    target.appendChild(element);
    element.style.opacity = '1';
    element.textContent = `${languageLabel(language)} LSP: ${stateLabel(state)}`;
    element.title = state === 'unavailable' && detail ? detail : '';
    this.applyTheme(element, target, state);

    if (state === 'ready') {
      this.dwellTimer = setTimeout(() => {
        if (this.state !== 'ready') return;
        element.style.opacity = '0';
        this.fadeTimer = setTimeout(() => {
          if (this.state === 'ready') this.remove();
        }, FADE_MS);
      }, READY_DWELL_MS);
    }
  }

  clear(): void {
    this.cancelTimers();
    this.state = 'off';
    this.remove();
  }

  private createElement(): HTMLElement {
    const element = this.document.createElement('div');
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    element.setAttribute('data-leetsense-status', '');
    Object.assign(element.style, {
      position: 'absolute',
      left: '48px',
      bottom: '8px',
      zIndex: '20',
      maxWidth: 'min(280px, calc(100% - 160px))',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      padding: '3px 8px',
      border: '1px solid transparent',
      borderRadius: '999px',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
      fontFamily:
        '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: '11px',
      fontWeight: '600',
      lineHeight: '16px',
      letterSpacing: '0.01em',
      pointerEvents: 'auto',
      transition: `opacity ${FADE_MS}ms ease`,
      userSelect: 'none',
    });
    return element;
  }

  private applyTheme(
    element: HTMLElement,
    target: HTMLElement,
    state: EngineStatusState,
  ): void {
    const dark = isDarkColor(this.readBackground(target));
    const accent =
      state === 'unavailable'
        ? dark
          ? '#fda4af'
          : '#be123c'
        : state === 'ready'
          ? dark
            ? '#86efac'
            : '#15803d'
          : dark
            ? '#93c5fd'
            : '#1d4ed8';
    element.style.color = dark ? '#f4f4f5' : '#18181b';
    element.style.background = dark
      ? 'rgba(39, 39, 42, 0.94)'
      : 'rgba(255, 255, 255, 0.96)';
    element.style.borderColor = accent;
  }

  private cancelTimers(): void {
    if (this.dwellTimer) clearTimeout(this.dwellTimer);
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    this.dwellTimer = undefined;
    this.fadeTimer = undefined;
  }

  private remove(): void {
    this.element?.remove();
    this.target = undefined;
  }
}

function languageLabel(language: LanguageId): string {
  return language === 'cpp' ? 'C++' : 'Python';
}

function stateLabel(state: Exclude<EngineStatusState, 'off'>): string {
  if (state === 'starting') return 'Starting…';
  if (state === 'restarting') return 'Restarting…';
  if (state === 'unavailable') return 'Unavailable';
  return 'Ready';
}

function isDarkColor(color: string): boolean {
  const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  if (!channels || channels.length < 3) return true;
  const [red, green, blue] = channels;
  return red * 0.299 + green * 0.587 + blue * 0.114 < 150;
}
