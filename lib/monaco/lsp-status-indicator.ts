import type {
  EngineLanguageId,
  EngineStatusState,
  LspControlAction,
} from '../../utils/protocol';

const STATUS_TARGET_SEARCH_DEPTH = 6;
const SAVE_STATUS_TEXT = /^(?:Saved|Saving(?:…|\.\.\.)?|Restored from local)$/;
const VIEWPORT_MARGIN_PX = 8;

interface StatusDocument {
  createElement(tagName: string): HTMLElement;
  body?: HTMLElement;
  defaultView?: Pick<Window, 'innerHeight' | 'innerWidth'> | null;
  addEventListener?(type: string, listener: EventListener): void;
  removeEventListener?(type: string, listener: EventListener): void;
}

export interface StatusMount {
  target: HTMLElement;
  anchor: ChildNode;
  root: HTMLElement;
}

export interface LspStatusAction {
  action: LspControlAction;
  label: string;
}

type StatusLocator = (editor: HTMLElement) => StatusMount | undefined;
type ObserverFactory = (
  callback: MutationCallback,
) => Pick<MutationObserver, 'observe' | 'disconnect'>;
type StatusActionHandler = (
  language: EngineLanguageId,
  action: LspControlAction,
) => Promise<void>;

export class LspStatusIndicator {
  private element: HTMLButtonElement | undefined;
  private announcement: HTMLElement | undefined;
  private menu: HTMLElement | undefined;
  private target: HTMLElement | undefined;
  private editorTarget: HTMLElement | undefined;
  private language: EngineLanguageId = 'python3';
  private state: EngineStatusState = 'off';
  private detail: string | undefined;
  private actionPending = false;
  private actionError: string | undefined;
  private observer: Pick<MutationObserver, 'observe' | 'disconnect'> | undefined;
  private observedRoot: HTMLElement | undefined;

  constructor(
    private readonly document: StatusDocument,
    private readonly locateStatusMount: StatusLocator,
    private readonly createObserver: ObserverFactory,
    private readonly onAction: StatusActionHandler = async () => {},
  ) {}

  render(
    editorTarget: HTMLElement,
    language: EngineLanguageId,
    state: EngineStatusState,
    detail?: string,
  ): void {
    const lifecycleChanged = this.language !== language || this.state !== state;
    if (lifecycleChanged) this.actionError = undefined;
    this.state = state;
    this.language = language;
    this.detail = detail;
    this.editorTarget = editorTarget;
    if (state === 'off') {
      this.disconnectObserver();
      this.remove();
      return;
    }

    const mount = this.locateStatusMount(editorTarget);
    if (!mount) {
      this.remove();
      return;
    }

    const element = this.element ?? this.createControl();
    this.element = element;
    this.mount(element, mount);
    this.observe(mount.root);
    if (this.announcement) {
      this.announcement.textContent = `${languageLabel(language)} LSP: ${stateLabel(state)}`;
    }
    const description = this.actionError ?? detail ?? globalScopeDescription(language);
    element.title = description;
    element.setAttribute('aria-description', description);
    element.disabled = this.actionPending;
    if (lifecycleChanged && this.menu) this.closeMenu(false);
  }

  clear(): void {
    this.state = 'off';
    this.editorTarget = undefined;
    this.disconnectObserver();
    this.remove();
  }

  private mount(element: HTMLElement, mount: StatusMount): void {
    if (this.target !== mount.target && this.menu) this.closeMenu(false);
    this.target = mount.target;
    mount.target.insertBefore(element, mount.anchor.nextSibling);
  }

  private observe(root: HTMLElement): void {
    if (root === this.observedRoot && this.observer) return;
    this.disconnectObserver();
    this.observedRoot = root;
    this.observer = this.createObserver(() => this.restoreAttachment());
    this.observer.observe(root, { childList: true, subtree: true });
  }

  private restoreAttachment(): void {
    if (this.state === 'off' || !this.editorTarget || !this.element) return;
    const mount = this.locateStatusMount(this.editorTarget);
    if (!mount) return;
    if (
      this.element.parentElement !== mount.target ||
      mount.anchor.nextSibling !== this.element
    ) {
      this.mount(this.element, mount);
    }
    this.observe(mount.root);
  }

  private disconnectObserver(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.observedRoot = undefined;
  }

