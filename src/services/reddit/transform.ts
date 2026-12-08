/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Reddit JSON -> threadiverse (Lemmy-shaped) objects.
 *
 * Voyager only ever sees these mapped objects, so the UI code stays
 * untouched. Shapes follow the Lemmy 1.x schema that `threadiverse`
 * validates against; anything we cannot know (votes, moderation state) is
 * filled with read-only defaults.
 */

import { redditAudioUrlFor, registerRedditAudio } from "./mediaRegistry";

const now = () => new Date().toISOString();

const iso = (createdUtc?: number) =>
  new Date((createdUtc ?? Date.now() / 1000) * 1000).toISOString();

/**
 * Reddit ids are base36. Voyager routes want numbers, so we convert. It is
 * reversible: number.toString(36) gives the original id back.
 */
export function idToNumber(id36: string): number {
  const parsed = parseInt(id36, 36);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function numberToId(id: number): string {
  return id.toString(36);
}

/** Reddit fullnames are typed (`t3_abc`), so keep the type when unwrapping. */
export function thingId(fullname: string | undefined): string {
  if (!fullname) return "";
  const [, id] = fullname.split("_");
  return id ?? fullname;
}

function decodeEntities(value: string | undefined) {
  if (!value) return undefined;

  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

const REDDIT_ORIGIN = "https://www.reddit.com";

export function personFromReddit(author: string | undefined): any {
  const name = author ?? "[deleted]";

  return {
    id: idToNumber(name.slice(0, 8)) || name.length,
    name,
    display_name: name,
    ap_id: `${REDDIT_ORIGIN}/user/${name}`,
    avatar: undefined,
    banner: undefined,
    bio: undefined,
    bot_account: name.endsWith("bot"),
    deleted: name === "[deleted]",
    local: true,
    // Listings do not include the author's account age. Use the epoch so the
    // "new account" badge does not fire for everyone.
    published_at: iso(0),
    post_count: 0,
    comment_count: 0,
  };
}

export function communityFromReddit(reddit: any, fallbackName?: string): any {
  const name = reddit?.display_name ?? reddit?.subreddit ?? fallbackName ?? "";

  return {
    id: idToNumber(name.slice(0, 12)) || name.length,
    name,
    title: reddit?.title ?? name,
    summary: reddit?.public_description ?? undefined,
    sidebar: reddit?.description ?? undefined,
    ap_id: `${REDDIT_ORIGIN}/r/${name}`,
    icon: decodeEntities(reddit?.community_icon ?? reddit?.icon_img),
    banner: decodeEntities(reddit?.banner_background_image ?? reddit?.banner_img),
    subscribers: reddit?.subscribers ?? 0,
    subscribers_local: reddit?.subscribers ?? 0,
    posts: 0,
    comments: 0,
    users_active_day: reddit?.accounts_active ?? 0,
    users_active_week: 0,
    users_active_month: 0,
    users_active_half_year: 0,
    deleted: false,
    removed: false,
    nsfw: !!reddit?.over18,
    local: true,
    posting_restricted_to_mods: !!reddit?.submission_type,
    visibility: "public",
    published_at: iso(reddit?.created_utc),
  };
}

function thumbnailFor(post: any): string | undefined {
  const preview = post?.preview?.images?.[0]?.source?.url;
  if (preview) return decodeEntities(preview);

  const thumb = post?.thumbnail;
  if (!thumb || ["self", "default", "nsfw", "spoiler", "image"].includes(thumb))
    return undefined;

  return thumb;
}

/**
 * Reddit keeps playable video and gallery images out of `url`. Pull the real
 * media address so Voyager renders it inline instead of as a link card.
 */
function redditMedia(post: any): { url: string; type?: string } | undefined {
  const video = post?.media?.reddit_video ?? post?.secure_media?.reddit_video;

  if (post?.is_video && video?.fallback_url) {
    const url = decodeEntities(video.fallback_url)!;
    const audioUrl = redditAudioUrlFor(url);

    // Reddit's mp4 is video-only; the player syncs this second stream.
    if (audioUrl) registerRedditAudio(url, audioUrl);

    return { url, type: "video/mp4" };
  }

  if (post?.is_gallery) {
    const items: any[] = post?.gallery_data?.items ?? [];
    const metadata = post?.media_metadata ?? {};

    for (const item of items) {
      const media = metadata[item?.media_id];
      const variant = media?.s;

      const url = variant?.u ?? variant?.gif ?? variant?.mp4 ?? media?.gif;
      if (!url) continue;

      return {
        url: decodeEntities(url)!,
        type: media?.m ?? (variant?.mp4 ? "video/mp4" : undefined),
      };
    }
  }

  return undefined;
}

function postUrl(post: any): string | undefined {
  const media = redditMedia(post);
  if (media) return media.url;

  if (post?.is_self) return undefined;

  return post?.url_overridden_by_dest ?? post?.url;
}

/**
 * Reddit rich-text posts keep images as bare URLs, one per line. Voyager's
 * markdown only renders images written as ![alt](url), so rewrite those lines
 * or the post shows nothing but links.
 */
const BARE_MEDIA_LINE =
  /^https?:\/\/(?:(?:i|preview|external-preview)\.redd\.it|[\w.-]*redd\.it)\/[^\s()]+\.(?:jpe?g|png|gif|webp)(?:\?[^\s()]*)?$/i;

function inlineBareMedia(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();

      return BARE_MEDIA_LINE.test(trimmed) ? `![](${trimmed})` : line;
    })
    .join("\n");
}

