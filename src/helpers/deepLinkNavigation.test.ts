import { beforeEach, describe, expect, it } from "vitest";

import {
  clearDeepLinkRoot,
  clearReplaceNavigation,
  consumeReplaceNavigation,
  isDeepLinkRoot,
  markDeepLinkRoot,
  replaceNextNavigation,
} from "./deepLinkNavigation";

describe("deepLinkNavigation", () => {
  beforeEach(() => {
    clearDeepLinkRoot();
    clearReplaceNavigation();
  });

  it("consumes the replace marker once", () => {
    replaceNextNavigation();

    expect(consumeReplaceNavigation()).toBe(true);
    expect(consumeReplaceNavigation()).toBe(false);
  });

  it("treats the linked page as the root", () => {
    markDeepLinkRoot("/posts/reddit/c/ask/comments/1");

    expect(isDeepLinkRoot("/posts/reddit/c/ask/comments/1")).toBe(true);
    expect(isDeepLinkRoot("/posts/reddit/c/Android/comments/2")).toBe(false);
  });

  it("only matches the exact linked page", () => {
    markDeepLinkRoot("/posts/reddit/c/ask/comments/1");

    expect(isDeepLinkRoot("/posts/reddit/c/ask/comments/1")).toBe(true);
    expect(isDeepLinkRoot("/posts/reddit/u/someone")).toBe(false);
  });
});
