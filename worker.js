export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const artistSearch = url.pathname === "/api/artists";
    const thumbnailRequest = url.pathname === "/api/thumbnail";

    if (
      url.pathname !== "/api/search" &&
      !artistSearch &&
      !thumbnailRequest
    ) {
      return env.ASSETS.fetch(request);
    }

    const json = (data, status = 200) =>
      Response.json(data, { status });

    if (request.method !== "GET") {
      return json({ error: { message: "Method not allowed." } }, 405);
    }

    if (thumbnailRequest) {
      const videoId = url.searchParams.get("id") || "";
      if (!/^[\w-]{11}$/.test(videoId)) {
        return json({ error: { message: "Enter a valid video ID." } }, 400);
      }

      try {
        const response = await fetch(
          `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          { cf: { cacheTtl: 86400, cacheEverything: true } }
        );
        const contentType = response.headers.get("content-type") || "";

        if (!response.ok || !contentType.startsWith("image/")) {
          return json({
            error: { message: "Could not load the artwork thumbnail." }
          }, 502);
        }

        return new Response(response.body, {
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=86400",
            "X-Content-Type-Options": "nosniff"
          }
        });
      } catch {
        return json({
          error: { message: "Could not load the artwork thumbnail." }
        }, 502);
      }
    }

    const query = url.searchParams.get("q")?.trim();

    if (!query || query.length > 150) {
      return json({ error: { message: "Enter a valid search." } }, 400);
    }

    if (!env.YOUTUBE_API_KEY) {
      return json({ error: { message: "Search is not configured yet." } }, 503);
    }

    const youtube = new URL(
      "https://www.googleapis.com/youtube/v3/search"
    );

    const searchParams = new URLSearchParams({
      part: "snippet",
      type: artistSearch ? "channel" : "video",
      maxResults: artistSearch ? "5" : "12",
      q: query,
      key: env.YOUTUBE_API_KEY
    });
    if (!artistSearch) {
      searchParams.set("videoEmbeddable", "true");
    }
    youtube.search = searchParams.toString();

    try {
      const response = await fetch(youtube);

      if (!response.ok) {
        let googleError;

        try {
          googleError = await response.json();
        } catch {
          googleError = null;
        }

        const reason =
          googleError?.error?.errors?.[0]?.reason ||
          googleError?.error?.status ||
          "";
        const googleMessage = googleError?.error?.message;

        let message = "YouTube search is unavailable.";

        if (
          reason === "keyInvalid" ||
          reason === "API_KEY_INVALID"
        ) {
          message = "The YouTube API key is invalid.";
        } else if (
          reason === "IP_REFERER_BLOCKED" ||
          reason === "API_KEY_HTTP_REFERRER_BLOCKED"
        ) {
          message =
            "The YouTube API key is blocked by its application restrictions.";
        } else if (
          reason === "quotaExceeded" ||
          reason === "dailyLimitExceeded" ||
          reason === "RATE_LIMIT_EXCEEDED"
        ) {
          message =
            "The YouTube API quota has been exceeded.";
        } else if (
          reason === "accessNotConfigured" ||
          reason === "SERVICE_DISABLED" ||
          reason === "PROJECT_DISABLED"
        ) {
          message =
            "YouTube Data API v3 is not enabled for this Google Cloud project.";
        } else if (googleMessage) {
          message = googleMessage;
        }

        return json({
          error: { message, reason: reason || undefined }
        }, response.status >= 400 ? response.status : 502);
      }

      const data = await response.json();

      const items = artistSearch
        ? (data.items || [])
            .filter(item => item.id?.channelId)
            .map(item => ({
              channelId: item.id.channelId,
              title: item.snippet.title || item.snippet.channelTitle,
              description: item.snippet.description || "",
              thumbnailUrl:
                item.snippet.thumbnails?.medium?.url ||
                item.snippet.thumbnails?.default?.url ||
                ""
            }))
        : (data.items || [])
            .filter(item => item.id?.videoId)
            .map(item => ({
              id: { videoId: item.id.videoId },
              snippet: {
                title: item.snippet.title,
                channelTitle: item.snippet.channelTitle,
                thumbnails: {
                  medium: {
                    url: item.snippet.thumbnails?.medium?.url || ""
                  }
                }
              }
            }));

      return json({ items });
    } catch {
      return json({
        error: { message: "Could not reach YouTube." }
      }, 502);
    }
  }
};
