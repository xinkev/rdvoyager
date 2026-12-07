import { describe, expect, it } from "vitest";

import { isRedditMediaHost, parseRedditUrl } from "./redditUrl";

const parse = (url: string) => parseRedditUrl(new URL(url));

describe("parseRedditUrl", () => {
  it("maps a subreddit", () => {
    expect(parse("https://www.reddit.com/r/Android")).toEqual({
      type: "community",
      name: "Android",
    });
  });

  it("ignores trailing slash and sorting paths", () => {
    expect(parse("https://old.reddit.com/r/Android/top/?t=week")).toEqual({
      type: "community",
      name: "Android",
    });
  });

  it("maps a post", () => {
    expect(
      parse("https://www.reddit.com/r/Android/comments/1abc23/some_title/"),
    ).toEqual({ type: "post", subreddit: "Android", postId: 77791179 });
  });

  it("maps a comment deeplink", () => {
    expect(
      parse(
        "https://www.reddit.com/r/Android/comments/1abc23/some_title/k1def2/",
      ),
    ).toEqual({
      type: "comment",
      subreddit: "Android",
      postId: 77791179,
      commentId: 1211628350,
    });
  });

  it("maps users", () => {
    expect(parse("https://www.reddit.com/u/spez")).toEqual({
      type: "user",
      name: "spez",
    });
    expect(parse("https://reddit.com/user/spez/")).toEqual({
      type: "user",
      name: "spez",
    });
  });

  it("maps short links and bare post paths", () => {
    expect(parse("https://redd.it/1abc23")).toEqual({
      type: "post-id",
      postId: 77791179,
    });
    expect(parse("https://www.reddit.com/comments/1abc23")).toEqual({
      type: "post-id",
      postId: 77791179,
    });
  });

  it("marks opaque share links", () => {
    expect(parse("https://www.reddit.com/r/Android/s/AbCdEf")).toEqual({
      type: "share",
      url: "https://www.reddit.com/r/Android/s/AbCdEf",
    });
  });

  it("ignores non-reddit hosts", () => {
    expect(parse("https://lemmy.world/c/technology")).toBeUndefined();
    expect(parse("https://example.com/r/Android")).toBeUndefined();
  });
});

describe("isRedditMediaHost", () => {
  it("covers direct image and video hosts", () => {
    expect(isRedditMediaHost("i.redd.it")).toBe(true);
    expect(isRedditMediaHost("preview.redd.it")).toBe(true);
    expect(isRedditMediaHost("external-preview.redd.it")).toBe(true);
    expect(isRedditMediaHost("v.redd.it")).toBe(true);
  });

  it("does not claim normal reddit pages", () => {
    expect(isRedditMediaHost("www.reddit.com")).toBe(false);
    expect(isRedditMediaHost("reddit.com")).toBe(false);
    expect(isRedditMediaHost("example.com")).toBe(false);
  });
});
