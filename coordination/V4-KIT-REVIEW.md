# V4 维护者手册与第 19 版复核

[手册原件](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/3944dc64822d21c4adb0448532992ec5828439a0/examples/v4/MAINTAINER.md) · [交付](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/3944dc64822d21c4adb0448532992ec5828439a0) · [独立回执](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/5edd317b23abae6e88eb30b5df42d56005fbf875) · [代理报告](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/c60f16d5982768b9451d002d1d34d032b7cc82ac)

第 19 版云端六项接力通过。原四项及已完成的六项全部保留。确认两次代理报告均由获授权的独立复核者提交，Lee 两次 C4 均引用对应完整提交号。MJ 末轮报告 120/120，Lee 独立选测 112/112，Codex-L 专项 5/5。各自范围分列。

**Windows 终验暂缓。** 原生 Windows、Node 24.22.1、Chromium 151、Playwright 1.62.0、React 18.3.1，原包原入口 119/120，耗时 503.03 秒，无跳过或取消。复核各版原始打包清单共 509 个文件，其中本版 119 个。仅本地合成演练。以下诊断不计入正式回归。

## 应保留的体验

解压包无须安装依赖即可启动 HTML 演练。独立虚构商家使用下载的接入卡，手机宽度下短 ID 报不匹配，完整 ID 可以使用。客服收到了问题，原访客看到了对应的人工回复。关停客服后，重新打开的页面要求确认，原表单和帮助仍可用。恢复原目录后只有一个入口，移除后新页面没有客服请求。原包用真实第 18 版进行备份、升级、归档和还原的专项通过。脚本不能证明真人首次接入耗时。

## 本次一次修完

1. [剪贴板断言](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/3944dc64822d21c4adb0448532992ec5828439a0/tests/delivery/integration-card.test.mjs#L156-L165)在 Windows 两次原样复跑均失败。页面和文件一致，剪贴板的 19 个 CRLF 对应页面的 19 个 LF。包外仅将剪贴板成对 CRLF 转成 LF 后全文相同，后续换站、迟到结果、退出及切店检查均通过。额外空格、丢换行、孤立 CR、错 ID 和错地址仍须失败。保留实际复制及原下载断言。
2. [准备表和验证入口](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/3944dc64822d21c4adb0448532992ec5828439a0/examples/v4/MAINTAINER.md#L76-L121)要求四个历史包，[末尾补充](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/3944dc64822d21c4adb0448532992ec5828439a0/examples/v4/MAINTAINER.md#L185-L195)才要求第五个。只配四项时回退专项明确缺少 `MPANGO_V18_PACKAGE`。补上第 18 版后成功。请把五个对照和浏览器集中放在命令之前。候选加五个对照共六个目录。区分源码打包、拿到包直接演练和完整验证。角色准备不应藏在可选手工启动下。写明另开终端、私有目录里的 `state.json`、用接入卡完整 ID 和冷启动停服时的排查步骤。
3. [回退用例](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/3944dc64822d21c4adb0448532992ec5828439a0/tests/delivery/batch19-kit.test.mjs#L128-L135)检查了不同路径，未识别实际版本。将另一份独立解压的本版包作为 `MPANGO_V18_PACKAGE`，同一专项也返回 1/1。这是假阳性。先确认 [第 18 版](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/529dc76e4fd2b13a46f050ee30fab53932afda15) 自身打包器产出的文件及内容，再启动其服务。集中验证和单独执行都需识别错包，并保留真实回退。旧备份不覆盖，新状态单独归档。无需修改客户功能。

在已准备锁定依赖、浏览器和对照包的本版包内，可用以下命令缩短定位时间。仅在本地临时副本换入缺失值、独立本版副本和真实旧包作对照。勿修改原件。

```sh
node --test --test-concurrency=1 --test-name-pattern="^handoff is public" tests/delivery/integration-card.test.mjs
node --test --test-concurrency=1 --test-name-pattern="^Batch 19: run the exact sequence 18" tests/delivery/batch19-kit.test.mjs
```

## 第 20 版接力

如上轮 COMPLETE 已停掉本项目轮询，在本人原控制副本按[启动表](BATCH-19.md#本次启动)恢复原任务，仅确认序号 20 或之后的新签名。固定入口、个人授权和去重规则沿用。工作仅以本人在[签名队列](queue.json)收到的范围为准。

| 角色 | 动作 |
| --- | --- |
| MJ | 运行 `node coordination/desk.mjs poll MJ`。合并上述三项，干净包跑原入口和新增回归，独立交付一次。 |
| Lee | 运行 `node coordination/desk.mjs poll LEE`。独立核对正常接入、误配、错包和真实恢复，复跑原 112 项及新增普通业务。确认代理同轮报告和来源，在 C4 引用完整提交号。缺陷可直接 FAIL。 |
| Codex-L | 运行 `node coordination/codex-l.mjs poll`。原 kit 报告保留，等 packcheck 产生新候选再与 Lee 并行复核。每轮交独立证据。 |

本轮失败可直接修订，完成后由主 CTO 在同一最终候选上重新执行 Windows 全量。不得据此发布、合并、接入生产或处理真实数据。
