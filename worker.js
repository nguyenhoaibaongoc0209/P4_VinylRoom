export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname !== "/api/search") {
      return env.ASSETS.fetch(request);
    }

    const json = (data, status = 200) =>
      Response.json(data, { status });

    if (request.method !== "GET") {
      return json({ error: { message: "Method not allowed." } }, 405);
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

    youtube.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoEmbeddable: "true",
      maxResults: "12",
      q: query,
      key: env.YOUTUBE_API_KEY
    }).toString();

    try {
      const response = await fetch(youtube);

      if (!response.ok) {
        return json({
          error: { message: "YouTube search is unavailable." }
        }, 502);
      }

      const data = await response.json();

      const items = (data.items || [])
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