# MPANGO CHAT · V5 内部演练已验收

[第 26 版交付记录](V5-HANDOVER.md) · [签名队列](queue.json) · [V4 归档](V4-HANDOVER.md)

本批 20 项已完成，未下发新任务。官网完成本地配对，ERP 待单独授权。以下为历史记录。

## 第 22 版历史 · V5 第一批启动

**第 22 版启动记录。** [本批启动和验收](V5-START.md) · [签名队列](queue.json) · [V4 已验收归档](V4-HANDOVER.md)

让虚构 ERP 用户在没有在线坐席时获得有依据的操作帮助。若问题仍未解决，由本人选择电话或线下回访，团队稍后处理。仅限本地合成演练。

- 当时由 MJ 与 Lee 在原控制目录核签并恢复各自本项目的错峰检查，按本人收到的任务执行。普通退修按同阶段接续，阶段通过后直接继续。
- 六项依次为登录自助、双语问答、授权回访、线下跟进、效果对账和完整交付。首项从 [V4 验收版本](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/59abcd469dd4e205bae884c3b055b26f6762e512) 接续。
- Codex-L 保持 STOP，无需启动、会签或逐次确认。保留全部历史回执。未授权真实接入、外部模型、费用、合并或部署。

## 第 21 版历史 · V4 本地演练交付

第 21 版已归档 11 项接力，取消常规第三人会签。以下历史说明保留供查证，当前范围以最新签名任务为准。

## 第 20 版历史 · 维护者复验

[修复范围及历史指令](V4-KIT-REVIEW.md)。Lee 首轮发现带空格命令及链接问题，MJ 修订，Lee 独立复验通过。原生 Windows 原包首轮 122/122。第 20 版为本地演练基线，接力已经结束。

## 第 19 版历史 · 自助接入批次

让新商家拿到演练包后，从启动到收到第一次人工回复，再到安全移除，都有一条可以独立完成的路径。基线为 [第 18 版已验候选](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/529dc76e4fd2b13a46f050ee30fab53932afda15)。

当时的[批次接力说明](BATCH-19.md)和[第 18 版 Windows 验收](V4-SNAPSHOT-REVIEW.md)保留用于追溯。

| 顺序 | 交付内容 | 决策 |
| --- | --- | --- |
| 1 · start | 在新目录启动客服和独立演练站 | Lee 验收后继续 |
| 2 · guide | 商家按实际使用方式创建应用 | Lee 验收后继续 |
| 3 · card | 交给网站维护者的一页接入说明 | Codex-L 集中复核前三项，Lee 同版验收 |
| 4 · check | 未安装、未启用和加载问题的自查 | Lee 验收后继续 |
| 5 · reply | 验证访客实际收到人工回复 | Lee 验收后继续 |
| 6 · kit | 新站接入、移除、重接和历史包回退 | Codex-L 复核整批，Lee 同版验收 |

## 第 18 版历史 · 已保存草稿的显示一致性

第 18 版保留前三项回执，仅追加 `chat8-snapshot-r1`。查看 [Windows 复核及操作步骤](V4-DRAFT-REVIEW.md) 和[签名任务](queue.json)。

- MJ 首轮从 `cdffc9e` 开始，处理另一应用的旧读取晚于品牌或知识保存确认返回的情况。原 108 项全量和新增回归均需保留。
- Lee 同版复核原 100 项及新增普通业务。独立比较正常和迟到两种顺序，记录显示、存储和真正发布的版本。
- Codex-L 继续使用[已固定工具](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/a6a27c41928f1ada28053b8959b715573db38a38/coordination/CODEX-L.md)和原控制副本。已交报告的候选不重复测试，待新的 REVIEW。无法回传时仅通过负责人转交脱敏报告。
- 使用[原接力流程](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/CLOUD.md)和现有轮询，不更换身份。仅限本地演练，完成交回 CTO 终验。

## 第 17 版历史 · 商家编辑保护

第 17 版沿用第 16 版两份已通过的交付，追加 `chat8-draft-r1`。查看 [Windows 复核和裁决](V4-EDIT-REVIEW.md) 与[已签名任务](queue.json)。

