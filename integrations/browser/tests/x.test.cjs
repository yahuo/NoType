const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function load(extra = {}) {
  const context = { location: new URL('https://x.com/home'), ...extra };
  context.globalThis = context; context.top ??= context;
  for (const file of ['subtitles.js', 'x.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../extension', file), 'utf8'), context);
  }
  return context;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const cue = (start, end, text) => ({ startTime: start, endTime: end, text: `<X-word-ms ms=140,300 index=1 character_ranges=0-4,6-13>${text}</X-word-ms>` });
// The player as the adapter sees it: a video with one caption track, inside its container.
function player(cues, mode = 'disabled') {
  const track = { kind: 'subtitles', mode, cues };
  const video = { isConnected: true, paused: false, poster: 'https://pbs.twimg.com/a.jpg', currentSrc: 'blob:https://x.com/1',
    textTracks: [track], parentElement: {}, getBoundingClientRect: () => ({ top: 100, bottom: 415, height: 315 }) };
  return { video, track };
}
// Starts X subtitles against fake videos; the shared engine is replaced by one that hands back the adapter.
function started(videos) {
  const calls = [];
  const context = load({ document: { querySelectorAll: () => videos }, innerHeight: 800 });
  let site;
  context.__noTypeSubtitles.start = (create) => {
    calls.push('start');
    site = create(() => calls.push('cancel'));
    return { stop() { calls.push('stop'); site.stop(); } };
  };
  context.__noTypeXSubtitles.start();
  return { site, state: context.__noTypeBilingual, calls, context };
}

