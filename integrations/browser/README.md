# NoType 网页双语翻译（首版）

macOS 上的 Chrome / Edge 扩展。点击工具栏按钮，将页面已加载的外文段落全部入队，优先翻译可见内容，并在原文下流式显示中文；两个工作槽位持续处理后续批次，无需滚动也能翻译离屏段落。右下角圆环显示进度，悬停可查看文字状态；再次点击扩展按钮或圆环中间的关闭按钮，取消翻译并移除译文。在 YouTube 视频页点击则只翻译字幕，在播放器内显示原文与中文两行字幕（见 [YouTube 双语字幕](#youtube-双语字幕)）。在 X（x.com）点击时，屏幕上有带字幕的视频则只给视频显示双语字幕，否则照常翻译推文段落（见 [X 视频双语字幕](#x-视频双语字幕)）。

## 复用的通道

```text
网页段落 → 扩展后台 → Native Messaging 连接程序
        → NoType 已有 Unix socket → AIRewriteService.translateBrowserBatch（复用现有模型请求方法）
        → 原文下方插入纯文本译文
```

复用 NoType 当前登录态、模型请求方法和阅读型翻译超时；网页批次使用带段落 ID 的翻译提示词。当前网页模型为 `gpt-6.1-terra`，推理强度 `none`。扩展不保存凭据，也不监听 HTTP 端口。网页文本会通过 NoType 发送给当前翻译服务。扩展在所有 HTTP / HTTPS 页及其框架中注册轻量消息监听器，点击按钮后才扫描当前标签页的段落并发送翻译（YouTube 例外：页面加载时即在本页内缓存播放器自己请求的字幕，点击前不发送任何内容）；连接程序只允许注册的扩展 ID 调用。

## 安装与使用

需要 macOS、Python 3、Chrome / Edge 119 或更新版本，以及支持两个浏览器批次并发的新版 NoType。0.4.0 增加全页排队和全局两个工作槽位，需更新本地 NoType、重新加载扩展并刷新网页；已安装 0.3.3 的连接程序可以继续使用。0.4.1 增加流式刷新合并和失败段落重试，从 0.4.0 升级只需重新加载扩展并刷新网页。0.4.2 将右下角文字进度改为圆环，从 0.4.1 升级只需重新加载扩展并刷新网页。0.5.0 增加 YouTube 双语字幕，从 0.4.2 升级只需重新加载扩展并刷新网页。0.5.1 增加字幕设置页，从 0.5.0 升级只需重新加载扩展并刷新网页。0.5.2 去掉字幕中的 [Music] 等音效标记，从 0.5.1 升级只需重新加载扩展并刷新网页。0.5.3 译文字幕按中文字幕习惯处理标点，0.5.4 改为只去掉行尾标点，从 0.5.2 起升级只需重新加载扩展并刷新网页。0.5.5 改用与 macOS 菜单栏相同的波形图标，工具栏按钮随浏览器明暗主题切换，从 0.5.4 升级只需重新加载扩展。0.5.6 修复 grid / flex 排版网页中译文被放到旁边一列的问题，从 0.5.5 升级只需重新加载扩展并刷新网页。0.5.7 修复侧栏目录或文章列表等块级链接容器被合并成一整段译文的问题，从 0.5.6 升级只需重新加载扩展并刷新网页。0.5.8 增加 X 视频双语字幕，从 0.5.7 升级只需重新加载扩展并刷新网页。更早版本的连接程序需重新运行下方安装命令，以支持每批最多 12 条短文本。首次从 0.2.x 升级还需同意 iframe 所需的网站访问权限。

1. 在仓库根目录执行 `make install`，退出旧 NoType 后启动 `/Applications/NoType.app`。确保已有的中文选词翻译可以使用。
2. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启开发者模式，选择“加载已解压的扩展程序”，选择本目录下的 **extension** 文件夹。
3. 复制扩展卡片上的 ID，在仓库根目录执行：

   ```sh
   python3 integrations/browser/install.py <扩展ID>
   ```

   安装程序将连接程序复制到 `~/Library/Application Support/NoType/Browser/`，并注册到当前用户的 Chrome / Edge；不需要管理员权限。若两个浏览器产生不同的 ID，分别执行一次。更新连接程序后需重新运行这条命令。

4. 打开普通 HTTP / HTTPS 网页，点击 NoType 扩展按钮。右下角圆环显示进度：蓝色进行中，绿色完成，橙色有失败段落，红色已停止；连接错误等停止原因会常驻显示在圆环左侧。页面中的原文、链接、事件监听器保持原样，译文只作为新节点插入。

扩展目录改动后，在扩展管理页点击“重新加载”，并刷新之前使用过扩展的网页。

`extension/icons/` 由 `python3 integrations/browser/make_icons.py` 生成（需要 ImageMagick），改图标几何后重新运行。

## Linux（Omarchy）

需要 Python 3、Chromium / Chrome / Edge / Brave 119 或更新版本，以及正在运行的 Linux 版 NoType（`linux/` 目录）。扩展本身与 macOS 相同。

1. 在仓库根目录执行（或 `integrations/omarchy/install.sh --browser`）：

   ```sh
   python3 integrations/browser/install.py
   ```

   安装程序把扩展复制到固定目录 `$XDG_DATA_HOME/notype/browser/extension`（默认 `~/.local/share/notype/browser/extension`），按该目录路径算出浏览器会分配的扩展 ID，并打印目录和 ID。
2. 打开 `chrome://extensions`（Brave 为 `brave://extensions`，Edge 为 `edge://extensions`），开启开发者模式，“加载已解压的扩展程序”选择上一步打印的目录，确认显示的 ID 与打印的一致。不一致时，用页面上的 ID 执行 `python3 integrations/browser/install.py <扩展ID>`。
3. 更新仓库后重新执行第 1 步，再在扩展页点该扩展的重新加载按钮。

   也可以照旧加载本目录下的 **extension** 文件夹，再执行 `python3 integrations/browser/install.py <扩展ID>`；带 ID 时不复制扩展。

   连接程序复制到 `$XDG_DATA_HOME/notype/browser/`，并在 `$XDG_CONFIG_HOME`（默认 `~/.config`）下为以下浏览器写入清单（未安装的浏览器也会写入，可忽略或按卸载步骤删除）：
   - `google-chrome/NativeMessagingHosts/`
   - `chromium/NativeMessagingHosts/`
   - `microsoft-edge/NativeMessagingHosts/`
   - `BraveSoftware/Brave-Browser/NativeMessagingHosts/`

连接程序按以下顺序查找 socket，与 Linux 版 NoType 一致：非空的 `NOTYPE_BRIDGE_SOCKET`；`$XDG_RUNTIME_DIR/notype/bridge.sock`；`${TMPDIR:-/tmp}/notype-<uid>/bridge.sock`。日志写入 `$XDG_STATE_HOME/notype/browser-bridge.log`（默认 `~/.local/state/notype/`）。Flatpak / Snap 版浏览器的沙箱不读取上述目录，不支持。

卸载：移除扩展后，删除上述四个目录中的 `com.opensource.notype.browser.json` 和 `~/.local/share/notype/browser/`。

## 首版范围

- 支持段落、标题、简单列表、表格单元格、仅包含行内内容的 div，以及容器内独立的块级链接（如侧栏目录、文章列表项）；将段内链接、强调和行内代码作为上下文一起翻译。
- 跳过隐藏内容、导航、网站页头页尾（保留 article/main 内的文章 header）、输入框、可编辑区域、代码块和声明不翻译的内容。
- 点击时识别已有段落并全部入队，包括尚未阅读的离屏段落。排队优先级依次为视口内、上下 300px 附近、其余内容；滚动、缩放或切换标签页后更新排队优先级，不打断正在执行的批次。不自动识别之后新增的 DOM 或 SPA 新内容。点击时隐藏的段落（含 opacity:0 的滚动显现内容）不进入候选队列，显现后需关闭并重新开始翻译。
- 优先选择不包含其他段落的块。复杂容器中直接嵌入的零散文字可能被跳过；不支持 Shadow DOM、图片、PDF、视频字幕（YouTube 视频页和 X 的带字幕视频除外）和浏览器内部页面。
- 支持同源、跨域、嵌套 iframe，以及由网页创建的 about:blank、srcdoc、blob/data 框架；不写死任何域名。翻译开启后，新加载或导航的子框架自动加入，主页面导航则停止。整页只在主页面显示一个进度圆环（计数为主页面段落），iframe 内仅插入译文；点击主页面圆环中间的关闭按钮会移除整页译文。需要允许扩展访问框架来源；浏览器禁止注入的页面仍无法翻译。iframe 内的 Canvas/图片文字同样不属于 DOM 文本。
- 译文通常插在原段落之后；li、td、th、独立块级链接，以及父元素为 grid / flex 且自身可向下换行或纵向排列子元素的段落，译文插在元素内部末尾（多列 grid 内跨满整行），避免破坏网格列位置和相邻兄弟节点关系；若元素限制了纵向高度并裁切溢出，则回退到插在元素之后。
- 译文跟随原段落的字体列表、字号、字重、行高、颜色和对齐方式；整段内联斜体/粗体同样保留。取消竖线、缩进和额外透明度。衬线字体列表补入 macOS 宋体（Songti SC）作为中文回退，其余中文缺字按原字体列表回退；段内局部格式暂不映射。
- 流式译文按浏览器绘制帧合并更新，跳过未变化的文字；最终结果立即确认，不等待绘制帧。关闭、失败或收到最终结果时清理对应的待绘制内容，避免旧的流式内容重新出现。
- 每条不超过 100 个 UTF-16 字符的短文本，每批最多 12 条（合计最多 1200 字符）；其他批次最多 4 段、总计 6000 字符；超过 6000 字符的长段单独请求，上限 12000 字符。同一标签页所有框架共享一个待译文本队列；完全相同的原文（含正在请求的原文）只请求一次，再按各框架的原始 ID 回填。已到达的文本可跨框架合批，仍遵守上述条数和字符上限；只让出一次事件循环收集消息，不增加固定等待窗口。
- 整个扩展的所有标签页、框架共享两个工作槽位，按段落优先级领取批次。一批等待时另一槽位继续处理；批次可以乱序返回，按请求与段落 ID 回填。每个槽位复用一条 Native Messaging 连接及一个 socket，连接内仍逐批请求。队列全部处理完后自动释放两条连接，保留已显示译文。模型超时、翻译失败或无效批次结果只影响对应段落，移除其临时译文，其余批次继续；收到翻译失败时立即释放该槽位连接，避免复用即将退出的连接程序；同一请求拆到不同模型批次时，仍分别保留成功与失败结果。
- 有失败段落时，主页面圆环变为橙色并在左上角显示“重试失败段落”按钮，悬停圆环可查看失败段落数，覆盖正文与 iframe；本轮其余批次完成后可点击，悬停按钮可查看失败原因。点击后仅提交仍失败且原文未变化的段落，成功译文保留，重复文本继续共享请求。未点击时不会自动重发失败请求。重试状态保存在页面中，空闲扩展端口断开后仍可重新连接重试。页面进度始终只有一条；子框架移除时清除其失败计数。
- 移除或导航子框架会丢弃其排队请求与迟到结果；共享批次若还有其他框架等待则继续执行，否则释放该槽位。关闭整页翻译会立即断开该页所有框架端口及使用中的槽位；连接程序检测到浏览器管道关闭后断开 socket，NoType 取消对应任务。应用退出也会关闭长连接。NoType 不可连接、缺少登录态、busy 等通道错误仍停止当前标签页，并在主页面显示原因（包括主页面已完成后的 iframe 错误），其他标签页独立处理。NoType 最多同时执行两个浏览器批次，编辑器等其他桥接操作仍独占通道。
- 当前标签页翻译会话使用内存缓存，最多 512 条，原文加译文合计最多 524288 个 UTF-16 字符，超出时按写入顺序淘汰。缓存仅接受校验通过的完整译文；同一会话固定复用当前中文翻译通道。全部请求完成后释放本地连接，但缓存可供之后新框架使用；关闭翻译、主页面导航或关闭标签页会清空缓存，扩展后台被浏览器回收也可能丢失缓存。不写磁盘、不跨标签页共享。
- 不包含跨页面缓存、自动翻译、付费接口配置或商店发布。

## YouTube 双语字幕

在 `www.youtube.com/watch` 页面点击扩展按钮，进入字幕模式：只翻译视频字幕，不翻译标题、简介和评论。在其他 YouTube 页面点击仍按普通网页翻译段落。

- 字幕来源是播放器自己请求的字幕文件（`/api/timedtext`）。扩展在 YouTube 页面主环境注入一段只读脚本，复制这些响应交给扩展的内容脚本，不改动原请求和响应，也不另行请求 YouTube 接口；仅当扩展加载晚于播放器请求时，按浏览器资源记录重新读取一次同一地址。
- 点击时若字幕（CC）未开启，自动打开一次；用户之后手动关闭 CC 则隐藏双语字幕并不再自动打开。翻译播放器当前加载的字幕轨，在 YouTube 字幕设置里切换语言即可更换来源；YouTube 自动翻译的字幕轨只在没有其他字幕时使用。
- 方括号内的音效标记（如 `[Music]`、`[Applause]`、`［笑］`，最多 40 字）从原文中去掉，也不送去翻译；去掉后没有文字的字幕行（如只剩 `♪`）整行不显示。
- 自动生成字幕的逐词片段按时间间隔合并成短句（最多 14 个词或 8 秒，遇句末标点结束）；同一时刻的增量字幕只保留最完整的一条。
- 翻译以整句为单位：字幕行在句末标点处切开、跨行拼接成句，按字符位置估算句子起止时间；Mr.、U.S. 等缩写和小数点不断句；没有标点时，满 100 字后遇逗号等分句标点、超过 200 字前或停顿超过 1.5 秒处断开。原文仍逐行显示，译文对应当前所在整句，避免模型在半句片段间错位；整句译文超过约一行（36 个全角字宽，英文按半个计）时按中文标点分成 28 字宽以内的小段，每 1.5 秒句长最多一段；各段随对应的原文行同时切换，切换时淡入。显示时去掉译文每段行尾的 `，。；：、`（引号前的也去掉），保留 `？！…` 和行内标点；英文原文不改。
- 预翻译当前位置起 90 秒内的字幕（按播放倍速放大），其中 20 秒内优先；拖动进度条后按新位置重新排序，已离开窗口的排队字幕降为最低优先级。批次规则、两个工作槽位和标签页缓存与网页段落相同；相同字幕只请求一次。
- 双语字幕显示在播放器内，原生字幕设为透明但保留；控制栏显示时自动上移，广告播放期间隐藏。左上角状态提示读取字幕、等待翻译和失败条数，点击失败提示重试；通道错误停止翻译但保留已显示的译文。
- 设置：右键工具栏的扩展图标选“选项”（或在扩展详情页打开“扩展程序选项”），可关闭原文字幕、只显示中文，并按 70%–160% 缩放字号（在随播放器高度自动调整的字号上缩放，原文比译文小一号）。关闭原文后，尚无译文或无需翻译的字幕仍显示原文。设置随浏览器账号同步，修改后已打开的视频页即时生效。
- 视频页内切换视频（不刷新页面）会丢弃上一视频的排队请求并读取新视频字幕；YouTube 页面内的 iframe（聊天室、广告）不参与翻译。再次点击扩展按钮移除双语字幕并恢复原生字幕。
- 不支持 Shorts、嵌入播放器、`m.youtube.com` 和直播字幕。安装或重新加载扩展后需刷新 YouTube 页面，此前已加载的页面无法截获字幕。字幕按句翻译，上下文少于整段文章。

## X 视频双语字幕

在 `x.com` 点击扩展按钮时，若屏幕上有自带字幕轨的视频（至少一半在视口内，播放与否均可），进入字幕模式：只给视频显示双语字幕，不翻译推文。否则按普通网页翻译推文等段落，不启动字幕；模式在点击时确定，之后滚动到视频也不会切换，需关闭后重新点击。

- 字幕来源是 X 播放器挂在 `<video>` 上的字幕文本轨。CC 未开启时播放器不加载它，扩展把该轨设为 `hidden`（加载但不绘制）来读取，不另行请求 X 接口，也不改动 X 的 CC 开关和偏好。X 没有提供字幕轨的视频不显示字幕。
- 一次只处理一个视频：正在播放、位于视口内且带字幕轨的那个；还没有视频播放时取屏幕上的第一个，提前读取并翻译字幕。它暂停后仍保留字幕，直到另一个带字幕的视频开始播放。字幕模式开启后，之后播放的其他带字幕视频同样显示字幕；切换视频会丢弃上一视频的排队请求。
- 用户已开启 X 的 CC 时，原生字幕被隐藏，由双语字幕代替；关闭 CC 同时隐藏双语字幕，再次开启后恢复。
- 字幕文本里的逐词时间标签（`<X-word-ms …>`）在显示和翻译前去掉。播放器会丢弃远离播放位置的字幕、拖动后再加载，扩展保留已见过的全部字幕，相同句子只请求一次。
- 断句、音效标记、预翻译窗口、译文分段与标点、状态提示和失败重试与 YouTube 相同；是否显示原文和字号缩放共用同一个设置页。
- 双语字幕显示在播放器内，控制栏显示时上移到进度条上方。通道错误停止翻译但保留已显示的译文；再次点击扩展按钮移除双语字幕，由扩展设为 `hidden` 的字幕轨恢复为 `disabled`，用户自己开启的 CC 保持不变。
- 只支持 `x.com` 主页面，不支持其他网站嵌入的推文。X 没有提供字幕轨的视频和 GIF 不算带字幕的视频，屏幕上只有它们时点击仍翻译推文。X 自动生成的字幕通常没有句末标点，句子按长度和停顿断开，可能把相邻说话人的话并成一句。安装或重新加载扩展后需刷新 X 页面。

## 本地验证

```sh
swift test
python3 -m unittest discover -s integrations/browser/tests -v
node --test integrations/browser/tests/*.test.cjs
```

浏览器 DOM 回归脚本覆盖翻译交互、排版和段落边界，使用真实浏览器执行，但翻译回复由测试桩提供，不会请求真实模型：

```sh
python3 -m http.server 18765 --bind 127.0.0.1 --directory integrations/browser
# 在另一个终端执行（需要已安装 playwright-cli）：
playwright-cli -s=notype-browser open http://127.0.0.1:18765/tests/fixture.html --headed
playwright-cli -s=notype-browser run-code --filename integrations/browser/tests/browser-check.js
playwright-cli -s=notype-browser run-code --filename integrations/browser/tests/typography-check.js
playwright-cli -s=notype-browser run-code --filename integrations/browser/tests/layout-check.js
playwright-cli -s=notype-browser run-code --filename integrations/browser/tests/paragraph-check.js
playwright-cli -s=notype-browser run-code --filename integrations/browser/tests/render-check.js
playwright-cli -s=notype-browser close
```

## iframe 扩展回归

以下测试在独立 Chromium 测试配置中加载真实扩展，使用两个本地来源验证跨域、嵌套、空白、srcdoc、动态框架与全页取消，以及重复文本回填、新框架缓存命中、慢批次隔离和滚动优先级。仅替换 Native Messaging 为测试桩，不调用本地 NoType 或真实模型，不使用日常浏览器登录态：

```sh
# 保持上方 18765 HTTP 测试服务器运行
npx --package=playwright playwright install chromium
python3 integrations/browser/tests/prepare-iframe-test.py
playwright-cli -s=notype-frames open http://127.0.0.1:18765/tests/iframe-fixture.html --headed --persistent --config dist/iframe-tests/config.json
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/iframe-check.js
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/cache-check.js
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/batch-check.js
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/pool-check.js
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/retry-check.js
# YouTube 字幕：用请求路由伪造 www.youtube.com 页面、字幕和静音音频，不访问 YouTube
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/youtube-check.js
# X 视频字幕：用请求路由伪造 x.com 页面和带字幕轨的视频，不访问 X
playwright-cli -s=notype-frames run-code --filename integrations/browser/tests/x-check.js
playwright-cli -s=notype-frames close
```

## 卸载连接程序

先在扩展管理页移除扩展。然后手动移除以下本集成专用文件即可，NoType 的其他通道不受影响：

- `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.opensource.notype.browser.json`
- `~/Library/Application Support/Microsoft Edge/NativeMessagingHosts/com.opensource.notype.browser.json`
- `~/Library/Application Support/NoType/Browser/`

协议参考：[Chrome Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)。浏览器消息使用本机字节序，NoType socket 使用大端长度前缀，连接程序负责转换。

## 模型测速

[本次测速与取舍](benchmark-results.md)记录真实模型和已安装本地通道的数据。`benchmark.py` 默认不会调用模型；明确执行以下命令才使用已有登录态发送请求（单段模式 9 次，批次模式 3 次）：

```sh
python3 integrations/browser/benchmark.py --live
python3 integrations/browser/benchmark.py --live --batch --output dist/model-benchmark/batch-models.json
```

测速文本是固定的合成样本，不读取实际网页、浏览历史或其他私有文档；认证只在内存中用于请求，不写入结果文件。

## 卡住时查看日志

连接程序日志：`~/Library/Logs/NoType/browser-bridge.log`。应用连接日志的查询命令见 [桥接诊断说明](../../docs/bridge.md#浏览器连接诊断)。两者通过请求 ID 对应；日志只保存计数、耗时和状态，不保存网页原文、译文或凭据。
