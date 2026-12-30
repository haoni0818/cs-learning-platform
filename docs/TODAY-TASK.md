# Today 单一主任务规则表（P0-5）

状态：已按 Issue #8 票面默认实现。2026-12-30 Aaron 澄清：保留主卡为唯一当前任务，下方改为「Up next」接下来队列，只列与主卡不同的后续推荐，不再用 Today's goals banner 重列 Daily three/flashcard；进度 x/2 作主卡 kicker 小字。优先级：Daily goal 未完成 > 作业 > 教师 follow-up > 到期验证（系统推荐）> 闪卡。实现：`web/school-ui/today-task.js`
（`TodayTask.plan` 纯函数，学校版与公开版共用同一文件）。

| 优先级 | 任务来源 | 理由文案（默认） | 预计时长 | 验证时点 |
|---:|---|---|---:|---|
| 1 | Daily goal 未完成（含暂停续做、订正 missed） | Today’s three short questions. | 2 min | 错题在后续日期以新题返回 |
| 2 | 未完成作业/草稿（临近截止优先，由调用方排序） | Your teacher set this — finish it before it is due. | 10 min | 教师批改后订正回 Today |
| 3 | 教师 follow-up / 待订正反馈 | Your teacher has marked this — fix the most important question first. | 5 min | 订正后新题验证同一技能 |
| 4 | 到期错题验证（系统推荐，上限 `DUE_CAP=3`） | Independent check this week … | 3 min | 本题即独立验证，通过后排下一次 |
| 5 | 到期闪卡 | Cards are due for review. | 1 min | 自评只排复习，不算考试证据 |
| 6 | 以上皆无（可选探索） | Nothing is due. Optional practice only. | 5 min | 探索不产生验证排期 |

规则：

- 首屏主卡只呈现一个当前任务 + 一个主 CTA；其余候选降为「Up next」接下来队列，
  队列绝不重复主卡内容（Daily/闪卡在卡+队列中至多出现一次），无 goals banner 重列；
  Lab / Beat the AI / Studio / Park / Community 等入口保留在既有折叠区，不新增顶层入口。
- 完成主任务后页面重绘，引擎按同一规则表呈现下一个（无客户端状态机）。
- 到期验证超过上限的条数以一行文案说明已顺延，不静默消失。
- 四种状态各有文案：`active`（Now）、`returning`（Welcome back — start here）、
  `done`（Daily goals complete + 明日验证，作业另查提交回执）、`new`（首日）、`empty`（无到期）。
- 教师反馈落点：follow-up 为主任务时先呈现「最值得先修的一题」，分数不在主卡呈现。
- 完成页三件事（今天补了什么 / 明天验证什么 / 本周还差几天）由既有 Daily 完成页
  与周节奏条承担；主卡 `done` 状态补「明天验证什么」。待确认：是否合并为单一完成页。
