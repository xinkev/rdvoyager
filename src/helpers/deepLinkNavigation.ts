/**
 * A deeplink should not stack on top of the app's start page: when the app is
 * opened from a link, the linked page becomes the root so Android back leaves
 * the app instead of walking in-app history.
 *
 * The URL handler navigates through many helpers, so instead of threading a
 * flag through all of them, the next navigation consumes this one-shot marker.
 */

let replaceNext = false;

export function replaceNextNavigation() {
  replaceNext = true;
}

export function consumeReplaceNavigation(): boolean {
  if (!replaceNext) return false;

  replaceNext = false;

  return true;
}

export function clearReplaceNavigation() {
  replaceNext = false;
}

/**
 * The page a deeplink opened. Back on this page should leave the app, because
 * the user came from another app, not from inside this one.
 */
let deepLinkRootPath: string | undefined;

export function markDeepLinkRoot(path: string) {
  deepLinkRootPath = path;
}

export function isDeepLinkRoot(path: string | undefined): boolean {
  if (!deepLinkRootPath) return false;
  if (!path) return false;

  return path === deepLinkRootPath;
}

export function clearDeepLinkRoot() {
  deepLinkRootPath = undefined;
}

export function currentDeepLinkRoot(): string | undefined {
  return deepLinkRootPath;
}
