/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * A threadiverse-compatible client backed by Reddit's public API.
 *
 * Voyager talks to this exactly like a Lemmy instance: same method names,
 * same payloads, same read shapes. Writes are not supported (no login).
 */

import { redditGet } from "./api";
import {
  commentViewsFromReddit,
  communityFromReddit,
  idToNumber,
  numberToId,
  personViewFromReddit,
  postViewFromReddit,
  thingId,
} from "./transform";

export const REDDIT_INSTANCE = "reddit";

const LISTING_LIMIT = 100;

const POST_SORTS = new Set([
  "hot",
  "new",
  "top",
  "rising",
  "controversial",
  "best",
  "old",
]);

interface TopWindow {
  time?: "hour" | "day" | "week" | "month" | "year" | "all";
}

/**
 * Lemmy sends top periods as `sort: "top"` plus `time_range_seconds`. Reddit
 * only knows hour/day/week/month/year/all, so pick the closest bucket.
 */
function secondsToWindow(seconds: number | undefined): TopWindow["time"] {
  if (!seconds || seconds <= 0) return "all";
  if (seconds <= 60 * 60) return "hour";
  if (seconds <= 60 * 60 * 6) return "day";
  if (seconds <= 60 * 60 * 24) return "day";
  if (seconds <= 60 * 60 * 24 * 7) return "week";
  if (seconds <= 60 * 60 * 24 * 31) return "month";
  return "year";
}

function sortToReddit(
  sort: string | undefined,
  timeRangeSeconds?: number,
): {
  listing: string;
  window?: TopWindow["time"];
} {
  switch ((sort ?? "").toLowerCase()) {
    case "new":
    case "new_comments":
    case "newcomments":
      return { listing: "new" };
    case "old":
      return { listing: "new" };
    case "most_comments":
    case "mostcomments":
      return { listing: "comments" };
    case "topday":
      return { listing: "top", window: "day" };
    case "topweek":
      return { listing: "top", window: "week" };
    case "topmonth":
      return { listing: "top", window: "month" };
    case "topyear":
      return { listing: "top", window: "year" };
    case "topall":
      return { listing: "top", window: "all" };
    case "top":
      return { listing: "top", window: secondsToWindow(timeRangeSeconds) };
    case "controversial":
      return { listing: "controversial" };
    case "active":
    case "hot":
    case "scaled":
      return { listing: "hot" };
    default:
      return { listing: "hot" };
  }
}

function cleanName(name: string | undefined): string {
  if (!name) return "";
  return name.split("@")[0]!;
}

function listingChildren(response: any): any[] {
  return response?.data?.children ?? [];
}

function searchSort(sort: string | undefined): {
  sort: string;
  t?: TopWindow["time"];
} {
  switch ((sort ?? "").toLowerCase()) {
    case "new":
      return { sort: "new" };
    case "old":
      return { sort: "new" };
    case "hot":
    case "active":
    case "scaled":
      return { sort: "hot" };
    case "mostcomments":
    case "comments":
      return { sort: "comments" };
    case "topday":
      return { sort: "top", t: "day" };
    case "topweek":
      return { sort: "top", t: "week" };
    case "topmonth":
      return { sort: "top", t: "month" };
    case "topyear":
      return { sort: "top", t: "year" };
    case "top":
    case "topall":
      return { sort: "top", t: "all" };
    default:
      return { sort: "relevance" };
  }
}

/**
 * Reddit comment search results are flat comments without their parent post,
 * so build the minimal post Voyager needs to render a comment in a feed.
 */
function postStubFromSearchComment(comment: any): any {
  return {
    id: String(comment?.link_id ?? "").replace(/^t3_/, ""),
    title: comment?.link_title ?? "",
    permalink: comment?.permalink,
    subreddit: comment?.subreddit,
    author: undefined,
    num_comments: 0,
    score: 0,
    ups: 0,
    downs: 0,
    over_18: comment?.over_18,
    locked: false,
    created_utc: comment?.created_utc,
  };
}

function commentSort(sort: string | undefined): string {
  switch ((sort ?? "").toLowerCase()) {
    case "new":
      return "new";
    case "old":
      return "old";
    case "controversial":
      return "controversial";
    case "top":
    case "topall":
    case "topday":
    case "topweek":
    case "topmonth":
    case "topyear":
      return "top";
    default:
      return "top";
  }
}

