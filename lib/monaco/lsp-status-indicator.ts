import type {
  EngineStatusState,
  LanguageId,
} from '../../utils/protocol';

const STATUS_TARGET_SEARCH_DEPTH = 6;
const SAVE_STATUS_TEXT = /^(?:Saved|Saving(?:…|\.\.\.)?|Restored from local)$/;

type StatusDocument = Pick<Document, 'createElement'>;

export interface StatusMount {
  target: HTMLElement;
  anchor: ChildNode;
  root: HTMLElement;
}

type StatusLocator = (editor: HTMLElement) => StatusMount | undefined;
type ObserverFactory = (
  callback: MutationCallback,
) => Pick<MutationObserver, 'observe' | 'disconnect'>;

export class LspStatusIndicator {
  private element: HTMLElement | undefined;
  private target: HTMLElement | undefined;
  private editorTarget: HTMLElement | undefined;
  private state: EngineStatusState = 'off';
  private observer: Pick<MutationObserver, 'observe' | 'disconnect'> | undefined;
  private observedRoot: HTMLElement | undefined;

  constructor(
    private readonly document: StatusDocument,
    private readonly locateStatusMount: StatusLocator,
    private readonly createObserver: ObserverFactory,
  ) {}

  render(
    editorTarget: HTMLElement,
    language: LanguageId,
    state: EngineStatusState,
    detail?: string,
  ): void {
    this.state = state;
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

    const element = this.element ?? this.createElement();
    this.element = element;
    this.mount(element, mount);
    this.observe(mount.root);
    element.textContent = `${languageLabel(language)} LSP: ${stateLabel(state)}`;
    element.title = state === 'unavailable' && detail ? detail : '';
  }

  clear(): void {
    this.state = 'off';
    this.editorTarget = undefined;
    this.disconnectObserver();
    this.remove();
  }

  private mount(element: HTMLElement, mount: StatusMount): void {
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

  private createElement(): HTMLElement {
    const element = this.document.createElement('span');
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    element.setAttribute('data-leetsense-status', '');
    Object.assign(element.style, {
      display: 'inline-block',
      maxWidth: '220px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      color: 'inherit',
      font: 'inherit',
      pointerEvents: 'auto',
      userSelect: 'none',
    });
    return element;
  }

  private remove(): void {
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

function languageLabel(language: LanguageId): string {
  return language === 'cpp' ? 'C++' : 'Python';
}

function stateLabel(state: Exclude<EngineStatusState, 'off'>): string {
  if (state === 'starting') return 'Starting…';
  if (state === 'restarting') return 'Restarting…';
  if (state === 'unavailable') return 'Unavailable';
  return 'Ready';
}
