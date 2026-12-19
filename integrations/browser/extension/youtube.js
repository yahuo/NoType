// YouTube bilingual subtitles for the top frame of www.youtube.com.
// Passive part (from document_start): keep the caption tracks that
// youtube-bridge.js copies from the player. Nothing is translated or sent
// before the toolbar button starts subtitle mode on a /watch page.
(() => {
  if (globalThis.__noTypeYouTubeSubtitles) return;
  const subtitles = globalThis.__noTypeSubtitles;
  const source = "notype-youtube";
  const maxText = 4000000;
  const maxCues = 20000;
  const maxVideos = 8;
  const tracks = new Map();

  function number(value) {
    const result = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
    return Number.isFinite(result) && result >= 0 ? result : null;
  }

  // json3 (what the web player requests), srv3 (<p t d> in ms) or srv1 (<text start dur> in s).
  function parseTimedText(text) {
    const raw = [];
    const trimmed = text.trim();
    if (trimmed.startsWith("{")) {
      let data;
      try { data = JSON.parse(trimmed); } catch { return raw; }
      for (const event of Array.isArray(data?.events) ? data.events : []) {
        const start = number(event?.tStartMs);
        if (start === null || !Array.isArray(event.segs)) continue;
        const line = subtitles.caption(event.segs.map((segment) => typeof segment?.utf8 === "string" ? segment.utf8 : "").join(""));
        if (line) raw.push({ start, duration: number(event.dDurationMs) ?? 0, text: line });
      }
      return raw;
    }
    for (const match of trimmed.matchAll(/<(p|text)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const attribute = (name) => match[2].match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
      const ms = match[1].toLowerCase() === "p";
      const start = number(attribute(ms ? "t" : "start"));
      const duration = number(attribute(ms ? "d" : "dur")) ?? 0;
      if (start === null) continue;
      // Strip tags before decoding; srv1 escapes entities twice (&amp;#39;).
      const line = subtitles.caption(subtitles.decodeEntities(subtitles.decodeEntities(match[3].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, ""))));
      if (line) raw.push({ start: ms ? start : start * 1000, duration: ms ? duration : duration * 1000, text: line });
    }
    return raw;
  }

  // The page can post the same message, so treat it as untrusted caption data:
  // same-origin timedtext URL bound to a video ID, bounded size and cue count.
  function capture(data, href) {
    if (!data || data.source !== source || data.type !== "timedtext" || typeof data.url !== "string" ||
        data.url.length > 32768 || typeof data.text !== "string" || !data.text || data.text.length > maxText) return null;
    let url;
    try { url = new URL(data.url, href); } catch { return null; }
    if (url.origin !== new URL(href).origin || url.pathname !== "/api/timedtext") return null;
    const video = url.searchParams.get("v");
    if (!video) return null;
    const cues = subtitles.buildCues(parseTimedText(data.text));
    if (!cues.length || cues.length > maxCues) return null;
    return { video, url: url.href, translated: url.searchParams.has("tlang"), cues, sentences: subtitles.buildSentences(cues) };
  }
  function remember(track) {
    const current = tracks.get(track.video);
    // Prefer the original-language track over YouTube's own auto-translation.
    if (current && !current.translated && track.translated) return;
    tracks.delete(track.video);
    tracks.set(track.video, track);
    while (tracks.size > maxVideos) tracks.delete(tracks.keys().next().value);
  }
  addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const track = capture(event.data, location.href);
    if (track) remember(track);
  });

  function applies() {
    return globalThis.top === globalThis && location.hostname === "www.youtube.com" && location.pathname === "/watch";
  }

  // The watch page's player, for subtitles.js.
  function site(cancel) {
    let videoId = null, track = null, videoSince = 0, refetched = false, clickedFor = "";
    let lastPressed = null, captionsWanted = true;

    // Fallback when the response arrived before this script listened, for example
    // after the extension was reloaded: re-read the player's own URL once.
    async function refetch(id) {
      const url = performance.getEntriesByType("resource").map((entry) => entry.name).filter((name) => {
        try {
          const parsed = new URL(name);
          return parsed.origin === location.origin && parsed.pathname === "/api/timedtext" &&
            parsed.searchParams.get("v") === id && !parsed.searchParams.has("tlang");
        } catch { return false; }
      }).at(-1);
      if (!url) return;
      try {
        const response = await fetch(url, { credentials: "include" });
        const text = response.ok ? await response.text() : "";
        const captured = text && capture({ source, type: "timedtext", url, text }, location.href);
        if (captured) remember(captured);
      } catch {}
    }

    function find() {
      const id = location.pathname === "/watch" ? new URLSearchParams(location.search).get("v") || "" : "";
      if (id !== videoId) {
        videoId = id; track = null; videoSince = performance.now(); refetched = false; lastPressed = null;
        cancel();
      }
      const target = document.querySelector("#movie_player");
      const video = target?.querySelector("video");
      if (!id || !target || !video) return null;
      track = tracks.get(id) || track;
      const button = target.querySelector(".ytp-subtitles-button");
      const usable = !!button && button.getClientRects().length > 0 && button.getAttribute("aria-disabled") !== "true";
      const pressed = button?.getAttribute("aria-pressed") === "true";
      // Respect the user turning CC off: hide everything and stop re-enabling it.
      if (lastPressed === true && !pressed && track) captionsWanted = false;
      if (pressed) captionsWanted = true;
      lastPressed = pressed;
      const ad = target.classList.contains("ad-showing");
      // Turn CC on once per video, also when an earlier track is cached but CC is off now.
      if (usable && !pressed && !ad && captionsWanted && clickedFor !== id) { clickedFor = id; button.click(); }
      if (!track && pressed && !refetched && performance.now() - videoSince > 1500) { refetched = true; void refetch(id); }

      const settled = performance.now() - videoSince > 1500;
      const status = track || ad ? "" :
        pressed ? (settled ? "NoType：正在读取字幕…（若一直无字幕，请刷新页面）" : "") :
        // Also covers a player that ignored the automatic CC click.
        usable ? (!captionsWanted || (clickedFor === id && settled) ? "NoType：打开字幕（CC）后显示双语字幕。" : "") :
        settled ? "NoType：此视频没有可用字幕。" : "";
      return { target, video, track, showing: pressed && !!track && !ad, status };
    }
    function bottom(target) {
      return !target.classList.contains("ytp-autohide") ?
        (target.querySelector(".ytp-chrome-bottom")?.offsetHeight || 48) + 14 : Math.round(target.clientHeight * 0.05);
    }
    return { style: "#movie_player[data-notype-subtitles] .ytp-caption-window-container{opacity:0!important}", find, bottom };
  }

  function start() {
    if (globalThis.__noTypeBilingual) return;
    globalThis.__noTypeBilingual = subtitles.start(site);
  }

  globalThis.__noTypeYouTubeSubtitles = { applies, start, parseTimedText, capture };
})();
