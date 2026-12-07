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
    return new URL(response.url);
  } catch {
    return undefined;
  }
}
