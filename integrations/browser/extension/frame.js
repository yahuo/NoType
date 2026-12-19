(() => {
  let controlled = false;
  function start() {
    if (globalThis.__noTypeBilingual) return;
    // YouTube watch pages translate subtitles only, not the page around the player.
    const youtube = globalThis.__noTypeYouTubeSubtitles;
    if (youtube?.applies()) { youtube.start(); return; }
    // So does X while a video with captions is on screen; otherwise its posts are translated.
    const x = globalThis.__noTypeXSubtitles;
    if (x?.applies()) { x.start(); return; }
    // Frames inside a YouTube page (live chat, ads) are left alone.
    const origins = globalThis.location?.ancestorOrigins;
    if (globalThis.top !== globalThis && origins?.[origins.length - 1] === "https://www.youtube.com") return;
    globalThis.__noTypeToggleTranslation();
  }
  globalThis.__noTypeStopTab = () => {
    globalThis.__noTypeBilingual?.stop();
    chrome.runtime.sendMessage({ type: "notype.stop" }).catch(() => {});
  };
  globalThis.__noTypeRetryTab = () => {
    chrome.runtime.sendMessage({ type: "notype.retry" }).catch(() => {});
  };
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (["notype.start", "notype.stop"].includes(message?.type)) controlled = true;
    if (message?.type === "notype.start") start();
    if (message?.type === "notype.stop") globalThis.__noTypeBilingual?.stop();
    if (message?.type === "notype.retry") globalThis.__noTypeBilingual?.retry?.();
    if (message?.type === "notype.failures") globalThis.__noTypeBilingual?.setFailures?.(message.count, message.error, message.pending);
    if (message?.type === "notype.error") globalThis.__noTypeBilingual?.fail?.(message.error);
    if (["notype.start", "notype.stop"].includes(message?.type)) reply({ ok: true });
    if (["notype.retry", "notype.failures", "notype.error"].includes(message?.type)) reply({ ok: true });
  });
  chrome.runtime.sendMessage({ type: "notype.ready" }).then((state) => {
    if (state?.active && !controlled) start();
  }).catch(() => {});
  addEventListener("pagehide", () => globalThis.__noTypeBilingual?.stop());
  // The service worker cannot read the browser theme; top frames report it so
  // the toolbar waveform stays legible, like a macOS template image.
  if (globalThis.top === globalThis && typeof globalThis.matchMedia === "function") {
    const dark = globalThis.matchMedia("(prefers-color-scheme: dark)");
    const report = () => chrome.runtime.sendMessage({ type: "notype.scheme", dark: dark.matches }).catch(() => {});
    report();
    dark.addEventListener?.("change", report);
  }
})();
