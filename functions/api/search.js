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
      return json({
        error: {
          message: "YouTube search is unavailable."
        }
      }, 502);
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