function postBody(post: any, kind: "post" | "comment", content?: string) {
  if (kind === "comment") return content ? inlineBareMedia(content) : "";

  return post?.selftext?.length ? inlineBareMedia(post.selftext) : undefined;
}

export function postViewFromReddit(post: any): any {
  const community = communityFromReddit(post);
  const creator = personFromReddit(post?.author);
  const id = idToNumber(post?.id ?? "");

  const score = post?.score ?? 0;
  const upvotes = post?.ups ?? Math.max(score, 0);
  const downvotes = post?.downs ?? Math.max(-score, 0);

  const mappedPost = {
    id,
    name: post?.title ?? "",
    body: postBody(post, "post"),
    url: postUrl(post),
    url_content_type: redditMedia(post)?.type ?? post?.post_hint ?? undefined,
    thumbnail_url: thumbnailFor(post),
    alt_text: decodeEntities(post?.preview?.images?.[0]?.source?.url)
      ? undefined
      : undefined,
    ap_id: `${REDDIT_ORIGIN}${post?.permalink ?? `/comments/${post?.id}`}`,
    creator_id: creator.id,
    community_id: community.id,
    comments: post?.num_comments ?? 0,
    score,
    upvotes,
    downvotes,
    nsfw: !!post?.over_18,
    locked: !!post?.locked,
    removed: !!post?.removed_by_category,
    deleted: !!post?.removed_by_category,
    local: true,
    language_id: 0,
    published_at: iso(post?.created_utc),
    embed_title: undefined,
    embed_description: undefined,
    featured_community: !!post?.stickied,
    featured_local: false,
  };

  return {
    post: mappedPost,
    creator,
    community,
    creator_is_moderator: !!post?.author_flair_text,
    creator_is_admin: false,
    creator_banned_from_community: false,
    creator_blocked: false,
    banned_from_community: false,
    subscribed: "NotSubscribed",
    saved: false,
    read: false,
    hidden: false,
    notifications: "replies_and_mentions",
    unread_comments: 0,
    tags: [],
    counts: {
      post_id: id,
      comments: post?.num_comments ?? 0,
      score,
      upvotes,
      downvotes,
      published_at: iso(post?.created_utc),
      newest_comment_time_at: iso(post?.created_utc),
      newest_comment_time_necro_at: undefined,
    },
  };
}

