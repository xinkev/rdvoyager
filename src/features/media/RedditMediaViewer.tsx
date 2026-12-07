import { close as closeIcon } from "ionicons/icons";
import { IonIcon } from "@ionic/react";
import { useEffect, useState } from "react";

/**
 * A bare reddit media link has no post to live in, so show it full screen
 * here instead of bouncing out to a browser.
 */

type Listener = (url: string | undefined) => void;

let listener: Listener | undefined;

export function openRedditMediaViewer(url: string) {
  listener?.(url);
}

const VIDEO_EXTENSIONS = [".mp4", ".webm", ".m3u8"];

function isVideoUrl(url: string) {
  const path = url.split(/[?#]/)[0]!.toLowerCase();

  return VIDEO_EXTENSIONS.some((extension) => path.endsWith(extension));
}

export default function RedditMediaViewer() {
  const [url, setUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    listener = setUrl;

    return () => {
      listener = undefined;
    };
  }, []);

  /**
   * Push a history entry while open so the Android back button (and browser
   * back) closes the viewer instead of navigating the app underneath it.
   */
  useEffect(() => {
    if (!url) return;

    const onPopState = () => setUrl(undefined);

    window.addEventListener("popstate", onPopState);
    window.history.pushState({ redditMediaViewer: true }, "");

    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [url]);

  if (!url) return;

  const close = () => {
    if ((window.history.state as { redditMediaViewer?: boolean } | null)?.redditMediaViewer) {
      window.history.back();

      return;
    }

    setUrl(undefined);
  };
  const video = isVideoUrl(url);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10_000,
        background: "#000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={close}
    >
      {video ? (
        <video
          src={url}
          controls
          autoPlay
          playsInline
          style={{ maxWidth: "100%", maxHeight: "100%" }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <img
          src={url}
          alt=""
          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
        />
      )}

      <button
        onClick={close}
        aria-label="Close"
        style={{
          position: "absolute",
          top: "calc(env(safe-area-inset-top, 0px) + 12px)",
          right: 12,
          width: 40,
          height: 40,
          borderRadius: 20,
          border: "none",
          background: "rgba(0,0,0,0.6)",
          color: "#fff",
          fontSize: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <IonIcon icon={closeIcon} />
      </button>
    </div>
  );
}