  private createControl(): HTMLButtonElement {
    const button = this.document.createElement('button') as HTMLButtonElement;
    button.type = 'button';
    button.setAttribute('data-leetsense-status', '');
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    Object.assign(button.style, {
      display: 'inline-block',
      maxWidth: '220px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      color: 'inherit',
      font: 'inherit',
      lineHeight: 'inherit',
      padding: '0',
      border: '0',
      background: 'transparent',
      cursor: 'pointer',
      userSelect: 'none',
    });
    const announcement = this.document.createElement('span');
    announcement.setAttribute('role', 'status');
    announcement.setAttribute('aria-live', 'polite');
    announcement.setAttribute('aria-atomic', 'true');
    button.appendChild(announcement);
    this.announcement = announcement;
    button.addEventListener('click', () => this.toggleMenu());
    button.addEventListener('keydown', (event) => this.handleButtonKey(event));
    button.addEventListener('focus', () => {
      button.style.outline = '2px solid currentColor';
      button.style.outlineOffset = '2px';
    });
    button.addEventListener('blur', () => {
      button.style.outline = '';
      button.style.outlineOffset = '';
    });
    return button;
  }

  private toggleMenu(): void {
    if (this.menu) this.closeMenu(false);
    else this.openMenu(false);
  }

  private handleButtonKey(event: KeyboardEvent): void {
    if (
      event.key !== 'Enter' &&
      event.key !== ' ' &&
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp'
    ) {
      return;
    }
    event.preventDefault();
    this.openMenu(true, event.key === 'ArrowUp');
  }

  private openMenu(focusItem: boolean, focusLast = false): void {
    if (this.menu || this.actionPending || !this.element) return;
    const actions = actionsForStatus(this.language, this.state);
    if (actions.length === 0 || !this.document.body) return;

    const menu = this.document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `${languageLabel(this.language)} language server actions`);
    menu.setAttribute('data-leetsense-status-menu', '');
    Object.assign(menu.style, {
      position: 'fixed',
      zIndex: '2147483647',
      minWidth: '190px',
      padding: '6px',
      border: '1px solid rgba(128, 128, 128, 0.35)',
      borderRadius: '6px',
      background: '#262626',
      color: '#f5f5f5',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
      font: '12px/1.4 system-ui, sans-serif',
    });
    const description = this.document.createElement('div');
    description.textContent = globalScopeDescription(this.language);
    description.setAttribute('role', 'note');
    Object.assign(description.style, {
      padding: '4px 8px 6px',
      opacity: '0.72',
      maxWidth: '240px',
    });
    menu.appendChild(description);

    for (const action of actions) {
      const item = this.document.createElement('button') as HTMLButtonElement;
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      item.setAttribute('data-leetsense-action', action.action);
      item.textContent = action.label;
      Object.assign(item.style, {
        display: 'block',
        width: '100%',
        padding: '7px 8px',
        border: '0',
        borderRadius: '4px',
        background: 'transparent',
        color: 'inherit',
        font: 'inherit',
        textAlign: 'left',
        cursor: 'pointer',
      });
      item.addEventListener('mouseenter', () => {
        item.style.background = 'rgba(255, 255, 255, 0.10)';
      });
      item.addEventListener('mouseleave', () => {
        item.style.background = 'transparent';
      });
      item.addEventListener('focus', () => {
        item.style.background = 'rgba(255, 255, 255, 0.10)';
        item.style.outline = 'none';
      });
      item.addEventListener('blur', () => {
        item.style.background = 'transparent';
      });
      item.addEventListener('click', () => void this.submitAction(action.action));
      item.addEventListener('keydown', (event) => this.handleMenuKey(event));
      menu.appendChild(item);
    }

