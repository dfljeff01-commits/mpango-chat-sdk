# MPANGO CHAT · V4.0 商家开通与日常接待

目标是让预设名单之外的新商家用同一套管理页完成接入和交接。店长能找到每条未处理的试用咨询，坐席换班后能接着回复，访客在网站和已登录 SaaS 中只看到自己的会话。

## V4 连续保存与独立复验

只续接 `chat7-save-r1`。首轮基于 `62b4389`。上轮两项业务修复已验证。连续保存的结果提示和全量复验证据仍需补齐。参见[修订复核与复现步骤](V4-REPAIR-REVIEW.md)。沿用原控制目录，后续始终从实际 target 接力。完成后交 CTO 终验。

## 上轮复核

六项任务已有同版回执。Windows 原包 99 项通过，两组额外演练各复现两次问题。见[复核记录与复现步骤](V4-REVIEW.md)。

第 13 版任务为 `chat7-repair-r1`。MJ 从工具给出的 V4 候选继续，首轮基准为 `2285ffa`。Lee 在同一修订版独立核验。保留原任务和已认领分支，不重新做第一单，不还原 V3。完成后等待 CTO 复核。

## 顺序与验收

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

执行以[签名队列](queue.json) 的 26 条标准及各角色指令为准。MJ 主导设计与交付，Lee 在相同版本独立实测。每项双方均通过才继续。全程只用虚构商家和本地回环，不接入真实客户、官网、ERP、外部消息或模型，不计费、不合并、不发布或部署。

## 如何续接

保持原控制目录和[已固定工具与启动流程](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/CLOUD.md)。若上一轮结束后停用检查，收到负责人通知后按本人角色立即核签并轮询一次，恢复原有半小时错峰检查，不重复创建定时器。

首单 `chat7-switch-r1` 仍使用 html-002 作为工具的技术父提交。仅第一轮首次获得干净 WORK 时按签名指令恢复[完整 V3 树](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/78ae37eb81e20c2f5b1eea58838c6f4652454a4e)。Lee 以该版本审阅真实变更。后续修订和其他阶段按实际 target 继续，不重复还原。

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
