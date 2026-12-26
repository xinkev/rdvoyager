import { App } from "@capacitor/app";
import { useEffect, useEffectEvent, useRef } from "react";

import useLemmyUrlHandler from "#/features/shared/useLemmyUrlHandler";
import {
  deepLinkFailed,
  unsupportedRedditLink,
} from "#/helpers/toastMessages";
import { useOpenNativeBrowserIfPreferred } from "#/features/shared/useNativeBrowser";
import { openRedditMediaViewer } from "#/features/media/RedditMediaViewer";
import {
  isAppHandledUrl,
  isRedditMediaHost,
  unwrapRedirectUrl,
} from "#/features/shared/redditUrl";
import useAppToast from "#/helpers/useAppToast";
import { useOptimizedIonRouter } from "#/helpers/useOptimizedIonRouter";
import {
  clearReplaceNavigation,
  currentDeepLinkRoot,
  markDeepLinkRoot,
  replaceNextNavigation,
} from "#/helpers/deepLinkNavigation";
import { useAppSelector } from "#/store";

export default function AppUrlListener() {
  const { redirectToLemmyObjectIfNeeded } = useLemmyUrlHandler();
  const router = useOptimizedIonRouter();
  const knownInstances = useAppSelector(
    (state) => state.instances.knownInstances,
  );
  const connectedInstance = useAppSelector(
    (state) => state.auth.connectedInstance,
  );
  const deepLinkReady = useAppSelector((state) => state.deepLinkReady.ready);

  const appUrlToOpen = useRef<
    { url: string; replacesHistory: boolean } | undefined
  >(undefined);
  const lastHandledUrl = useRef<{ url: string; at: number } | undefined>(
    undefined,
  );
  const presentToast = useAppToast();
  const openNativeBrowser = useOpenNativeBrowserIfPreferred();

  const notReady =
    !knownInstances ||
    knownInstances === "pending" ||
    !connectedInstance ||
    !deepLinkReady;

  const onAppUrl = async (url: string, replacesHistory: boolean) => {
    if (notReady) {
      appUrlToOpen.current = { url, replacesHistory };
      return;
    }

    // An app that is its own link handler can bounce the same link back to
    // itself. Ignore identical intents arriving in quick succession so a
    // mistake cannot turn into an endless restart loop.
    const now = Date.now();
    if (
      lastHandledUrl.current?.url === url &&
      now - lastHandledUrl.current.at < 2000
    ) {
      return;
    }
    lastHandledUrl.current = { url, at: now };

    let result;

    if (replacesHistory) replaceNextNavigation();

    try {
      result = await redirectToLemmyObjectIfNeeded(url);
    } catch (error) {
      presentToast(deepLinkFailed);
      throw error;
    } finally {
      // Nothing navigated (unknown host, media, error): don't leave the marker
      // armed for the user's next in-app tap.
      clearReplaceNavigation();
    }

    if (result === "success") {
      // Remember the page the link opened: back there leaves the app.
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          markDeepLinkRoot(
            router.getRouteInfo()?.pathname ?? window.location.pathname,
          ),
        ),
      );
    }

    if (result === "not-found") {
      let target = url;

      try {
        // Don't hand a Google/Facebook wrapper to the browser: it redirects
        // right back into the app and loops.
        target = unwrapRedirectUrl(new URL(url)).toString();
        const host = new URL(target).hostname;

        // Reddit images and videos open in the app, not the browser.
        if (isRedditMediaHost(host)) return openRedditMediaViewer(target);

        // This app is the system handler for reddit hosts. Sending one to
        // the browser makes Android route it straight back here and loop.
        if (isAppHandledUrl(target)) {
          presentToast(unsupportedRedditLink);
          return;
        }
      } catch (_) {
        // fall through to the browser
      }

      // Anything we cannot route in-app (images, unknown hosts) should open
      // in a browser rather than fail with a toast.
      try {
        openNativeBrowser(target);
      } catch (error) {
        presentToast(deepLinkFailed);
      }
    }
  };

  const onAppUrlEvent = useEffectEvent(onAppUrl);

  useEffect(() => {
    const listener = App.addListener("appUrlOpen", (event) => {
      // Launched from a link in another app: the linked page becomes the root,
      // so back returns to that app instead of the feed.
      onAppUrlEvent(event.url, true);
    });

    return () => {
      listener.then((l) => l.remove());
    };
  }, []);

  useEffect(() => {
    if (notReady) return;
    if (!appUrlToOpen.current) return;

    const { url, replacesHistory } = appUrlToOpen.current;
    appUrlToOpen.current = undefined;

    onAppUrlEvent(url, replacesHistory);
  }, [notReady]);

  // Dev-only hook so a deeplink can be exercised in a browser.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (notReady) return;

    const deeplink = new URLSearchParams(window.location.search).get(
      "deeplink",
    );
    if (!deeplink) return;

    (window as unknown as { __deepLinkRoot: unknown }).__deepLinkRoot = () =>
      currentDeepLinkRoot();
    window.history.replaceState(null, "", window.location.pathname);
    onAppUrlEvent(deeplink, true);
  }, [notReady]);

  return null;
}
