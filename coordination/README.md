# MPANGO CHAT · 第三轮 V2.5 宿主试接

目标是让另一家企业只靠公开说明、配置和嵌入代码，在自己的演练网站上接待顾客。访客可以先了解产品，主动提交试用咨询，随后得到指定坐席回复。登录后的帮助会话随当前身份切换。

## 阶段与交付

| 阶段 | MJ 负责交付 | Lee 独立验收 |
| --- | --- | --- |
| mount | 先修转人工后追加留言的确认延迟，再让新应用通过配置接入 HTML 和 React | 在放行迟到选答前检查追加消息，自建另一虚构商家和新来源接入 |
| trial | 试用申请须经访客确认，指定坐席接收、回复与跟进 | 两种语言检查取消、重复、故障、重启、入口回退和实际接收人 |
| session | 虚构 SaaS 的登录帮助会话，隔离身份和历史 | 同浏览器换账号、换企业、退出、延迟返回和刷新 |
| handover | 完整本地包、双平台说明、旧版备份回退 | 只凭说明接入新宿主，分别记录安装和使用耗时，复核移除与回退 |

执行以[签名队列](queue.json) 中 13 条验收标准和各角色任务为准。只用虚构商家、合成数据与本地回环。公开仓库不得出现真实官网或业务系统资料。实站试接、合并、发布和部署不在本轮范围。

## 如何续接

沿用原控制目录和[已固定的云端工具与说明](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/e37f8516dbe1b6632500132f74be02556a2e5479/coordination/CLOUD.md)。如上次完成后停用检查，收到负责人通知后按本人角色立即轮询，恢复原有半小时错峰检查，不重复建立定时任务。

首单为 `chat5-mount-r1`。工具仍使用 html-002 作为技术父提交。仅第一次在新建 WORK 内按签名说明完整还原[已复验 V2 修订版本](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/30d6680e6c723d3638c9d2e9632e10401dc9d1d2) 并核对文件树。Lee 对照此版本核准实际增量。后续按工具给出的实际候选继续，不再还原。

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
