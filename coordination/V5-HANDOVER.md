# MPANGO CHAT V5 · 内部演练验收归档

第 26 版仅作验收记录。产品保留[第 25 版提交](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/91ea1636f5596f5122ae43e34f700743b3e17e9a)与[同版独立回执](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/e69b77b3e27a5e2a08cb8e1abab6665d2e4ac9c5)。前 20 项已完成，无新开发任务。保留全部历史回执及失败记录。

## 业务交付

维护人员可用[准备清单](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/91ea1636f5596f5122ae43e34f700743b3e17e9a/examples/v4/V5-MAINTAINER.md)搭建本机演练。按[角色步骤](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/91ea1636f5596f5122ae43e34f700743b3e17e9a/examples/v4/V5-QUICKSTART.md)让会员先获取有来源的自动答复。需要跟进时，会员自行同意并申请电话或线下回访。员工稍后按回执认领、转交和登记结果，无需在线等候。仅使用虚构资料、合成身份和本地匹配，未接入外部模型或真实客户。

| 复核 | 结果 |
| --- | --- |
| MJ | Linux 干净包首轮全量 140/140。独立构建原 V4，三次回退通过。 |
| Lee | 同版普通业务 132/132。另跑会员专项首次 18/19，离线校验事件缺失。原样三轮均 19/19。其余 8 个混合用例由 MJ 和 CTO 全量覆盖。 |
| CTO | Windows 原全量首轮 140/140，无跳过。独立 V4 回退 3/3。模拟空历史与错误历史时均按预期在历史断言处失败。 |
| 输入连续性 | 在同一已确认身份、前台打开的会员窗口内，单次知识撤回与身份确认交错，独立三轮保持同一窗口及完整草稿，未自动发送。新提问不再引用撤回答案。失效、停用和离线另验。 |

补充诊断有意延迟到超过演练夹具 2.2 秒的期限，可以造成第二次校验事件缺失。按时放行则记录了宿主不可用。两种情况下旧窗口均已清除、未见写入。无法确定 Lee 首次异常的唯一原因。不能承诺跨刷新、切换身份、转入后台或密集配置变更时保留草稿。

## 后续边界

- [官网 #1](https://github.com/dfljeff01-commits/mpango-chat-sdk/issues/1) 已完成独立配对复核。使用 [WEB 基线](https://github.com/dfljeff01-commits/MPANGO-WEB/tree/65f0834e292b6540b0629cce657d732e8f59062b)和[第 25 版两处插入数据](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/0327f9e5f1ce3be8630a6d5280c2a3b514b568d2/coordination/V5-WEB-1.json)，目标树为 `158cc1c70a017483ea9b061d095709e0135e3f39`。三种宽度下原版均误开聊天，修订后均点中官网问答，普通弹窗保持默认。关闭并刷新后原回复保留，含停服场景的四次合成试用均成功。变更在 WEB 宿主侧，尚待 WEB 仓库交付和关联修复，未改生产官网。
- [ERP #2](https://github.com/dfljeff01-commits/mpango-chat-sdk/issues/2) 的 CHAT 会员演练前置条件已通过。保留[已定范围](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/0327f9e5f1ce3be8630a6d5280c2a3b514b568d2/coordination/V5-PAIR.md)。等待 ERP 侧确认负责人、授权和冻结提交后另开独立任务。未接入 ERP、真实身份或业务数据。
- MJ 与 Lee 完成本批后停止接单，Codex-L 无例行会签。无自动启动、发布、计费、合并或部署权限。下一次工作以新签名批次为准。
