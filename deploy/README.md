# v0.50 校内部署与恢复

v0.49 → v0.50 沿用数据库结构 26、现有权限和代理路径。完整替换前端、API、评分进程及 paper_variants.py。先备份并保留旧镜像，在学校测试环境确认原卷小练和隔日换题。访问范围与实名审核见[学校交付说明](../SCHOOL-IT.md)。

**v0.48 → v0.49 需要把数据库结构从 25 升至 26。** 保留项目名和原卷。关闭入口，等待在途评分与写入结束，停旧 API 和 worker。加密备份并在独立库验证恢复，保留旧版代码、题库、配置及镜像。执行下文迁移并重放 [授权](grants.sql)。整套更新网页、API、worker 和学生代理配置并验收后再开放。更早版本同时参照以下历史变更，使用目标版本的完整迁移程序。

- 新增 school_paper_checks 和通过唯一索引 school_paper_pass。API 只需要 SELECT 和 INSERT，评分角色无表权限。收据含校内账号标识、题目、小问、尝试次数、正误、请求号、答案摘要与时间。答案空间小，摘要仍按个人数据保护。将其纳入学校备份、留存与删除流程。
- 源码包含校对键与教学解析，只交付授权 IT。将 paper_practice.py、paper_drills.py、web/school-ui/paper-drill.js 和 paper-drill.css 与其他变更一起部署。校验已发布的同版题图及其哈希。题图缺失或版本变更时先核对目录，不得手工绕过校验。
- 公网学生入口增加 GET /v1/paper-drill 与 POST /v1/paper-drill/check。按[代理预检](internet/README.md)核对 68 组允许的方法及路径、44 项拒绝检查。教师接口仍只供私网。

**v0.47 → v0.48 沿用结构 25 和现有角色权限。** 保留原项目名和受保护的题库、密钥与卷。升级前备份并验证恢复，更新应用、worker 和网页资源，不要重建学生档案。教师专用报告只走私有入口。学生端学习路线使用已开放的学生路径接口，无需放宽公网清单。

**从 v0.46 或更早版升级需迁移到结构 25。** PostgreSQL 继续使用 17。关闭入口，等在途写入完成并停下 API 与评分 worker。保留旧镜像和配置，对原库加密备份并在独立库验证可恢复。按下文部署流程执行[迁移](../production_store.py)并重新应用[角色授权](grants.sql)。核对 `SELECT max(version) FROM school_schema` 返回 25，再统一切换 API、worker 和静态文件。禁止新旧实例混用。无需新增模型权限或配置变量。

- 结构 25 增加 school_recall_checks、school_recall_latest 和 school_daily_missed。API 对复习收据只读和新增，评分角色没有权限。来源记录不回填、不改写。新服务需同时部署 recall.py 和学校网页全部资源。管理入口使用教师私有地址，公网学生入口不使用预览中间件。
- [试点部署和验收](../SCHOOL-IT.md) · [创建全新空档案](PILOT.md) · [面向学生的 HTTPS 入口](internet/README.md)

### v0.46 自查题

- 结构 24 为 `school_chapter_checks` 和 `school_daily_checks` 分别新增可空的 `guide_code`。旧记录保持空值，禁止自动回填。API 仅有读取和插入权限，评分 worker 无权读取或更改这两列。收据摘要和提示均属于私有学习信息。
- 同步部署 `mistake_guide.py`、`daily_items.py`、`chapter_run.py`、`daily_path.py`、`production_store.py`、`production_api.py`、`deploy/grants.sql`、`deploy/recovery_drill.py`、`web/school.html` 与学校端的 `mistake-guide.js`、`mistake-guide.css`、`chapter-run.js`、`daily.js`。保留原题型顺序和种子规则。验证浏览器缓存已更新。

### v0.45 第一章短练

- 新增 `school_chapter_checks` 记录第一章短练的有效作答。API 仅获 SELECT 和 INSERT，评分进程无权限。旧的考试、闪卡与每日挑战不会被自动转成通关进度。升级时同时部署 `chapter_run.py`、`production_store.py`、`production_api.py`、`deploy/grants.sql`、`web/school.html`、`web/school.js` 以及学校端的 `chapter-run.js`、`chapter-run.css`、`chapter-flag.svg`、`study-plan.js`。核对静态资源和浏览器缓存。

### v0.44 投稿修订

- 新增两列可空的 `parent_id`。复合外键约束同班同作者，`school_community_one_successor` 确保同一原稿至多一条新版。不推断历史稿件的关系。投稿关联列只允许 API 读取和插入，草稿关联列允许 API 读取、插入和更新。评分角色无权访问这两列。
- 沿用 `school_card_drafts`。`school_api` 有 `SELECT`、`INSERT`，仅可更新 `revision,state,topic,title,body,submit_request_id,updated_at,parent_id`。不得授予删除、变更归属或修改草稿号的权限。评分 worker 不应有草稿表权限。
- 手工部署时同步替换 `production_store.py`、`production_api.py`、`community.py`、`card_drafts.py`、`deploy/grants.sql`、`web/school.html` 和 `web/school-ui/` 下的 `community.js`、`card-drafts.js`、`card-drafts.css`、`resubmit.js`、`resubmit.css`，并核对同版其余资源。检查代理及浏览器缓存。

## 历史升级说明

从 v0.40 或更早版本升级时，先按顺序完成截至结构 20 的迁移，再升级到 21。以下版本号只适用于对应的历史步骤。

**v0.41 → v0.42 沿用结构 20。** 保留原版镜像、配置和题库，核对备份可恢复。无需新增 DDL、数据库授权、配置变量或模型权限。统一切换 API、评分 worker 和网页，清理缓存。升级检查前先确认 `SELECT max(version) FROM school_schema` 仍为 20。

手工打包时加入 [writer_impact.py](../writer_impact.py)、[impact_evidence.py](../impact_evidence.py) 和 `web/school-ui/` 下的 `writer-impact.js`、`writer-impact.css`、`impact.svg`，同时更新 API、网页入口、共学脚本和部署配置。闪卡回顾每次读取时重算，不保存同学成绩副本。回退 v0.41 不需要还原数据库。

**v0.40 → v0.41 需要把应用数据库结构从 19 迁移到 20。** PostgreSQL 仍用 17。暂停入口，处理在途评分并停写。在受控位置保留 v0.40 镜像、配置和题库，按下文备份结构 19 整库并验证能在独立库恢复。迁移与授权成功后统一切换 API、worker 和静态文件，清理旧缓存。结构 20 不能直接切回 v0.40。

[迁移](../production_store.py)新增 `school_relay_lessons`，用于保存每个班级每周的选卡版本。迁移不会代教师发布。示范卡复用内置目录、闪卡自测和共学事件，无需新增配置变量、定时任务或模型授权。手工打包时加入 [relay_lesson.py](../relay_lesson.py)、`web/school-ui/relay-lesson.js` 和 `web/school-ui/relay-lesson.css`，同步替换 API、迁移、[角色授权](grants.sql)、网页、共学与班级接力脚本。

**v0.39 → v0.40 需要把应用数据库结构从 18 迁移到 19。** [迁移](../production_store.py)增加 `school_peer_checkpoints` 和按班级、开始时间查询的索引。旧自测只记录日期，不能据此推断精确开始时间。迁移不回填历史检验。手工打包时加入 [peer_checkpoint.py](../peer_checkpoint.py) 以及 `web/school-ui/` 下的 `peer-checkpoint.js`、`peer-checkpoint.css`、`checkpoint.svg`。同步替换 API、迁移、[角色授权](grants.sql)、网页入口和相关脚本。

**v0.38 → v0.39 继续使用结构 18。** 班级接力复用投稿和自测记录，无需建表、补写徽章或新增授权。手工打包时加入 `class_relay.py` 和 `web/school-ui/` 下的 `class-relay.js`、`class-relay.css`、`relay.svg`。同步替换 `community.py`、`card_path.py`、`production_api.py`、网页入口、共学和首页脚本。清理代理旧静态文件，确认学生与教师登录后都能打开 `/#relay`。

**v0.37 → v0.38 继续使用结构 18。** 无需数据迁移、回填或新增授权。统一发布 API、worker 和网页。手工打包时增加 `today_focus.py` 以及 `web/school-ui/` 下的 `today-focus.js`、`today-focus.css` 和 `study-tools.svg`。同步更新学生路径、闪卡、周报、勋章、网页入口及页面导航等原有模块。清理代理中的旧静态文件，检查首页确实加载今日重点。

**v0.36 → v0.37 使用同一结构 18。** 统一切换应用和网页。手工打包时增加 `exam_badges.py` 以及 `web/school-ui/` 中的 `exam-badges.js`、`exam-badges.css` 和 `medals.svg`。重新构建时替换修改过的原文件，含换题逻辑、学生首页、成绩通知及原卷导航。

**v0.35 → v0.39 需要把应用数据库结构从 17 迁移到 18。** PostgreSQL 仍用 17。先停写并备份，迁移成功后统一切换 API、worker 和网页。原有第一章收藏和自测记录、班级卡 UUID、投稿、成绩及当天挑战可以继续使用，无需回填、补批或重导档案。v0.35 的 API 无法直接接管结构 18，升级前请验证结构 17 的归档可以独立恢复。[练习和计分规则](../README.md)

结构 17 → 18 在 [production_store.py](../production_store.py) 中替换 `school_community_interactions_check`。内置卡的 `post_id` 仍为空，扩展允许收藏的卡号格式，同时禁止标记有帮助或举报。班级卡仍要求外键且 `item_id` 等于投稿 UUID 的文本。约束更新会锁表并校验已有记录，应预留维护窗口。迁移失败时保持停写，先核对当前版本、约束名和错误原因。切勿删数据、跳过校验或直接写版本号。

较早版本依次迁移。结构 14 → 15 增加跟进任务、通知触发器和互动时间 `helpful_since`，15 → 16 增加跟进考点 `focus_topic`，16 → 17 为 `school_reviews` 增加可空的 `part_scores jsonb`。旧批改不补造小问分。每次分项批改只存小问编号与得分，满分来自对应题目的已核验分值表。

## 发布版本与打包

升级时一并替换 API、评分 worker 和静态文件。标准配置下采用原 MS，不额外补评。可按 [评分设置](../OPENAI_GRADING.md) 为 worker 单独配置校内口径和一次性自动补评。

镜像 `cs-learning-school:0.50` 按 [Dockerfile](Dockerfile) 和[构建文件清单](Dockerfile.dockerignore) 打包根目录的 Python 模块及学校端网页。除上述闪卡回顾、示范卡、真题检验、接力、今日重点和勋章文件外，从 v0.35 手工升级还需加入 `as_cards.py`、`cards_systems.py`、`cards_software.py`、`cards_programming.py`、`card_path.py` 及 `web/school-ui/` 下的 `card-trail.js`、`card-trail.css`、`trek.svg`。同步替换已修改的旧文件，保留 `starter_cards.py`、创作室、考点目录和全部每日挑战模块。避免新旧 API 混合接收请求。

