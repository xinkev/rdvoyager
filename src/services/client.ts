import { ThreadiverseClient } from "threadiverse";

import { getPlatform, isAndroid } from "#/helpers/device";

import platformFetch from "./platformFetch";
import { RedditClient } from "./reddit/client";

// Also hardcoded in capacitor.config.ts appendUserAgent (can't import there)
export const USER_AGENT = "VoyagerApp/1.0";

/**
 * The app is Reddit-only in this build, so a single synthetic "instance"
 * stands in for reddit.com.
 */
export function isRedditInstance(url: string | undefined): boolean {
  if (!url) return false;

  return (
    url === "reddit" ||
    url === "www.reddit.com" ||
    url === "reddit.com" ||
    url === "old.reddit.com"
  );
}

export function buildBaseHeaders({
  android,
  native,
}: {
  android: boolean;
  native: boolean;
}) {
  return {
    ["User-Agent"]: USER_AGENT,

    // Android WebView strips User-Agent once headers enter a Request object
    // (https://issues.chromium.org/issues/40450316), replacing it with the
    // browser UA — which trips Cloudflare bot protection on some instances.
    // Capacitor's native layer converts x-cap-user-agent (which survives)
    // back to User-Agent on both its GET interceptor and plugin bridge paths.
    ...(native && android && { ["x-cap-user-agent"]: USER_AGENT }),
  };
}

const BASE_HEADERS = buildBaseHeaders({
  android: isAndroid(),
  native: getPlatform() === "capacitor",
});

export function buildBaseClientUrl(url: string): string {
  if (isRedditInstance(url)) {
    return "https://www.reddit.com";
  }

  if (import.meta.env.VITE_FORCE_LEMMY_INSECURE) {
    return `http://${url}`;
  }

  return `https://${url}`;
}

export function getClient(url: string, jwt?: string) {
  if (isRedditInstance(url)) {
    // Reddit does not need (or allow) Voyager-style host + port URLs.
    return new RedditClient(url) as unknown as ThreadiverseClient;
  }

  return new ThreadiverseClient(buildBaseClientUrl(url), {
    fetchFunction: platformFetch,
    headers: jwt
      ? {
          ...BASE_HEADERS,
          Authorization: `Bearer ${jwt}`,
          ["Cache-Control"]: "no-cache", // otherwise may get back cached site response (despite JWT)
        }
      : BASE_HEADERS,
  });
}
