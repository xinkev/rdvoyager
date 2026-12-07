/**
 * Reddit serves video and audio as separate streams. The mapped post URL is
 * the video-only mp4, so remember where the matching audio lives and let the
 * player mux them at playback time.
 */

const audioByVideoUrl = new Map<string, string>();

export function registerRedditAudio(videoUrl: string, audioUrl: string) {
  audioByVideoUrl.set(videoUrl, audioUrl);
}

export function redditAudioFor(videoUrl: string | undefined) {
  if (!videoUrl) return undefined;

  return audioByVideoUrl.get(videoUrl);
}

/**
 * `https://v.redd.it/<id>/CMAF_720.mp4?source=fallback`
 *   -> `https://v.redd.it/<id>/CMAF_AUDIO_128.mp4`
 */
export function redditAudioUrlFor(videoUrl: string): string | undefined {
  const match = videoUrl.match(/^(https:\/\/v\.redd\.it\/[^/]+)\/([A-Z]+)_\d+\.mp4/);
  if (!match) return undefined;

  const [, origin, family] = match;

  return `${origin}/${family}_AUDIO_128.mp4`;
}
