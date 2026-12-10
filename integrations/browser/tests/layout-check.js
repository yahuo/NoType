async (page) => {
  const scriptURL = page.url().replace(/\/tests\/.*$/, "/extension/content.js") + `?test=${Date.now()}`;
  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.reload();
  // Grid article layout similar to anthropic.com: paragraphs sit in columns 3-10 of a
  // 12-column grid; a sibling translation would otherwise be auto-placed in columns 11-12.
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>
    body { margin: 40px; font: 18px/1.6 Georgia, serif; color: #222; background: white; }
    .body { display: grid; grid-template-columns: repeat(12, 1fr); column-gap: 16px; }
    .body > p { grid-column: 3 / span 8; margin: 0 0 24px; }
    dl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin: 0 0 32px; }
    .item { display: grid; grid-template-rows: auto auto; }
    dt, dd { margin: 0; }
    .stack { display: flex; flex-direction: column; align-items: flex-start; }
    .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 24px 0; }
    .card { display: grid; grid-template-columns: 90px 1fr; column-gap: 12px; color: inherit; text-decoration: none; }
    .clipped-list { display: flex; flex-direction: column; gap: 6px; margin-top: 24px; }
    .clipped-link { display: block; height: 20px; line-height: 20px; overflow: hidden; color: inherit; }
    @media (max-width: 800px) { .body > p { grid-column: 1 / -1; } .card { grid-template-columns: 1fr; } }
  </style><main>
    <dl>
      <div class="item"><dt>Published</dt><dd>Sep 11, 2025</dd></div>
      <div class="item"><dt>Team</dt><dd>Engineering</dd></div>
    </dl>
    <div class="body">
      <p id="first">The Model Context Protocol can empower agents with hundreds of tools to solve real tasks.</p>
      <p id="second">In this post, we describe our most effective techniques for improving performance.</p>
    </div>
    <div class="stack"><p id="flex">A paragraph inside a column flex container.</p></div>
    <div class="cards">
      <a id="card-1" class="card" href="#c1"><span>Dec 08</span><span>First multi-column grid card</span></a>
      <a id="card-2" class="card" href="#c2"><span>Nov 24</span><span>Second multi-column grid card</span></a>
    </div>
    <div class="clipped-list">
      <a id="clipped" class="clipped-link" href="#clip">Fixed-height overflow-hidden link</a>
    </div>
  </main></html>`);
  await page.evaluate(() => {
    window.chrome = { runtime: { connect() {
      const port = { onMessage: { addListener(fn) { port.receive = fn; } },
        onDisconnect: { addListener() {} }, disconnect() {},
        postMessage(message) { if (message.type) return; queueMicrotask(() => port.receive({id:message.id,ok:true,
          items:message.items.map(({id}) => ({id, text:"这是一段较长的中文译文，用来检查它是否位于原文正下方并与原文同宽。"}))})); }
      }; return port;
    } } };
  });
  await page.addScriptTag({ url: scriptURL });
  await page.evaluate(() => window.__noTypeToggleTranslation());
  await page.waitForFunction(() => document.querySelector("notype-status")?.shadowRoot.textContent.includes("已翻译 8 / 8"));
  const check = () => page.evaluate(() => {
    const result = [];
    for (const selector of ["#first", "#second", "#flex", ".item:nth-child(1)", ".item:nth-child(2)", "#card-1", "#card-2"]) {
      const source = document.querySelector(selector);
      const view = source.querySelector(":scope > notype-translation");
      if (!view) throw new Error(`${selector}: translation is not nested in the paragraph`);
      const original = document.createRange();
      original.setStart(source, 0);
      original.setEndBefore(view);
      const a = source.getBoundingClientRect(), b = view.getBoundingClientRect(), c = original.getBoundingClientRect();
      if (Math.abs(a.left - b.left) > 1 || b.right > a.right + 1 || b.width < a.width - 1) {
        throw new Error(`${selector}: translation box ${b.left}+${b.width} != source ${a.left}+${a.width}`);
      }
      if (b.top < c.bottom - 1) throw new Error(`${selector}: translation is not below the source text`);
      result.push({ selector, left: Math.round(b.left), width: Math.round(b.width) });
    }
    const c1 = document.querySelector("#card-1").getBoundingClientRect();
    const c2 = document.querySelector("#card-2").getBoundingClientRect();
    if (c2.left <= c1.right) throw new Error(`Two-column cards collapsed into one column: ${c1.left}..${c1.right} vs ${c2.left}`);
    const clipped = document.querySelector("#clipped");
    const clippedView = clipped.nextElementSibling;
    if (clippedView?.tagName !== "NOTYPE-TRANSLATION") {
      throw new Error("Fixed-height overflow-hidden link did not fall back to sibling translation");
    }
    const cb = clipped.getBoundingClientRect(), vb = clippedView.getBoundingClientRect();
    if (vb.height <= 0 || vb.top < cb.bottom - 1) {
      throw new Error(`Fallback translation for clipped link is not visible below link: ${vb.top} vs ${cb.bottom}`);
    }
    return result;
  });
  const wide = await check();
  // Responsive layouts change the paragraph's columns; the translation must follow.
  await page.setViewportSize({ width: 700, height: 1200 });
  const narrow = await check();
  if (narrow[0].left === wide[0].left) throw new Error("media query did not move the paragraph");
  await page.screenshot({ path: "dist/browser-layout.png", fullPage: true });
  return { result: "PASS: grid column, multi-column grid card, single-column grid item, column flex, clipped fallback, responsive reflow", wide, narrow };
}