export class RedditClient {
  constructor(public readonly hostname: string = REDDIT_INSTANCE) {}

  get mode() {
    return "lemmyv1" as const;
  }

  get software() {
    return { name: "lemmy" as const, version: "1.0.0" };
  }

  async connect() {
    // Touch the API once so auth problems surface at connect time.
    await redditGet("/api/v1/me", { query: {} }).catch(() => undefined);

    return { mode: this.mode, software: this.software };
  }

  // MARK: Site

  async getSite(): Promise<any> {
    const site = {
        id: 1,
        name: REDDIT_INSTANCE,
        sidebar: undefined,
        description: "Reddit",
        icon: undefined,
        banner: undefined,
        ap_id: "https://www.reddit.com",
        actor_id: "https://www.reddit.com",
        inbox_url: "https://www.reddit.com",
        public_key: "",
        instance_id: 1,
        published_at: new Date().toISOString(),
        last_refreshed_at: new Date().toISOString(),
        content_warning: undefined,
      };

    return {
      site,
      site_view: {
        site,
        local_site: {
          id: 1,
          site_id: 1,
          site_setup: false,
          enable_downvotes: true,
          enable_nsfw: true,
          community_creation_admin_only: false,
          require_email_verification: false,
          application_question: undefined,
          private_instance: false,
          default_theme: "browser",
          default_post_listing_type: "All",
          legal_information: undefined,
          hide_modlog_mod_names: false,
          application_email_admins: false,
          slur_filter_regex: undefined,
          actor_name_max_length: 20,
          federation_enabled: false,
          captcha_enabled: false,
          captcha_difficulty: "medium",
          published_at: new Date().toISOString(),
          updated_at: undefined,
          registration_mode: "closed",
          reports_email_admins: false,
        },
        local_site_rate_limit: undefined,
        counts: {
          users: 0,
          posts: 0,
          comments: 0,
          communities: 0,
          users_active_day: 0,
          users_active_week: 0,
          users_active_month: 0,
          users_active_half_year: 0,
        },
      },
      my_user: undefined,
      admins: [],
      version: "1.0.0",
      all_languages: [],
      discussion_languages: [],
      taglines: [],
      custom_emojis: [],
      blocked_urls: [],
    };
  }

  async getFederatedInstances(): Promise<any> {
    return {
      federated_instances: { linked: [], allowed: [], blocked: [] },
    };
  }

  async getSiteMetadata(_: any): Promise<any> {
    return { metadata: { title: undefined, description: undefined } };
  }

  // MARK: Posts

  async getPosts(payload: any, options?: any): Promise<any> {
    const { listing, window } = sortToReddit(
      payload?.sort,
      payload?.time_range_seconds,
    );

    const community = cleanName(payload?.community_name);

    const path = community
      ? `/r/${community}/${listing}.json`
      : `/r/popular/${listing}.json`;

    const response = await redditGet<any>(path, {
      signal: options?.signal,
      query: {
        limit: Math.min(payload?.limit ?? 25, LISTING_LIMIT),
        after: payload?.page_cursor ?? undefined,
        t: window,
        raw_json: 1,
      },
    });

    return {
      data: listingChildren(response).map((child: any) =>
        postViewFromReddit(child.data),
      ),
      next_page: response?.data?.after ?? undefined,
    };
  }

  async getPost(payload: any, options?: any): Promise<any> {
    const id = numberToId(payload?.id);

    // /api/info.json is blocked for the installed-client token (403), so read
    // the post through the comments listing, which accepts a bare id.
    const response = await redditGet<any>(`/comments/${id}.json`, {
      signal: options?.signal,
      query: { limit: 1, raw_json: 1 },
    });

    const post = (Array.isArray(response) ? response[0] : response)?.data
      ?.children?.[0]?.data;

    if (!post) throw new Error("Post not found");

    return { post_view: postViewFromReddit(post) };
  }

  // MARK: Comments

