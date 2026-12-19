async (page) => {
  // Serves a fake x.com through request routing: nothing reaches X.
  const check = (value, message) => { if (!value) throw new Error(message); };
  const context = page.context();
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const seconds = 220, rate = 8000;
  const wav = Buffer.alloc(44 + seconds * rate, 128);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + seconds * rate, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(seconds * rate, 40);
  const line = (video, n) => `${video} line ${n} explains the topic.`;
  const post = 'This post explains how the interface reads signals.';
  const player = (id) => `<div id="${id}" style="position:relative;width:640px;height:360px;margin:8px 0;background:#000;overflow:hidden">
  <video muted preload="auto" poster="/${id}.jpg" src="/${id}.wav" style="width:100%;height:100%"></video><div><button class="cc">CC</button></div></div>`;
  const html = `<!doctype html><meta charset="utf-8"><title>fake post</title><body style="margin:0;font:16px sans-serif">
<article><div id="post" lang="en">${post}</div>${player('a')}</article><article>${player('b')}</article><article>${player('c')}</article>
<script>
  const line = ${line};
  // Like X's player: the caption track stays disabled until CC is on, its cues load only once it
  // is enabled, and only the cues around the playhead are kept. #c has no captions.
  for (const id of ['a', 'b']) {
    const video = document.querySelector('#' + id + ' video');
    const track = video.addTextTrack('subtitles', 'en (auto-generated)', 'en');
    track.mode = 'disabled';
    const loaded = new Map();
    function sync() {
      if (track.mode === 'disabled' || window.frozen) return;
      const first = Math.max(0, Math.floor(video.currentTime / 2) - 10), last = Math.min(99, first + 60);
      for (const [n, cue] of loaded) if (n < first || n > last) { track.removeCue(cue); loaded.delete(n); }
      for (let n = first; n <= last; n++) {
        if (loaded.has(n)) continue;
        const cue = new VTTCue(n * 2, n * 2 + 2, '<X-word-ms ms=140,300 index=' + n + ' character_ranges=0-4,6-9>' + line(id, n) + '</X-word-ms>');
        track.addCue(cue); loaded.set(n, cue);
      }
    }
    video.textTracks.addEventListener('change', sync);
    video.addEventListener('seeked', sync);
    document.querySelector('#' + id + ' .cc').addEventListener('click', () => { track.mode = track.mode === 'showing' ? 'disabled' : 'showing'; });
  }
</script>`;
  // A post whose video has no captions.
  const plain = `<!doctype html><meta charset="utf-8"><title>fake post</title><body style="margin:0;font:16px sans-serif">
<article><div id="post" lang="en">${post}</div>${player('c')}</article>`;
  await context.route('https://x.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('.wav')) {
      // Byte ranges make the media seekable.
      const [, first, last] = (route.request().headers().range || '').match(/bytes=(\d+)-(\d*)/) || [];
      if (first === undefined) return route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes' }, body: wav });
      const end = last ? Math.min(Number(last), wav.length - 1) : wav.length - 1;
      return route.fulfill({ status: 206, contentType: 'audio/wav', body: wav.subarray(Number(first), end + 1),
        headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${first}-${end}/${wav.length}` } });
    }
    if (url.pathname === '/fake/status/1') return route.fulfill({ status: 200, contentType: 'text/html', body: html });
    if (url.pathname === '/fake/status/2') return route.fulfill({ status: 200, contentType: 'text/html', body: plain });
    return route.fulfill({ status: 404, body: '' });
  });
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id);
  const toggle = () => worker.evaluate(({ id, url }) => testToggle({ id, url }), { id: tabId, url: page.url() });
  const texts = () => worker.evaluate(() => testNative.requests.flatMap((request) => request.items.map((item) => item.text)));
  const mode = (id) => page.evaluate((id) => document.querySelector(`#${id} video`).textTracks[0].mode, id);
  const showing = (id, src, dst) => page.waitForFunction(([id, src, dst]) => {
    const root = document.querySelector(`#${id} > notype-subtitle`)?.shadowRoot;
    return document.querySelector(`#${id}`).hasAttribute('data-notype-subtitles') && root?.querySelector('.box').checkVisibility() &&
      root.querySelector('.src').textContent === src && root.querySelector('.dst').textContent === dst;
  }, [id, src, dst], { timeout: 10000 }).catch(async () => {
    const state = await page.evaluate(() => {
      const host = document.querySelector('notype-subtitle'), root = host?.shadowRoot;
      return { in: host?.parentElement.id, src: root?.querySelector('.src')?.textContent, dst: root?.querySelector('.dst')?.textContent,
        pill: root?.querySelector('.pill')?.textContent, videos: [...document.querySelectorAll('video')].map((video) =>
          `${video.paused ? 'paused' : 'playing'}@${video.currentTime} ${video.textTracks[0]?.mode} ${video.textTracks[0]?.cues?.length}`) };
    });
    throw new Error(`Expected subtitle ${src} in #${id}; saw ${JSON.stringify(state)}`);
  });
  const hidden = (id) => page.waitForFunction((id) => !document.querySelector(`#${id}`).hasAttribute('data-notype-subtitles') &&
    !document.querySelector(`#${id} > notype-subtitle`).shadowRoot.querySelector('.box').checkVisibility(), id);
  // Slow playback keeps the first line on screen while the test looks at it.
  const play = (id) => page.evaluate((id) => { const video = document.querySelector(`#${id} video`); video.playbackRate = 0.0625; return video.play(); }, id);
  const pause = (id) => page.evaluate((id) => document.querySelector(`#${id} video`).pause(), id);
  const seek = (id, time) => page.evaluate(([id, time]) => new Promise((resolve) => {
    const video = document.querySelector(`#${id} video`);
    video.addEventListener('seeked', resolve, { once: true }); video.currentTime = time;
  }), [id, time]);
  const bottom = (value) => page.waitForFunction((value) => document.querySelector('notype-subtitle').style.getPropertyValue('--notype-bottom') === value, value);
  await worker.evaluate(async (id) => { await chrome.storage.sync.clear(); await stopTab(id); Object.assign(testNative, { requests: [], hold: false, slowText: null, failText: null }); }, tabId);

  // 1. Nothing happens before the click: the caption track stays off and nothing is sent.
  await page.goto('https://x.com/fake/status/1');
  await page.waitForFunction(() => [...document.querySelectorAll('video')].every((video) => video.readyState >= 1));
  await play('a');
  await page.waitForTimeout(300);
  check(await mode('a') === 'disabled' && await worker.evaluate(() => testNative.requests.length) === 0, 'Captions were read before the button was clicked');
  check(await page.locator('notype-subtitle').count() === 0, 'Overlay appeared before the button was clicked');
  await pause('a');

  // 2. With a captioned video on screen the click starts subtitles only, also before anything
  //    plays: the first such video gets them and the post is left alone. Its captions load hidden,
  //    so the player draws none of its own; the other videos are not touched.
  await toggle();
  await showing('a', line('a', 0), `译文：${line('a', 0)}`);
  check(await mode('a') === 'hidden' && await mode('b') === 'disabled', `Track modes ${await mode('a')} / ${await mode('b')}`);
  await page.waitForTimeout(300);
  let sent = await texts();
  const lines = (name) => sent.filter((text) => text.startsWith(`${name} line`));
  check(lines('a').length >= 40 && lines('b').length === 0, `Prefetch window wrong: ${sent.length}`);
  check(!sent.includes(post) && await page.locator('notype-translation, notype-status').count() === 0, 'The post was translated in subtitle mode');
  check(await page.locator('notype-subtitle').count() === 1 && await page.locator('#c[data-notype-subtitles]').count() === 0, 'More than one video was handled');
  await page.locator('#a').screenshot({ path: 'dist/x-subtitles.png' });

  // The subtitles sit above the progress bar while the controls are shown.
  await bottom('18px');
  await page.evaluate(() => {
    const bar = document.createElement('div');
    bar.setAttribute('role', 'slider'); bar.style.cssText = 'position:absolute;left:0;right:0;bottom:48px;height:24px';
    document.querySelector('#a > div').append(bar);
  });
  await bottom('78px');
  await page.evaluate(() => document.querySelector('#a [role=slider]').remove());
  await bottom('18px');

  // 3. A seek makes the player swap the loaded cues; the ones seen before are kept, also when the
  //    player no longer has them, and nothing is translated twice.
  await seek('a', 151);
  await showing('a', line('a', 75), `译文：${line('a', 75)}`);
  await seek('a', 0);
  await showing('a', line('a', 0), `译文：${line('a', 0)}`);
  check(await page.evaluate(() => document.querySelector('#a video').textTracks[0].cues.length) === 61, 'Fixture kept the dropped cues');
  await page.evaluate(() => { window.frozen = true; });
  await seek('a', 190);
  await showing('a', line('a', 95), `译文：${line('a', 95)}`);
  await page.evaluate(() => { window.frozen = false; });
  sent = await texts();
  check(lines('a').some((text) => text === line('a', 99)) && new Set(sent).size === sent.length, 'Seek window missing or duplicated');

  // 4. The viewer's own CC keeps working: on, the player's captions stay hidden behind the bilingual
  //    ones; off, both go away and the track is not turned on again.
  await page.click('#a .cc');
  await page.waitForFunction(() => document.querySelector('#a video').textTracks[0].mode === 'showing');
  await showing('a', line('a', 95), `译文：${line('a', 95)}`);
  await page.click('#a .cc');
  await hidden('a');
  await page.waitForTimeout(200);
  check(await mode('a') === 'disabled', 'Captions were turned on again after the viewer turned them off');
  await page.click('#a .cc');
  await showing('a', line('a', 95), `译文：${line('a', 95)}`);

  // 5. Another video starts playing: the subtitles move to it. A playing video without captions gets none.
  await play('b');
  await showing('b', line('b', 0), `译文：${line('b', 0)}`);
  check(await page.locator('notype-subtitle').count() === 1 && await page.locator('#a[data-notype-subtitles]').count() === 0, 'Subtitles stayed on the first video');
  await pause('b');
  await play('c');
  await page.waitForTimeout(300);
  await showing('b', line('b', 0), `译文：${line('b', 0)}`);
  check(await page.locator('#c notype-subtitle').count() === 0, 'A video without captions got an overlay');

  // 6. The next click removes everything; a track turned on here is off again, the viewer's CC is kept.
  await toggle();
  await page.waitForFunction(() => !document.querySelector('notype-subtitle') && !document.querySelector('[data-notype-subtitles]'));
  check(await mode('a') === 'showing' && await mode('b') === 'disabled', `Track modes after stop ${await mode('a')} / ${await mode('b')}`);

  // 7. Without a captioned video on screen the click translates the post, as on any other page.
  await page.goto('https://x.com/fake/status/2');
  await page.waitForFunction(() => document.querySelector('video').readyState >= 1);
  await play('c');
  await toggle();
  await page.waitForFunction((text) => document.querySelector('notype-translation')?.shadowRoot.textContent.includes(text), `译文：${post}`);
  check(await page.locator('notype-subtitle').count() === 0, 'Subtitles started without a captioned video');
  await toggle();
  await page.waitForFunction(() => !document.querySelector('notype-translation'));
  await context.unroute('https://x.com/**');
  return 'x subtitles ok';
}
