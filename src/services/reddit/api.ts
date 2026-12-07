/**
 * Reddit API access without a Reddit login.
 *
 * Mirrors what RedReader does (and what patcheddit spoofs): the
 * `installed_client` grant, which yields an app-only token for public
 * content. No user account, no OAuth consent screen.
 *
 * The client id below is RedReader's public installed-app id. It is not a
 * secret (installed apps cannot keep secrets), but it is not ours either.
 */

const CLIENT_ID = "yH0aTnJEt6qUgGn835B4vg";
const USER_AGENT = "org.quantumbadger.redreader/1.27";

const TOKEN_URL = "https://www.reddit.com/api/v1/access_token";
const API_BASE = "https://oauth.reddit.com";

// Reddit tokens last ~24h; refresh a bit early.
const TOKEN_LIFETIME_MS = 20 * 60 * 60 * 1000;

let cachedToken: { token: string; obtainedAt: number } | undefined;
let inFlight: Promise<string> | undefined;

function deviceId() {
  const KEY = "reddit_device_id";

  let id = localStorage.getItem(KEY);
  if (id) return id;

  id = Array.from({ length: 32 }, () =>
    Math.floor(Math.random() * 36).toString(36),
  ).join("");

  localStorage.setItem(KEY, id);

  return id;
}

async function fetchToken(): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "https://oauth.reddit.com/grants/installed_client",
    device_id: deviceId(),
  });

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${CLIENT_ID}:`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`Reddit token request failed: ${response.status}`);
  }

  const json = await response.json();

  if (!json.access_token) {
    throw new Error("Reddit token response had no access_token");
  }

  cachedToken = { token: json.access_token, obtainedAt: Date.now() };

  return json.access_token;
}

export async function getToken(): Promise<string> {
  if (cachedToken && Date.now() - cachedToken.obtainedAt < TOKEN_LIFETIME_MS) {
    return cachedToken.token;
  }

  inFlight ??= fetchToken().finally(() => {
    inFlight = undefined;
  });

  return inFlight;
}

export function invalidateToken() {
  cachedToken = undefined;
}

export interface RedditRequestOptions {
  signal?: AbortSignal;
  query?: Record<string, string | number | boolean | undefined | null>;
}

/**
 * GET against oauth.reddit.com. Retries once with a fresh token on 401.
 */
export async function redditGet<T>(
  path: string,
  { signal, query }: RedditRequestOptions = {},
): Promise<T> {
  const url = new URL(path, API_BASE);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, String(value));
  }

  const doFetch = async (token: string) =>
    fetch(url.toString(), {
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": USER_AGENT,
      },
    });

  let token = await getToken();
  let response = await doFetch(token);

  if (response.status === 401) {
    invalidateToken();
    token = await getToken();
    response = await doFetch(token);
  }

  if (!response.ok) {
    throw new Error(`Reddit request failed: ${response.status} ${path}`);
  }

  return response.json();
}

export const REDDIT_USER_AGENT = USER_AGENT;