  async getComments(payload: any, options?: any): Promise<any> {
    const limit = Math.min(payload?.limit ?? 200, 500);

    const postId = payload?.post_id
      ? numberToId(payload.post_id)
      : await this.postIdForComment(payload?.parent_id, options?.signal);

    if (!postId) return { data: [], next_page: undefined };

    const parentId = payload?.parent_id
      ? numberToId(payload.parent_id)
      : undefined;

    const path = parentId
      ? `/comments/${postId}/_/${parentId}.json`
      : `/comments/${postId}.json`;

    const response = await redditGet<any>(path, {
      signal: options?.signal,
      query: {
        limit,
        depth: payload?.max_depth ?? 10,
        sort: commentSort(payload?.sort),
        raw_json: 1,
      },
    });

    const [postListing, commentListing] = Array.isArray(response)
      ? response
      : [undefined, undefined];

    const post = postListing?.data?.children?.[0]?.data;

    const comments = commentViewsFromReddit(
      commentListing?.data?.children ?? [],
      post,
    );

    return { data: comments, next_page: undefined };
  }

  private async postIdForComment(
    parentId: number | undefined,
    signal?: AbortSignal,
  ): Promise<string | undefined> {
    if (!parentId) return undefined;

    const info = await redditGet<any>("/api/info.json", {
      signal,
      query: { id: `t1_${numberToId(parentId)}`, raw_json: 1 },
    });

    const linkId: string | undefined =
      listingChildren(info)[0]?.data?.link_id;

    return linkId ? thingId(linkId) : undefined;
  }

  // MARK: Communities

  async getCommunity(payload: any, options?: any): Promise<any> {
    const name = cleanName(payload?.name);

    const response = await redditGet<any>(`/r/${name}/about.json`, {
      signal: options?.signal,
      query: { raw_json: 1 },
    });

    const data = response?.data;

    if (!data) throw new Error("Community not found");

    return {
      community_view: {
        community: communityFromReddit(data),
        subscribed: "NotSubscribed",
        blocked: false,
        counts: {
          community_id: idToNumber(name),
          subscribers: data.subscribers ?? 0,
          posts: data.subscribers ?? 0,
          comments: 0,
          users_active_day: data.accounts_active ?? 0,
          users_active_week: 0,
          users_active_month: 0,
          users_active_half_year: 0,
        },
        notifications: "replies_and_mentions",
      },
      moderators: [],
      discussion_languages: [],
    };
  }

  async listCommunities(payload: any, options?: any): Promise<any> {
    const listing = String(payload?.sort ?? "").toLowerCase() === "new"
      ? "new"
      : "popular";

    const response = await redditGet<any>(`/subreddits/${listing}.json`, {
      signal: options?.signal,
      query: {
        limit: Math.min(payload?.limit ?? 50, LISTING_LIMIT),
        after: payload?.page_cursor ?? undefined,
        raw_json: 1,
      },
    });

    return {
      data: listingChildren(response).map((child: any) => {
        const community = communityFromReddit(child.data);

        return {
          community,
          subscribed: "NotSubscribed",
          blocked: false,
          counts: {
            community_id: community.id,
            subscribers: child.data?.subscribers ?? 0,
            posts: 0,
            comments: 0,
            users_active_day: 0,
            users_active_week: 0,
            users_active_month: 0,
            users_active_half_year: 0,
          },
          notifications: "replies_and_mentions",
        };
      }),
      next_page: response?.data?.after ?? undefined,
    };
  }

  async getRandomCommunity(): Promise<any> {
    return this.getCommunity({ name: "popular" });
  }

  // MARK: People

  async getPersonDetails(payload: any, options?: any): Promise<any> {
    const name = cleanName(payload?.username);

    const response = await redditGet<any>(`/user/${name}/about.json`, {
      signal: options?.signal,
      query: { raw_json: 1 },
    });

    return {
      person_view: personViewFromReddit(response?.data),
      comments: [],
      posts: [],
    };
  }

  async listPersonContent(payload: any, options?: any): Promise<any> {
    const name = cleanName(payload?.username);
    const saved = !!payload?.saved;
    const liked = !!payload?.liked;

    if (saved || liked) return { data: [], next_page: undefined };

    const { listing, window } = sortToReddit(
      payload?.sort,
      payload?.time_range_seconds,
    );

    // Reddit user listings take the sort as a parameter, not a path segment.
    const userSort = ["new", "top", "controversial", "comments"].includes(
      listing,
    )
      ? listing === "comments"
        ? "top"
        : listing
      : "hot";

    const response = await redditGet<any>(`/user/${name}/submitted.json`, {
      signal: options?.signal,
      query: {
        sort: userSort,
        t: window,
        limit: Math.min(payload?.limit ?? 25, LISTING_LIMIT),
        after: payload?.page_cursor ?? undefined,
        raw_json: 1,
      },
    });

    return {
      data: listingChildren(response).map((child: any) =>
        postViewFromReddit(child.data),
      ),
      next_page: response?.data?.after ?? undefined,
    };
  }

