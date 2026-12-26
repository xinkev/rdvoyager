/**
 * Reddit URL shapes -> in-app routes.
 *
 * Kept separate from the Lemmy URL handler so the matching stays readable.
 */

import { idToNumber } from "#/services/reddit/transform";

const REDDIT_HOSTS = new Set([
  "reddit.com",
  "www.reddit.com",
  "old.reddit.com",
  "new.reddit.com",
  "m.reddit.com",
  "np.reddit.com",
  "redd.it",
  "www.redd.it",
]);

export type RedditUrlTarget =
  | { type: "community"; name: string }
  | { type: "user"; name: string }
  | { type: "post"; subreddit: string; postId: number }
  | { type: "comment"; subreddit: string; postId: number; commentId: number }
  | { type: "share"; url: string }
  | { type: "post-id"; postId: number };

const REDDIT_MEDIA_HOSTS = new Set([
  "i.redd.it",
  "preview.redd.it",
  "external-preview.redd.it",
  "v.redd.it",
  "b.thumbs.redditmedia.com",
  "a.thumbs.redditmedia.com",
  "styles.redditmedia.com",
  "i.reddituploads.com",
]);

export function isRedditHost(hostname: string): boolean {
  return REDDIT_HOSTS.has(hostname.toLowerCase());
}

/**
 * Hosts that serve reddit images/videos. These are not browsable in-app;
 * they should open in the browser instead of reporting "unknown URL".
 */
export function isRedditMediaHost(hostname: string): boolean {
  const host = hostname.toLowerCase();

  return REDDIT_MEDIA_HOSTS.has(host) || host.endsWith(".redd.it");
}

/**
 * Links from Google results, Facebook and reddit's own redirector wrap the
 * real destination in a query parameter. Passing the wrapper to the browser
 * bounces straight back into the app, so unwrap it first.
 */
const REDIRECT_WRAPPERS: {
  host: (host: string) => boolean;
  params: string[];
}[] = [
  {
    // google.com/url?q=..., google.co.jp/url?q=...
    host: (host) => /^(www\.)?google(\.[a-z]{2,3}){1,2}$/.test(host),
    params: ["q", "url"],
  },
  {
    host: (host) => /^(l|lm)\.facebook\.com$|^facebook\.com$/.test(host),
    params: ["u"],
  },
  {
    host: (host) => host === "out.reddit.com" || host === "reddit.app.link",
    params: ["url", "q"],
  },
];

export function unwrapRedirectUrl(url: URL, depth = 0): URL {
  if (depth > 3) return url;

  const host = url.hostname.toLowerCase();
  const wrapper = REDIRECT_WRAPPERS.find((w) => w.host(host));

  if (!wrapper) return url;

  for (const param of wrapper.params) {
    const value = url.searchParams.get(param);
    if (!value) continue;

    let inner: URL;
    try {
      inner = new URL(value);
    } catch {
      continue;
    }

    if (inner.protocol !== "http:" && inner.protocol !== "https:") continue;

    return unwrapRedirectUrl(inner, depth + 1);
  }

  return url;
}

export function parseRedditUrl(url: URL): RedditUrlTarget | undefined {
  if (!isRedditHost(url.hostname)) return undefined;
  const parts = url.pathname.split("/").filter(Boolean);

  // redd.it/<id> short links
  if (url.hostname.toLowerCase().endsWith("redd.it") && parts[0]) {
    return { type: "post-id", postId: idToNumber(parts[0]) };
  }

  if (parts[0] === "r" && parts[1]) {
    const subreddit = parts[1];

    // /r/<sub>/s/<token> is Reddit's opaque share link.
    if (parts[2] === "s") return { type: "share", url: url.toString() };

    if (parts[2] === "comments" && parts[3]) {
      const postId = idToNumber(parts[3]);
      const commentId = parts[5] ? idToNumber(parts[5]) : undefined;

      return commentId
        ? { type: "comment", subreddit, postId, commentId }
        : { type: "post", subreddit, postId };
    }

    return { type: "community", name: subreddit };
  }

  if ((parts[0] === "u" || parts[0] === "user") && parts[1]) {
    return { type: "user", name: parts[1] };
  }

  if (parts[0] === "comments" && parts[1]) {
    return { type: "post-id", postId: idToNumber(parts[1]) };
  }

  return undefined;
}

/**
 * Reddit's /s/ share links hide the destination behind a redirect, so the
 * only way to expand them is to follow it.
 */
export async function expandRedditShareLink(
  url: string,
  signal?: AbortSignal,
): Promise<URL | undefined> {
  try {
    const response = await fetch(url, { redirect: "follow", signal });
    const expanded = new URL(response.url);
    if (expanded.href !== url) return expanded;
  } catch {
    // WebView fetch is subject to CORS; Reddit's redirect sends no CORS
    // headers, so fall through to the native HTTP client below.
  }

  try {
    const { Capacitor, CapacitorHttp } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return undefined;

    const response = await CapacitorHttp.get({
      url,
      responseType: "text",
    });

    if (!response.url || response.url === url) return undefined;

    return new URL(response.url);
  } catch {
    return undefined;
  }
}

/**
 * True when this app itself is a link handler for the URL's host. Passing such
 * a URL to the system browser makes Android resolve it back to this app:
 * appUrlOpen fires again, the app asks the browser again, and the activity
 * restarts in a tight loop until the app is killed.
 */
export function isAppHandledUrl(url: string): boolean {
  try {
    return isRedditHost(new URL(url).hostname);
  } catch {
    return false;
  }
}
