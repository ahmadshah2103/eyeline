import type { Page } from "playwright";

export async function installDeepDom(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const parentDeep = (node: Element | null): Element | null => {
      if (!node) return null;
      if (node.parentElement) return node.parentElement;
      const root = node.getRootNode();
      return root instanceof ShadowRoot ? root.host : null;
    };

    const containsDeep = (ancestor: Element, node: Element): boolean => {
      let current: Element | null = node;
      while (current) {
        if (current === ancestor) return true;
        current = parentDeep(current);
      }
      return false;
    };

    const closestDeep = (node: Element | null, selector: string): Element | null => {
      let current: Element | null = node;
      while (current) {
        if (current.matches(selector)) return current;
        current = parentDeep(current);
      }
      return null;
    };

    const queryAllDeep = (selector: string, root: ParentNode | Document | ShadowRoot | Element = document): Element[] => {
      const out: Element[] = [];
      const visit = (scope: ParentNode | Document | ShadowRoot | Element) => {
        if ("querySelectorAll" in scope) {
          for (const el of Array.from(scope.querySelectorAll(selector))) out.push(el);
        }
        const hosts = "querySelectorAll" in scope ? Array.from(scope.querySelectorAll("*")) : [];
        for (const host of hosts) {
          if (host.shadowRoot) visit(host.shadowRoot);
        }
      };
      visit(root);
      return out;
    };

    const deepActiveElement = (): Element | null => {
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active;
    };

    const clientRects = (el: Element): DOMRect[] => {
      const rects = Array.from(el.getClientRects()).filter((rect) => rect.width >= 2 && rect.height >= 2);
      if (rects.length > 0) return rects;
      const box = el.getBoundingClientRect();
      return box.width >= 2 && box.height >= 2 ? [box] : [];
    };

    (window as unknown as { __eyelineDeep?: unknown }).__eyelineDeep = {
      parentDeep,
      containsDeep,
      closestDeep,
      queryAllDeep,
      deepActiveElement,
      clientRects,
    };
  });
}