- MJ 从工具返回的 WORK 开始。第一轮沿用 `ed4e1a2`，修复同页跨应用刷新清空未提交输入的问题。保留 107 项全量并添加针对性回归。
- Lee 独立复跑原 99 项及新增普通业务用例，另测跨应用编辑和换店。按原分工单列 8 项。
- Codex-L 按[原固定说明](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/a6a27c41928f1ada28053b8959b715573db38a38/coordination/CODEX-L.md)复核新候选。已完成上一轮的检查可用原控制目录重新轮询，不重复跑旧候选。只有本人已有写权限时才使用指定证据分支。否则保留本地脱敏报告请负责人转交。
- 继续使用[原控制工具](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/CLOUD.md)，沿用本人身份、错峰轮询和已有回执。完成后等待 CTO 终验，未开放 V5、真实接入或部署。

## 第 15、16 版历史 · 宿主表单与多应用保存

第 14 版 `chat7-save-r1` 保留 Lee 的 BLOCKED 回执。查看[复核、实测和分工裁决](V4-SAVE-REVIEW.md)。第 15 版在原 V4 上继续，未开启 V5。

| 顺序 | MJ 交付 | Lee 独立复验 |
| --- | --- | --- |
| 1 · host | 解决客服就绪后与宿主固定保存操作的冲突，补齐等待和就绪后的真实点击回归 | 复现旧版，覆盖英语与斯瓦希里语、窄屏、桌面、左右停靠和正常重试 |
| 2 · multi | 确保同店两个应用交错保存时各自状态清晰，重读失败可在当前页恢复 | 交换顺序，核对版本和写入次数，重启再对账。复验首单及原业务 |

**按[签名队列](queue.json)接力。** MJ 每单在交付包全量执行。Lee 在同一候选上实测约定的 93 项、全部新增普通业务回归和独立场景，如实列明未运行的范围。包含上次未完整执行的 8 项在内，CTO 在最终候选的 Windows 原生包独立全量验证。每个人只记录自己的实测，原 BLOCKED 保留。没有外部接入、收费、合并、发布或部署授权。

## 历史流程 · Codex-L 独立复核

[Codex-L 首次接入与回报](CODEX-L.md)使用专用只读工具，读取签名任务的 audit 字段，按候选提交复核真实操作和整理证据。MJ、Lee 保持原控制目录和工具。独立报告不参与原认领和解锁，最终验收仍由 CTO 决定。

## 历史流程 · 当时的续接方式

使用原控制目录和[已固定工具与启动流程](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/CLOUD.md)。按角色验签、轮询并回读本人分支。上一轮若仅保留低频只读检查，按原流程恢复半小时错峰轮询，不重复建立定时任务。

首单 `chat8-host-r1` 的技术父提交仍为 html-002。只在该轮第一次获得全新 WORK 时，按签名任务恢复并核验 [V4 原完整树](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/d1d2ab63134c88a2ec21ed675af896425371c5de)。差异已达 100 个文件，首轮在已有差异文件中修改。之后的修订或其他单据均从实际 target 继续，禁止再次还原。Lee 首轮对照本次 V4 实际差异。

## 第 14 版及以前的记录

下文只作历史索引。以新的签名队列为准。

### 已派发的 V4 任务

| 工作项 | MJ 交付 | Lee 独立验收 |
| --- | --- | --- |
| 1 · switch | 退出和换店时清理管理员草稿、视图及旧响应 | 同一标签页换店，对照新窗口、过期会话和前一商家的已保存内容 |
| 2 · followup | 将试用申请的处理状态与会话结束分开 | 未跟进先关单、换人、重启及归档逐条对账 |
| 3 · onboard | 从零开通新商家、主备坐席和站点，支持原地更正及换班 | 从预设以外的第三家店开始，保留原应用标识和历史 |
| 4 · knowledge | 商家在管理页发布和撤回双语知识 | 对照多家店、迟到的回答和人工队列，纯自动答复不计人工待办 |
| 5 · member | 在管理页接入已实现服务端身份契约的虚构 SaaS | 复验登录、匿名、退出、跨企业切换及旧集成 |
| 6 · delivery | 交付安装指南、版本兼容及备份恢复演练 | 独立从零配置商家，验证 HTML 和 React 接入、交接、回退与清理 |
| 7 · repair | 修复更换网站后旧申请无法处理、更新知识期间首问无答复 | 独立实测旧站处置与一次提问，重启对账并全量复验修订包 |
| 8 · save | 修正连续保存的状态提示和换站测试 | 独立延迟保存、检查实际生效版本并全量复跑新包 |

[第 14 版原签名任务](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/fbc39347ff563a8b59aa280cdccdede2857371ec/coordination/queue.json) · [V4 交付复核](V4-REVIEW.md) · [V4 修订复核](V4-REPAIR-REVIEW.md)

## V3 交付记录

