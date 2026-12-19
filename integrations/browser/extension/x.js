// X (x.com) bilingual video subtitles for the top frame. X ships captions as a text track on the
// <video>, and its player leaves that track disabled until CC is turned on. Nothing here runs
// before the toolbar button starts it.
(() => {
  if (globalThis.__noTypeXSubtitles) return;
  const subtitles = globalThis.__noTypeSubtitles;

  // Cue text carries word timing: <X-word-ms ms=140,300 index=1 character_ranges=0-4,6-13>We're building</X-word-ms>
  function cueText(raw) {
    return subtitles.caption(subtitles.decodeEntities(raw.replace(/<[^>]*>/g, "")));
  }
  // The player drops cues away from the playhead and loads them again after a seek, so every cue
  // seen is kept, keyed by its start. Returns whether a new one arrived.
  function merge(store, cues) {
    let added = false;
    for (const cue of cues) {
      const start = Math.round(cue.startTime * 1000);
      if (store.has(start)) continue;
      store.set(start, { start, duration: Math.round(cue.endTime * 1000) - start, text: cueText(cue.text) });
      added = true;
    }
    return added;
  }
  function build(store) {
    const cues = subtitles.buildCues([...store.values()]);
    return { cues, sentences: subtitles.buildSentences(cues) };
  }

  const captions = (video) => [...video.textTracks].find((track) => track.kind === "subtitles" || track.kind === "captions");
  // On screen: at least half of the video is inside the viewport.
  function visible(video) {
    const rect = video.getBoundingClientRect();
    return rect.height > 0 && Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0) >= rect.height / 2;
  }

  // The toolbar button starts subtitles instead of translating the posts when a video with a
  // caption track is on screen, playing or not. The player adds the track before playback.
  function applies() {
    return globalThis.top === globalThis && location.hostname === "x.com" &&
      [...document.querySelectorAll("video")].some((video) => visible(video) && !!captions(video));
  }

  // The playing video that has a caption track, for subtitles.js; before anything plays, the one
  // on screen. Other videos are left alone.
  function site(cancel) {
    let video = null, text = null, media = "", enabled = null, lastMode = "", wanted = true;
    let track = null, signature = "";
    const store = new Map();

    // Turn off only what this script turned on; "showing" is the viewer's own CC choice.
    function release() {
      if (enabled?.mode === "hidden") enabled.mode = "disabled";
      enabled = null;
    }
    function pick() {
      const usable = (item) => !!item?.isConnected && !!captions(item);
      if (usable(video) && !video.paused) return video;
      const shown = [...document.querySelectorAll("video")].filter((item) => visible(item) && usable(item));
      return shown.find((item) => !item.paused) || (usable(video) ? video : shown[0] || null);
    }
    function find() {
      const next = pick();
      const source = next ? captions(next) : null;
      const key = next ? `${next.poster} ${next.currentSrc}` : "";
      if (next !== video || source !== text || key !== media) {
        release();
        cancel();
        video = next; text = source; media = key; lastMode = ""; wanted = true; track = null; signature = "";
        store.clear();
      }
      if (!video) return null;
      // The viewer turning X's own CC off also turns these subtitles off, until CC is on again.
      if (text.mode === "showing") wanted = true;
      else if (lastMode === "showing") wanted = false;
      // "hidden" loads the cues without the player drawing them.
      if (wanted && text.mode === "disabled") { text.mode = "hidden"; enabled = text; }
      lastMode = text.mode;
      const cues = text.cues;
      const loaded = cues?.length ? `${cues.length} ${cues[0].startTime} ${cues[cues.length - 1].startTime}` : "";
      if (loaded !== signature) {
        signature = loaded;
        if (loaded && merge(store, cues)) track = { url: `${media} ${store.size}`, ...build(store) };
      }
      return { target: video.parentElement, video, track, showing: wanted && !!track?.cues.length, status: "" };
    }
    // The progress bar is in the DOM only while the controls are shown.
    function bottom(target) {
      const bar = target.querySelector("[role=slider]");
      return bar ? Math.round(target.getBoundingClientRect().bottom - bar.getBoundingClientRect().top) + 6 :
        Math.round(target.clientHeight * 0.05);
    }
    return { style: "[data-notype-subtitles]>video::-webkit-media-text-track-container{display:none!important}", find, bottom, stop: release };
  }

  function start() {
    if (globalThis.__noTypeBilingual) return;
    globalThis.__noTypeBilingual = subtitles.start(site);
  }

  globalThis.__noTypeXSubtitles = { applies, start, cueText, merge, build };
})();
