# 学生历史证据交换 v1

此接口供校内学习记录整理项目发布已经核准的证据。接收端入口为 `student_memory_exchange.py`，协议版本为 `school-learning-evidence/v1`。历史分数和知识点判断均保留来源的教学含义。一次得分不会自动提升学生掌握度。

## 现有数据与发布责任

本机找到 `Student_Learning_Tracker/README.md` 及 `AI_Teaching_Platform/mvp/student/grading_result.schema.json`。Tracker 的 `SUBMISSION_LOG.md` 记录批改证据，`MASTERY_MATRIX.md` 保存知识点判断，`students/` 存放个人档案。整理项目管理这些原始文件、人工复核、匿名身份映射和稳定的记录 ID。接口接入时仅查阅通用说明和字段契约，并通过目录元数据定位批改档案。

整理项目需要在校内单独的交付目录生成已核准 JSONL，可先写临时文件，再原子重命名。平台管理员用本地文件路径导入单个已发布批次。平台不会监视源目录。整理项目生成随机 UUIDv4 标识学员，管理员发放学校账户时把同一 UUID 绑定到该学员的 token。不得从姓名、学号、邮箱或其简单哈希推算 UUID。身份映射仅由校方保存。每个文件属于一个租户，导入命令在文件外指定该租户，批次内的记录禁止含租户字段。

## 数据格式

每个文件采用无 BOM 的 UTF-8 编码，每行一个 JSON 对象。单个文件最多 1,000 行，每行最多 2,048 字节。各类记录只接受下列字段。记录 ID 是整理方给一条逻辑记录分配的 UUIDv4。更正原记录时保留其 ID，并递增整数 `revision`。对于矩阵判断，同一学生、同一知识点使用一个固定记录 ID。平台不按文件顺序推断先后。

| 字段 | 取值与含义 |
|---|---|
| version | 固定为 `school-learning-evidence/v1` |
| record_id / learner_id | 两个独立的小写、有连字符的随机 UUIDv4 |
| revision | 1 至 2,147,483,647 |
| operation | `upsert` 表示发布或更正，`withdraw` 表示撤回 |
| review | 发布记录必须为 `teacher_confirmed`，须由整理方持有明确人工复核依据 |
| observed_on | 证据日期，格式 `YYYY-MM-DD` |
| quality | 对应 Tracker 的 Complete / Partial / Insufficient，交换值为 `complete`、`partial`、`insufficient` |
| assistance | `independently_checked` 表示有独立核验，`assisted` 表示使用了帮助，默认传 `unknown` |
| kind | `reviewed_marks` 或 `topic_judgement` |

`reviewed_marks` 另含 `question_id`（例如 `9618_s22_13_q1`）、`question_part`（整题为空字符串，或用 `(a)`、`(a)(iii)`）、`awarded_marks`、`max_marks`。两个分值必须为整数，可得分为 1–200，实得分在零与可得分之间。整理方可调用 `project_examiner()`，传入既有批改对象和教师确认的最终分数。适配器从旧结构读取 `asset_id`、`question_part`、`max_marks`。AI 的 `needs_teacher_review=false` 本身不构成人工复核。

`topic_judgement` 另含 `topic_ref`（如 `9618/4.1`，由整理方映射到 Cambridge 数字大纲）和 `judgement`。对应 Tracker 的 Not Assessed、Needs Review、Developing、Secure，交换值依次为 `not_assessed`、`needs_review`、`developing`、`secure`。适配函数 `project_tracker()` 接受 Tracker 文档中的英文标签。Secure 必须有独立核验且证据质量至少为 Partial。证据不足或未评估的记录可用于覆盖旧判断，教学侧不会返回其内容。

撤回只包含 `version`、`record_id`、`learner_id`、`revision`、`operation`。撤回清除当前结构化内容，保留行标识、修订号及固定撤回摘要，防止旧批次重放恢复内容。数据库备份的留存和到期删除仍由部署方负责。

## 运行

先配置校内 PostgreSQL 的 `DATABASE_URL` 并运行 `production_admin.py migrate`。以下使用交付包中的两条合成记录及测试租户。

```powershell
python student_memory_exchange.py examples/school_evidence_v1.jsonl --tenant 0bbb5394-648c-4e7f-afc9-8dd283a92efd --validate-only
python student_memory_exchange.py examples/school_evidence_v1.jsonl --tenant 0bbb5394-648c-4e7f-afc9-8dd283a92efd
```

结构校验通过后，整批在一个 PostgreSQL 事务中写入。重复投递记作 `replayed`，旧修订记作 `stale`。同一修订有不同内容、变更记录所属学生、或用另一个 ID 为同一学生重复建知识点判断时，整批回滚。导入只输出计数或无原始字段值的错误。教材、姓名、教师自由评语、作答、聊天记录、音频和个人资料路径不在契约内。

教学 API 通过 `memory_context(conn, tenant_id, learner_id, question_id, topic_refs=...)` 读取当前登录学生的证据。每次最多返回当前题的三条已复核分数，以及后台大纲映射匹配的三个知识点判断。缺少大纲映射时相应部分为空。返回内容仅含教学所需分值、题目标号、复核质量、帮助情况和判断，保留了 Partial、assisted 与 unknown 的语义。随机标识属于假名化个人数据，实际批次、数据库及其备份均应保存在获准的校内环境。

数据库集成测试可设置 `MEMORY_TEST_DATABASE_URL` 指向测试数据库后，执行 `python -m unittest discover -s tests -p test_student_memory_exchange.py -v`。测试在随机独立 schema 创建合成记录，结束时清理该 schema。

## G11 本机复习视图

校内只读适配器按名单核验归档摘要，合并同一场作业或测验的不同材料。原始材料只在校内读取。适配器把每人的复习摘要交给 `revision.save_snapshot(conn, tenant, learner, data)`。data 包含 materials、records 和 topics。每条记录包含日期、标题、分数展示、暂定标记、复查点。只给已核实题号的复查点附上 question_id。

表 school_revision_profiles 以班级和随机学生标识为键。重复同步时比较排序后的 JSON 摘要。不同来源有分数冲突、未解析材料或名单漂移时停止，整批回滚。回看标记和热身结果独立写入 school_revision_notes 与 school_revision_checks。后续同步不会重置练习。

学生 GET /v1/revision 由会话取本人记录。PUT /v1/revision/items/{item} 只能修改本人现有复查点。POST /v1/revision/check 由校内规则核答。教师 GET /v1/teacher/revision 限本班且仅在本机配置了姓名映射时提供预览入口。复习摘要不进入模型上下文，也不会自动产生已确认成绩或知识点掌握结论。经复核的机器可读证据仍走上文的交换契约。
