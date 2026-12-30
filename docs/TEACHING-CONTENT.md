# 教学讲解缺口：资产盘点与 topic 页方案（待 Aaron 选）

Aaron 2026-12-30：现在是纯做题，不懂还要到处找资料。目标 topic 页结构：
**讲解（短）→ 例题 → 练习**，从掌握地图点 topic 直接进入。

## 现有资产盘点（2026-12-30 查仓库）

| 资产 | 位置 | 覆盖 | 可复用方式 |
|---|---|---|---|
| Notes 复习页 | 公开站 `/notes.html` 仅 Ch1；按章锚点在学校版 `core-recall.html` | Ch1 / 学校全章 | 学校版可深链章锚点；公开站覆盖不足，方案 A 受此限制 |
| 题目 explanation | 练习题 `item.explanation`、答后 `networks.explain` | 已做题 | 例题区：选 1 道代表题展示题面+解析（不计证据） |
| 闪卡背面 | AS 388 张 + A2 Paper 3 380 张（草稿） | Ch1–12 / 13–17 | 讲解的要点清单（front=问题，back=要点），按 topic 聚合 |
| Concept book | `deploy/vercel/concept-book.js` | 学生自建条目 | 学生共建讲解的现成容器，教师抽检后公开 |
| 教师 starters | `teacher_lessons.py`（题面+解答分离） | 部分章 | 例题区素材，口径已是教师原创 |
| AI tutor | `teaching.py`/`tutor.py`（worked_example/direct_explanation 策略） | 按题 | 「还是不懂」时按 topic 上下文讲解，不替代静态讲解 |
| 教师知识 | `teacher_knowledge.py` | 教学指导 | AI 生成草稿的约束来源，非学生可见原文 |

缺口：没有按 topic 组织、学生可直接读的短讲解（150–300 字 + 1 例题）；
现有材料要么按章（notes）、要么按题（explanation）、要么是卡片碎片。

## 方案选项（请 Aaron 选，可组合）

- **A 复用拼装（最快）**：topic 页 = notes 章锚点链接 + 该 topic 闪卡要点
  列表 + 1 道代表题解析 + 练习入口。零新内容、零审核负担；讲解深度受
  notes 限制。
- **B AI 草稿 + 教师审（推荐）**：按 88 topic 逐个生成短讲解草稿（约束：
  syllabus + teacher_knowledge + 现有闪卡要点），走现有 card_drafts 式
  草稿→教师抽检→发布管线；未审的不上学生端。质量可控，教师时间花在
  抽检而非写作；与 380 张闪卡共建治理同一套流程。
- **C 学生共建**：concept book 条目经教师抽检后挂到 topic 页。慢，但本身
  是学习活动；适合做补充不做主干。

## 建议分期

1. topic 页骨架 + A 拼装（下钻练习入口已就绪，讲解区先放 notes 链接与
   闪卡要点）。
2. B 管线试点 1 章（生成→抽检→发布→看学生是否还去外部找资料）。
3. 试点成立后逐章推进；C 作为长期补充。

边界：讲解不产生掌握证据；例题不计分；AI 草稿未审不上线；不引用题库
受限材料原文。
