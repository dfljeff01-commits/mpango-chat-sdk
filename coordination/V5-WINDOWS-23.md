# V5 首批 · 第 23 版复核与第 24 版修订

[候选](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/b48d2b155e40da0bd026148992f3808651c359b9) · [Lee 同版回执](https://github.com/dfljeff01-commits/mpango-chat-sdk/commit/14f3bd6fe29502a4f22fc78e2fc221f186ffbfd4) · [上次复核](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/2985594e4da275b0349c9b9ad525d1171b2cd7f5/coordination/V5-REVIEW.md) · [签名队列](queue.json)

**暂缓签收。** 原 18 项验收和首次结果保留，新增一张 `chat8-v5-wording-r1`。仅本地虚构演练。MJ 负责开发与自测，Lee 在同一候选独立复验，Codex-L 保持停止。

| 检查 | 复核结果 |
| --- | --- |
| 云端 | MJ 135/135，Lee 127/127。原 8 项另列 |
| Windows 原入口 | 首次 134/135，零跳过。迁移后连续转交场景在 [setup.test.mjs 第 627 行](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/b48d2b155e40da0bd026148992f3808651c359b9/tests/delivery/setup.test.mjs#L623-L628) 等待 Transfer inquiry 超时，后续三次原样单测通过 |
| Windows 原 V4 单独回退 | 全新状态连续 3/3。错误历史和缺失历史均在原文检查处被正确拒绝 |
| Windows 双语业务复验 | 两轮中，原英文问法均仍被拒答。回访筛选和迟到联系信息、应用与日期筛选、两种接入卡双向切换后的过期复制和下载均已修正 |

## 必须保留的复现

1. **逐字发布** `How do I view the last 30 days of orders?`，给同一条知识加别名 `How do I view orders from the last 30 days?` 和 `How can I see recent orders?`。两条别名都能引用答案，原句却得到与查余额相同的回复。第 23 版回归只使用另一种词序。[意图判定](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/b48d2b155e40da0bd026148992f3808651c359b9/server/inbox/assistant.mjs#L41-L56) 在读取知识前拒绝原句。保留原词序和斯瓦希里语对照，另换天数验收。不要放行真实账务、订单查询或执行请求。
2. **连续转交**　网站迁移后，按原回归依次转交三条记录。暂缓第二条转交成功响应，此时点击下一条已关聊待处理的询盘。按钮仍可点，选择留在上一项，放行后也没有切换。再次点击才可以转交，之后归档、重启、新站点检查通过。[选择处理](https://github.com/dfljeff01-commits/mpango-chat-sdk/blob/b48d2b155e40da0bd026148992f3808651c359b9/server/inbox/inbox.mjs#L140-L154) 在忙时直接返回。该受控现象与首跑超时相符，未观察到错转或历史丢失。让交接状态明确，并测试选择与写入的对象，保留所有原迁移断言。

## 执行范围

原控制目录只执行本人固定入口。MJ 使用 `node coordination/desk.mjs poll MJ`，Lee 使用 `node coordination/desk.mjs poll LEE`。以最新签名任务为准。完成后交 CTO 再验。未授权真实接入、模型调用、实际联络、费用、上线或合并。[WEB 弹窗联调](https://github.com/dfljeff01-commits/mpango-chat-sdk/issues/1) 另行处理。