本部署提供五名学生的跨进程在线席位和五路语音准入。PostgreSQL 17 保存学习记录，Redis 8 管理席位、票据及租约。服务端 OpenAI Responses API 负责文本辅导与评分建议，Realtime API 负责双向语音。数据库与 Redis 只在内部网络监听。API 与评分 worker 可经 `ai_egress` 网络访问 OpenAI。学校网络策略可将所需模型流量限制到 `api.openai.com:443`。

## 初次启动或原地升级

在 Linux 宿主从项目源码根目录运行 Compose。HAProxy 将宿主 `127.0.0.1:8000` 转发到内部 ASGI 服务，供同机校内 HTTPS 反向代理使用。默认项目名 `cs-learning` 用于沿用已有数据卷。升级前先完成备份并验证可恢复。独立验收或演练需用 `-p` 或 `COMPOSE_PROJECT_NAME` 选择独立项目名，另设 `SCHOOL_API_PORT` 与 `SCHOOL_SECRET_DIR`，避免接管现有数据卷与服务。

将 `SCHOOL_SECRET_DIR` 设置为源码树外的受保护绝对路径。首次部署可由校方的密钥管理系统向部署进程注入真实 `OPENAI_API_KEY`，然后运行 `python3 deploy/prepare_secrets.py "$SCHOOL_SECRET_DIR"`。脚本创建权限为 0700 的新目录，生成数据库和 Redis 凭据，并将项目密钥放在 `openai_project`。未注入 API Key 时该文件为空，可用于验收私密人工批改流程。已有秘密目录的升级由管理员保留原数据库和 Redis 凭据，新增单独的 `openai_project` 文件，仅向 API 与 worker 挂载。更新文件或轮换凭据后重建对应容器。[Docker Compose secrets 文档](https://docs.docker.com/compose/how-tos/use-secrets)

先按下文「题库和账户」选择 `CATALOG_DIR` 或 `CATALOG_FILE`，沿用已发布的题库路径。下文命令在同一个 shell 内运行，使用这个函数保留挂载。仅首次建立无题库的空环境时，可省略函数内第二个 `-f` 参数及其文件名。

```sh
compose_school_catalog() {
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml "$@"
}
compose_school_catalog config --quiet
```

**已有环境的维护窗口**。保存旧的镜像摘要、代码、题库及配置，验证有可还原的备份。在旧版项目中暂停入口，关闭已有连接，等已派发的评分完成，确认没有仍在外发或等待核对的请求。停止旧 API 与 worker，保持 PostgreSQL 可用，在停写状态再做一次最终备份。保留这份升级前归档，用于回滚。

```sh
compose_school_catalog stop ingress api worker &&
  sh deploy/backup.sh "$BACKUP_DIR"
```

**首次启动或停写备份成功后**，在 v0.50 源码根目录确认项目名、密钥目录、镜像和挂载正确，再执行以下命令。首次部署先保持校外和学生入口关闭，完成题库发布和账号配置。升级后仍保持维护状态，直到完成下文的升级检查。

```sh
compose_school_catalog config --quiet &&
  compose_school_catalog up -d --build --wait &&
  compose_school_catalog ps -a
curl --fail "http://127.0.0.1:${SCHOOL_API_PORT:-8000}/health/ready"
```

基础栈有六项服务。迁移容器用 `school_owner` 建表授权并退出，API 与 worker 使用独立数据库角色。就绪探针检查 PostgreSQL 和 Redis。OpenAI 账户、模型权限及实际输出另行联测。API 进程与连接池可通过 `SCHOOL_API_WORKERS`、`SCHOOL_PG_POOL_SIZE` 调整，Redis 席位上限由所有 API 进程共享。新学生席位租期 90 秒，第六名学生须等待释放。Redis 重启后，语音重新建立有一个 35 秒的保护窗口。

Compose 的 `migrate` 在同一事务中执行[迁移](../production_store.py)和[角色授权](grants.sql)。手工部署须用所有者角色完成这两步，再启动应用。对 `school_reviews`，API 角色仅有读取、插入权限，评分 worker 仅能读取 `attempt_id`。内部角色不可用作学生或教师的数据库登录。

`school_relay_lessons` 只向应用角色 `school_api` 授予 `SELECT` 和 `INSERT`，评分 worker 无访问权限。教师角色由应用层验证。主键为 `(tenant_id, week_start, revision)`，同班的 `request_id` 唯一。新提交只追加版本。周一日期和卡号数组受数据库约束，API 再核验本周章节和考点互异。表中没有学生、教师个人字段或卡片正文。若扩充内置卡号目录，须同步更新数据库卡号约束。

`school_api` 对 `school_peer_checkpoints` 仅有 `SELECT` 和 `INSERT` 权限，评分 worker 不访问此表。主键按班级、学生、周一日期、考点去重，同一学生当周所用题号也必须唯一。题号引用 `school_questions`，自测回执按班级、学生和 `card_request_id` 联合引用 `school_card_checks`。数据库通过 `clock_timestamp()` 记录开始时间。

## 访问边界与隐私

- **班级以认证身份的 `tenant_id` 为边界**。教师能审核该标识下所有投稿。年级、显示名、教学分组和个人题单均不会进一步分隔分享范围。为每个需要隔离的班级分配不同的随机 UUID，核对导入档案、教师凭据、学生邀请与 AI 授权使用的标识。若现有标识覆盖多个班，开放前先核对是否允许互见。在线席位由全部班级共享。
- 学校运行 `production_api:app`，通过 HTTPS 登录。禁止将可切换角色的 `desktop.preview:app` 转发到内网或公网。学生浏览器会话校验同源，代理须保留原始 `Host`、`Origin`、`Sec-Fetch-Site` 和 `X-CS-Session-Tag`。所有个人响应及社区列表禁用共享缓存。不要记录 Cookie、令牌、请求正文、审核意见或响应内容。
- 社区接口不公开作者姓名或校内学号。数据库仍存有投稿人与互动者的校内标识和正文，撤回、举报与下架只改变可见状态。将投稿、审核意见、自测和真题检验记录纳入学校个人数据的访问、保留和删除流程。报告隐藏后的新请求不再返回公开内容，已在他人设备显示的内容无法收回。
- 投稿限纯文本。服务筛查常见身份字段、联系方式、链接和网页标签。本机预览还能匹配本机姓名映射。校内版没有这份本机名单。教师批准前须核对隐私、准确性、题目关联、AS 章节与考点归属和受限材料，尤其防止用闪卡提前透露答案。创作、投稿、审核与练习统计均在校内完成，不调用外部模型。

## v0.49 原卷小练验收

在测试班使用完整题库，核对 GET /v1/paper-drill 的 6 组共 24 个小问。用合成账号走一遍首次答错、刷新、提示、订正、重复请求与跨设备继续。确认同组未完成任务和待评作答会挡住泄题提示。核对教师端待跟进人数和订正记录，学生无法读取教师报告。小练由校内规则核对，不调用模型，不授予整题分数或 XP。

## v0.48 新增功能

- 学生 GET /v1/student-path?view=today&journey=true 返回个人路线与近七天短练、回练和学习天数。未带参数保留原有返回格式。所有值由已有记录推导，无新增写接口。
- 教师 GET /v1/teacher/chapter-class 限教师本班。讲评使用人数，未完成人数和未做人数分开统计。学生收到 403。公网代理默认拒绝所有教师路径。
- 校内部署需同步 chapter_class.py 及 web/school-ui 下的 chapter-class、lesson-path、skill-lab、mobile-nav 样式与脚本。检查首个学生可在移动底栏退出，并验证教师端投影切换及学生隔离。

## v0.47 接口

### 打卡与错题本

- GET /v1/study-growth?view=checkin 只为当前学生返回本周 7 天、今日状态与连续天数，以服务端上海日期计算。成绩重算时可以撤销无效活动。不存在客户端写入打卡天数的接口。
- GET /v1/card-path?tracks=true 读取分章计划，GET /v1/card-session?mode=next&chapter=1 读取第一章推荐。页面默认第一章。旧版不带 chapter 的全局队列仍可兼容读取。
- GET /v1/recall 读取个人错题计划，/v1/recall/summary 为无题目的计数，/v1/recall/item?topic=Arrays&skill=4 读取到期题。POST /v1/recall/check 接收 topic、skill、token、answer 和 request_id。题目 token 只校验题目和版本，仍要求认证。服务端不存短答原文，保留正确性和校验摘要。相同请求可幂等重试，内容改变、旧窗口或未到期返回 409，格式无效返回 422。输入错误不会消耗每日机会。

### 自查题与订正回顾

- 章节和每日的检查接口在每个新题面的首次有效错答唯一匹配已知错法时返回 `guide`。只给出自查题的选项、从零开始的正确下标、理由和检查方向。自查不另设写入接口，不要以此字段判定原题得分。
- 章节读取时见 `current.guide`，每日读取时见 `steps[i].guide`。`?guided=true` 返回的顶层 `guide` 仍为原有每日推荐数组。章节已通过步骤在 `steps[i].reminder` 回顾最近匹配的方法，包括 `code`、`title`、`why`。无匹配时相应字段缺省。历史重放只使用当次收据，不使用最新进度反推错法。

### 第一章短练

- 学生 `GET /v1/chapter-run/summary` 读取开始状态和各组通过题数。`GET /v1/chapter-run` 根据个人记录推荐未完成的单元，加 `?unit=1` 到 `?unit=7` 可指定单元。前六组全部完成前，第七组只显示锁定状态。两种读取共用每人每分钟 180 次的限流。
- `POST /v1/chapter-run/check` 接收 `unit`、从零开始的 `step`、当前 `tries`、短答案 `answer` 和新生成的 `request_id`。每人每分钟至多 90 次。请求重试复用同一请求号和内容，旧版本或改变内容的重放返回 409，错误格式返回 422。收据按班级和学生隔离，不保存提交答案原文。请求号和短答案构成的摘要用于防重放，短答案取值范围小，不应将摘要视为匿名数据。
- 请勿在应用日志、代理日志或外部分析服务中记录练习正文和答案。响应禁用共享缓存。现有 `daily_items.py` 的生成器顺序、随机种子和 `chapter_run.py` 的题型编号决定可恢复的题面。更换生成规则前需为旧收据保留原版本的重建能力。

[作者的闪卡回顾](../writer_impact.py)仅对已登录的本班有效学生开放。学生从 `/#impact` 或“创作室”进入“我的投稿”。页面可见时约每 5 秒读取一次，服务端按班级和学生限流，每分钟最多 90 次。浏览器不需要接收其他同学的作答或改分通知。关闭代理共享缓存，避免记录响应正文。

顶层返回 `window_days=28`、`minimum=3`、`percent=80`、作者当前已发布的闪卡总数 `published`，以及 `reached`、`passed`、`improved` 三个布尔值。三项分别对应“一起练卡”“真题达标”“跨题进步”。跨题进步要求先前未达标，这次真题检验达标。前次须为练卡日前 28 天内同考点最近一次校内作答，且属于另一组新题的首答。每项分别要求至少 3 位不同同学。撤稿、下架、改分、评分权限和账号变化后在下次读取时重新核对。小班仍有结合已知参与情况推测身份的风险。详见[证据与使用限制](../PRODUCTION.md)。

学生端 `GET /v1/exam-badges` 在只读、可重复读事务中计算当前学生的真题勋章。身份由会话确定。顶层返回上海日期、达标百分比、间隔天数、汇总、推荐考点和各考点状态。不会返回姓名、学生编号、答案、评分评语、授权号或作答 UUID。无勋章写接口，评分更新由已有 SSE 通知触发重新查询。

- `summary.foundation`、`transfer`、`retained` 分别按至少一级、二级、三级累计考点。等级使用最新有效教师分或有授权且经校验的 AI 分。综合题需逐项核对完整评分表，按各小问独立的 80% 门槛判定。
- `topics[].level` 为当前 0–3 级，`capacity` 表示从空白档案出发单独练该考点时的题量上限。一个原题和同组变体按一个新题机会计算。真实可用题取决于过往练习和档案。没有合适题目时不提供开始按钮。待评分时 `level=0` 且不展示旧达标链。
- `proof` 是当前有效的达标记录，`action` 表示下一步，`target` 指定当前可练的题目和范围。学生点击前再次读取，防止评分变化后仍打开过时任务。到期练习有多个可用新题时，优先避开为其他考点未来复验保留的题。全部候选都被保留时仍提供原先的到期目标。
- 联调时模拟教师改分、授权撤销和同分不同小问。核对成长记录与勋章数量一致，已撤销的成绩不能继续支撑勋章。教师工作台不可用学生端接口读取勋章。

所有接口从当前会话取得班级和用户。学生使用本人会话，教师使用本班教师凭据。反向代理保留以下同源 GET、POST 和 PUT 请求。写入使用 JSON，学生客户端不得指定他人身份、得分、奖励或下一次复习时间。

| 角色 | 方法与路径 | 参数和行为 |
|---|---|---|
| 学生、教师 | `GET /v1/attempt-events` | 同源、已鉴权 SSE 流。接收 `data: sync` 后同步作答或批改队列，接收 `data: club` 后重新读取当前共学页面或核验练习中的班级卡。 |
| 学生 | `GET /v1/community/checkpoint` | 读取本人的考点、题号、状态和可用评分依据。空列表不触发检验。 |
| 学生 | `GET /v1/community/impact` | 只读本人全部已发布闪卡的汇总。无日期、班级、作者、卡号、题号或考点筛选。 |
| 学生 | `POST /v1/community/checkpoint` | 提交当前列表中的 `topic`、`question_id` 和 `day`。返回单个考点的开始状态。 |
| 学生 | `GET /v1/community/checkpoint/first?topic=...&question_id=...` | 本人点击查看反馈时，返回对应首答的 `{"id":"…"}`。 |
| 教师 | `GET /v1/teacher/community/checkpoint` | 按当前班级和可见成员计算近 28 个上海自然日内开始的检验汇总。 |
| 学生、教师 | `GET /v1/card-topics` | 返回 12 章 97 个考点的数组，每项含稳定键 `topic`、章号 `chapter`、显示名 `label`、提示 `prompt` 和搜索别名 `aliases`。不含个人数据。 |
| 学生 | `GET /v1/card-path` | 返回上海日期 `day`、内置卡分考点统计 `topics` 和汇总 `summary`、班级卡分组 `shared`、合计 `due` 与 `new`、推荐 `next` 和成长摘要 `growth`。不含卡号、题面、解析或学生作答。 |
| 学生 | `GET /v1/card-session` | 默认 `mode=next`，不传 `topic`。手选 `mode=topic` 练该考点整组内置卡，`mode=shared` 练同一分组班级卡，`mode=peers` 练其他同学发布的同组卡，`mode=relay` 练本周章节的同学卡。四种手选模式均须传 `topic`，后三种每组最多 8 张。返回 `kind`、`topic`、`reason` 和 `cards`。 |
| 学生 | `GET /v1/community/relay` | 本周班级目标、上周结果、本人进度、考点卡量与本人状态。 |
| 教师 | `GET /v1/teacher/community/relay` | 本周班级目标、上周结果及各考点已发布卡量。无个人练习或徽章数据。 |
| 学生 | `GET /v1/community/lesson` | 返回本班本周三张示范卡和本人的练习、收藏标记。 |
| 教师 | `GET /v1/teacher/community/lesson` | 预览三张示范卡和本章全部内置候选卡。没有学生个人标记。 |
| 教师 | `POST /v1/teacher/community/lesson` | 传 `start`、`revision`、`request_id` 和 `card_ids`。三个卡号用于发布或更新，空数组用于撤回。 |
| 教师 | `GET /v1/teacher/queue` | `part_limits` 为已核验的小问满分表。空对象表示仅支持整题批改。 |
| 教师 | `PUT /v1/teacher/reviews/{attempt_id}` | 传 `previous_revision`、`score`、`feedback`。可选 `part_scores` 须逐项匹配满分表，整数、非负、不超分且合计等于总分。整题批改时省略此字段。分项无效返回 422，版本冲突返回 409。同一教师重试时原样重发。 |
| 学生 | `GET /v1/attempts`、`GET /v1/attempts/history` | 已发布且能核验的教师分项通过 `teacher_points` 返回，每项含 `part`、`awarded`、`max_marks`。无分项时省略，不返回评分细则或批改人。 |
| 学生 | `GET /v1/study-map` | 个人考点、`parts` 小问记录、日历和关联建议。回练依据 `basis` 为 `parts` 或 `whole`。在同一只读事务中生成。 |
| 学生 | `GET /v1/transfer` | 仅本人。返回上海日期 `day`、考点 `topics`、汇总 `summary`、间隔 `gaps` 和达标百分比 `percent`。各考点含阶段、有效成绩、历史线索、已通过步骤 `chain`、下次日期及可用新题。 |
| 学生 | `GET /v1/student-path` | 省略 `view` 或用 `view=plan` 保留原有 `items` 推荐题、`waiting` 已交待评、`evidence` 近期进步和 `review` 回练摘要。 |
| 学生 | `GET /v1/student-path?view=today` | 在原计划上增加 `week` 周报及 `focus` 今日重点。可选 `topic` 切换至一个标准考点。 |
| 学生 | `GET /v1/study-week` | 上海时间最近七个自然日、连续学习、累计 XP、到期与新卡数量。无卡片正文或学生答案。 |
| 学生、教师 | `GET /v1/study-links` | 返回章号、已发布真题与核对过的知识点定位。没有匹配时返回空数组。 |
| 教师 | `GET /v1/teacher/diagnostics` | 名册及四类学习证据。数据含班内姓名，禁止缓存和转发到外部服务。 |
| 教师 | `GET /v1/teacher/transfer` | 仅本班可见名册。返回 `day` 和 `topics`，以 `rows[].view` 对应名册。各行含 `stage`、`next_on`、`due`、`latest`、`prior`、`target`、`options`。省略无记录的行和考点。 |
| 教师 | `GET /v1/teacher/followup-bank` | 学生可用真题的题号、分值及分类，不含题干和评分细则。 |
| 教师 | `POST /v1/teacher/followups` | 传 `question_id`、`views`（名册中的学生标识数组）和 `request_id`（UUID）。普通跟进可选传 `focus_topic`，须为该真题在 `/v1/study-links` 中的考点键。换题验证同时传 `verify_topic` 与同值的 `focus_topic`。 |
| 教师 | `GET /v1/teacher/followups` | 本人布置的跟进批次、评分和状态。 |
| 教师 | `PUT /v1/teacher/followups/{id}/cancel` | 原布置教师撤回整个批次。幂等，不删除历史记录。 |
| 教师 | `GET /v1/teacher/peer-progress` | 班内至少 3 名学生有有效配对后，才返回同题标记前后成绩的汇总。 |
| 学生 | `GET /v1/followups` | 仅返回本人跟进任务。 |
| 学生 | `GET /v1/daily-path` | 只读，按上海日期返回三关进度、题目和推荐原因。单选题附 `stem` 和 `options`。仅已通过的关卡带解法。可选 `guided=true`，在同一只读事务中增加逐关 `guide`，含章节、上次练习日首答结果和当前可用真题。相关薄弱小问可附上次得分及来源。 |
| 学生 | `POST /v1/daily-path/check` | 传 `day`、`topic`、`index`（0 至 2）、`tries`（当前步已提交次数）、`answer`（最多 32 字符，单选传从 1 开始的选项序号字符串）和 `request_id`（UUID）。当天第一条有效提交锁定三关。格式错误返回 422，不增加尝试次数。超时重试原样重发，过期或进度冲突返回 409。提交响应不含 `guide`，复盘时重新读取带引导的路径。 |
| 学生 | `GET /v1/community/drafts/examples?topic=…` | 按考点返回本机示范的 `front`、`back`。 |
| 学生 | `GET /v1/community/drafts` | 返回 `limit=12` 和按更新时间倒序的 `items`。每项仅含 `id,revision,topic,title,updated_at`。 |
| 学生 | `GET /v1/community/drafts/{id}` | 本人有效草稿详情，另含 `body`。 |
| 学生 | `PUT /v1/community/drafts/{id}` | 客户端生成 UUID。提交 `revision,topic,title,body`，新建用整数 0，续写用当前版本。返回 `id,revision`。 |
| 学生 | `DELETE /v1/community/drafts/{id}?revision=N` | 按当前版本删除，版本至少为 1。原请求可重试。 |
| 学生 | `POST /v1/community/drafts/{id}/submit` | 与保存相同的字段，版本至少为 1，另带唯一 UUID `request_id` 和布尔值 `consent=true`。返回同普通投稿。 |
| 学生 | `GET /v1/community` | `view` 取 `feed`、`mine`、`saved`、`returned`，最后一项只含本人退回或下架的投稿。可按 `kind`、`question_id` 筛选。 |
| 学生 | `GET /v1/community/creator` | 只读、可重复读事务。返回 `topics`、`suggestions`、`published`、`pending`、`chapters`。每项考点附本人状态 `state` 和本班该主题已发布闪卡数 `shared`。建议至多三条，每条只含考点键与理由。 |
| 学生 | `GET /v1/community/active-cards` | 每个班级闪卡 UUID 对应一个 `ids` 查询参数，每批 1 至 48 项，可重复传参。仅返回 `available`，全部编号在本班仍为已发布闪卡时才为真。内置卡不参加此检查。 |
| 学生 | `GET /v1/community/by-topic` | `topic` 必须为知识地图中的考点键。返回 `topic`、`total` 和 `items`，至多 12 条，教师精选优先。加 `count_only=true` 时仅返回考点和相同上限的可见条数。闪卡按投稿主题精确匹配，真题分享按关联题号且本人有有效评分才可见。仅含同班已发布投稿，排除内置卡。 |
| 学生 | `GET /v1/community/contributions` | 本人第一章六个主题的闪卡进度、退回与下架数量，以及收藏和练习两项是否各达到 3 位不同同学的门槛。不返回参与者或精确人数。全章进度用 `/v1/community/creator`。 |
| 学生 | `GET /v1/community/card-retention` | 仅返回本人“隔日记住”的布尔值 `earned`。至少 3 位不同的在班同学各有一张符合条件的卡才点亮，可为作者当前已发布的不同闪卡。每人在该卡上最近一次选择“再练一次”之后，须有另一天首次自测选择“记住了”。排除作者本人和停用账号，跨卡去重，不返回参与者、卡号或人数。 |
| 学生 | `POST /v1/community` | 传 `request_id`（UUID）、`kind`、`title`、`body`，可选 `topic`。标题、正文、主题上限依次为 120、2000、40 字符。`flashcard` 不带题号，使用考点目录的 `topic` 原始键才可正确归类。`solution` 与 `pitfall` 必须带已获评的 `question_id`。 |
| 学生 | `PUT /v1/community/{item}/action` | 传 `action` 与布尔值 `active`。`save`、`helpful` 可切换，`report`、`withdraw` 只接受 `true`。内置卡仅支持 `save`。 |
| 学生 | `GET /v1/study-growth` | `view=summary` 返回本人 XP、今日 XP、上限、连续天数、练习和进步题数、自测卡数与徽章，省略 `cards`。`view=saved` 在摘要上附加收藏卡列表。省略参数或传 `view=all` 保留 v0.35 格式，返回摘要及含 `due`、`mastered`、`due_at` 的完整自测列表。 |
| 学生 | `POST /v1/study-growth/cards/{card_id}` | 使用接口返回的可见卡号，传 `request_id`（UUID）与严格布尔值 `known`。返回 `xp_awarded`、`mastered`、`due_at`。日期以北京时间零点为界。 |
| 教师 | `GET /v1/teacher/community` | `view` 取 `pending`、`reported`、`published`、`archived`。举报单独排队，响应包括待审数和举报数。 |
| 教师 | `PUT /v1/teacher/community/{pid}` | `action` 可为 `approve`、`reject`、`feature`、`unfeature`、`remove`。建议携带列表中的 `revision` 防止覆盖他人决定。退回或下架时可附 `reason`，最多 200 字符，作者可见。 |

### 投稿返修与复审

在原稿上修改时，向 `POST /v1/community`、草稿保存与送审传入相同的 `parent_id`。省略代表独立新稿。必须是同班同作者、同类型同题的已退回、已下架或已撤回投稿。原稿与后续新版一对一，反馈再次退回时使用最新稿号。题面或内容至少改一项，规范化后仅空白或大小写改变会被拒绝。申请重试必须复用同一内容、请求号和来源。冲突失败不消费草稿。旧版 API 仍可提交无留言的审核操作，当前网页要求填写退回意见。

- 仅作者的 `mine`、`returned` 及教师审核页可取得 `previous` 中的上一版题面、正文、考点和建议。旧稿出现 `has_revision` 时不得再次派生。仅作者有待修改数量和可续写的最新 `draft_id`。草稿列表可含原稿号，单条详情才含对照正文。
- 同学的分享、收藏、考点页及闪卡练习响应不得出现旧稿、返修关系、私有草稿或审核意见。所有服务端读取均需认证。角色隔离用合成账号复测，避免用真实姓名或学生内容试写。
- 已通过且仍发布的修改稿若来源为退回或下架，`contributions` 返回 `revised_published=true`，其余情况该字段省略。

### 私人闪卡草稿

学生打开 `#creator`，可在 97 个考点中选择并翻看平台示范。需要明确点击“保存草稿”。正面 `title` 最多 120 字，背面 `body` 最多 2000 字，两个字段都要传，至少一面有文字。保存时检查考点和隐私。编辑器提示帮助检查可读性与解释，无法判定答案正确。保存、删除不发通知，不产生 XP，也不调用模型。

[草稿接口](../card_drafts.py)限制在当前班级有效成员本人。教师和同学无法查看未送审内容。本机免登录模式可以切换学生身份，只能在独占设备用于受控预览。学校入口启用身份认证与 TLS。禁用共享缓存，不在代理和应用日志记录请求体或草稿响应。每分钟列表和详情共 120 次，示范 90 次，保存和删除共 60 次，送审和普通投稿共 12 次。

同一班级同一学生的写操作通过 PostgreSQL 事务锁串行。最多同时保留 12 份。紧接成功写入后使用上一版本和完全相同内容重试，返回原结果。其他过期写入、已删除或送审稿件上的新写入、超额保存及另用新请求号的重复投稿返回 409。不存在或不属于本人的详情、续写、删除及送审返回 404，教师访问返回 403。格式、隐私、考点等校验失败返回 422。冲突时保留编辑内容，核对后另存一份。

网页要求送审前勾选同意，草稿送审另在服务端校验同意字段。未经保存直接投稿闪卡仍按原 `POST /v1/community` 参数提交。两条路径共用[投稿校验](../community.py)，都要求写齐两面，按 NFKC 规范化、忽略大小写并去除空白后，正反面不能相同，整张卡不能照抄 388 张平台示范中的任意一张。草稿可直接提交当前编辑内容。创建待审投稿和清空草稿在同一事务完成，失败保留原稿。相同请求重试不重复创建投稿。同一作者使用其他草稿或普通投稿已用的请求号时，送审会被拒绝并保留当前草稿。

删除或送审时，当前草稿行清空考点、标题、正文和原稿关联，保留归属、稿号、版本、状态、更新时间和送审时的请求号，防止旧保存重新生成草稿。送审内容另存于投稿记录。数据库日志和旧备份可能仍有原文，需限制访问并按校方留存规则处理。

### 本周示范卡

师生登录后打开 `/#relay`。教师在“为全班选卡”中预览题面和解析，确认三个考点各选一张后主动发布。之后可在“管理选卡”中更新或撤回。

- **读取**。两个 GET 返回上海时间本周一 `start`、本章 `chapter`、当前 `revision`、`source` 和有序 `cards`。没有发布记录时版本为 0。教师已选时标记 `teacher`，未发布或已撤回时标记 `system`。教师收到本章的 `choices`。学生卡片另含本人的 `saved` 和 `checked`。两者均只在本班身份范围内查询。
- **提交**。原样带回读取的 `start` 和整数 `revision`，为新操作生成 UUID `request_id`。`card_ids` 只能是三个不同考点的本章内置卡号或撤回用的 `[]`。服务端按班级串行校验，写入后返回 `revision` 和布尔值 `replayed`，通过已有的 `club` 事件提示本班重读。撤回保留历史版本，当前版本继续递增。
- **冲突与重试**。同周重试须使用原请求号和原参数，返回该次提交的版本与 `replayed=true`。客户端重新读取当前版本，避免恢复已经撤回的选卡。跨周、旧版编辑、请求号冲突、无变化的新提交均返回 409。选卡不符合要求返回 422。角色错误或无效学生名单返回 403。服务端限制每位用户每分钟读取 90 次、教师提交 45 次。
- **个人练习**。`checked` 表示本人从本周一至今在任一入口自测过该张内置卡。开始前重新读取本周版本，优先练尚未自测的卡。若教师更新或撤回，已经打开的内置卡仍可用于个人自测，后续开组使用最新版本。沿用个人 XP 和复习规则，示范不增加投稿或互练进度，不开启真题检验。
- **出题**。学生练完后，可选考点开一份空白稿。提交必须手动勾选同意，审核通过后同班可见。教师预览、选卡和撤回都不生成学生投稿。

### 真题检验

本机预览可从[学生真题检验](http://127.0.0.1:18086/#checkpoint)和[教师班级汇总](http://127.0.0.1:18086/?view=teacher#checkpoint)进入。学校部署使用本校 HTTPS 入口与对应角色的会话。

1. **资格与空状态**。学生列表返回 `day`、`percent` 和 `topics`。最近 7 个上海自然日内完成同班其他成员已发布闪卡的自评，才有机会开始相应考点的检验。双方都须是当前有效成员。仅翻面、点赞、收藏或练习自己的卡、内置卡均不符合条件。各考点也会显示近 28 个自然日内最近一次符合条件的检验。没有可展示的考点时返回 `topics: []`，页面提示“从一张同学卡开始”，可去班级接力找卡。
2. **自愿开始**。服务端按考点题序选择未练过、档案中没有同组记录且未预留的题。`ready` 允许开始，`empty` 暂无新题，`wait` 等待评分、回练日期或预留题释放。点击开始才写入记录。重试相同的有效请求，仍为 `open` 时返回原记录，计时不重置。格式错误返回 422，过期日期、题号或状态变化返回 409，重新读取列表。并发冲突重试耗尽会返回 503。检验不代交答案、不发额外 XP、不调用模型，也不改变 AI 授权。
3. **首答时限**。有效提交须满足 `started_at < school_attempts.created_at < started_at + 7 × 24 小时`。`expires_on` 仅展示上海日期。无按时提交时状态为 `expired`。同组题中第一次提交必须是指定题号，任何入口都计入。先做了变体、补入同组历史记录或题目不再适用时为 `invalid`。撤稿、下架或成员失效时暂停展示关联检验并从汇总移除，同周不更换回执。开始记录保留在库内。
4. **判定与反馈**。按时交卷后可等待评分，状态为 `pending`。使用首答当前有效的教师成绩或获授权且通过校验的 AI 评分，教师改分后重新计算。按整题计分时需达到 80%，按相关小问计分时每问均需达到 80%。达标为 `passed`，未达到为 `review`，缺少可信小问分为 `missing`。后续高分不覆盖首答。仅这三种状态允许本人按当前考点和题号查询首答编号，其他不可查看的记录返回 404。列表不含作答编号，代理日志应去除查询参数和响应内容。
5. **汇总与隐私**。教师只读汇总仅统计 `passed` 和 `review`，排除 `practice_only`。本班符合条件的不同学生不足 3 人时只返回 `{"ready":false}`，否则返回 `ready:true`、学生人数 `learners`、检验次数 `assessed` 和达标次数 `passed`。页面用 `passed / assessed` 计算比例。汇总不列出个人、作者、卡片或题号。学生自愿参加，题目难度和复习经历不同，不能据此推断练卡带来的提分效果。

### 班级接力

学生从“班级共学 → 班级接力”、教师从“共学审核 → 班级接力”进入。校内登录后可直接打开 `/#relay`。本机单人预览可分别用 `/#relay` 和 `/?view=teacher#relay`。接力进度接口不需要参数。每次读取在只读、可重复读事务中按[接力规则](../class_relay.py)计算。页面空闲且可见时，本章已有发布且班级目标尚未达成则每 1.7 秒检查进度，其余情况每 12 秒检查。切到后台或正在写卡时暂停进度轮询。投稿状态变化仍使用共学通知，个人自测事件不向同学广播。

- **周期**。服务端按上海时间取 `day`，周一到周日的日期为 `start`、`end`。从 2026 年 12 月 14 日所在周的第 1 章起，`chapter` 每周加一，第 12 章后回到第 1 章。`previous` 仅含上周的 `start`、`end`、`chapter`、`complete`。
- **成员**。本班有复习档案或有效学生令牌的成员可参与。排除已停用账号，本机预览额外限制在席位和姓名映射同时包含的成员中。练习者和作者都须符合条件。角色不符或学生不在有效名单时，接力进度接口返回 403。
- **班级进度**。`team.writers` 表示是否至少有 2 名作者发布过仍在展示的本章闪卡。`team.published` 统计这些作品覆盖的不同考点，最多显示 3。计入截至目标日已创建、当前仍在发布的旧卡。本周自测他人卡片的不同同学达到 3 人后，`team.readers` 为真，`team.practiced` 返回合计练过的不同考点数，最多显示 3。未达人数门槛时该数值为 `null`。作者及练习者均达人数门槛，且两项考点数均达 3 时，`team.complete` 为真。
- **个人状态**。`topics[]` 含考点键 `topic` 和已发布卡数 `shared`。学生还会收到本人发布状态 `own`、待审或举报复核状态 `pending`、同学卡数量 `peers` 及本人本周是否练过该考点同学卡 `checked`。`mine.published` 和 `mine.practiced` 为本人发布与练过同学卡的不同考点数。`mine.guide` 只标记本章作品本周是否有至少 3 位不同同学练过。教师响应省略这些个人字段。两类进度响应均不含身份、读者明细、卡片正文或成绩。
- **取卡和自测**。用本周 `topics[].topic` 原值发起 `GET /v1/card-session?mode=relay&topic=…`。直接查询该考点当前符合条件的同学卡，不受常规路线 200 张预览限制。先取到期卡，再取未练卡，最后取未到期卡。缺少考点返回 422，非本周考点或无可用同学卡返回 404。打开、翻面和点赞均不计入。自评使用原有 `POST /v1/study-growth/cards/{card_id}`，两种选项都计参与，同一考点只计一次。以服务端 `checked_on` 为准，只计目标周内、从投稿创建日到统计日之间的有效自测。接力不额外发放 XP 或声望。

### 今日重点与同学卡

[学生路径](../student_path.py)和[今日重点](../today_focus.py)使用同一只读、可重复读事务与同一上海日期。身份由学生会话确定。`week` 沿用 `GET /v1/study-week` 的统计口径。例 `GET /v1/student-path?view=today&topic=Circular%20queue`。`topic` 用考点目录中的原值。无效考点、无效视图或在默认计划中传考点均返回 422。

- `focus.day`、`topic`、`chapter` 和 `reason` 描述当前考点。`recommended` 是系统推荐的考点键，`suggestions` 为优先级最高的三个考点键。手选不修改推荐顺序，也不写入学习记录。
- `task` 为同考点任务的 `kind`、`question_id`、`focus`，没有时为 `null`。优先考虑明确关联考点的教师跟进和个人专项，再看待订正、已到期且有候选题的换题练习、历史薄弱点及到期闪卡。`target` 独立保留勋章推荐题。`stage`、`level`、`action`、`next_on`、`due`、`latest`、`history`、`capacity`、`missing_parts` 与 `GET /v1/exam-badges` 同考点一致。
- `cards` 只统计该考点内置卡，`peers` 仅计下述可推荐范围内同考点、其他同班学生已发布的卡。两者沿用路线的 `total`、`seen`、`known`、`retained`、`due`、`missed`、`next_on`，另有 `checked_today` 表示今天自测过的不同卡片数。`peers` 不含同学身份、卡号或正文。
- `GET /v1/card-session?mode=peers&topic=Circular%20queue` 重新筛选可见的同学卡。漏传考点返回 422，没有可见同学卡返回 404。若投稿已撤回、因举报隐藏或下架，重新读取首页和卡组，清除失效卡。禁用共享缓存，日志中勿保留学生计划、成绩或卡片正文。查询不触发模型请求、自测写入或奖励。

### 闪卡编号和路线

[内置卡目录](../as_cards.py) 随镜像发布。收藏、自测和下次复习日期依赖稳定卡号。第一章继续使用 `ch1-01` 至 `ch1-24`。第二至十二章使用 `as-章号-章内考点号-题序`，前两项均为两位数，题序取 1 至 4。例如 `as-10-02-3` 是第十章第二个考点“Circular queue”的第三张卡。发布后不要随排序重新编号，或将同一编号分配给不同内容。数据库检查编号格式，API 还会核对目录实际存在的编号。班级卡使用投稿 UUID。

[路线与取卡](../card_path.py) 各使用一次独立的只读、可重复读事务。可推荐范围含 388 张内置卡与优先选出的 200 张本班已发布闪卡及其余仍在发布的到期卡，班级卡按本人收藏、教师精选、发布时间倒序优先。没有标准考点的投稿归入“其他闪卡”。只回传汇总后的分组名。两次查询之间若有投稿状态变化或其他设备自测，使用取卡接口的新结果。

- 路线的 `topics`、`summary` 只计内置卡。`seen` 为自测过的卡数，`known` 为最新阶段大于零的卡数，`retained` 为阶段至少 2 的卡数，`missed` 为阶段 0 的卡数，`next_on` 为最近的未来复习日或空值。顶层 `due`、`new` 还包括可推荐的班级卡。前者只计已有记录且到期的卡，后者计未自测卡。旧版全量列表中未自测卡仍标记 `due=true`、`due_at=null`。
- `next` 含 `kind`、`topic`、`reason`、`count`。自动推荐优先取到期卡 `review`，每组最多 5 张，允许跨考点，余量不补新卡。随后依次选已收藏的未练班级卡 `shared`、未完成的内置组 `resume`、内置新组 `learn`、其余未练班级卡 `shared`。自动推荐的班级卡每组最多 5 张。没有推荐时 `kind=done`，取卡返回空数组。
- 手动选组使用路线中的 `topics[].topic` 或 `shared[].topic` 原值，班级接力使用接力页的考点键。例 `GET /v1/card-session?mode=topic&topic=Circular%20queue`。模式与参数冲突返回 422，找不到对应组返回 404。卡片字段为 `id`、`topic`、`title`、`body`、`starter`、`saved`。`starter=true` 代表任意章节的内置卡。`mode=peers` 和 `mode=relay` 还返回布尔值 `helpful`，表示本人是否已标记有帮助。取卡不写入自测，仅提交自评后才记录结果。
- [自评接口](../study_growth.py) 按班级、学生和请求 UUID 去重。卡片仍可用时，原样重试返回原回执，更换卡号或选项返回 409。卡片失效则返回 404。首次自测或跨日到期复习最多给 2 XP，受每日总上限约束。已记住的卡提前重练且仍记住时不延长复习间隔，选“再练一次”则当日重新到期。上述状态与真题成绩独立。

### 换题验证与共学

两个换题查询各使用只读、可重复读事务。`stage` 可为历史线索 `history`、待订正 `retry`、待评分 `pending`、起步达标 `building`、换题通过 `verified` 或七天复验通过 `retained`。起步达标次日和换题通过满 7 天后分别可验证。每位接收者都须满足 `due=true` 且所选题在本人 `options` 中。历史和订正阶段的 `target` 可指向旧题。已到期但无新题时保留到期状态。

教师确认后，服务器在写入跟进任务的同一事务中按班级取得 PostgreSQL 排他锁 `pg_advisory_xact_lock`，交卷时使用对应的共享锁。新请求若带 `verify_topic`，服务端按所选学生重新核对到期状态和共同可用题号。两个考点不同或题目与考点不匹配返回 422。有人已提交所选题、失去验证资格或仍有该题未完成的跟进任务时返回 409，整批不写入。刷新后重新选题，勿去掉 `verify_topic` 绕过检查。

跟进请求超时后原样重发。服务端按教师、班级和请求编号查找已写入批次，题号、学生集合和 `focus_topic` 一致时返回原批次，不重复布置。复用编号更改这些字段会返回 409。`verify_topic` 只用于创建时校验，批次仍按原有结构保存。

创作室入口为学生端 `/#creator`。同一考点的本人状态按已发布 `published`、待审或举报复核中 `pending`、其他 `new` 的顺序判断。响应顶层的 `published` 和 `pending` 分别统计这两种状态的考点数，`chapters` 统计至少有一张本人当前发布闪卡的不同章节数。达到 3、6、12 章时依次点亮“跨章讲解员”“知识串联者”“全章创作者”。撤回、举报隐藏和下架后重算。跨章徽章本身不额外发放 XP 或贡献值。

推荐会跳过已有本人发布或待审闪卡的考点、最新真题待评分的考点。按待订正真题、闪卡需再练、每日挑战首答有误、历史薄弱点、已达标考点、其余目录的顺序选取。闪卡取每张卡的最近自测，每日挑战取该考点最近练习日的首答。这两项均看上海日期的当天及前七天。推荐结果不包含答题原文、分数或题号。

同一个 PostgreSQL 监听连接订阅 `school_attempt_changed` 和 `school_community_changed`。新投稿和私下退回等非公开变更只通知作者及本班教师，公开状态变化通知本班。浏览器收到的 SSE 事件只含信号，读取列表和提交自测时仍须验证权限。请禁用代理缓冲和共享缓存，保留 `ids` 的重复参数，允许 SSE 的 15 秒心跳。客户端断线重连或回到前台后重新核对状态。

`GET /v1/community` 和 `GET /v1/teacher/community` 都支持 `offset` 和 `limit`，默认每页 30 条，最多 100 条。按考点读取不分页。投稿和自测超时重试应复用原请求编号和相同内容。收到 409 后重新读取状态，避免覆盖新审核结果或重复发奖。卡片被撤回、举报或下架后，提交可能返回 404，应更新列表。仍在发布的闪卡即使在前 200 条之外，也可以从分享页打开自测。收到 429 时遵循 `Retry-After`。真题投稿和阅读均以当前有效评分为准，收藏不能绕过可见性检查。

学生首页用 `view=today` 中的 `week` 和当日挑战的同一天数据计算三项目标。合并结果不可用时，网页会尝试分别读取 `GET /v1/student-path` 与 `GET /v1/study-week`。真题按有效作答的提交日期计，闪卡按已提交的自测行为计，达成目标不另增 XP。引导信息中的上一练习日结果、原卷题号和小问分数按读取时的有效记录计算，不写入 `school_daily_paths`。每日挑战只保存请求摘要、尝试次数、对错、变式编号及计划所需字段。日志、代理和缓存应按个人学习数据保护这些响应和摘要。

## OpenAI 接入与数据授权

服务端读取 `/run/secrets/openai_project`。文本模型使用 `OPENAI_TEXT_MODEL`，默认 `gpt-6-luna`。评分可单设 `OPENAI_GRADING_MODEL`。语音使用 `OPENAI_REALTIME_MODEL`，默认 `gpt-realtime-2.1-mini`。浏览器只与学校 API 交互，服务端承担 OpenAI 连接和认证。

管理员按校内随机 UUID 分用途授权。提供新列表会替换该学生的现有权限。以下命令为同一学生开放三种用途，去掉全部用途可撤销全部授权。

```sh
docker compose -f deploy/compose.yaml run --rm --no-deps migrate python ai_permissions.py --tenant "$TENANT_UUID" --student "$STUDENT_UUID" tutor grading voice
```

学生提交还需对本次数据发送明确同意。评分任务绑定提交时有效的授权版本，在领取、发送、重试与接收结果时复核。撤销后重新授权会产生新版本。自主批改通过校验后直接显示练习分，异常时保留作答。仅主动交给教师的作答进入待批队列。评分字段、并发与故障处理见项目根目录 `OPENAI_GRADING.md`。

## 题库和账户

准备与服务源码分开的专用目录。补页、题面及评分标准均按校内教学资料管理。选用以下一种挂载方式。

| 使用场景 | 宿主变量 | 容器可见内容 |
|---|---|---|
| 全量 970 题 | `CATALOG_DIR` 为专用目录的绝对路径，清空 `CATALOG_FILE` | 整个目录只读挂载到 `/bank`，包含 `catalog.sqlite3` 和同级的 `catalog.pages/` 补图和 `catalog.grading/` 评分资料。 |
| 原有 52 题 | `CATALOG_FILE` 为快照文件的绝对路径 | 单文件只读挂载到 `/bank/catalog.sqlite3`。原有的单文件导入命令仍可用。 |

为兼容原配置，同时设置时 `CATALOG_FILE` 优先。两者都为空时配置检查会失败。为 `api`、`worker` 和一次性 `migrate` 挂载同一题库。宿主应允许容器 UID 65532 读取文件并进入目录。不要把其他班级档案、凭据或杂项备份放进该目录。后续重建服务时也要使用题库覆盖文件，以保留挂载。

分项批改需要 API 读取与 `SCHOOL_CATALOG` 配套的 `catalog.grading/manifest.json` 及各题 JSON。全量版本应有 844 题、3,176 个小问可分项。仅挂载单文件、清单摘要不符或题目指纹不匹配时，相关题目仅支持整题批改。发布或恢复时同步替换配套目录，重启服务以刷新进程内缓存。

### 全量发布

按[题库说明](../QUESTION_BANK.md)在离线构建机准备并校验两个补页文件，运行 `build_grading_bank.py` 生成并核对评分目录。将快照、补页与评分目录作为同一版本部署。以下命令从 Linux 宿主的源码根目录执行，沿用上文已完成迁移的服务与数据库。首次导入请安排在开放学生访问之前。

```sh
export CATALOG_DIR=/private/bank
export CATALOG_FILE=
compose_school_catalog() {
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml "$@"
}
run_school_bank_release() {
  test -f "$PWD/scripts/publish_full_bank.py" || return 1
  compose_school_catalog run --rm --no-deps \
    --volume "$PWD/scripts/publish_full_bank.py:/app/scripts/publish_full_bank.py:ro" \
    migrate python /app/scripts/publish_full_bank.py --catalog /bank/catalog.sqlite3 --expect-count 970 "$@"
}
compose_school_catalog config --quiet &&
  run_school_bank_release &&
  run_school_bank_release --publish &&
  run_school_bank_release --verify &&
  compose_school_catalog up -d
```

发布脚本仅向此次管理命令只读挂载。第一步预检只读文件，`--publish` 通过同一事务写入与核对，`--verify` 只读核验数据库和题图。全量验收应显示 `verified_postgres=970`、`verified_student_images=970`、`page_supplements=2`。补页目录中应含 `9618_s23_33_q12.png` 及 `9618_s25_12_q7.png`。升级曾发布错误分值的旧全量库时，先按[四题校正条件](../QUESTION_BANK.md#source-corrections-and-scope)检查，使用同一函数运行 `run_school_bank_release --correct-marks` 后再验证。已有相关作答时校正会拒绝写入。

### 原有单文件部署

```sh
export CATALOG_FILE=/private/bank/catalog.sqlite3
docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml config --quiet &&
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml run --rm --no-deps \
    migrate python production_admin.py import-catalog /bank/catalog.sqlite3 &&
  docker compose -f deploy/compose.yaml -f deploy/compose.catalog.yaml up -d
```

两种发布方式都只追加题目。全量库切换为单文件挂载会使两道补页题失去原图，也不会撤回已经发布的题目。恢复全量库时请同时恢复同一版本的快照、补页目录与发布清单，并在恢复访问前运行 `run_school_bank_release --verify`。

可用 `python -m unittest discover -s tests -p test_deploy_catalog.py -v` 通过 Compose 的 `config` 命令检查两种挂载方式和路径缺失场景。测试使用临时合成文件，支持通过 `SCHOOL_TEST_COMPOSE` 指定独立 Compose 可执行文件，不启动容器。

### 账户与学习记录

按相同方式只读挂载学习记录项目已发布的匿名 JSONL，运行 `python student_memory_exchange.py /input/release.jsonl --tenant "$TENANT_UUID"`。校内身份映射、教学原件与个人档案目录由来源项目管理。题库 SQLite 快照独立于 PostgreSQL，应单独保存获准版本与校验值。

使用 `production_admin.py issue-token` 为教师发放限时令牌，`--output` 指向只给管理员使用的挂载目录。一次性管理容器以 UID 65532 运行，宿主目录应给该 UID 创建文件所需的权限。将 `nginx.example.conf` 按学校域名与证书并入现有 HTTPS 反向代理，保留原始 Host、WebSocket Upgrade 和长连接超时设置。避免记录 Authorization、Sec-WebSocket-Protocol、请求体及模型内容。部署后在校内浏览器实测证书与麦克风授权。

学生通过本班教师签发的一次性邀请注册。请先导入本班复习档案，使用校内 HTTPS 地址打开班级名单，生成对应邀请码。不要向学生转发本机预览地址。教师可以重置账号，原学习记录按校内学生标识保留。Paper 1 资料发布支持正文和不超过 6 MiB 的静态 PDF，代理层需为 `/v1/teacher/materials` 的上传请求保留示例配置中的请求体上限。

## 备份与恢复

在学校加密备份盘准备限制访问的目录。以部署使用的同一 Compose 项目名和密钥环境运行 `sh deploy/backup.sh "$BACKUP_DIR"`。脚本在数据库容器通过受控迁移角色运行 [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)，先写临时文件，检查归档目录后输出 PostgreSQL 自定义格式归档和 SHA-256 校验文件。整库导出包含社区、自测和真题检验表。题库目录、应用镜像、配置、密钥和 Redis 不在归档中。内置卡随代码发布，恢复时应保留相同的卡片编号和含义。

归档目录可读和校验值一致并不能证明能完整恢复。按校方 RPO 制定快照间隔和保存期，保留受控异机副本。首次全量恢复及定期抽验使用获准校内隔离环境，记录有效 RPO 和 RTO。该方案的恢复点为成功备份的快照时刻。另行保留撤权、撤稿、下架和账号停用的记录，防止恢复旧快照使已撤回内容重新公开。

演练使用独立项目名、空的新数据卷、独立 `SCHOOL_SECRET_DIR` 和未占用的回环端口。使用空的 `openai_project` 并阻断演练环境外发，保持原环境运行。在备份目录通过 `sha256sum -c` 核对学校信任的归档。回到归档对应版本的源码根目录，确认对应镜像已备妥，`ARCHIVE` 指向归档绝对路径。重新定义上文的 `compose_school_catalog` 函数，确认挂载的是恢复用的同版题库。以下步骤逐项执行，任何一步失败即停止并排查。

```sh
export COMPOSE_PROJECT_NAME=cs-learning-recovery
export SCHOOL_API_PORT=18000
compose_school_catalog config --quiet
compose_school_catalog up -d --wait postgres
compose_school_catalog exec -T postgres sh -ec '
  export PGPASSWORD="$(cat /run/secrets/pg_owner)"
  exec pg_restore -h 127.0.0.1 -U school_owner --dbname learning --no-owner --no-privileges --single-transaction
' < "$ARCHIVE"
compose_school_catalog run --rm --no-deps migrate
```

[pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html) 还原了 PostgreSQL 中的凭据记录。空 Redis 无法撤销这些登录权限。**仅在已经确认的隔离恢复副本中**撤销旧 bearer 凭据、浏览器会话和未使用的邀请，再按需发放新凭据。执行前核对项目名、宿主端口和数据卷。

```sh
docker compose -p cs-learning-recovery -f deploy/compose.yaml exec -T postgres sh -ec '
  export PGPASSWORD="$(cat /run/secrets/pg_owner)"
  exec psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U school_owner -d learning \
    --single-transaction -c "DELETE FROM school_tokens" \
    -c "DELETE FROM school_login_sessions" -c "DELETE FROM school_registration"
'
```

学生账号和密码哈希仍在快照中。核对并补齐备份后的停用、密码重置、AI 授权撤销、成绩更正、投稿撤回、举报和下架。检查已发往模型但尚未记回结果的评分，避免重复外发或计费。恢复 v0.49 时对照同版评分目录、每日题型、创作考点键和内置卡号，抽查教师分项与总分、小问回练、当日挑战续答、换题到期日、跟进任务、投稿可见性、跨章徽章、贡献回顾、闪卡回顾和 XP。同时核对新旧章节收藏、自测阶段、日期与推荐组。用隔离合成样本检查内容权限、请求重试和奖励去重。

班级接力每次按当前有效成员和发布状态重算。恢复时核对投稿 UUID、创建日、发布状态和自测记录的班级、卡号及上海日期。撤销令牌后，只有令牌且没有档案的成员不再计入。核对有效成员后再比较当周和上周结果。跨周时先核对目标周和章节，避免将换章或撤稿造成的变化误判为记录丢失。无需恢复单独的徽章表或重放自测。

**恢复结构 26** 使用 v0.49 代码和授权。比较 school_paper_checks 的行数、记录与 school_paper_pass 索引，抽查个人进度、未通过后再答、教师端人数以及原题图。检查评分角色无访问权限，同时复核下方历史功能。

**恢复结构 25** 使用 v0.48 授权和代码，校验 school_recall_latest 复合唯一索引、错题回顾和跨日重放。应能在恢复副本完成三轮复习并按天合并活动。

**恢复结构 24** 时使用 v0.46 归档和授权，检查两张答题表的提示列、列权限与历史空值。用合成数据验证自查显示、原请求重放、更换设备、每日换题和章节订正回顾。保留原有练习记录与索引，核对以下结构 23 的检查项。

**恢复结构 23** 时使用 v0.45 的代码、归档和授权，验证 `school_chapter_pass` 部分唯一索引和 `school_chapter_latest` 索引。核对练习收据和题面复原，重放已答题请求不应推进另一道题或发放 XP。确认评分进程无表权限，同时核对以下结构 22 的项目。

**恢复结构 22** 时使用 v0.44 的代码、归档和授权。核对两张表的来源外键、唯一后继索引与权限。用合成数据验证同一份返修稿多次重试仍只生成一条待审记录，并确认同班其他人只看到通过的内容。复核以下结构 21 的项目。

**恢复结构 21** 时使用 v0.43 的代码、归档和授权。验证结构号 21、草稿表主键 `(tenant_id,learner_id,draft_id)`、同一班级同一作者的送审请求号唯一约束、`school_card_drafts_active` 索引及角色权限。核对 `discarded` 和 `submitted` 记录的考点、标题、正文为空。核对恢复点后已删除或送审的草稿，避免旧稿重现。用合成样本验证跨班与跨账号隔离、投稿去重，并复核下列结构 20 的示范卡和权限。

**恢复结构 20** 时使用与备份版本配套的归档、代码和授权。v0.41 和 v0.42 均使用结构 20。核对 `SELECT max(version) FROM school_schema` 返回 20。复查示范卡表的主键、唯一约束、卡号约束与权限。核对各班各周的版本数量和最新卡序，特别注意最后一次为撤回时应保留空数组。补齐恢复点后的变更，防止重新展示已撤回的选卡。教师预览与学生视图应共用本周的同一组卡号。

复查检验表的主键、唯一约束、两个外键、索引和最低权限。对照备份清单核验检验记录总数，抽查周一日期、题号、开始时刻与原自测回执。再核对同组首次作答时间和有效成绩。日期推移、成员调整、撤稿或改分都可能让页面与备份当日不同。无需重建检验、重放答卷或触发评分。核查结果只留必要汇总，限制归档访问。

先单独恢复入口及其依赖，保持评分 worker 停止。以下命令沿用上面的恢复项目和端口。

```sh
compose_school_catalog up -d --wait ingress
curl --fail http://127.0.0.1:18000/health/ready
```

演练结束后保持副本隔离。实际灾备切换时，先停止旧实例写入与任务派发，确认恢复实例凭据、出口策略和待处理队列已复核，再启动对应版本的 worker。完成身份和权限检查后才切换反向代理。

## 从 v0.50 回滚

关闭入口、等写入完成、备份结构 26。保留新增的原卷回练收据及标识。验证旧代码能读取现有数据后，在独立环境切回 v0.49 代码与资源。旧版不展示新来源的错题，勿在旧版重放新版的在途提交。

## 从 v0.49 回滚

停写并加密保存当前结构 26 及新增数据清单。在独立空库恢复升级前的结构 25 快照，切回 v0.48 代码、镜像、题库、授权和代理清单。核对账号权限、撤销记录、学生作答与教师变更等增量，完成核对后再切流量。保留原卷小练收据供重新升级时按学生与请求号核对，禁止将其转为考试成绩。不要在原库删表或调低版本号。

## 从 v0.48 回滚

关闭学生入口并等待提交完成，保留备份和同一结构 25 数据卷。在测试环境切回 v0.47 应用、网页、worker 及其清单，检查登录、学习进度、错题收据、教师权限和现有记录后重新开放。此次升级无需降级数据库或覆盖升级后新增的记录。

## 从 v0.47 回滚

停写并保存结构 25 的加密归档。在独立空库中恢复升级前结构 24 的备份、授权及 v0.46 对应代码。校对账号权限与升级后新增作答、教师审核、邀请失效、学生撤回、成绩变更等增量。错题本收据需另外保存，禁止移作考试成绩或直接回填。验证原版本可读、校方入口仍隔离、部署检查通过后再切换。不允许将旧版接到结构 25 或手工删除版本记录。

## 从 v0.46 回滚

停写并加密保护结构 24 的完整副本，清点升级后的答卷、投稿、审核和练习收据。在独立空库恢复升级前结构 23 的备份和 v0.45 授权。按校内流程补齐可兼容增量、停用账号、授权撤销和下架记录。单独保护升级后新增的提示代码，禁止将其计分或回写旧结构。切回前确认 API、worker 和静态文件都来自 v0.45，验证账户隔离与每日续答。禁止让旧应用连接结构 24 或直接删列改版本号。

## 从 v0.45 回滚

停写并保护结构 23 完整副本，清点升级后的答卷、投稿、审核和练习收据。在独立空库恢复升级前结构 22 的备份，确认旧版授权和配置。按校内流程补齐可兼容增量、停用账号、授权撤销和内容下架。旧版无法读取第一章练习收据，按留存规则加密保管，禁止转成考试成绩。切回前核对 API、worker、网页均为 v0.44 并验证隔离。禁止旧版连接结构 23、手改版本号或直接删表。

## 从 v0.42 回滚

### 回到 v0.41 的结构 20

1. 暂停入口和任务派发，核对在途评分，确认当前数据库版本仍为 20。保留可恢复备份和部署记录。
2. 将 API、worker 和静态资源一起切回 v0.41。继续使用当前数据库，无需删除数据、降级结构或重导学生档案。
3. 清除代理及浏览器旧资源，核对会话版本为 `0.41`。抽查投稿、示范卡、真题检验、成绩和待批队列后开放入口。闪卡回顾入口随应用回退消失。

## 从 v0.41 回滚

### 回到 v0.40 的结构 19

1. 关闭入口，暂停写入和任务派发，核对在途及已外发的评分。检查 `SELECT max(version) FROM school_schema`。迁移事务未提交且仍为 19 时，核验约束、授权与写入状态后，可恢复整套 v0.40。
2. 若已为 20，保留原库并另做停写后的整库备份。核验该备份可恢复。禁止手改版本号、删除选卡表或把旧归档覆盖到现库。
3. 在独立项目和空数据卷上恢复**升级前的结构 19 归档**。使用 v0.40 的镜像、题库、配置和静态文件，运行该版迁移和授权，核对结构仍为 19。没有可用归档时先在结构 20 副本上验证修复方案。
4. 清点恢复点后新增的作答、评分、投稿、自测、检验和账号变更，补齐撤权、撤稿等安全变更。结构 19 不保存示范卡版本，单独保留结构 20 归档及选卡历史。核对增量处置、访问权限、成绩与待评分队列后再切换入口和 worker。

## 从 v0.40 回滚

### 回到 v0.39 的结构 18

1. 关闭入口，暂停写入和任务派发，核对在途及已外发的评分。检查 `SELECT max(version) FROM school_schema`。迁移事务未提交且仍为 18 时，核验约束、授权与写入状态后，可重启整套 v0.39。
2. **已为 19 时，保留原库并另做停写后的整库备份。** 核验该备份可恢复。禁止手改版本号、删检验表、用 v0.39 连接结构 19，或把旧快照覆盖到现库。
3. 用独立项目和空数据卷，按上文隔离恢复流程载入**升级前的结构 18 归档**。仅运行 v0.39 的迁移及授权，核对仍为 18。使用原版镜像、题库、配置和静态文件。没有可用的升级前归档时保持维护状态，先在结构 19 的副本上验证修复方案。
4. 对照保留的结构 19 库清点恢复点后新增、修改和撤销的数据。逐项核对作答、评分、投稿、自测、账号、撤权与撤稿，先在副本验证可兼容记录的补入和去重。结构 18 无法容纳真题检验记录，应另行安全保留和追踪。未完成增量处置前保持停写，防止还原旧成绩、重新公开内容、重复外发评分或丢失升级后的数据。核验通过后统一切换入口和 worker。

### 历史回滚步骤

以下步骤仅适用于已经运行结构 18 的 v0.39。

**退回 v0.38、v0.37 或 v0.36** 时仍使用结构 18。暂停入口，确认没有正在处理的评分，保留备份。统一换回目标版本的 API 镜像、worker 和静态文件，清理旧缓存，核对原来的评分、投稿和学习记录。旧版没有接力页和 `mode=relay`，保留现有投稿、审核、收藏和自测即可。无需执行逆向迁移。

### 退到使用结构 17 的 v0.35

1. 暂停入口、写入和评分派发，核对未确认的请求及任务状态。停止 API 与 worker，保留故障现场及升级后备份。
2. 在维护库用 `SELECT max(version) FROM school_schema;` 核验结构。若从 v0.35 升级的迁移事务未提交且仍为 17，核对旧约束、授权和写入状态后可按原构建恢复服务。若已为 18，**v0.35 的 API 启动校验会拒绝此库**。旧约束也无法容纳新增的 `as-*` 收藏。没有自动降级流程，禁止手工下调版本号、删除新卡记录或用旧版直接迁移此库。
3. **结构 18 回到 v0.35** 时，按前述隔离恢复步骤，在独立项目和新数据卷上恢复升级前的结构 17 归档。使用 v0.35 代码、镜像、对应题库与配置，运行该版迁移与授权，核对结构仍为 17。保留结构 18 原库和归档以便核对。若没有可用的升级前归档，应先保持维护状态，在结构 18 的副本验证修复方案。
4. 恢复点之后的作答、批改、撤权、撤稿、收藏及自测不会自动带回。切换前核对增量、补齐安全和可见性变更，评估未恢复数据的影响，避免重复外发评分。v0.35 仅含第一章内置卡，不支持新版路线、按组取卡或成长筛选。验证已恢复的挑战、评分、权限及跟进任务后，配套切换 API、worker、网页和代理，清除旧静态缓存，重新打开客户端。

若需要更早版本，先按上述方法取得可用的结构 17 副本。v0.34 缺少创作室、跨章徽章、共学 SSE 通知和批量卡片状态查询。第一章以外的投稿可能显示在“其他闪卡”。v0.33 也不提供成长页、验证派题或“隔日记住”，已有验证任务按普通带考点跟进保留。保留原考点键、投稿、审核状态、收藏及自测记录。

**仅回到 v0.32 时**，还需在停写状态下核对当天题型。该版使用结构 17，但每日挑战只支持第一章的六个主题。以下查询仅返回不兼容的挑战数量。

```sql
SELECT count(*) AS unsupported_today
FROM school_daily_paths
WHERE day = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date
  AND NOT (topics <@ ARRAY['数制与单位','补码运算','字符编码','图像表示','声音采样','数据压缩']::text[]);
```

若 `unsupported_today` 为零且隔离核验通过，可配套切换到 v0.32。若大于零，即使已通关，该版也无法重建部分学生当天的挑战。可先回到 v0.33，或在换日后停写并再次核验。不要删除挑战记录或手动改写题型。

若必须回到结构 16 的 v0.31，使用独立项目和新卷恢复对应的升级前归档，再运行配套迁移及授权。不要手工改版本号或删列。归档不含备份之后的作答、评分、权限变化和撤销记录，切换前核对增量和可接受的数据损失，完成恢复检查。

## v0.48 升级检查

在校内隔离环境用合成师生账号验证。以下为验收步骤，保留不含身份信息的结果。

1. 迁移容器成功退出，结构版本为 25，`school_reviews.part_scores` 为可空的 `jsonb`。登录后 `GET /v1/session` 返回版本 `0.48`。API、worker 和网页使用同一构建。核对每个 API 进程的 PostgreSQL LISTEN 连接，关闭事件流缓冲，保留 WebSocket 升级。
2. 检查首页引用的同源文件均可加载，尤其是 `/school.js`、`/ui/parts.js`、`/ui/parts.css`、`/ui/attempt-history.js` 及 `/ui/` 下的 `review`、`study-map`、`study-plan`、`daily`、`community`、`creator`、`card-trail`、`progress`、`insights`、`exam-badges`、`today-focus`、`class-relay`、`relay-lesson`、`peer-checkpoint`、`writer-impact`、`card-drafts` 各自的 JS 和 CSS。核验 `/ui/impact.svg`、`/ui/checkpoint.svg`、`/ui/relay.svg`、`/ui/study-tools.svg`、`/ui/medals.svg`、`/ui/trek.svg`、`/ui/creator.svg`、挑战、地图和卡片插图，清除代理中的旧静态副本，重新打开网页。
3. 确认旧批改仍显示整题分。新作答切换学生时草稿互不影响，AI 建议分不预填。漏项、超分、小数、合计冲突均不得发布。验证零分、整题批改、同请求重放、版本冲突及跨班拒绝。发布后学生无需手动刷新即可看到分项和两次作答对照。
4. 用整题达标但有小问失分的记录检查首页、地图及日历。复测待评、同日重练、提前回练、到期、教师改分和 AI 撤权。后续只发布总分时不沿用旧分项。检查长列表、原图、手机宽度和断线恢复。
5. 验证同班和跨班投稿可见性、真题解法的获评门槛、举报隐藏、退回重投和撤稿。以两位、三位不同同学分别验证贡献回顾的收藏与练习门槛。确认回顾只对本人可见，徽章不额外加分。
6. 同时核验已有第一章挑战和新建的个性化挑战。检查首答错误后的提示、再次出错后的解法和换题、跨进程续答、重复提交、上海换日、跨日首答进步及通关后返回原卷。改分后重新读取引导，确认已锁定考点保留，过期的小问分和真题推荐不再显示。
7. 每日三题通过、当天有效获评、闪卡自测各自完成一项目标。检查待评、跨日发布、零分、提前复习和 XP 封顶。验证可见投稿计数与列表权限一致，未获评或授权已失效的真题解法不计入。下架后重新读列表，验证正在练习的相关卡片自动退出。
8. 对照本人和教师换题查询，检查上海日期的次日和满 7 天边界。验证同组变体、历史记录、提前练习、重做、待评分、分项不全、无剩余新题、教师改分与 AI 撤权。确认学生不能读取教师接口，教师看不到其他班级记录。
9. 用不同学生的共同新题预览布置。确认前让一人提交该题，检查整批拦截。用旧候选发起验证请求应返回 409，两个考点不一致应返回 422。核对成功请求原样重放只创建一批，常规跟进、撤回及个人专项仍可用。
10. 用两位和三位同学分别检查“隔日记住”。覆盖同日重试、从未忘记、跨卡去重、再次忘记、停用和撤稿。确认响应仅有布尔字段，点亮徽章本身不额外奖励 XP 或贡献值。
11. 从学生端 `/#creator` 核对 12 章 97 个考点，检查搜索、推荐、按考点写卡、空白新稿与翻面预览。验证真题待评时跳过推荐，改动正文后重新确认，退回重投需重新审核。验证同一考点有多稿时优先计已发布，跨过 3、6、12 章门槛及撤稿时重算徽章。
12. 用不同 API 进程的作者、同班同学、异班用户和教师监听 `/v1/attempt-events`。核验 `data: club` 收件范围和断线恢复。打开班级闪卡时撤稿、举报或下架，检查练习状态更新、跨班及无效卡号拒绝、超过 48 张的分批核对、网络异常提示和自测写入权限。
13. 在合成数据上先用结构 17 留下第一章卡收藏和自测，再依次升级至 18、19、20、21，复查原状态和 XP。用 `as-10-02-3` 检查收藏与取消、新卡自测、重试去重，确认格式合法但目录不存在的卡号被拒绝。内置卡禁止举报及标记有帮助。检查班级卡撤稿后从推荐和收藏中消失。
14. 在学生端 `/#flashcards` 核对 12 章 97 个考点、388 张内置卡。检查搜索、续练、混合到期组、无卡可练和跨日记住。核对路线无题面，按组取卡不产生回执。`view=summary` 无卡片数组，`view=saved` 仅含收藏，默认读取仍兼容 v0.35。用教师及不同班级账号验证访问边界。
15. 在 `/#today` 核对默认计划与 `view=today` 的四个原字段一致。在同日且记录未变时对照独立周报及真题勋章。验证切换考点、回到推荐、无效参数、上海换日、任务与勋章题不同、教师改分及撤权。打开原卷前若题号失效，应更新推荐，避免跳到旧题。
16. 用本人、同班同学、异班账号和教师检查同学卡。验证审核前不可见，发布后排除本人投稿，重复自测同一张卡当天只计一张，撤稿、举报隐藏及下架后重新取卡不再返回该卡。确认教师无法读取学生个人接口。检查只读请求未生成自测回执、XP 或额外投稿。
17. 用学生和教师分别打开 `/#relay`。检查本周和上周的上海日期、轮换章节、空班级提示和送审流程。两名作者发布覆盖 3 个考点的闪卡。先用两名同学练他人的卡，确认班级练习考点数隐藏。第三名加入后核对去重结果，确认练满 3 个考点才达成。检查学生个人徽章只对本人可见。
18. 在同一考点重复自测，验证练自己的卡、内置卡、收藏和点赞都不推进接力。核对常规预览以外的本章旧卡仍可练。复测举报、恢复发布、下架、撤回、停用及异班访问。验证周一换章后旧考点不能通过接力模式取卡，反复查看接力不会新增回执或徽章奖励。
19. 用合成班级检查真题检验空状态、练自己卡和跨班访问。练同班已发布卡后刷新列表不应写入检验。并发开始同题只存一条，同周同考点不重复，旧日期与错题号返回 409。
20. 覆盖首答时限两端、同组变体、缺小问分、订正和教师改分。确认反馈只打开本人可见的首答，撤稿后不可再查。检查个人练习、撤权和人数门槛对教师汇总的影响。
21. 演练恢复结构 25 和回退到独立结构 24 副本。验证升级后新增数据留存和增量清点，恢复环境禁用外发。
22. 在合成空班级验证平台示范。教师预览、发布后观察同班更新，核对跨班隔离、角色检查、同周重试、两位教师同时编辑和周一换章。撤回后验证新开组使用平台示范，已开组可继续个人自测。
23. 学生在不同入口练同一卡后重开示范，核对只续练剩余卡片，收藏和自测仅本人可见。重复练习不重复计分。界面不增加同学互练或检验。练完选考点，确认稿件空白、同意框未选，送审前没有投稿，审核前未向全班展示。
24. 用同一作者的多张卡分别让 2 位和 3 位同学自测并参加检验。核对练过、达标和跨题进步分别去重且各需 3 人。重复练同一卡、同题重做、缺少小问分、练卡同日的其他作答和私练不能伪造进步。核对上海换日与两个 28 天窗口。
25. 通过 `/#impact`、我的投稿、创作室访问回顾。核对教师禁用、跨班隔离、前台自动更新、断线恢复和小屏交互。撤稿、改分和撤销评分授权后检查下一次读取。只返回规则、本人已发布闪卡总数和三项标记，禁止返回分数、参与者或单卡明细。
26. 复测五个学生席位、限流与故障恢复。分别记录首页、接力、示范卡、取卡、真题检验、闪卡回顾和草稿的请求量、错误和 P95 延迟，只保留汇总。下文旧版记录仅供对照。
27. 用合成账号试写半张卡并重开，检查教师、同学、其他班级不可读。两窗口争用同一版本时只能保留一种改动。并发新增第 12 和 13 份时只能成功一份。验证删除重试、旧保存重放及草稿表清空，检查无通知、XP 或模型调用。
28. 验证直接投稿和草稿送审都拒绝缺面、两面相同、整张照抄示范与含隐私的卡片。检查送审失败保留草稿，成功只创建一份待审投稿。验证同号重试及跨稿复用冲突。
29. 用教师、作者、同学三种角色复测建议、两种续写入口、新旧稿对照、再次退回和发布。检查跨班、改题、重放和并发审批。验证临时下架与撤回时贡献和徽章同步失效。
30. 分别验证失分推荐、跨日续做、六个基础单元、两错换题、延迟重放、错题优先的综合挑战和完成后的原题回看。确认不同身份之间无进度泄露，考试、每日挑战和 XP 不变。
31. 第一章和每日挑战分别验证唯一匹配、歧义与未匹配、输入格式错误、第二次错答、跨学生隔离和延迟重放。自查点击不产生请求或 XP。再次进入时恢复提示，订正后回顾仅显示方法。预存的每日计划没有答题记录时也能正常提交首题。
32. 检查跨章到期卡、第一章续练、重放与换题、打卡跨日、同题评论解锁、教师审核、邀请码重置和旧会话回收。发布前通过学校部署入口复核。

开发环境可运行以下检查。将 `SCHOOL_TEST_DATABASE_URL` 指向回环地址专用测试库 `cs_validation_v023`，使用有权创建和删除临时 schema 的测试账号。事件流测试需将 `SCHOOL_TEST_REDIS_URL` 指向独立、空闲的非零测试库。核对题库时，`SCHOOL_TEST_9618_CATALOG` 指向只读题库快照，`SCHOOL_TEST_CATALOG` 指向同级有完整 `catalog.grading/` 的发布版 `catalog.sqlite3`。两者均用本地绝对路径。检查 `skipped`，缺少配置会跳过对应检查。

```sh
(
  set -e
  for test in part_marks review_parts student_marks student_path today_focus exam_badges learning_links \
              starter_cards cards_systems cards_software cards_programming \
              card_path card_prompts card_studio contributions card_retention community topic_community relay \
              checkpoint_schema peer_checkpoint lesson_schema draft_schema draft_http \
              study_growth followups attempt_history attempt_updates
  do
    python -m unittest discover -s tests -p "test_${test}.py" -v
  done
  python -m unittest discover -s tests -p 'test_*relay*lesson*.py' -v
  python -m unittest discover -s tests -p 'test_*impact*.py' -v
  python -m unittest discover -s tests -p "test_links_*.py" -v
  python -m unittest discover -s tests -p "test_daily_*.py" -v
)
```

这些测试不覆盖正式角色授权、反向代理、真实负载或备份恢复。

## v0.23 实测范围

隔离 WSL2 Alpine ARM64 环境中运行 Docker Engine 29.5.2 与 Compose 2.40.3，使用独立项目、数据卷、秘密文件、空 OpenAI 项目凭据和回环端口 18089。构建并启动六个服务，验证数据库迁移至版本 6。Windows 与 WSL 的就绪探针均返回成功。合成账号的已授权作答与重复提交返回同一编号，空密钥使 worker 转人工，教师批改成功，学生只看到一次作答及确认的分数。学生进入教师队列得到 403。容器中运行 `backup.sh` 的归档通过 SHA-256 校验并可恢复到新数据库，版本 6、一个任务和一次教师复核与源库一致。验收结束后测试容器及专用引擎已停止。

另在 PostgreSQL 17.12 的临时库执行逻辑导出与单事务还原，10 张表、15 条合成记录的全量内容指纹一致。检查包括教师分数、知识点映射、评分、历史重放水位与导师证据摘要。本次小样本导出 0.295 秒、恢复 0.242 秒。目标数据量的 RPO/RTO 需在学校环境实测。

在已领取、即将提交外发状态时终止 worker 的专属数据库连接，待租约过期后替补 worker 通过生产 Responses 客户端向内存协议夹具发送一次，后续轮询领取零条。运行中的语音准入服务丢失 Redis 时，HTTP 票据与 WebSocket 握手均返回 503，OpenAI 上游被调用零次。真实 OpenAI 模型、费用与延时未在本轮使用真实凭据测试。机器可读结果见 `verification.json`。

可复跑 `python -m deploy.recovery_drill`。设置 `RESTORE_TEST_ADMIN_URL` 为具有 CREATEDB 和 CREATEROLE 的专用测试库连接，将同主版本的 `pg_dump`、`pg_restore` 加入 PATH。评分集成测试设置 `GRADING_TEST_DATABASE_URL` 后运行 `python -m unittest discover -s tests -p test_production_grading.py -v`。
