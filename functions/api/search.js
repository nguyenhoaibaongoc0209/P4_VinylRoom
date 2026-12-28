export async function onRequestGet({ request, env }) {
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });

  if (!env.YOUTUBE_API_KEY) {
    return json({
      error: {
        message: "Search is not configured yet."
      }
    }, 503);
  }

  const query = new URL(request.url)
    .searchParams.get("q")?.trim();

  if (!query || query.length > 150) {
    return json({
      error: {
        message: "Enter a valid search."
      }
    }, 400);
  }

  const url = new URL(
    "https://www.googleapis.com/youtube/v3/search"
  );

  const params = {
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    maxResults: "12",
    q: query,
    key: env.YOUTUBE_API_KEY
  };

  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  try {
    const response = await fetch(url);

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
        message = "The YouTube API quota has been exceeded.";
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

    const items = (data.items || [])
      .filter(item => item.id?.videoId)
      .map(item => ({
        id: {
          videoId: item.id.videoId
        },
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
      error: {
        message: "Could not reach YouTube search."
      }
    }, 502);
  }
}