    this.menu = menu;
    this.document.body.appendChild(menu);
    this.element.setAttribute('aria-expanded', 'true');
    this.document.addEventListener?.('pointerdown', this.handleOutsidePointer);
    this.positionMenu(menu, this.element);
    if (focusItem) {
      const items = this.menuItems();
      (focusLast ? items.at(-1) : items[0])?.focus();
    }
  }

  private readonly handleOutsidePointer: EventListener = (event) => {
    const target = event.target as Node | null;
    if (
      target &&
      (this.menu?.contains(target) || this.element?.contains(target))
    ) {
      return;
    }
    this.closeMenu(false);
  };

  private handleMenuKey(event: KeyboardEvent): void {
    const items = this.menuItems();
    const current = items.indexOf(event.currentTarget as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      this.closeMenu(false);
      return;
    }
    let next: number | undefined;
    if (event.key === 'ArrowDown') next = (current + 1) % items.length;
    else if (event.key === 'ArrowUp') next = (current - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    items[next]?.focus();
  }

  private menuItems(): HTMLButtonElement[] {
    if (!this.menu) return [];
    return Array.from(
      this.menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
  }

  private async submitAction(action: LspControlAction): Promise<void> {
    if (this.actionPending) return;
    this.closeMenu(false);
    this.actionPending = true;
    this.actionError = undefined;
    if (this.element) this.element.disabled = true;
    try {
      await this.onAction(this.language, action);
    } catch (error) {
      const message = boundedError(error);
      this.actionError = message;
      if (this.element) {
        this.element.title = message;
        this.element.setAttribute('aria-description', message);
      }
    } finally {
      this.actionPending = false;
      if (this.element) this.element.disabled = false;
    }
  }

  private positionMenu(menu: HTMLElement, button: HTMLElement): void {
    const anchor = button.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const viewportWidth = this.document.defaultView?.innerWidth ?? 1024;
    const viewportHeight = this.document.defaultView?.innerHeight ?? 768;
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN_PX, anchor.left),
      Math.max(VIEWPORT_MARGIN_PX, viewportWidth - menuRect.width - VIEWPORT_MARGIN_PX),
    );
    const above = anchor.top - menuRect.height - 6;
    const top =
      above >= VIEWPORT_MARGIN_PX
        ? above
        : Math.min(
            anchor.bottom + 6,
            Math.max(VIEWPORT_MARGIN_PX, viewportHeight - menuRect.height - VIEWPORT_MARGIN_PX),
          );
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  private closeMenu(restoreFocus: boolean): void {
    if (!this.menu) return;
    this.document.removeEventListener?.('pointerdown', this.handleOutsidePointer);
    this.menu.remove();
    this.menu = undefined;
    this.element?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) this.element?.focus();
  }

  private remove(): void {
    this.closeMenu(false);
    this.element?.remove();
    this.target = undefined;
  }
}

/**
 * LeetCode keeps the save state and line/column text below Monaco. The left
 * cluster is a caption row whose direct child carries Saved/Saving/restored
 * copy; the closest editor shell is stable while that status subtree updates.
 */
export function findLeetCodeStatusMount(
  editorTarget: HTMLElement,
): StatusMount | undefined {
  let container: HTMLElement | null = editorTarget;
  for (
    let depth = 0;
    container && depth <= STATUS_TARGET_SEARCH_DEPTH;
    depth += 1, container = container.parentElement
  ) {
    const candidates = container.querySelectorAll<HTMLElement>(
      'div.text-caption',
    );
    for (const candidate of candidates) {
      if (
        !candidate.classList.contains('items-center') ||
        !candidate.classList.contains('gap-2') ||
        !candidate.parentElement?.classList.contains('justify-between')
      ) {
        continue;
      }
      const anchor = Array.from(candidate.childNodes).find((node) =>
        SAVE_STATUS_TEXT.test(node.textContent?.trim() ?? ''),
      );
      if (anchor) return { target: candidate, anchor, root: container };
    }
  }
  return undefined;
}

export function actionsForStatus(
  language: EngineLanguageId,
  state: EngineStatusState,
): LspStatusAction[] {
  const label = languageLabel(language);
  if (state === 'stopped') return [{ action: 'start', label: `Start ${label} LSP` }];
  if (state === 'starting' || state === 'restarting') {
    return [{ action: 'stop', label: `Stop ${label} LSP` }];
  }
  if (state === 'ready' || state === 'unavailable') {
    return [
      { action: 'restart', label: `Restart ${label} LSP` },
      { action: 'stop', label: `Stop ${label} LSP` },
    ];
  }
  return [];
}

function languageLabel(language: EngineLanguageId): string {
  return language === 'cpp' ? 'C++' : 'Python';
}

function stateLabel(state: Exclude<EngineStatusState, 'off'>): string {
  if (state === 'starting') return 'Starting…';
  if (state === 'restarting') return 'Restarting…';
  if (state === 'unavailable') return 'Unavailable';
  if (state === 'stopped') return 'Stopped';
  return 'Ready';
}

function globalScopeDescription(language: EngineLanguageId): string {
  return `Actions apply to ${languageLabel(language)} in all open LeetCode tabs`;
}

function boundedError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length <= 240 ? message : `${message.slice(0, 237)}…`;
}