test('applies on x.com while a video with a caption track is on screen, playing or not', () => {
  const page = (videos, extra = {}) => load({ document: { querySelectorAll: () => videos }, innerHeight: 800, ...extra }).__noTypeXSubtitles.applies();
  const { video } = player(null);
  assert.equal(page([video]), true);
  video.paused = true;
  assert.equal(page([video]), true);
  // Posts only, a GIF or a video without captions, or less than half of the captioned video on
  // screen: paragraphs.
  assert.equal(page([]), false);
  assert.equal(page([{ ...video, textTracks: [] }]), false);
  assert.equal(page([{ ...video, getBoundingClientRect: () => ({ top: 600, bottom: 915, height: 315 }) }]), true);
  assert.equal(page([{ ...video, getBoundingClientRect: () => ({ top: 700, bottom: 1015, height: 315 }) }]), false);
  assert.equal(page([{ ...video, getBoundingClientRect: () => ({ top: -215, bottom: 100, height: 315 }) }]), false);
  assert.equal(page([video], { location: new URL('https://example.com/') }), false);
  assert.equal(page([video], { top: {} }), false);
});
test('cue text loses word-timing tags, entities and sound tags', () => {
  const x = load().__noTypeXSubtitles;
  assert.equal(x.cueText("<X-word-ms ms=140,300 index=1 character_ranges=0-4,6-13>We're   building\nR&amp;D</X-word-ms>"), "We're building R&D");
  assert.equal(x.cueText('<X-word-ms ms=1 index=2 character_ranges=0-6>[Music]</X-word-ms>'), '');
});
test('keeps every cue seen while the player loads and drops them around the playhead', () => {
  const x = load().__noTypeXSubtitles;
  const all = [cue(0, 2, 'We build brain interfaces.'), cue(2, 4, 'They read signals'), cue(4, 6, 'from the scalp.'), cue(6, 8, 'Thanks for watching.')];
  const whole = new Map();
  assert.equal(x.merge(whole, all), true);
  const store = new Map();
  assert.equal(x.merge(store, all.slice(2)), true);
  assert.deepEqual(plain(x.build(store).sentences.map((sentence) => sentence.text)), ['from the scalp.', 'Thanks for watching.']);
  // A seek back loads the earlier cues; the later ones are gone from the player by then.
  assert.equal(x.merge(store, all.slice(0, 3)), true);
  assert.equal(x.merge(store, all.slice(1, 3)), false);
  assert.deepEqual(plain(x.build(store)), plain(x.build(whole)));
  assert.deepEqual(plain(x.build(store).sentences.map((sentence) => sentence.text)),
    ['We build brain interfaces.', 'They read signals from the scalp.', 'Thanks for watching.']);
  assert.deepEqual(plain(x.build(store).cues[1]), { start: 2000, end: 4000, text: 'They read signals' });
});
test('loads the cues of the playing video without showing native captions, and restores the track on stop', () => {
  const cues = [];
  const { video, track } = player(null);
  const { site, state, calls, context } = started([video]);
  // X fills the cue list only after the track leaves "disabled".
  let found = site.find();
  assert.equal(track.mode, 'hidden');
  assert.equal(found.target, video.parentElement); assert.equal(found.showing, false); assert.equal(found.track, null);
  track.cues = cues; cues.push(cue(0, 2, 'Hello there.'));
  found = site.find();
  assert.equal(found.showing, true);
  assert.deepEqual(plain(found.track.cues), [{ start: 0, end: 2000, text: 'Hello there.' }]);
  assert.equal(site.find().track, found.track);
  cues.push(cue(2, 4, 'Second line.'));
  assert.equal(site.find().track.cues.length, 2);
  // The subtitles are the tab's translation: a second start changes nothing, stop ends them.
  context.__noTypeXSubtitles.start();
  assert.equal(context.__noTypeBilingual, state);
  state.stop();
  assert.deepEqual(calls, ['start', 'cancel', 'stop']);
  assert.equal(track.mode, 'disabled');
});
test("the viewer's own CC stays on after stop, and turning it off hides the subtitles", () => {
  const { video, track } = player([cue(0, 2, 'Hello there.')], 'showing');
  const { site, state } = started([video]);
  assert.equal(site.find().showing, true);
  track.mode = 'disabled';
  assert.equal(site.find().showing, false); assert.equal(track.mode, 'disabled');
  track.mode = 'showing';
  assert.equal(site.find().showing, true);
  state.stop();
  assert.equal(track.mode, 'showing');
});
test('only one video is handled: the one playing; another takes over when it starts', () => {
  const first = player([cue(0, 2, 'First video.')]);
  const second = player([cue(0, 2, 'Second video.')]);
  second.video.paused = true; second.video.poster = 'https://pbs.twimg.com/b.jpg';
  const silent = { isConnected: true, paused: false, textTracks: [], getBoundingClientRect: () => ({ top: 0, bottom: 300, height: 300 }) };
  const { site, calls } = started([silent, first.video, second.video]);
  assert.equal(site.find().video, first.video);
  assert.equal(second.track.mode, 'disabled');
  // Paused: stays on the same video, so the current line remains.
  first.video.paused = true;
  assert.equal(site.find().video, first.video);
  second.video.paused = false;
  const found = site.find();
  assert.equal(found.video, second.video); assert.equal(found.track.cues[0].text, 'Second video.');
  assert.equal(first.track.mode, 'disabled'); assert.equal(second.track.mode, 'hidden');
  assert.deepEqual(calls, ['start', 'cancel', 'cancel']);
  // The same element showing other media starts over.
  second.video.currentSrc = 'blob:https://x.com/2'; second.track.cues = [cue(0, 2, 'Third video.')];
  assert.equal(site.find().track.cues[0].text, 'Third video.');
  // Once that one is gone and nothing plays, the captioned video still on screen is next.
  second.video.isConnected = false;
  assert.equal(site.find().video, first.video); assert.equal(first.track.mode, 'hidden');
  // Without a video that has captions there is nothing to attach to.
  first.video.isConnected = false;
  assert.equal(site.find(), null);
});
test('before anything plays, the captioned video on screen gets its subtitles ready', () => {
  const { video, track } = player([cue(0, 2, 'Hello there.')]);
  video.paused = true;
  const away = player([cue(0, 2, 'Below the fold.')]);
  away.video.paused = true; away.video.getBoundingClientRect = () => ({ top: 900, bottom: 1215, height: 315 });
  const { site } = started([away.video, video]);
  const found = site.find();
  assert.equal(found.video, video); assert.equal(track.mode, 'hidden'); assert.equal(found.track.cues[0].text, 'Hello there.');
  assert.equal(away.track.mode, 'disabled');
});
