import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  findLeetCodeStatusMount,
  LspStatusIndicator,
  type StatusMount,
} from '../lib/monaco/lsp-status-indicator';

class FakeElement {
  readonly attributes = new Map<string, string>();
  readonly children: FakeElement[] = [];
  readonly style: Record<string, string> = {};
  readonly classNames = new Set<string>();
  queryResults: FakeElement[] = [];
  parent: FakeElement | undefined;
  textContent = '';
  title = '';

  appendChild(child: FakeElement): FakeElement {
    child.remove();
    child.parent = this;
    this.children.push(child);
    return child;
  }

  get childNodes(): FakeElement[] {
    return this.children;
  }

  get classList(): Pick<DOMTokenList, 'contains'> {
    return { contains: (name) => this.classNames.has(name) };
  }

  get nextSibling(): FakeElement | null {
    if (!this.parent) return null;
    const index = this.parent.children.indexOf(this);
    return this.parent.children[index + 1] ?? null;
  }

  get parentElement(): FakeElement | null {
    return this.parent ?? null;
  }

  insertBefore(child: FakeElement, before: FakeElement | null): FakeElement {
    child.remove();
    child.parent = this;
    const index = before ? this.children.indexOf(before) : this.children.length;
    this.children.splice(index < 0 ? this.children.length : index, 0, child);
    return child;
  }

  querySelectorAll(): FakeElement[] {
    return this.queryResults;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
  }
}

class FakeObserver {
  observed: FakeElement | undefined;
  disconnected = false;

  constructor(private readonly callback: MutationCallback) {}

  observe(target: Node): void {
    this.observed = target as unknown as FakeElement;
    this.disconnected = false;
  }

  disconnect(): void {
    this.disconnected = true;
    this.observed = undefined;
  }

  trigger(): void {
    this.callback([], this as unknown as MutationObserver);
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe('LSP status indicator', () => {
  it('renders beside Saved with LeetCode typography and no floating-pill chrome', () => {
    const editor = new FakeElement();
    const mount = createMount();
    const indicator = createIndicator(mount);

    indicator.render(asElement(editor), 'cpp', 'starting');
    const element = mount.target.children[1];
    expect(mount.target.children[0]).toBe(mount.anchor);
    expect(element.textContent).toBe('C++ LSP: Starting…');
    expect(element.attributes.get('role')).toBe('status');
    expect(element.attributes.get('aria-live')).toBe('polite');
    expect(element.style.position).toBeUndefined();
    expect(element.style.background).toBeUndefined();
    expect(element.style.border).toBeUndefined();
    expect(element.style.fontFamily).toBeUndefined();

    indicator.render(
      asElement(editor),
      'cpp',
      'unavailable',
      'Engine restart cooldown is active',
    );
    expect(element.textContent).toBe('C++ LSP: Unavailable');
    expect(element.title).toBe('Engine restart cooldown is active');
  });

  it('moves with the active editor and cleanup removes stale UI', () => {
    const firstEditor = new FakeElement();
    const secondEditor = new FakeElement();
    const firstMount = createMount();
    const secondMount = createMount();
    const indicator = new LspStatusIndicator(
      { createElement: () => asElement(new FakeElement()) },
      (editor) =>
        editor === asElement(firstEditor)
          ? asMount(firstMount)
          : asMount(secondMount),
      () => asObserver(new FakeObserver(() => {})),
    );

    indicator.render(asElement(firstEditor), 'python3', 'restarting');
    expect(firstMount.target.children).toHaveLength(2);

    indicator.render(asElement(secondEditor), 'python3', 'restarting');
    expect(firstMount.target.children).toHaveLength(1);
    expect(secondMount.target.children).toHaveLength(2);

    indicator.clear();
    expect(secondMount.target.children).toHaveLength(1);
  });

  it('keeps ready visible until a lifecycle or cleanup transition', async () => {
    vi.useFakeTimers();
    const editor = new FakeElement();
    const mount = createMount();
    const indicator = createIndicator(mount);

    indicator.render(asElement(editor), 'cpp', 'ready');
    expect(mount.target.children).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(60 * 60 * 1_000);
    expect(mount.target.children[1].textContent).toBe('C++ LSP: Ready');
    indicator.clear();
    expect(mount.target.children).toHaveLength(1);
  });

  it('anchors to the Saved node and ignores a competing caption cluster', () => {
    const editor = new FakeElement();
    const shell = new FakeElement();
    shell.appendChild(editor);
    const statusRow = elementWithClasses('justify-between');
    const decoy = elementWithClasses('text-caption', 'items-center', 'gap-2');
    decoy.appendChild(elementWithText('Auto'));
    const saved = elementWithClasses('text-caption', 'items-center', 'gap-2');
    const savedAnchor = elementWithText('Saved');
    saved.appendChild(savedAnchor);
    statusRow.appendChild(decoy);
    statusRow.appendChild(saved);
    shell.appendChild(statusRow);
    shell.queryResults = [decoy, saved];

    const mount = findLeetCodeStatusMount(asElement(editor));
    expect(mount?.target).toBe(asElement(saved));
    expect(mount?.anchor).toBe(asNode(savedAnchor));
    expect(mount?.root).toBe(asElement(shell));
    expect(findLeetCodeStatusMount(asElement(new FakeElement()))).toBeUndefined();
  });

  it('reattaches a persistent state when LeetCode replaces the status cluster', () => {
    const editor = new FakeElement();
    const firstMount = createMount();
    const secondMount = createMount();
    let currentMount = firstMount;
    let observer: FakeObserver | undefined;
    const indicator = new LspStatusIndicator(
      { createElement: () => asElement(new FakeElement()) },
      () => asMount(currentMount),
      (callback) => {
        observer = new FakeObserver(callback);
        return asObserver(observer);
      },
    );

    indicator.render(asElement(editor), 'cpp', 'unavailable');
    const element = firstMount.target.children[1];
    element.remove();
    currentMount = secondMount;
    observer?.trigger();

    expect(secondMount.target.children[1]).toBe(element);
    expect(element.textContent).toBe('C++ LSP: Unavailable');
    indicator.clear();
    expect(observer?.disconnected).toBe(true);
  });
});

function createIndicator(
  mount = createMount(),
): LspStatusIndicator {
  return new LspStatusIndicator(
    { createElement: () => asElement(new FakeElement()) },
    () => asMount(mount),
    () => asObserver(new FakeObserver(() => {})),
  );
}

function createMount(): {
  target: FakeElement;
  anchor: FakeElement;
  root: FakeElement;
} {
  const target = new FakeElement();
  const anchor = elementWithText('Saved');
  const root = new FakeElement();
  target.appendChild(anchor);
  root.appendChild(target);
  return { target, anchor, root };
}

function elementWithClasses(...classNames: string[]): FakeElement {
  const element = new FakeElement();
  for (const className of classNames) element.classNames.add(className);
  return element;
}

function elementWithText(text: string): FakeElement {
  const element = new FakeElement();
  element.textContent = text;
  return element;
}

function asElement(element: FakeElement): HTMLElement {
  return element as unknown as HTMLElement;
}

function asNode(element: FakeElement): ChildNode {
  return element as unknown as ChildNode;
}

function asMount(mount: ReturnType<typeof createMount>): StatusMount {
  return {
    target: asElement(mount.target),
    anchor: asNode(mount.anchor),
    root: asElement(mount.root),
  };
}

function asObserver(observer: FakeObserver): MutationObserver {
  return observer as unknown as MutationObserver;
}
