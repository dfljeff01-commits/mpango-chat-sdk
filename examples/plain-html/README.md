# MPANGO CHAT V1.1 · 纯 HTML 接入与启停

这是一轮本地嵌入验证。访客消息与模拟回复仅存在于当前 iframe 内存中，不发送给服务器，不接入人工客服、AI 或数据库。

## 1. 启动

在仓库根目录运行（Node.js 20+，运行组件无需 npm 安装）：

```sh
node examples/plain-html/serve.mjs
```

浏览器打开 **http://127.0.0.1:4173/**。已有网站示例监听 4173，组件资源监听 4174，均只绑定回环地址。若要分别启动或停止，在两个终端分别给命令加上 `host` 或 `widget`；用 Ctrl+C 停止。两个端口不需要旧部署、Docker 或数据库。若端口被占用，先停止占用它们的本地服务。

## 2. 接入现有 HTML

仅添加下面一行，放在 `</body>` 前：

```html
<script async src="http://127.0.0.1:4174/v1/widget.js" data-app-id="public_demo"></script>
```

不需要框架、修改表单或增加后端。请以 HTTP 打开宿主页，而不是用 `file://` 打开。宿主和组件必须不同来源（本例端口不同）。`public_demo` 是公开演示标识，不是密钥；不要把密钥或真实数据放进页面。脚本在宿主页面权限下运行，只应从受信任的地址加载。

点 **Chat with us**，输入虚构问题，点击 **Send** 或按 Enter。Shift+Enter 换行。模拟回复显示 **SIMULATED REPLY**，没有送达确认。点关闭或在组件内按 Esc，焦点回到入口；再次打开保留本页对话。

## 3. 暂停、恢复或移除

- 测试中临时移除：在当前页调用 `window.MpangoChat?.destroy()`。聊天和计时器、监听器被清理；原页面保持可用。调用 `window.MpangoChat?.init()` 恢复。重复初始化不增加入口；销毁、重载或刷新会清空聊天内容。
- 彻底移除：删掉上述脚本并刷新。示例另有 [无组件对照页](http://127.0.0.1:4173/without-widget.html)。宿主的目录申请与联系页不依赖聊天。
- 加载器不能下载时，宿主原样继续运行；iframe 不能启动或失联时，组件显示 **Chat unavailable · Retry**。离线中断显示 **Message not sent**，重连不自动发送。站点应始终保留自己的联系方式。
- 对带 CSP 的宿主：需要允许该组件来源加载脚本、外层样式和 iframe（`script-src`、`style-src`、`frame-src`）；若已有规则限制，不要为了试用放宽整站策略。这个回环演示不用于生产，不支持 HTTPS 页面嵌入 HTTP 生产资产。

## 4. 自动化复验

先停止手动启动的示例服务（测试会启动并停止它们），然后在仓库根目录运行：

```sh
npm install --no-save --no-package-lock playwright@1.62.0
npx playwright install chromium
node --test --test-concurrency=1 tests/widget/embed.test.mjs tests/widget/host-regression.test.mjs
```

已装有兼容 Chromium 时可用 `CHROMIUM_PATH` 指定其可执行文件。测试用 Chromium 桌面和触摸窄屏模拟；不等于实机或全浏览器验收。实测与未测项见队列交付回执。

## 代码入口

- `widget/v1/widget.js`：单脚本入口、唯一实例、外层 iframe、就绪心跳与重试。
- `widget/v1/frame.*`：聊天交互、无网络的模拟回复、键盘及离线状态。
- `examples/plain-html/`：独立宿主页和双端口静态服务器。
- `tests/widget/embed.test.mjs`：在临时宿主副本中运行真实 Chromium 验收。

宿主和 iframe 分别校验浏览器提供的发送窗口和精确来源。只接受协议允许的生命周期消息，聊天正文不经过跨窗口通信。宿主页从脚本的固定来源加载 iframe，外层 Shadow DOM 和 iframe 分隔宿主样式；不保证所有遮罩、刻意覆盖宿主容器、不同宿主 CSP 或未知浏览器行为。

加载中及重试加载中的透明区域不拦住宿主点击。重试时如果已经回到宿主页操作，组件不会抢走焦点。