/**
 * Reddit nests replies. Lemmy (and Voyager) expect a flat list with a
 * `path` that encodes ancestry, e.g. "0.42.43".
 */
export function commentViewsFromReddit(
  children: any[],
  post?: any,
  parentPath = "0",
): any[] {
  const out: any[] = [];

  const creator = personFromReddit(post?.author);
  const community = communityFromReddit(post);
  const postId = idToNumber(post?.id ?? "");

  const minimalPost = post
    ? {
        id: postId,
        name: post?.title ?? "",
        ap_id: `${REDDIT_ORIGIN}${post?.permalink ?? ""}`,
        creator_id: creator.id,
        community_id: community.id,
        body: undefined,
        url: undefined,
        comments: post?.num_comments ?? 0,
        score: post?.score ?? 0,
        upvotes: post?.ups ?? 0,
        downvotes: post?.downs ?? 0,
        nsfw: !!post?.over_18,
        locked: !!post?.locked,
        removed: false,
        deleted: false,
        local: true,
        language_id: 0,
        published_at: iso(post?.created_utc),
      }
    : undefined;

  const walk = (nodes: any[], parent: string) => {
    for (const node of nodes ?? []) {
      if (node?.kind === "more") continue;

      const data = node?.data;
      if (!data?.id) continue;

      const id = idToNumber(data.id);
      const path = `${parent}.${id}`;
      const author = personFromReddit(data.author);

      const mappedComment = {
        id,
        content: postBody(data, "comment", data.body),
        path,
        creator_id: author.id,
        post_id: postId,
        ap_id: `${REDDIT_ORIGIN}${data.permalink ?? ""}`,
        local: true,
        language_id: 0,
        deleted: data.author === "[deleted]",
        removed: false,
        removed_by_category: undefined,
        distinguished: data.distinguished ?? false,
        published_at: iso(data.created_utc),
        updated_at: undefined,
        // Voyager computes the total from the entity itself, not counts.
        score: data.score ?? 0,
        upvotes: data.ups ?? Math.max(data.score ?? 0, 0),
        downvotes: data.downs ?? Math.max(-(data.score ?? 0), 0),
      };

      const score = data.score ?? 0;

      out.push({
        comment: mappedComment,
        creator: { ...author, is_moderator: false },
        post: minimalPost,
        community,
        counts: {
          comment_id: id,
          score,
          upvotes: data.ups ?? Math.max(score, 0),
          downvotes: data.downs ?? Math.max(-score, 0),
          published_at: iso(data.created_utc),
          child_count: data.replies?.data?.children?.length ?? 0,
        },
        creator_is_moderator: !!data.distinguished,
        creator_is_admin: false,
        creator_banned_from_community: false,
        creator_blocked: false,
        banned_from_community: false,
        subscribed: "NotSubscribed",
        saved: false,
        my_vote: undefined,
      });

      const replies = data.replies?.data?.children;
      if (Array.isArray(replies)) walk(replies, path);
    }
  };

  walk(children, parentPath);

  return out;
}

export function personViewFromReddit(user: any): any {
  const person = personFromReddit(user?.name ?? user?.data?.name);

  return {
    person: {
      ...person,
      display_name: user?.subreddit?.title ?? person.display_name,
      bio: user?.subreddit?.public_description ?? undefined,
      avatar: decodeEntities(user?.snoovatar_img ?? user?.icon_img),
      banner: decodeEntities(user?.subreddit?.banner_img),
      post_count: user?.link_karma ?? 0,
      comment_count: user?.comment_karma ?? 0,
      published_at: iso(user?.created_utc),
    },
    counts: {
      person_id: person.id,
      post_count: user?.link_karma ?? 0,
      post_score: 0,
      comment_count: user?.comment_karma ?? 0,
      comment_score: 0,
    },
  };
}
