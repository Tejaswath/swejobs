import { describe, expect, it } from "vitest";

import { leaveKeyToElement, resolveSelection } from "@/lib/exploreSelection";

describe("resolveSelection", () => {
  const list = [10, 20, 30];

  it("keeps a role that's in the list", () => {
    expect(resolveSelection({ selectedId: 20, pinnedId: null, listIds: list, wide: true })).toBe(20);
    expect(resolveSelection({ selectedId: 20, pinnedId: null, listIds: list, wide: false })).toBe(20);
  });

  it("keeps a role a link asked for, even when filters hide it", () => {
    expect(resolveSelection({ selectedId: 99, pinnedId: 99, listIds: list, wide: true })).toBe(99);
    expect(resolveSelection({ selectedId: 99, pinnedId: 99, listIds: [], wide: false })).toBe(99);
  });

  it("lets go of a role the search no longer shows: the first role on a wide screen, nothing on a phone", () => {
    expect(resolveSelection({ selectedId: 99, pinnedId: null, listIds: list, wide: true })).toBe(10);
    expect(resolveSelection({ selectedId: 99, pinnedId: null, listIds: list, wide: false })).toBeNull();
  });

  it("opens nothing when nothing matches", () => {
    expect(resolveSelection({ selectedId: 20, pinnedId: null, listIds: [], wide: true })).toBeNull();
    expect(resolveSelection({ selectedId: null, pinnedId: null, listIds: [], wide: true })).toBeNull();
  });

  it("opens the first role on a wide screen, and leaves the list in front on a phone", () => {
    expect(resolveSelection({ selectedId: null, pinnedId: null, listIds: list, wide: true })).toBe(10);
    expect(resolveSelection({ selectedId: null, pinnedId: null, listIds: list, wide: false })).toBeNull();
  });
});

describe("leaveKeyToElement", () => {
  const make = (html: string, pick: string) => {
    document.body.innerHTML = html;
    return document.querySelector(pick) as HTMLElement;
  };

  it("leaves keys to fields, buttons, links, switches and anything inside a menu or dialog", () => {
    expect(leaveKeyToElement(make("<input />", "input"))).toBe(true);
    expect(leaveKeyToElement(make("<button>Save</button>", "button"))).toBe(true);
    expect(leaveKeyToElement(make("<a href='#'>x</a>", "a"))).toBe(true);
    expect(leaveKeyToElement(make("<span role='switch' tabindex='0'></span>", "span"))).toBe(true);
    expect(leaveKeyToElement(make("<div role='menu'><div id='x' tabindex='0'></div></div>", "#x"))).toBe(true);
    expect(leaveKeyToElement(make("<div role='dialog'><div id='x' tabindex='0'></div></div>", "#x"))).toBe(true);
    expect(leaveKeyToElement(make("<div contenteditable='true'></div>", "div"))).toBe(true);
  });

  it("keeps list keys for the role list and the page itself", () => {
    expect(leaveKeyToElement(make("<div data-job-item><button id='x'>Role</button></div>", "#x"))).toBe(false);
    expect(leaveKeyToElement(document.body)).toBe(false);
    expect(leaveKeyToElement(null)).toBe(false);
  });
});