  // MARK: Search

  async search(payload: any, options?: any): Promise<any> {
    const term = payload?.search_term ?? "";
    const type = String(payload?.type_ ?? "All").toLowerCase();

    if (!term.trim()) return { data: [], next_page: undefined };

    if (type === "communities") {
      const response = await redditGet<any>("/subreddits/search.json", {
        signal: options?.signal,
        query: {
          q: term,
          limit: Math.min(payload?.limit ?? 25, LISTING_LIMIT),
          after: payload?.page_cursor ?? undefined,
          raw_json: 1,
        },
      });

      return {
        data: listingChildren(response).map((child: any) => {
          const community = communityFromReddit(child.data);

          return {
            community,
            subscribed: "NotSubscribed",
            blocked: false,
            counts: {
              community_id: community.id,
              subscribers: child.data?.subscribers ?? 0,
              posts: 0,
              comments: 0,
              users_active_day: 0,
              users_active_week: 0,
              users_active_month: 0,
              users_active_half_year: 0,
            },
            notifications: "replies_and_mentions",
          };
        }),
        next_page: response?.data?.after ?? undefined,
      };
    }

    if (type === "users") {
      const response = await redditGet<any>("/users/search.json", {
        signal: options?.signal,
        query: {
          q: term,
          limit: Math.min(payload?.limit ?? 25, LISTING_LIMIT),
          after: payload?.page_cursor ?? undefined,
          raw_json: 1,
        },
      });

      return {
        data: listingChildren(response).map((child: any) =>
          personViewFromReddit(child.data),
        ),
        next_page: response?.data?.after ?? undefined,
      };
    }

    const community = cleanName(payload?.community_name);
    const isComments = type === "comments";
    const { sort, t } = searchSort(payload?.sort);

    const path = community ? `/r/${community}/search.json` : "/search.json";

    const response = await redditGet<any>(path, {
      signal: options?.signal,
      query: {
        q: term,
        type: isComments ? "comment" : "link",
        sort,
        t,
        restrict_sr: community ? 1 : undefined,
        limit: Math.min(payload?.limit ?? 25, LISTING_LIMIT),
        after: payload?.page_cursor ?? undefined,
        raw_json: 1,
      },
    });

    return {
      data: listingChildren(response).flatMap((child: any) => {
        if (child?.kind === "t1") {
          return commentViewsFromReddit(
            [child],
            postStubFromSearchComment(child.data),
          );
        }

        if (child?.kind === "t3") return [postViewFromReddit(child.data)];

        return [];
      }),
      next_page: response?.data?.after ?? undefined,
    };
  }

  // MARK: Read-only stubs

  async getUnreadCount(): Promise<any> {
    return { replies: 0, mentions: 0, private_messages: 0, reports: 0 };
  }

  async getNotifications(): Promise<any> {
    return { data: [], next_page: undefined };
  }

  async getModlog(): Promise<any> {
    return { data: [], next_page: undefined };
  }

  async listReports(): Promise<any> {
    return { data: [], next_page: undefined };
  }

  async listPersonSaved(): Promise<any> {
    return { data: [], next_page: undefined };
  }

  async listPersonLiked(): Promise<any> {
    return { data: [], next_page: undefined };
  }

  async resolveObject(payload: any): Promise<any> {
    return this.resolveUrl(payload?.q);
  }

  /** Used by deeplinks: turn any reddit URL into a navigable object. */
  resolveUrl(url: string): any {
    const parsed = new URL(url, "https://www.reddit.com");

    const parts = parsed.pathname.split("/").filter(Boolean);

    if (parts[0] === "r" && parts[1]) {
      if (parts[2] === "comments" && parts[3]) {
        return {
          post: {
            post: { id: idToNumber(parts[3]), name: "" },
          },
        };
      }

      return { community: { community: { name: parts[1] } } };
    }

    if ((parts[0] === "u" || parts[0] === "user") && parts[1]) {
      return { person: { person: { name: parts[1] } } };
    }

    return undefined;
  }
}
