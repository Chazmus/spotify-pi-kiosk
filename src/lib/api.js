export async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  const hasContentType = Object.keys(headers).some(
    (key) => key.toLowerCase() === "content-type"
  );
  if (options.body && !hasContentType) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    ...options,
    headers: Object.keys(headers).length ? headers : undefined
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch (_error) {
      json = null;
    }
  }
  if (!response.ok) {
    const error = new Error(json?.error || response.statusText || "Request failed");
    error.status = response.status;
    error.payload = json;
    throw error;
  }
  return json;
}
