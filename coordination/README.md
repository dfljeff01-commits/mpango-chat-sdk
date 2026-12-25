# MPANGO CHAT · 第二轮 V2.0

目标是让访客用英语或斯瓦希里语询问本店的营业时间、配送与退换规则，得到有来源的回答。资料不足时可直接转人工。坐席能看到前文，接管后助手停止发言。

## 本轮安排

| 顺序 | MJ 交付 | Lee 独立核实 |
| --- | --- | --- |
| 1 · dock | 补齐第一轮左下角等待提示的样式与回归 | 两种语言、两个宽度、左右停靠，共八组，文字和提示框都在屏幕内 |
| 2 · knowledge | 各企业及应用独立管理的双语资料，能更新、停用与恢复 | 三组不同的营业时间，换应用后只引用当前应用已发布的资料 |
| 3 · assistant | 可选的本地知识助手，显示来源与人工入口 | 已知问题、未知问题、服务故障以及重试。明确区分人工、自动答复和模拟模式 |
| 4 · takeover | 访客转人工和坐席主动接管，保留会话上下文 | 延迟自动回答直到接管之后，核对两端与存储均无迟到回复 |
| 5 · delivery | 可独立接入、关闭和回退的 HTML 与 React 本地制品 | 从空白 HTML 到收到自动答复、转人工并看到坐席回复，服务就绪后十分钟内完成 |

[签名队列](queue.json) 中的 program 包含 15 条验收标准。开发以本地知识检索、可替换接口和可控故障模拟为范围。外部推理服务、付费调用、真实数据、官网与业务系统接入、发布和部署均未授权。默认保持现有人工客服模式。

## 如何续接

使用原控制目录和[已固定的云端工具与说明](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/CLOUD.md)。上一轮若因 COMPLETE 停用定时任务，收到负责人恢复通知后，按原角色立即执行一次轮询，恢复原有每 30 分钟错峰检查，避免重复创建定时器。无需重新授权、重装或切换工具。

首单为 `chat4-dock-r1`。旧工具仍从 html-002 分配技术父提交。MJ 在首次取得的新 WORK 中按签名任务恢复[上一轮正式交付](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/cd5d208b908903e235de0fe0abdea7f0bd8b93be)，校验完整文件树后再做小修。后续一律继承本轮实际 target。上一轮 [Lee 回执](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/731dc8a805032f3d4a2699140a4a8a104ed36fbb) 和 [CTO 补测](V2-START.md) 均保留。上轮仅限前端小修和引用未变后台结果的条款不延续到本轮后台开发。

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
