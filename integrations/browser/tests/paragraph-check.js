async (page) => {
  const scriptURL = page.url().replace(/\/tests\/.*$/, "/extension/content.js") + `?test=${Date.now()}`;
  await page.setViewportSize({ width: 1200, height: 1500 });
  await page.reload();
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>
    body { font:18px/1.6 sans-serif; } .block { display:block; }
    #tree a, .share a, .card-link, .mixed a, .nested a, .kept a { display:block; font-size:13px; color:#666; }
    .subs { visibility:hidden; }
    .pill { display:inline-block; }
    .notice { display:flex; gap:8px; }
    .feed a { display:grid; grid-template-columns:100px 1fr; }
  </style><header><h1>Site navigation title</h1></header><main><article>
    <header><h1>Article title</h1><p>Article introduction.</p></header>
    <p>Line one<br>Line two</p>
    <p>Before<span class="block">Inside block</span>After</p>
    <p>An <strong>important</strong> word, <a class="pill" href="#p">inline pill</a>, and inter<em>national</em>.</p>
    <p>Public text.<span hidden>Hidden text.</span><button>Control text.</button></p>
    <p style="opacity:0">Initially hidden content.</p>
    <aside>
      <div id="tree">
        <a id="toc-1" href="#s1">First section</a>
        <div class="subs"><div><a href="#sub">Hidden subsection</a></div></div>
        <a id="toc-2" href="#s2">Second section</a>
      </div>
      <div class="share">
        <div>Share</div>
        <a id="share-email" href="mailto:test@example.com">Email</a>
        <a role="button" tabindex="0">Copy URL</a>
      </div>
    </aside>
    <div class="feed">
      <a href="#post1"><span>Dec 08</span><span>First post</span></a>
      <a href="#post2"><span>Nov 24</span><span>Second post</span></a>
    </div>
    <a class="card-link" href="#card"><h3>Card heading</h3><p>Card summary.</p></a>
    <div class="mixed">Direct card text <a href="#more">Read more</a></div>
    <div class="notice"><span>New release:</span><a href="#changelog">View changelog</a></div>
    <div class="nested"><aside><a href="#n1">Nested link one</a></aside><a href="#n2">Nested link two</a></div>
    <div class="kept">Keep container text <aside><a href="#k1">Nested tail link</a></aside></div>
  </article></main></html>`);
  await page.evaluate(() => {
    window.sent = [];
    window.chrome = {runtime:{connect() {
      const port = {onMessage:{addListener(fn){port.receive=fn;}},onDisconnect:{addListener(){}},disconnect(){},
        postMessage(message){ if (message.type) return; window.sent.push(...message.items.map(i=>i.text)); queueMicrotask(()=>port.receive({id:message.id,ok:true,items:message.items.map(i=>({id:i.id,text:"译文"}))})); }};
      return port;
    }}};
  });
  await page.addScriptTag({url:scriptURL});
  await page.evaluate(() => window.__noTypeToggleTranslation());
  await page.waitForFunction(() => document.querySelector('notype-status')?.shadowRoot.textContent.includes('再次点击插件可恢复原文'));
  const sent = await page.evaluate(() => window.sent);
  const expected = ["Article title", "Article introduction.", "Line one Line two", "Before Inside block After",
    "An important word, inline pill, and international.", "Public text.",
    "First section", "Second section", "Share", "Email",
    "Dec 08 First post", "Nov 24 Second post", "Card heading", "Card summary.",
    "Direct card text Read more", "New release: View changelog",
    "Nested link one", "Nested link two", "Keep container text Nested tail link"];
  if (JSON.stringify(sent) !== JSON.stringify(expected)) throw new Error(`Wrong paragraph extraction: ${JSON.stringify(sent)}`);
  const tocCheck = await page.evaluate(() => {
    const first = document.querySelector('#toc-1');
    const second = document.querySelector('#toc-2');
    const subs = document.querySelector('#tree .subs');
    const firstView = first.querySelector(':scope > notype-translation');
    const secondView = second.querySelector(':scope > notype-translation');
    if (!firstView || !secondView) {
      throw new Error('Block TOC links did not receive individual nested translations');
    }
    if (subs.previousElementSibling !== first) {
      throw new Error('Translation broke adjacent sibling relationship before .subs');
    }
    const fontSize = getComputedStyle(firstView.shadowRoot.querySelector('div')).fontSize;
    if (fontSize !== '13px') throw new Error(`Wrong TOC translation font size: ${fontSize}`);
    return fontSize;
  });
  await page.addScriptTag({url:scriptURL});
  await page.evaluate(() => window.__noTypeToggleTranslation());
  if (await page.locator('notype-translation,notype-status').count()) throw new Error('Toggle left translated nodes behind');
  return `PASS: article headers, site header exclusion, line/block boundaries, inline words, hidden/control exclusion and standalone block links (${tocCheck})`;
}