[Windows 复验及 V4 开始条件](V4-START.md) · [V3 原签名任务](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/fd9c074f36d6cc8e18f26eb4b8f19ece828426b2/coordination/queue.json)

## V2.5 交付记录

[Windows 复测与首单依据](V3-START.md) · [V2.5 原签名任务](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/4e3952e040e5843cf03f7d92701471692bd189c5/coordination/queue.json)

## 第二轮验收记录

[原始退回记录](V2-REVIEW.md) · [修订复验与追加留言复现](V25-START.md) · [第二轮签名队列](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/bc8509bec61b4b6b291854eac4ed3757e6bb7524/coordination/queue.json)

## 第一轮验收记录

| 阶段 | MJ 对交付负责 | Lee 提供独立证据 |
| --- | --- | --- |
| 1 · React 接入 | 可复用组件、真实示例、安装与移除说明 | 自建宿主，严格模式切页和挂载 10 轮。延迟、重试和卸载不影响宿主，原 20 项测试全部通过 |
| 2 · 双向接待 | 本地服务、访客端和人工收件箱 | 两个浏览器会话至少往返两轮，核对正文、顺序、未读与定向回复。断线不误报送达 |
| 3 · 隔离和恢复 | 企业、应用、成员和访客授权，持久化与重试 | 独立身份矩阵核对历史、实时消息和写入。确认中断后重试三次，记录、显示和未读各计一次 |
| 4 · 第三方交接 | 本地接入包、英语与斯瓦希里语、转交和结束会话 | 只看说明，在服务就绪后 10 分钟内从空白 HTML 完成人工接待。验证 React 回退、旧坐席停写和重新咨询 |

[首轮 17 条验收标准](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/queue.json)保留在原签名版本。另见[第四阶段裁决](HANDOFF-REVIEW.md)及[第三阶段复验记录](ISOLATION-REVIEW.md)。

首轮从 html-002 的 [MJ 候选](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/6b6fa83ff560fb807547f89e08b4e785c2486c96) 和[Lee 验收](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/4cebfa3dae1b48e07b1b3f62ad1ea70b99a936ad) 开始。历史 jobs 全部停用。新工具只推导已经到达的轮次，旧工具无可领取工作。

## 决策权与交付链

MJ 自定技术方案与阶段内分工，Lee 负责独立实测、定位和建议回归用例。双方以 Git 文件和回执异步交流，不必彼此在线。

1. `chat/dispatch` 由 CTO 签发。两端固定同一版工具，定时读取队列和两方分支。无新任务即退出当次唤醒。
2. `chat/claim/<角色小写>/<任务号>` 只能新建。MJ 的 `chat/result/mj/<任务号>` 包含候选文件树和提交说明中的结构化报告。Lee 的 `chat/result/lee/<任务号>` 必须是此候选的直接子提交，文件树相同，回执包含独立观察。
3. MJ 自验 DONE 和 Lee 对同一版本的 PASS 共同解锁下一阶段，继承 MJ 的远端实际提交。Lee 报 FAIL 则同阶段轮次递增，MJ 从原候选修复并收到复现线索。双方不覆盖任何已发布分支。任务号示例为 `chat1-react-r1` 和 `chat1-react-r2`。
4. 任一 BLOCKED 就停在 NEEDS_CTO。涉及承诺、授权、成本、关键证据或重大分歧时请示。所有阶段通过停在 COMPLETE，由 CTO 终验。没有自动合并、部署、对接外部服务或发布许可。
5. 签名保护 CTO 队列。工具核查版本、前次回执、目标提交、树、作者名、验收条目和本机已见过的分支。作者名沿用上次两人分别交付的 Git 元数据，只能发现意外混号。写入者身份依赖仓库权限。报告内容、测试真实性和独立性仍需抽查。

## CTO 本地操作

- 用 `node coordination/desk.mjs status` 核实 flow、任务和两方提交。用 `node coordination/desk.mjs review CTO 任务号` 获取精确候选的独立副本。先读代码和差异，再在隔离环境针对性复验。无法复跑时标注静态审阅。抽查不阻塞常规接力。
- 任务授权只来自已验签队列。修改时保留已开始轮次的规则与身份绑定，递增 sequence，完整复核后在可信机器运行 `node coordination/sign.mjs`。仅发布到 chat/dispatch，私钥永不进入仓库。暂停可将 program.enabled 改成 false 并重新签名。轮询只能在下一次检查时感知变动。
- 离线演练用 `node coordination/test.mjs`，采用临时仓库和临时签名密钥。新版工具必须通过固定提交号单独交接，禁止自动加载远端脚本。
