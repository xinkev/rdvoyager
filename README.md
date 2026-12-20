# rdvoyager

A fork of [Voyager](https://github.com/aeharding/voyager) that browses Reddit
instead of Lemmy. Android only, personal use, read-only, no login, no server.

## Download

[Latest release APK](https://github.com/xinkev/rdvoyager/releases/latest)

Uninstall the Play Store Voyager first. The package id is still
`app.vger.voyager` and the signing key differs.

## What works

- Front page (r/popular), subreddit feeds, hot/new/top with periods
- Posts, comment threads, community pages, user profiles
- Search: posts and communities, scoped to a subreddit when inside one
- Images and GIFs inline in text posts; first image of galleries
- Native Reddit videos inline
- Reddit deeplinks: `reddit.com`, `www.`, `old.`, `new.`, `m.`, `np.`,
  `redd.it`, post/comment/user links, `/r/<sub>/s/<token>` shares
- Google/Facebook redirect wrappers unwrapped; back exits to the previous app
  after a deeplink
- Voyager's keyword/website blocking and the rest of its settings

## Known gaps

- Read-only: no voting, commenting, saving, subscribing or inbox
- Comments search returns posts (Reddit ignores the comment type here)
- Gallery posts show only the first image
- Profile tab shows the synthetic "reddit" instance, not your account
- No local subscriptions, multiple accounts, moderation, notifications

## How it works

Voyager talks to a Lemmy instance through the `threadiverse` client. This fork
replaces that client with a Reddit-backed one:

- `src/services/reddit/api.ts` — app-only OAuth (`installed_client` grant)
- `src/services/reddit/transform.ts` — Reddit JSON to Lemmy-shaped objects
  (base36 ids become numbers so Voyager's routes work)
- `src/services/reddit/client.ts` — feeds, posts, comments, communities,
  search, profiles
- `src/services/client.ts` — `getClient("reddit")` returns the Reddit client
- `src/features/shared/redditUrl.ts` — Reddit URL and deeplink parsing
- `src/features/auth/authSlice.ts` — seeds a guest "reddit" handle so the app
  boots straight into Reddit

Everything else is untouched Voyager.

## Credentials

The API uses RedReader's public installed-app client id, the same default
patcheddit uses. Reddit issued it to RedReader, not to this project. If it is
revoked, the app stops working.

## Build

Requires Node, pnpm, JDK 21 and the Android SDK.

```sh
pnpm install
./node_modules/.bin/vite build
./node_modules/.bin/cap sync android
```

If `cap sync` cannot write its preferences directory, copy the build by hand:

```sh
rm -rf android/app/src/main/assets/public
mkdir -p android/app/src/main/assets/public
cp -R dist/. android/app/src/main/assets/public/
rm -rf android/app/src/main/assets/public/screenshots \
       android/app/src/main/assets/public/splash
```

Then:

```sh
cd android
JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home \
ANDROID_HOME=$HOME/Library/Android/sdk \
./gradlew assembleRelease
```

APK: `android/app/build/outputs/apk/release/app-release.apk`

Release signing reads `android/key.properties` (gitignored):

```
storeFile=/path/to/keystore.jks
storePassword=...
keyAlias=...
keyPassword=...
```

Without it the build falls back to the upstream CI keystore, which is not
present in a normal checkout.

## Risks

- Borrowed credential; could be revoked at any time.
- Reddit's Data API migration removes access for unmigrated apps on
  **2027-01-12**. This build may stop working then.
- Reddit's terms do not allow reusing another app's client id. Personal use
  only; do not distribute.
