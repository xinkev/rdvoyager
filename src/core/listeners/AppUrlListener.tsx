import { App } from "@capacitor/app";
import { useEffect, useEffectEvent, useRef } from "react";

import useLemmyUrlHandler from "#/features/shared/useLemmyUrlHandler";
import { deepLinkFailed } from "#/helpers/toastMessages";
import { useOpenNativeBrowserIfPreferred } from "#/features/shared/useNativeBrowser";
import { openRedditMediaViewer } from "#/features/media/RedditMediaViewer";
import {
  isRedditMediaHost,
  unwrapRedirectUrl,
} from "#/features/shared/redditUrl";
import useAppToast from "#/helpers/useAppToast";
import { useAppSelector } from "#/store";

export default function AppUrlListener() {
  const { redirectToLemmyObjectIfNeeded } = useLemmyUrlHandler();
  const knownInstances = useAppSelector(
    (state) => state.instances.knownInstances,
  );
  const connectedInstance = useAppSelector(
    (state) => state.auth.connectedInstance,
  );
  const deepLinkReady = useAppSelector((state) => state.deepLinkReady.ready);

  const appUrlToOpen = useRef<string>(undefined);
  const presentToast = useAppToast();
  const openNativeBrowser = useOpenNativeBrowserIfPreferred();

  const notReady =
    !knownInstances ||
    knownInstances === "pending" ||
    !connectedInstance ||
    !deepLinkReady;

  const onAppUrl = async (url: string) => {
    if (notReady) {
      appUrlToOpen.current = url;
      return;
    }

    let result;

    try {
      result = await redirectToLemmyObjectIfNeeded(url);
    } catch (error) {
      presentToast(deepLinkFailed);
      throw error;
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
      onAppUrlEvent(event.url);
    });

    return () => {
      listener.then((l) => l.remove());
    };
  }, []);

  useEffect(() => {
    if (notReady) return;
    if (!appUrlToOpen.current) return;

    onAppUrlEvent(appUrlToOpen.current);
    appUrlToOpen.current = undefined;
  }, [notReady]);

  return null;
}
