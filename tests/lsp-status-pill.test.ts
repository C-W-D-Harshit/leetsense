import { afterEach, describe, expect, it, vi } from 'vitest';

import { LspStatusPill } from '../lib/monaco/lsp-status-pill';

class FakeElement {
  readonly attributes = new Map<string, string>();
  readonly children: FakeElement[] = [];
  readonly style: Record<string, string> = {};
  parent: FakeElement | undefined;
  textContent = '';
  title = '';

  appendChild(child: FakeElement): FakeElement {
    child.remove();
    child.parent = this;
    this.children.push(child);
    return child;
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

afterEach(() => {
  vi.useRealTimers();
});

describe('LSP status pill', () => {
  it('renders accessible lifecycle copy and exposes unavailable detail', () => {
    const target = new FakeElement();
    const pill = createPill();

    pill.render(asElement(target), 'cpp', 'starting');
    const element = target.children[0];
    expect(element.textContent).toBe('C++ LSP: Starting…');
    expect(element.attributes.get('role')).toBe('status');
    expect(element.attributes.get('aria-live')).toBe('polite');

    pill.render(
      asElement(target),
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
    const pill = createPill();

    pill.render(asElement(firstEditor), 'python3', 'restarting');
    expect(firstEditor.children).toHaveLength(1);

    pill.render(asElement(secondEditor), 'python3', 'restarting');
    expect(firstEditor.children).toHaveLength(0);
    expect(secondEditor.children).toHaveLength(1);

    pill.clear();
    expect(secondEditor.children).toHaveLength(0);
  });

  it('keeps ready visible for four seconds, then fades and removes it', async () => {
    vi.useFakeTimers();
    const target = new FakeElement();
    const pill = createPill();

    pill.render(asElement(target), 'cpp', 'ready');
    expect(target.children).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(target.children).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(target.children[0].style.opacity).toBe('0');
    await vi.advanceTimersByTimeAsync(200);
    expect(target.children).toHaveLength(0);
  });
});

function createPill(): LspStatusPill {
  return new LspStatusPill(
    { createElement: () => asElement(new FakeElement()) },
    () => 'rgb(24, 24, 27)',
  );
}

function asElement(element: FakeElement): HTMLElement {
  return element as unknown as HTMLElement;
}
