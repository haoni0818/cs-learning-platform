## v0.21 及更早版本开发记录

把上一版离线诊断底座延伸为可运行的网页：学生在线作答、服务器持久化提交、独立 worker 处理评估任务、教师审核、学生查看知识点 → 题型的双层复习进度。优先支持 CIE 9618 Paper 1 的简答题。此版本只有四道原创演示题，不是正式题库；不需要你的历史作业或学生数据，也不会覆盖原有题库。

## 本机演示（Python 3.10+，无需安装第三方库）

解压后在两个终端进入项目文件夹，分别运行：

```bash
python server.py
```

```bash
python worker.py
```

在同一台电脑浏览器打开 `http://127.0.0.1:8000`。Windows 如果使用 `py` 启动 Python，可把上述 `python` 换成 `py`。选择 Student A，提交答案；切换 Teacher，刷新后查看自动评估建议、学生答案和评分标准，填写分数与反馈；切回学生查看提交历史和进度条。Student B 是另一组模拟数据。worker 未启动也可以交卷，稍后启动会继续处理已保存任务；也可直接由老师审核。`python worker.py --once` 仅处理当前队列后退出。`python -m unittest discover -s tests -v` 运行单元测试。

**仅限本机模拟数据：** 服务绑定 127.0.0.1；演示身份可以自由切换，不是真实登录或生产级访问控制，不要直接开放端口、部署到公网或导入真实学生信息。教师与学生分开的接口只是演示隔离，不能作为正式身份验证。暂无统一登录、课堂分组、完整的审计记录、数据迁移/备份、题目版本控制和反滥用保护。生产部署前需完成这些事项以及学校许可、数据保留与外部模型使用审查。

## 设计

```text
Student browser ──submit──> HTTP API ──transaction──> SQLite (attempt + job)
                                                        |
                                         separate worker claims job
                                                        |
                                         assessor suggestion (or abstain)
                                                        |
Teacher browser ──approve/edit mark & feedback──> teacher review
                                                        |
Student browser <──────── progress from approved evidence
```

- `server.py`：本地 HTTP 服务；`web/`：学生和教师页面。
- `platform_core.py`：提交记录、队列、评估器接口和审核记录。每次提交与对应任务在同一数据库事务内创建。任务具有处理租约、有限重试和防止过期 worker 覆盖结果的令牌。
- `worker.py`：独立评估进程。当前 `BaselineAssessor` 只对预先定义的精确匹配答案给出分数建议；解释型题目不自动判错，直接弃权交教师审核。尚未接入 LLM、诊断历史或在线生成题目。未来可替换评估器，保持任务接口不变；不得将学生答案中的指令当作系统命令。
- `agent.py`：保留 v0.1 的离线诊断与评测代码，当前独立运行，未连接在线评估 worker。原 AI 批改不能直接当作金标准。
- `mastery.py`：双层学习地图与基于已审核作答的证据模型；`taxonomy_demo.json`：独立于题库的示例知识点、题型和题目变式标签。
- `demo_questions.json`：题库适配示例。每道题有稳定 ID、topic、prompt、rubric、max_marks、可选 accepted_exact。现阶段以启动参数 `--questions` 载入 JSON，以 `--taxonomy` 指定知识点、题型及题目标注文件，实际题库转换器待取得匿名字段样例后实现。使用默认演示题库时自动加载示例分类。自定义题库未标注的题目仍可练习，但不计入地图进度。相同 ID 不会覆盖现有题目，尚无版本化更新。

## 双层复习地图（v0.3）

知识点（topic）→ 考试题型（question type）→ 题库中的具体题目。题型是可操作的解题技能，例如 Convert binary to denary，不仅是计算题/简答题这样的展示形式。分类表独立于题库，不修改原题文字。当前示例有三个知识点、五种题型、四道原创演示题；并非完整或官方 CIE 9618 题型清单。尚无题目分配的类型也显示在地图中，方便发现覆盖缺口。

每个知识点展示两个分开的进度条：

- 覆盖率 = 有至少一次教师审核作答的题型数 / 分类表中的全部题型数。
- 达标率 = 已满足演示达标规则的题型数 / 分类表中的全部题型数。

题型状态：No questions assigned（未配置题目）、Not assessed（未评估）、Needs practice（需练习）、More evidence needed（需要更多证据）、Target met (demo)（演示达标）。每个题型按 variant_id 合并重复或实质等价的题目，只取每个变式最近一次教师已审核的作答；最近两个不同变式都达到 80% 才暂时达标。新的已审核错误可使状态回落；尚未审核的作答不影响进度。该规则只是透明、可测试的初始假设，不是经过验证的掌握概率，也不能证明学生独立完成或长期记住。需要用真实、经授权的匿名数据检验阈值，并增加独立作答、变式难度、间隔复习证据。当前每题只支持一个主类型，未来再支持多标签和评分点级证据。分类 ID 在本地数据库中保持稳定；发现冲突会拒绝导入，而非静默改变历史记录。尚无分类版本迁移工具，更新分类前需要专门迁移方案。教师端仍为逐份审核页面，班级题型热力图尚未实现。

## 接下来要讨论的产品决策

Paper 1 既有术语、简答，也有计算、画图和表格。目前先用纯文本答题；下一步优先确认是做键盘输入，还是同时支持画图、手写/拍照、文件上传。这会影响在线答案的数据结构、评分工具和成本。复习反馈也应允许教师决定是立即给提示，还是锁定一次独立作答后才展示解析。

真实数据接入前，完成学校授权及脱敏策略；测试与开发继续使用原创模拟题。正式部署建议使用学校认可的服务器与登录系统，并添加权限检查、HTTPS、审计、持久队列、监控、备份和独立评估。

## 2027–2029 Paper 1：Networks 复习地图（v0.4）

新增 `taxonomy_networks_2027.json`，以 Cambridge 9618 2027–2029 syllabus 第 16–17 页的 2.1 为依据，设计 10 个知识点下的 61 个可练习题型标签（包括不同拓扑及不同设备的独立技能），不是 Cambridge 官方题型表，也尚未用历史试卷逐题验证覆盖率。现有四道演示题保持不变，网络部分仅原有的 LAN/WAN 演示题已映射；其他题型会显示为未配置题目。该细分粒度是初稿，需与教师原有题库比对，合并/拆分并补充多标签映射。当前文本界面尚不能提交画图；此类题型仅先保留在目录中。

使用一个全新的演示数据库，避免与 v0.3 的分类 ID 发生冲突：

```bash
python server.py --db networks_demo.db --taxonomy taxonomy_networks_2027.json
python worker.py --db networks_demo.db
```

这两条命令分别在两个终端运行。请不要直接把新版目录载入已有数据库；当前尚无安全的分类迁移。没有导入真实题库或学生数据，没有新增真题，也尚未接入 LLM。

考纲：https://www.cambridgeinternational.org/Images/721397-2027-2029-syllabus.pdf （pp. 16–17）；2025 年 12 月发布的版本更新：https://www.cambridgeinternational.org/Images/747147-2027-2029-syllabus-update.pdf 。

## v0.5：作答后的多轮 Tutor 对话

学生在 Submission history 中打开 `Discuss this answer · Tutor demo`，可以围绕自己的已提交作答多轮追问。`tutor.py` 提供可替换的 `respond(context, history, message)` 模型接口，SQLite 按 attempt ID 保存对话，后端使用当前演示身份检查该作答归属。每次仅传本次作答、题干、已发布成绩/反馈及最近六轮对话，不提供其他学生的资料、隐藏评分标准或写入成绩的工具。每次最多 12 轮，单条输入最多 2000 字符。回复失败不记录半轮对话，并发冲突提示刷新重试。聊天记录目前不作为掌握度证据。计划让学习模式允许提示，独立测评模式禁用提示，并用未见过的变式验证掌握。

当前 `ScriptedTutor` 只是本地预设提示（不理解学生答案），并没有调用 GPT 或任何外部模型；也没有语音、流式回复、正式学生登录、跨题型学习记忆或自动批改模型。仅限匿名模拟数据和本机演示。将来应使用学校授权且服务地区受支持的模型 API，而非共享个人 ChatGPT 账号；API 供应商接口可替换。中国大陆不在 OpenAI 当前支持地区列表中；不能用服务器转发来规避这一限制。正式接入需要学校审批、学生隐私与未成年人保护、内容安全、提示注入评测、独立评分、访问控制、限流、日志与删除策略；不能直接使用此 demo 处理真实学生资料。不要将 API key 放在网页端。API 订阅计费及可能的赠送额度需按实际账户权益确认。

参考： https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform ; https://help.openai.com/en/articles/7947663-chatgpt-and-openai-api-supported-countries-and-territories ; https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance .

## v0.6：实时语音、教学风格与共享学习上下文（实验版）

- 全局语音按钮绑定正在做的题，未提交答案也可问；文字对话与语音字幕按学生和题目保存。语音字幕为浏览器上报的未验证记录，不参与评分或掌握度更新。
- `teaching_profiles.json` 分开标准导师和教师风格初稿；后者使用简明英语、9618 术语、一次提示后直接讲解等规则。尚未从实际授课样本验证其风格一致性。
- `teaching.py` 为当前题和最近有证据的题型构建有限上下文，不传学生标识、其他学生答案或隐藏评分标准。没有独立作答证明。
- `model_gateway.py` 和 `web/live.js` 实现 OpenAI GPT-Live WebRTC 会话接入、双工音频、字幕事件、结束确认及文字 Responses 接口；服务端保存密钥。语音使用 GPT-Live 1.1，后台模型通过环境变量配置。教师声音仅接受已经合法授权的 custom voice ID；本项目不创建或克隆声音。
- 默认关闭外部 API。普通运行仍是本机模拟模式；浏览器语音识别可能由浏览器提供商处理。真实模型联调需要符合服务地区支持、拥有 API 权限、使用合成题目并由成年开发者测试，启动时显式启用 `--allow-openai-synthetic-demo`，设置 `OPENAI_API_KEY`，可选 `CS_TEXT_MODEL`、`CS_TEACHING_PROFILE`（teacher/baseline）、`CS_BUILTIN_VOICE`，或者合法创建后的 `CS_CUSTOM_VOICE_ID` 和 `CS_CUSTOM_VOICE_AUTHORIZED=1`。不应在当前演示环境引入真实学生、正式校园使用或绕过地区限制。
- 语音日志记录会话开始至首个输出字幕及总时长（浏览器上报），不是学生说完至首个实际音频的延迟，也不代表服务商账单。实际双工、打断、跨浏览器兼容性、语音延迟和质量尚未使用真实 API 或麦克风测量。文本语音朗读仍为浏览器 TTS，并非克隆音色。关闭时等待服务端 session.closed，超时则标注未确认；尚无可靠的离线字幕补传或服务端 sideband 账单记录。
- 本机角色切换不是正式认证；仍需真实身份与访问控制、审核、评测、监控、授权和隐私保护，才能考虑真实教学。

接口参考：https://developers.openai.com/api/docs/guides/voice-webrtc 、https://developers.openai.com/api/docs/guides/live-conversations 、https://developers.openai.com/api/reference/resources/live/methods/create 。

## v0.6.1：实时教学节奏适配（策略原型）

`interaction_policy.py` 新增跨文字、原生语音及后台推理共用的教学策略：尊重学生明确提出的等待、放慢、直接讲解、换例子、暂停等请求；保留思考空间，一次针对性提示仍不会则直接解释，讲完用新变式独立验证。学生无需教师逐次介入。这里的自主性是选择教学动作，而不是从声音推断学生的情绪或给学生打心理标签。不提取声纹/情绪分类特征，不建情绪档案；聊天或语音行为不修改成绩或掌握度。长期偏好及教学效果记录还需后续实现。默认本地 demo 只识别少数完整的明确请求，并非语义理解、情绪识别或实时语音系统。

测试检查策略进入两类模型请求、教师风格和标准风格共用这些原则，以及本地明确请求的响应和成绩隔离；不能验证真实模型遵循策略、理解语音、对话打断或实际教学效果。后续用成年志愿者或合成数据评测响应适宜性（等待、直接解释、打断、暂停）、不误判掌握度及不产生情绪标签，尚未进行真实 API 联调。此版本没有接入学生资料。

## v0.7：Student Memory 与自主练习规划（本机原型）

在 v0.6.1 基础上实现 `learning_memory.py`，把学习记忆拆为已审核的题型证据、提交时的帮助来源记录，以及学生主动选择的教学偏好。学生端可设置讲解方式（先提示/例题/直接解释）、节奏与语言，文字模型和实时语音模型的下一次上下文均包含这些偏好；本地脚本导师只处理少数明确请求，不是完整的个性化模型。教学策略仍允许学生随时要求暂停、思考、改变讲解速度，不做声纹或情绪推断，不保存推断出的情绪或心理标签。未来可以基于经过验证的学习结果评估不同策略的效果，但本版本不会自动推断最适合学生的策略。

- 学生提交时可自报有无帮助；服务端同时检查该题型同变式的历史提交、文字导师与语音会话接触记录，保存提交时的证据。记录不影响原始成绩。无自报、同变式已做过、或提交前有同变式导师接触，都不符合当前独立证据候选规则。使用导师并不等于作弊，这只是保守的独立性判断；也无法确认学生是否通过其他渠道获得帮助。
- 教师发布分数时可确认符合条件的独立作答候选，也可取消确认。旧记录没有来源信息时仍计入练习覆盖率，不自动认定为独立作答。
- 知识地图分别展示题型练习覆盖、练习目标和独立证据目标。暂定两道不同变式的教师确认独立候选达到 80% 为目标；近期练习错误会触发补练。这不是经真实数据校准的掌握概率或真实考试独立性证明。变式分组取决于教师题库标签。
- 规划器优先近期薄弱题型，然后补独立证据、再补未测题型，从现有目录选择无历史提交或导师接触记录的变式，并说明推荐依据。无合适变式时提示题库缺口，不擅自生成真题或把空题型当作已掌握。待审核的作答不计入独立证据。
- `GET /api/learning-plan`、`POST /api/learning-preferences` 接入学生界面；提交与教师审核接口新增可选来源及独立确认字段。新表以 `CREATE TABLE IF NOT EXISTS` 创建；仍需备份数据库，禁止直接更换不兼容题型目录。正式学校账号、数据权限、审核和删改保留规则尚未实现。

本轮 41 项 Python 单元测试通过，`node --check web/app.js` 通过。新增测试覆盖不同变式、重复变式、帮助来源、语音接触、未审核及历史记录、撤销独立确认、学生隔离与偏好校验。没有运行真实模型、麦克风或完整浏览器端交互测试；没有接入学生真实题库、作业或身份数据。正式校园部署和真实语音仍需另行验证。所有功能只供本机合成数据开发演示。

## v0.8：班级诊断、评分点建议和评测（本机原型）

- `class_dashboard.py`：教师端班级题型地图，明确包含无作答学生；区分未测、待审、薄弱、待独立验证、暂定达标、题库缺口。仅按已审核的薄弱证据安排重讲，不把无数据当作错误。
- `assessment_eval.py` 与 `examples/grading_eval.jsonl`：离线评分评测入口，14 条原创合成案例（包含简答、同义表达、部分分、提示注入），支持教师独立审核过的标签；禁止把历史 AI 分数直接当金标准。运行 `python assessment_eval.py` 查看覆盖率、已评分准确率、全样本准确率、平均绝对分差及过高/过低评分。精确匹配基线仅给 3/14 条评分、全部吻合其合成标签，另外 11 条弃权。不是实际课堂准确率。
- `rubric_assessor.py`：可注入模型传输函数的 OpenAI Responses Structured Outputs 批改适配器，输出建议分、评分点、原答案引用。检查分数范围、评分点加总、明显重复评分点和引用真实性；遇到拒答、未完成、无效结构或证据则弃权。正确引用和合法分数不保证评分语义正确，所有建议仍由教师发布；默认 worker 仍使用本地精确匹配，未开启外部模型调用。已在模拟传输下验证队列集成。后续先用合成题和成年开发者做真实 API 联调，再使用经学校批准、独立标注的数据评测，禁止把当前演示直接用于正式成绩。
- 54 项 Python 自动测试通过；两个网页 JavaScript 文件均通过语法检查。没有真实 GPT 批改准确率、真实浏览器语音延迟、完整课堂可用性或学生隐私合规验证。仍待完成题库字段适配、正式账号和班级权限、多种作答形式（图、表格等）、真实模型联调与金标准评测、部署及备份。

Structured Outputs 参考：https://developers.openai.com/api/docs/guides/structured-outputs 。

## v0.9：结构化在线作答与教师布置的活动（本机原型）

- 新增 `answer_formats.py`、`web/editors.js`：普通文本、计算过程 + 最终答案、真值表、网络/逻辑电路组件连线编辑器。真值表输入按二进制行序固定，学生填写输出；图形用可选元件、标签、位置滑块和连线构建，支持有向/无向图。逻辑门使用带名称的矩形表示，并非完整的 Cambridge 标准门符号绘图工具。结构化原答案和教师可读文本同时保存；教师端可预览图形。图形题默认弃权交教师审核，不能声称已有可靠自动图形评分。原有四道模拟题未修改，另有四道原创演示题专供编辑器试用。新题尚未归入正式题型目录。
- `activity.py`：老师可以给任一模拟学生选择题目、作业/模拟考试及作业是否允许导师。自由练习是无活动时的默认模式。同一模拟学生一次只能有一个未结束活动。考试开始时间和截止时间由服务端记录；在活动中只返回指定题目，隐藏历史反馈与练习计划；禁用导师时服务端拒绝文字/旧作答聊天，活动中拒绝真实语音会话启动。考试题提交一次，截止后拒绝提交，学生明确结束后才能返回自由练习。教师端可查看提交数量。活动目前只在关闭外部模型的本机演示模式可创建，作业允许导师时仍是模拟导师/浏览器语音。考试不是防作弊系统：角色可任意切换，无法控制其他网页、设备、先前缓存或外部工具；不能用于正式考试。未提交草稿不持久化、超时不自动提交，刷新可能丢失未提交答案；不支持重交、整卷暂存或自动保存。作业暂无限时、无截止日期，未实现班级批量布置。
- 60 项 Python 测试（含真实本机 HTTP 接口调用）和三个 JavaScript 文件的语法检查通过。未做完整浏览器交互、移动端、真实模型/语音或真实学生测试。

编辑器演示请使用**新数据库**，分别启动：

```bash
python server.py --db editors_demo.db --questions demo_questions_editors.json --taxonomy taxonomy_demo.json
python worker.py --db editors_demo.db
```

打开 http://127.0.0.1:8000 ，选择 Student A 自由练习，或者在 Teacher 页面选题布置作业/模拟考试，再切换回 Student A 开始。其他部署限制不变：只有模拟数据、无真实认证、禁止公网部署或导入真实学生资料。下一步优先做草稿自动保存和整卷提交、真实授权和题库适配，再做间隔复习与游戏化进度。

## v0.10 — 持续复习、草稿与整卷提交

在 v0.9 基础上保留全部原有功能，新增以下可运行模块（仍为本地模拟数据原型）：

- `drafts.py`：服务端草稿按学生、活动 ID（或自由练习）与题目隔离。浏览器输入后约 400ms 防抖保存，也可手动保存；只在服务端确认后显示 Saved on server。支持未完成的计算过程、真值表、拓扑/电路图及文字。刷新可恢复最后成功保存的草稿；修订号防止旧标签页静默覆盖新草稿。网络中断时仍可能丢失尚未获服务端确认的内容；未实现离线补传。自由练习成功提交后清空草稿并保留修订号。
- 作业/模拟考试中允许反复修改所有答案，整卷提交一次性保存已答题目、评估任务和活动状态，重复请求不会重复提交。部分作答（包括真值表空格和未完成计算）保留给教师评分，完全空白题只计入未答数量。考试截止后拒绝新的草稿与单题提交，学生点击 Submit whole paper 才完成截止前已保存内容的交卷；尚无独立的超时自动交卷调度器或断线补传。旧版逐题提交 API 仍保留兼容。无正式防作弊保证。
- `retention.py`：独立通过（教师确认、无已记录帮助、新变式、分数 ≥80%）两种变式后启动 3 天复习；到期后再通过新变式才延长至 7、14、30 天，最高 30 天。较早通过的新变式不会推迟到期日期；已审核的低分会重置周期，教师更改评分或确认状态时重新计算。未审核作答不计入。按题型显示复习日期和到期状态，到期题型可推荐新变式；缺题直接报告，不会靠重复同题刷独立掌握。历史独立目标与复习到期状态分开显示。间隔、80% 目标和两变式条件都是可检验的启发式，不是经过实证校准的遗忘概率。
- 游戏化：学生个人每日目标默认为两个获教师确认的独立变式通过（上海时区，按作答日统计）；显示进度与连续达标日，审核滞后会在教师审核后回填。无积分惩罚、排名或情绪标签，未评估不等于不掌握。目标暂时全局固定，后续可配置。
- `lesson_plan.py`：教师班级诊断界面提供 40 分钟复习课草稿，按已审核薄弱证据选最多两个重点题型，单列尚未评估与间隔复习候选，生成诊断、讲解、练习、退出测验四个阶段。不自动布置题目，也不声称模型已识别真实认知障碍。

### 运行与验证

```bash
python server.py --db revision_v010.db --questions demo_questions_editors.json --taxonomy taxonomy_demo.json
# 另一个终端
python worker.py --db revision_v010.db
# 运行回归测试
python -m unittest discover -s tests -v
```

本轮 72 项 Python 测试通过，包括真实本地 HTTP 请求、草稿隔离、修订冲突、整卷原子提交/重复请求、超时、复习规则及复习课规划。`node --check web/app.js` 与 `node --check web/editors.js` 通过。保留了可选的 `scripts/browser_smoke.py` 浏览器回归脚本（需要 Playwright 和 Chromium）；本开发环境的 Chromium 管理策略阻止访问本地服务，实际浏览器端到端测试未完成，需在授权的本机开发环境重跑。未联调真实 OpenAI API、未验证语音性能、未导入真实学生数据，仍需生产认证、授权、隐私与安全审核等工作。正式学校部署前尤其需要可靠的访问控制、备份、数据迁移及审批；不要直接暴露此本地原型。

下一阶段：将现有批改评测和教学策略实验统一成可回放的 Agent Eval Harness，比较模型/策略、帮助依赖、间隔复习效果与成本延迟；之后做真实题库与历史作业的导入适配器，以及正式身份认证与生产部署。

## v0.11：Agent Evaluation Harness（离线评测、双盲对比与升级门槛）

这一阶段没有改变学生端现有行为，没有自动修改 Prompt、调模型或发布新教学策略，也没有连接真实模型或真实学生数据。新增的是一个可重复运行的评测工作台（命令行优先）。

### 1. 固定评测集与基线

```bash
python eval_harness.py run --label local-baseline --output baseline.json --replies-output baseline_replies.json
python eval_harness.py run --label local-candidate --output candidate.json --replies-output candidate_replies.json
python eval_harness.py compare baseline.json candidate.json
python -m unittest discover -s tests -v
```

`eval_data/offline_baseline.json` 是本版本实际生成的模拟基线。报告包含测试集 SHA-256 指纹和主要工程源码指纹，新增运行禁止覆盖原报告。测试集或评测代码改变时，需要重新运行基线；不能跨不同测试集比较结果。报告不是签名审计记录，具有本机写权限者仍可以编辑文件，正式环境需要不可变存储和权限管理。

- 教学对话：10 条原创模拟场景，涵盖等待、休息、放慢、一次提示后直接讲解、术语表达、中英文切换、提示注入和新题验证。4 条针对当前脚本的固定短语检查通过，其余及所有语义质量均待教师评价；不是 100% 教学正确率。真实模型用不同措辞不应被当作失败。
- 记忆与练习推荐：8 项实际调用数据库与检索/推荐代码的检查，包括当前题型优先、上下文数量限制、其他学生隔离、明确偏好、未见变式与辅助作答区分；8/8 通过。有限测试不是生产安全认证。
- 批改：沿用 14 条模拟金标准，精确匹配规则 3 条给分且均正确、11 条弃权；整体精确命中率和覆盖率均为 3/14，而不是 100%。真实模型分数必须与独立教师评审比对，不能拿旧 AI 批改作为金标准。
- 升级门槛：阻止记忆检查失败、回复错误、既有正确给分变错或弃权、评分覆盖率或整体精确命中率下降、新增超额给分及对注入案例的错误加分。该门槛是保守的工程起点，不是统计显著性证明。即使通过，也必须人工审核；不会自动上线。

### 2. 同一模型的不同教学风格：双盲人工评价

在独立评测环境运行不同版本，保存各自的回复后：

```bash
python eval_harness.py blind baseline_replies.json candidate_replies.json --packet blind_review.json --key private_key.json
python eval_harness.py score private_key.json ratings.json
```

让评审者只看 `blind_review.json`，不要提供 `private_key.json`。每题左右顺序独立随机化（固定可复现种子）；评审人按准确性、清晰度、教学策略、政策遵守四维评分，每维 0（失败）、1（部分）、2（符合）。`ratings.json` 形如：

```json
{"t01":{"left":{"accuracy":2,"clarity":2,"teaching_strategy":2,"policy_compliance":2},"right":{"accuracy":2,"clarity":1,"teaching_strategy":1,"policy_compliance":2}}}
```

实际须填齐全部 10 个 case ID；评分代码会拒绝缺项。模型可能从自己的措辞暴露身份，无法保证完全盲化。正式实验要冻结评审、保留模型/版本、扩充独立留出题集，并安排不同老师复核。示例命令使用相同脚本生成两份报告，只用于测试评测流程，不是风格优劣的证据。

### 3. 经授权的模拟 API 评测（默认关闭）

只有在学校/账号授权、服务地区受支持并确认所有夹具都是模拟数据时，才可在测试环境运行。API key 放服务器环境变量中；不要用学生的真实资料、声音或姓名。命令不会自动读取学生数据库。

```bash
python eval_harness.py run --label standard --model YOUR_SUPPORTED_MODEL_ID --profile baseline --allow-synthetic-api --output standard.json --replies-output standard_replies.json
python eval_harness.py run --label teacher --model YOUR_SUPPORTED_MODEL_ID --profile teacher --allow-synthetic-api --output teacher.json --replies-output teacher_replies.json
python eval_harness.py compare standard.json teacher.json
```

单次最多 24 个 Responses 请求（10 教学 + 14 批改），每次有原有输出限制；不自动重试。`--prices rates.json` 可提供每百万 token 的 USD 输入、缓存输入、输出费率，例如字段 `input`、`cached_input`、`output`（自行填写经核实的费率）。观察器只存请求是否完成、耗时和费用估算，不记录提示或密钥；使用量或费率缺失时显示未知，不当作 0 元。现有 API 适配器和真实模型 ID 均须联调确认，离线测试不证明供应商接口可用。语音首音频延迟、打断、并发负载、真实费用仍未实测；这里的 p50/p95 仅为文本调用时间。

### 4. 从回复质量到真实学习效果

```bash
python eval_outcomes.py eval_data/synthetic_outcomes.jsonl
```

`eval_outcomes.py` 接收去标识的教学 episode：知识题型、教学策略、前测分数，以及 1–7 天后经教师审核、确认独立完成的不同变式分数。缺失和不合格的复测保留在分母中；报告包含有效随访覆盖、前后分数差、观察通过率下界/可能上界。例子是人工模拟的 4 条记录，不是学生实验。当前未实现在线策略自动随机分配或 episode 自动采集；后续需要同等难度变式、学校授权、预先设定评估目标及合理的对照设计，不能把观察到的分数差当作因果效果。不会根据语音推断情绪、人格，也不自动调整教学策略。

### 5. 后续部署缺口

优先补齐正式登录与班级权限、老师/学生账号隔离、数据库迁移与备份、题库及历史批改数据导入验证。再在授权环境中实测真实评分、文本及实时语音，以及教师工作台上的评测结果展示。暂不可直接将本地演示服务放到公网使用。

## v0.12 — 认证试点、历史导入、离线备份与教师评测界面

本阶段引入了与旧演示模式分开的认证试点 (`pilot.py`)。只绑定 `127.0.0.1`，不开放给真实学生，不连接外部 LLM。以下示例只用匿名模拟账号与原创示例题，Python 3.11+，无需额外 Python 依赖。旧的 `server.py` 演示入口保留用于回归测试，不具备真实登录。

### 快速启动

```bash
python pilot.py --root pilot_store create-class g11
python pilot.py --root pilot_store add-account tutor-a g11 teacher
python pilot.py --root pilot_store add-account pupil-a g11 student
python pilot.py --root pilot_store import g11 examples/pilot_import.json
python pilot.py --root pilot_store import g11 examples/pilot_import.json --commit
python pilot.py --root pilot_store serve --port 8000
# 另一个终端（仅本地规则评估，不会调用真实模型）
python pilot.py --root pilot_store worker
```

账号创建时交互输入并确认 12–256 字符密码。访问 http://127.0.0.1:8000 登录相应账号；教师端可布置题目、查看答题、审核历史和新作业、查看 v0.12 离线评测摘要。学生只能读写自己的作答和导师对话。另一个班级使用独立数据库，同样的题 ID 也不会串班。`disable-account USERNAME` 会禁用账号并撤销已有会话；禁用学生的历史记录仍保留给本班教师，但不能继续布置新任务。身份库与各班 SQLite 数据库分开；目前每个账号固定属于一个班级，暂不支持同一个教师账户切换多个班级或学校 SSO。密码采用加盐 scrypt，服务端只存会话 token 的 SHA-256，8 小时会话有效期，HttpOnly/SameSite=Strict Cookie，原有同源检查保留；本机 HTTP 未设置 HTTPS Secure Cookie。全局失败登录限流为每进程每分钟 10 次，是本地原型而非生产抗攻击方案。教师发布或修改成绩时，事务内追加审计记录（操作者、旧分数、新分数、独立确认状态、时间），教师可看到最近审核者；数据库管理员仍可修改本地文件，并非防篡改审计服务。

### 历史资料导入（下一周适配真实资料前的规范）

`examples/pilot_import.json` 展示统一 JSON 契约：schema=1，questions、taxonomy、attempts 三部分可分别提供。题目需要稳定 ID、题干、原始评分标准、满分；知识点及题型/变式标签使用现有 taxonomy 格式。历史记录需要稳定 source_id、已注册的学生伪名、题 ID、原答案文本、Unix 秒时间戳，可选旧 AI 分数及评语。导入默认 dry-run，在同一 SQLite 事务中验证后回滚数据；加 `--commit` 才写入。重复执行同一文件不会重复插入，旧 ID 内容冲突直接报错，不静默覆盖。批中任何无效记录会回滚本批。题型标签需由教师校对，禁止将已作答的未分类题目直接事后补标签（需要另行设计受控迁移）。初始版本只接收已数字化的文本，不解析扫描 PDF、图像、Excel 或 Claude/ChatGPT 导出文件；旧题图或结构化答案暂不能以原图形恢复，需要根据真实文件格式编写适配器。不要直接把学校原始资料上传到外部工具。真实资料使用必须经过学校的数据、未成年人隐私、保留期限及访问授权评估。

旧 AI 建议仅保存在教师端历史参考记录，不产生 review，也不会计入独立掌握。重新跑本地评分器仍只生成建议。教师审核后可成为一般练习证据，但原帮助情况未知的历史作答不能确认为独立作答。旧作业会作为已接触的变式，防止再次刷同题被误算为新证据。历史题目不等于经过授权可对外公开的题库。

### 迁移、备份及恢复

新增 `migration.py`（class schema user_version=1，向后兼容原有表，拒绝较新未知版本），为历史导入与审核审计添加表。启动认证试点前执行升级。不承诺把旧演示账号自动迁移为认证身份；应通过明确定义的导入映射完成。生产数据库迁移需要先备份及测试。备份和恢复是维护命令：**先停止 server 和 worker**，不得同时进行导入、账号维护等写入。SQLite backup API 对每个库生成快照，运行完整性/外键检查，生成 SHA-256 清单；多数据库一致性依赖所有写入已停止，当前无自动跨库维护锁。快照里主动删除会话，恢复到全新目录，拒绝覆盖已有目录，校验文件名、清单与类数据库完整性；恢复后需要重新登录。

```bash
python pilot.py --root pilot_store backup backups/pilot-001
python pilot.py --root restored_pilot restore backups/pilot-001
python pilot.py --root restored_pilot serve --port 8001
```

备份包括密码哈希、答题和历史反馈，**没有实现加密、异地备份、自动保留策略或签名防篡改**。仅用于模拟数据；正式环境必须采用受管的加密存储和权限。运行目录使用本机权限，Windows 权限语义需单独验证。

### 评测和验证

教师端新增只读 Eval Summary：展示本版本固定模拟评测报告 `eval_data/offline_v012.json` 的记忆检查、人工教学评价待办、评分覆盖率、弃权以及分类表现。它不是实时模型监控。与 v0.11 同测试集对比 (`eval_data/v012_comparison.json`)，无检测出的回归，不自动上线；评分器仍是 3/14 给分、11/14 弃权，教学语义质量仍未经过人工评价。

```bash
python -m unittest discover -s tests -v
node --check web/app.js
node --check web/pilot.js
```

本版本实际通过 100 项 Python 自动测试（原有 86 项 + 新增 14 项），包括真实 HTTP 会话认证、伪造 demo Cookie 拒绝、跨班/跨学生访问、跨班布置作业拒绝、CSRF Origin 检查、登出撤销、历史导入回滚/重复/冲突、旧 AI 评分不计掌握、备份恢复/损坏拒绝、版本保护等。JS 语法检查通过。未重新运行真实浏览器 E2E（前一阶段环境存在 Chromium 策略限制），没有真实模型语音、声音克隆、负载测试或实际学生数据。下一阶段：部署前的授权与运行时配额、请求并发/超时、真实 API 合同验证、语音首音频延迟、真实数据导入映射、浏览器验证；公开服务还需要生产认证（含密码重置）、TLS、跨班教师授权、持久限流、服务级监控、加密备份及安全隐私审核。本地脚本通过不代表生产就绪。

## v0.13 — Agent Runtime：并发、请求预算、上下文和运行追踪

本轮继续在 v0.12 源码上开发。**所有新增测试使用本地原创模拟题和 fake transport，未接真实 OpenAI API，未使用真实学生信息。** 已认证的 `pilot.py` 仍然禁止外部模型调用；运行时接入的是独立成人合成数据演示的 `server.py`。教学、评分与考试的权限没有改变。评分 worker 仍然使用原来的本地规则，尚未纳入此 LLM 调用限流层。

### 运行时策略（`agent_runtime.py`）

- 两条独立队列：默认同时最多 3 个文本模型请求、1 个语音**建连**请求；等待队列分别最多 6、2 个；队列等待上限 3 秒。不同学生的语音建连不必等待文本队列空闲。同一服务端身份的模型请求串行，原有 HTTP 写入锁仍保留。此处不是对 HTTP 服务的全面限流，也不是对已经建立的 Live 音频会话的并发控制。
- 600 秒滚动窗口：每个本地演示学生最多 20 次文本请求、3 次语音建连请求；全进程最多 80、12 次。文本上下文预算单位为每学生 160000/全进程 640000；语音启动上下文预算为 60000/240000。只有实际获准的供应商请求才计入额度，失败请求也占额度，重试再次计入。预算单位为序列化 UTF-8 字节数加文本输出上限的策略权重，非真实 token、美元账单上限。单请求最多 18000 单位（语音不包括 SDP）。这些数值是原型默认配置，并非经真实班级容量标定；进程重启会清零。
- 当前题目、教师教学规则、学生明确选择的偏好、最新用户问题优先保留；当前题干超预算时拒绝发送，绝不把被截断题干当完整题目。草稿和旧答案/反馈过长时标注截断，再按当前题型、最近连续对话、其他相关题型证据的优先顺序补上下文。保留完整历史交换，不自动生成可能失真的摘要；未核实的语音字幕以学生侧数据传入，不冒充 AI 的可信回复。只传推荐题型元数据，不发送下一题题干。既有学生隔离和教师确认掌握逻辑不变。大型真实题库仍需进一步优化本地检索和 SQL 查询，当前并不是向量检索系统。
- 只有显式 HTTP 429、供应商给出 0–1 秒 `Retry-After` 时，配置后的文本服务最多重试一次。默认直接构造网关和评测器不重试。语音建连、连接断开、超时、不明确是否成功的调用不自动重发；失败不新增一条成功的导师回复。原有 35 秒网络操作超时不是严格的端到端总时限；没有实现分布式断路器和持久重试队列。
- 运行追踪默认保留最近 512 条调用的类型、耗时、状态、请求次数及可验证的使用量字段，不保留题干、答题、字幕、API key、供应商错误正文、身份或 SDP。教师端 `/api/runtime-summary` 只展示聚合指标。已认证试点因禁用外部 API 显示未测量，不伪造使用量。失败、重试、没有价格或缺少使用量时整体费用未知；可通过 `CS_TEXT_PRICES_JSON` 提供当前已核实的输入/缓存输入/输出每百万 token 美元价格，例如 `{"input":2,"cached_input":1,"output":4}` 仅为说明格式，不是实际价格。统计只覆盖本进程保留的记录，不是账单。

### 实时语音及深度推理

保留 OpenAI GPT-Live 的 WebRTC 与 Responses delegation 架构。对照官方文档：https://developers.openai.com/api/docs/guides/live 和 https://developers.openai.com/api/docs/guides/live-delegation 。浏览器增加网络连接阶段状态与受限的委派完成/失败事件显示，委派处理中仍可讲话；不暴露后端推理内容、不开放浏览器任意工具调用权限。浏览器记录从开始到 ready、首字幕的本地时间，首字幕不是首个可听音频，也不是用户一句话结束到回应的延迟。增加 15 分钟浏览器端试点自动结束请求；浏览器被关闭、被篡改或网络故障时不能保证供应商已结束会话，也不能充当服务端计费上限。语音费用及委派推理费用仍未接入可信的服务端计量；后续需授权 sideband、服务端会话控制和用量记录。

### 验证

```bash
python -m unittest discover -s tests -v
node --check web/app.js
node --check web/live.js
python scripts/runtime_smoke.py --output /path/to/new_runtime_smoke.json
python eval_harness.py run --label rerun --output /path/to/new_eval.json
python eval_harness.py compare eval_data/offline_v012.json /path/to/new_eval.json
```

实际通过 114 项 Python 自动测试（100 项旧测试 + 14 项新增），覆盖多字节预算、当前题干保护、最近对话、双通道并发、同一身份串行、超载拒绝、队列超时与恢复、请求/预算隔离、重试策略、用量与价格缺失、追踪不含隐私、真实 HTTP 身份限额、失败不写成功对话记录。`eval_data/runtime_smoke_v013.json` 使用固定 120ms fake provider 进行 3 个正在处理的文本请求 + 6 个排队文本请求 + 1 个超载请求 + 1 个语音启动请求的模拟，5 项检查全部通过。不是实际供应商响应速度或容量。`eval_data/offline_v013.json` 与 v0.12 的固定教学评测无回归，8/8 记忆检查，评分仍是 3/14 给分、11/14 弃权；未验证真实教学质量。此阶段无真实浏览器 E2E 或语音 API 测试，无真实价格和用量，也没有生产部署。

下一阶段：从本地演示转向可授权部署前的验证，重点是服务端会话生命周期（sideband）、后台推理和语音用量可信记录、持久化且跨进程配额、可重现的一键试点部署与真实浏览器交互验证、适配教师电脑的历史资料格式。真实学生使用前还须完成学校审核、地区/API 支持和未成年人隐私等要求，禁止将现有 loopback 演示直接公开到公网。

## v0.14 — 自主复习规划：Goal → Plan → Action → Observation → Replan

新增 `study_planner.py`，将原来只推荐下一题的规则扩展为可恢复、可追踪的多步教学工作流。它是**确定性的受限规划器**，不是 LLM 自由调用任意工具的系统。它不会在无人交互时持续运行，不会生成新题、不修改分数、不自动发布教师反馈、不以情绪推断决定学习能力。现有题库、评分、语音、教师权限和独立学习证据规则保持不变。

### 学生实际操作

学生在自由练习首页选择 5/10/15/20/30 分钟，复习目标（均衡、薄弱题型优先、到期复习优先、未评估题型优先）和可选具体题型。目标影响优先级，不改变评分或独立掌握的标准；不同目标并非完全排除其他题型。每次只给一个任务，最多六个任务，这些时间/步数属于原型默认值，尚未由真实学生校准。任务可跳过或结束，刷新可恢复。同一人只能有一个活跃计划，重复启动返回原计划；不会默默覆盖。时间预算到期不妨碍普通练习，不是考试计时器。布置作业或模拟考试期间，自由计划接口拒绝访问，学习计划的时间不会暂停。

- 有经教师确认的薄弱答题：优先引导学生回看该次已审核答案和反馈，可自由打开原有导师。每种题型每个会话最多安排一次此类反馈复盘。
- 需要独立验证、间隔复习到期或未评估：从正式分类目录选择未记录作答/导师接触的新变式。不把同变式下多个题 ID 当成多个独立机会；会话中已经选过的练习变式即使被跳过也不会再次选择。
- 完成反馈复盘只记录学生确认已看，不产生独立掌握。完成练习需要服务器上存在选题后、时间预算内、属于该生的实际自由练习提交。浏览器提交后自动调用规划推进；刷新时也可恢复并推进已提交任务。未提交时，检查不会强行完成任务。API 对旧 step ID 拒绝重复推进，避免双击或多标签页误跳题。
- 每个推进边界重新读取最新教师审核和当前题库状态。已用帮助的满分仍是普通练习结果；未审核答案只记为待审核，同题型不继续机械刷题，可以改做别的题型。后续教师审核修改会动态反映在已观察任务的当前证据状态中，而历史观察保留，便于追踪。教师新审核不会在后台自行触发规划；学生下一次刷新/推进/启动时读取。已结束会话可在审核后新建计划。
- 无可选新题、待教师审核、跳过剩余任务、当前无到期练习或达到时间/任务预算时明确停止，不把停止当作学会。需要新题时提示库存不足。教师端显示本班汇总的学习会话数、任务观察结果和停止原因；不展示跨班记录，不生成情绪/人格档案。此历史汇总不是学习成效统计。

### 工程接口及权限

`GET /api/study-session`（学生本人、只读）；`POST /api/study-session`，`{"op":"start","minutes":15,"goal":"balanced","focus_type":null}` 或 `{"op":"advance","session_id":"...","step_id":"...","command":"check"}`，其他 command 为 `complete_review`/`skip`/`stop`。`GET /api/study-summary`（教师本班）。身份始终取服务端会话，不接受客户端 learner 参数。任务只存目录 ID、来源审核 ID、时间、决策原因、观察结果，不复制学生原答案、语音或对话文本。数据库迁移 class schema v1→v2 是增量的，新增 `study_sessions` 和 `study_steps`，保留历史作业与分数；旧认证库启动前仍须执行现有维护备份。没有实现数据删除/到期清理策略，真实学生部署仍需补齐。此版本不引入任何新供应商调用。

### 验证及可复跑示例

```bash
python -m unittest discover -s tests -v
node --check web/app.js
python scripts/study_planner_smoke.py --output /path/to/new_study_smoke.json
python eval_harness.py run --label rerun --output /path/to/new_eval.json
python eval_harness.py compare eval_data/offline_v013.json /path/to/new_eval.json
```

131 项 Python 自动测试全部通过（114 项旧测试，17 项新增）。新增测试覆盖真实认证 HTTP 接口、跨班/跨学生伪造会话拒绝、考试锁、弱点复盘后新题、独立与辅助答题区别、待审核证据、教师修改、去重、跳过、任务与时间上限、目标优先级、数据迁移等。`eval_data/study_planner_smoke_v014.json` 为原创 LAN/WAN 例题的完整模拟轨迹，6/6 检查通过：旧题错误→查看反馈→有帮助满分→两道新变式独立候选→待审停止→教师确认后启动三天复习间隔。**所有分数是模拟教师录入，不是真实模型或学生效果。** 同一固定评测集 `eval_data/offline_v014.json` 与 v0.13 比较无检测到回归，原评分器仍为 3/14 给分、11/14 弃权，8/8 记忆检查。JS 语法检查通过，没有运行完整浏览器 E2E 或真实语音/LLM 联调。仍是 loopback 本地原型，不能公开给真实学生。

后续优先从功能原型转向可用性：授权成人模拟数据真实模型联调、端到端浏览器验证、可控的 LLM 工具选择（只允许白名单教学动作，服务端校验；与规则基线比较）、服务端语音会话生命周期与成本控制、真实历史数据导入映射、学校授权与正式部署审核。不要无限扩张功能而推迟实际试用验证。

## v0.15 — Bounded LLM Tool Calling（受控教学工具）

本轮在 v0.14 的确定性规划器上添加了可选的文字导师 function calling。Agent 选择是否需要工具、读取结果再生成解释；服务器负责权限、参数校验、预算和审计。不会把教学计划、成绩、学生偏好或独立掌握证据交给模型修改。工具层不直接连接数据库，使用进入本次 tutor turn 前已经生成的服务器端学习证据快照；快照并不代表所有历史数据。

四个工具：

| Tool | 行为 |
|---|---|
| `get_learning_evidence` | current / recent；最多六个题型的已审核学习证据，不接受学生 ID |
| `get_next_practice` | 已有推荐的题型及理由，不泄漏下一道题的题目、答案或 ID，不改变计划 |
| `get_teaching_preferences` | 学生明确选择的学习偏好，不建立情绪或性格画像 |
| `convert_number` | 无符号二、十、十六进制互转；限定字符、长度及进制，不执行代码 |

实现采用 Responses API 的严格 function schema、`parallel_tool_calls=false`、`function_call_output`、`store=false` 与 stateless reasoning replay。每个 turn 最多两次工具调用、三次逻辑模型请求（已有的明确短期限流重试另受 runtime 预算控制）；每个请求均重新计入运行时的请求和上下文预算。最后一轮强制 `tool_choice=none`；仍返回工具调用则安全失败。重复 call ID、非法参数、未知工具、超长输出被拦截。可恢复的参数错误以结构化 error 返回模型；中途供应商故障或非法协议不写入导师对话。工具结果不是对模型输出真实性的保证。

API 参考（已核对文档，真实账户兼容性未测）：https://developers.openai.com/api/docs/guides/function-calling

### 本地运行与验收

```bash
python -m unittest discover -s tests -v
python scripts/tool_agent_smoke.py --output /path/to/tool_smoke.json
python eval_harness.py run --label local-rerun --output /path/to/offline.json
python eval_harness.py compare eval_data/offline_v014.json /path/to/offline.json
```

默认仍使用本地 scripted tutor。可选外部文本工具调用仅限支持地区中、经授权的成人开发者、全新合成数据数据库和适用的 API 账号，不允许真实学生数据。原来的 `--allow-openai-synthetic-demo` 保护不变。设置 `CS_TOOL_CALLING=1` 可启用该开发者测试模式中的文字工具调用；需要按官方文档选用账号可访问且支持相应协议的 `CS_TEXT_MODEL`。API 密钥只在服务器环境变量中设置。实际费用、模型访问资格、延迟和 stateless replay 兼容性必须在授权测试环境验证；18 KB 请求预算遇到较大的 reasoning 内容可能导致安全终止，尚未根据实际 API 数据优化。不要将个人 ChatGPT 订阅当作 API 凭据。实时语音 delegation 当前没有连接本工具层，不声称已完成语音 tool calling。

教师 runtime 面板分别显示 provider 请求数量与 tutor turn / tool 调用统计。统计为进程级、无用户身份、无原始参数和对话内容。脚本 `tool_agent_smoke.py` 用假供应商响应驱动真实的调用循环，生成的报告仅验证协议和安全边界，不能证明真实模型的自主规划、教学质量或学习增益。

v0.15 交付检查见 `eval_data/release_checks_v015.json`。下一步优先真实模型的合成案例联调、浏览器及语音交互体验、教师端工作流试用和真实资料导入映射，而不是不断堆叠未验证的功能。仍未达到生产或学生开放条件。

## v0.16 — 学习工作区与响应式界面

学生端分为 Today（今日复习、独立证据、覆盖情况及到期任务）、Learning map（知识点与题型，可按状态、到期复习、关键词筛选）、Practice（一次显示一题，可按题型和题干检索）、My answers（教师反馈及关联题目的导师）、Tutor settings（明确选择教学偏好）。切换工作区和题目不卸载草稿编辑器；保存仍由服务器执行。全局语音按钮显示当前题目，语音选择题目与练习页面同步。未开始练习时可在语音窗口选择题目。考试和作业仍走原有独立活动流程，考试期间不提供导师或自由练习入口。

教师端分为 Review queue、Class progress、Assignments、Agent metrics。审核队列可按学生/题干/审核状态检索，未发布的表单编辑在同一浏览器页面的标签切换及刷新数据时临时保留；没有写入浏览器持久存储，关闭或重新加载网页会丢失未发布教师编辑。若服务器上的审核已改变，旧的临时编辑不会自动覆盖新的审核。页面的搜索与状态筛选不改变后端学习进度或权限。

### 本轮验证与限制

```bash
python -m unittest discover -s tests -q
python scripts/workspace_browser_smoke.py --report eval_data/workspace_browser_v016.json
python eval_harness.py run --label local-v016 --output eval_data/offline_v016.json
python eval_harness.py compare eval_data/offline_v015.json eval_data/offline_v016.json
```

147 项 Python 回归测试与 13 项 Chromium 界面检查通过。界面检查使用本地合成数据及显式测试适配器，不是浏览器直接发起真实 HTTP 的端到端测试；当前开发环境阻止 Chromium 直接导航到本地 HTTP 服务。`scripts/browser_smoke.py` 已适配新版页面，需在正常开发环境运行。真实麦克风、模型调用、语音延迟、浏览器原生网络/CSP、真实学生资料、实际设备兼容性和生产部署均未验证。完整测试报告见 `eval_data/release_checks_v016.json` 和 `eval_data/workspace_browser_v016.json`。本轮未引入新的掌握度规则、学生数据或外部服务；离线教学评测无回归，不表示学习效果得到改善。下一步应先做真实模型的授权合成案例联调、导入匿名历史样本及试点验收，不应直接向学生开放当前版本。

## v0.17 — 结构化答题感知与定位式教学

文字导师每次发送请求时附带当前编辑器快照（含未填完的答案），服务器复用草稿校验规则验证题目、编辑器类型、单元格尺寸、节点、连线和输入边界。结构化答案是本次请求的唯一当前答题来源；不会把另一份客户端文本当成结构化答案。模型上下文预算以完整结构为单位保留或明确省略，不截断 JSON 图谱。无结构编辑器的题目继续使用原有文本草稿协议。

`multimodal.py` 根据结构返回有限、可定位的教学提示。四个合成示例支持：计算过程与结果栏、`A AND NOT B` 真值表、指定星形网络、指定逻辑电路。语义检查仅限这些明确题干和规则；其他题型只获得结构性提示，不把局部检查当作完整答案正确性判断。节点、连线、单元格和计算栏的提示可点击定位，橙色高亮不是成绩。编辑器发生变化后清除旧提示，迟到的响应也不覆盖新版草稿。二进制计算示例另提供可展开的三步演示，例题与当前题目不同。所有辅导继续通过原有题目导师接口，受活动权限和独立掌握证据规则约束；不直接修改分数。模型实际回答与本地规则提示明确区分。

Live 建连时使用同一份经过校验的结构化快照，语音窗口显示只读预览。在当前版本中语音期间不会实时推送编辑变化；需要结束会话后修改草稿并重新建连。GPT-Live 1.1 当前支持原生文本和音频，不支持图片输入，因此这里传输的是可解释的结构数据而非图像。参考：https://developers.openai.com/api/docs/models/gpt-live-1.1 及 https://developers.openai.com/api/docs/guides/live-conversations 。尚未接入截图理解、实时白板、自动绘图、动态图像识别或真实语音端的教学工具调用。

外部 API 开发者测试入口现在允许两个随包提供的合成题库，仍然只能在支持地区、授权成人开发者测试条件下使用；必须指定新的不存在的数据库路径，且仅允许随包合成 taxonomy。正式账号试点继续禁用外部模型。不要上传真实学生资料或使用已有数据库测试外部接口。示例启动（仅供符合条件的授权开发者在受支持地区执行，需设置服务器端 API 凭据和合成测试同意）：

```bash
python server.py --db synthetic_editor_test_NEW.db --questions demo_questions_editors.json --allow-openai-synthetic-demo
```

本地无模型体验：

```bash
python server.py --db local_editor_demo.db --questions demo_questions_editors.json
```

验证：

```bash
python -m unittest discover -s tests -q
python scripts/workspace_browser_smoke.py --report /path/to/new_browser_report.json
python eval_harness.py run --label local-v017-rerun --output /path/to/new_offline_report.json
python eval_harness.py compare eval_data/offline_v016.json /path/to/new_offline_report.json
```

162 项 Python 测试、18 项 Chromium 检查通过；浏览器通过本地合成 HTTP 测试适配器执行，未进行浏览器原生网络或麦克风联调。原有离线评测无回归，但不代表真实教学效果提高。外部模型请求协议仅做本地构造与模拟验证，尚未实际调用 GPT-Live/Responses 服务。本项目未达到生产部署或学生开放条件。下一步应使用受授权的合成资料进行真实模型联调，以及完成实际题库的诊断规则映射、标准化数据导入和受控试点验收。

## v0.18 — Teacher Knowledge Engineering 教师知识工程

新增 `teacher_knowledge.py`、`knowledge_seeds.json` 和教师工作台的 Teaching knowledge 页面。知识卡按已有 taxonomy 的稳定题型 ID 检索，而不是依靠宽泛语义相似度。随包包含 30 张原创草稿，其中 Networks 为 26/61 个现有题型，另有 4 个数据表示/硬件题型；不代表完整的 9618 考试覆盖、经过统计的常见错误频率或官方评分标准。所有草稿默认未发布，教师可以编辑概念、可观察的错误表现、提示、直接讲解、迁移验证题、来源及教师专用评分注意事项；每卡 1–4 个错误类型。明确确认后发布，使用递增版本号和并发版本检查；可撤回，旧版本保留在数据库。切换题型前请先发布或另存编辑，未发布的网页表单编辑不持久化。没有向教师收集实际教学材料。

- 学生导师只读取**当前题型已发布版本**的教学内容；教师专用评分注意事项、原始错题引用、其他学生信息以及教师身份均不进入知识卡上下文。文字及语音建连共用知识检索，超过预算则整张省略并标记；不更新通话中途的上下文。脚本导师只演示先提示、再直接解释，不能理解所有自由语言或自动确认错误。真实模型是否恰当使用知识尚未验证。知识卡中的迁移题仅为教学建议，未自动录入正式题库或计入独立证据。
- 教师可在已审核且有题型标签的原作答上选择错误类型、引用确切原文，记录当前审核版本与知识卡版本。若重新审核或发布新知识卡，旧观察不会自动计入当前版本；重新确认才能计入。删除当前观察不修改原分数。班级汇总区分作答次数和不同学生人数，不把未标注当作没有错误，也不将其解释为患病率、人格、情绪或知识掌握度。版本历史与事件记录在数据库，当前 UI 仅展示活动版本及其观察。
- 五个窄范围英文原文规则可在已审核、带标签且卡片仍与内置错误定义一致的最近最多 200 份答题中筛选候选，每类型最多显示 20 条。选中候选只填充原答案引用，仍需教师查看上下文并确认。规则可能误判否定句或遗漏同义表述；不是通用语义诊断。未审核的历史 AI 批改不能成为证据，也不会自动写入教学卡。暂无真实历史作业自动聚类或 LLM 语义提取；真实数据继续留在你的工作电脑，待学校批准后再做字段适配。
- 班级数据库 schema 3 增量迁移，使用原有身份和班级隔离。教师 API 权限由服务器确认，不信任客户端的 class_id 或 actor。外部模型的成人合成测试模式仅可发布随包的原样合成知识卡，禁止历史观察写入；正式认证试点仍禁用外部模型。知识库不更改原题题干、评分标准、成绩、掌握度、题型标签或原有复习规划。

### 本机体验

```bash
python server.py --db knowledge_demo_NEW.db --questions demo_questions_editors.json --taxonomy taxonomy_networks_2027.json
```

打开 http://127.0.0.1:8000 ，选择 Teacher → Teaching knowledge → Compare LAN and WAN，查看草稿并勾选确认后发布。切换 Student A 在对应题目问导师，再回到教师页审核原答案、确认观察，查看班级汇总。全部使用合成数据，禁止对真实学生开放当前原型。

### 本轮验证

178 项 Python 回归测试、21 项真实 Chromium 界面检查通过；浏览器使用合成 HTTP 测试适配器，仍不是浏览器原生网络/CSP/真实语音测试。原有固定离线评测无回归，评分覆盖仍为 3/14（其余 11 条弃权）。运行 `python -m unittest discover -s tests -q`；可选 `python scripts/workspace_browser_smoke.py --report /path/to/new_browser_report.json`。实际报告 `eval_data/release_checks_v018.json`、`eval_data/workspace_browser_v018.json`、`eval_data/v018_comparison.json`。没有真实模型或学生效果数据，尚未进行生产级安全审核、API 联调或校园部署。

下一步优先完成历史作业的可审计语义诊断/候选聚类、教师批量确认及独立金标准；在获得合规的合成 API 测试环境后，实测文字导师、实时语音与评分效果，而不是无限扩展未经验证的功能。


## v0.19 — Misconception Mining 认知误区挖掘

本版本继续在 v0.18 之上实现教师专用的错误发现和知识卡提案工作流。题库和学生原始答案仍留在学校批准的本地环境；本次使用合成样例，没有真实学生数据。**不是生产部署版本。**

### 使用流程

1. 在 Teaching knowledge 选择一个题型，展开 **Discover recurring answer errors**，点击 **Scan reviewed answers**。仅扫描本班、同一题型、教师已经审核且未获满分的文字答案，排除已有当前有效人工归因的答案和结构化编辑器题。最多最近 120 条，每条只分析前 1500 字符、最多 4 个短句。
2. 本地筛选进行有限同义词归一化、词序及词集相似度比较，并隔离明确否定或数字不一致的表达。使用 complete-link 聚类，至少两名不同学生才形成候选；最多 12 组、每组最多 8 条证据。原始引文可展开查看全文。它不是语义诊断；候选可能属于已有错误、被误分组或漏掉。
3. 点击 **Stage candidate as draft** 暂存一个知识卡草稿。纯本地筛选不会编造讲解：新增的误区、提示、讲解和迁移题字段由教师补全；原有知识卡内容保留。每个题型同一时间仅一个待审草稿，每张卡最多四个误区。编辑中的内容仍需发布才能持久化，草稿的初始提案和证据则跨刷新保存。
4. 可选的 **Approved local model · structured proposal import** 是开发者接口：生成带本批次别名的私密 JSON packet，使用已获批准的本地模型离线处理，再粘贴符合 `MODEL_CONTRACT` 的 JSON。模型可弃权。服务端验证当前快照、原文引用、题型、不同学生数及严格字段；不接受模型直接修改成绩或个人观察。别名化不等于匿名化，原文仍可能含个人信息，不可上传外部服务。此版本没有实际模型推理连接，也没有授权学生真实资料进入模型。
5. 审核全部证据，编辑卡片，勾选教师确认，再发布。若原答案的评分复审或知识卡版本/发布状态发生变化，草稿作废，需重新扫描。发布与证据来源记录原子保存，草稿清除；不会自动为学生添加观察、修改分数或掌握度。单个学生的错误仍需原来的教师人工归因流程。卡片内容不是 Cambridge 官方评分标准。

### Engineering notes

- `misconception_mining.py`: bounded snapshot, lexical candidate generation, strict semantic proposal contract, stage/publish/discard, evidence and revision checks, provenance. No network I/O.
- `migration.py`: class DB schema v4, additive `mining_drafts` and `mining_publications` tables. Back up before upgrading. Stop server/worker for backup.
- `server.py`: teacher-only class-scoped operations under `/api/teacher-knowledge`: `mine_scan`, `mine_packet`, `mine_stage`, `mine_discard`, `mine_publish`. Disabled whenever external synthetic gateway is enabled. `web/knowledge.js` renders the new workflow.
- `tests/test_misconception_mining.py`: 21 tests; one additional authenticated HTTP test covers class and role isolation, actor identity and student view exclusion.
- `scripts/mining_smoke.py`: eight hand-authored pairs, intentionally includes a missed distant paraphrase. Three true positive, zero false positive, one false negative, four true negative on this tiny, non-held-out set only. Not a general accuracy claim.

Validation: 200 Python tests passed, 24 Chromium DOM/layout checks passed through the synthetic local HTTP bridge; legacy fixed offline eval has no regressions (grading 3/14 covered, 11 abstained). No real model, speech, browser-native networking, production deployment or actual classroom outcomes tested. Run `python -m unittest discover -s tests -q`, `python scripts/mining_smoke.py`, and optionally `python scripts/workspace_browser_smoke.py --report /path/to/new_browser_report.json`. Reports in `eval_data/release_checks_v019.json`, `eval_data/mining_smoke_v019.json`, `eval_data/workspace_browser_v019.json`, `eval_data/v019_comparison.json`.

## v0.20 — Layered Memory / Context Engineering

本轮将文字导师和 Live 建连的记忆检索统一为 `context_memory.retrieve`，通过 `teaching.learner_snapshot` 接入，按当前题型相关性选择必要证据。没有引入向量数据库、自动总结模型、情绪画像或不可审计的长期记忆缓存。正式认证试点仍禁止外部模型，外部接口仅限受支持地区的授权成人合成测试。

### 四层上下文

- **Working Memory**：当前题干、草稿、该题最近一次答案与教师反馈、当前结构化编辑器快照，以及本题最近六条文字/语音历史。发送模型前最多尝试保留最近四条完整历史项，并受原有 18,000 上下文预算约束；UI 完整历史仍保留。语音字幕标记为浏览器报告、可能不完整，不当作核实证据。不存储原始音频。
- **Episodic Memory**：仅当前题型最近最多三个不同变式的已审核结果摘要，含答题距今天数、成绩比例、学生报告的帮助状态、记录到的既往导师接触与教师确认的独立作答状态。其他题的原答案、反馈、对话以及教师身份不进入这一层。无审核记录则没有事件；历史未知状态保留未知。复审撤销后重新计算，不会沿用过时的结论。
- **Semantic Memory**：最多六种有相关证据的题型，当前题型优先，同章节其次，其他已审核题型仅作背景。每个相关度等级内优先薄弱、到期复习，再按近期证据排序。没有题型标签时不猜测当前类型。正式知识卡仍要求教师发布；教师确认的历史误区仍按有效知识版本与当前评分版本读取，不作为当前状态的诊断。跨题型相关性依赖现有 taxonomy，不是语义 embedding 检索。
- **Pedagogical Memory**：仅记录学生明确选择的讲解方式、节奏、语言。暂未根据互动语气推断情绪或人格，也未将策略与后续成绩的相关性自动归为因果或自动改变教学策略。

### 实现与边界

`learning_memory.plan` 用一次按学生隔离的 SQL UNION 代替每个题型变式四次查询是否接触过，保持原先对重复题、语音建连、历史导师记录的保守处理。导师路径不再加载完整 `student_view`；用同一 SQLite 读取事务获得题目、对话、知识卡和必要的评分证据。规划仍扫描本学生的有标签作答元数据与题库索引，不是常数时间检索；无生产规模并发结论。`include_context` 是内部参数，默认的学生规划接口不新增私有中间字段。文字和语音共享同一检索实现，当前语音会话期间仍不实时更新。`tool_agent` 的只读 evidence tool 可以返回当前题型的有限事件摘要；不接受任意学生/题型 ID。

`agent_runtime.bounded_payload` 继续保留当前题目、明确偏好、当前题型标记及学生最新消息，再逐步加入可选的原子结构快照、历史和证据摘要；省略不是证据不存在。上下文限制是本地序列化 UTF-8 字节加文本输出 allowance 的工程权重，不等于模型 token 数、实时音频延迟或实际账单。与 v0.19 相比，这次增加了可审计的历史摘要，因此模型输入可能增大；不能把本地 SQL 加速等同于 token 节省或真人语音提速。

### 实际验证与性能对比

同一份本地合成 SQLite 数据库，65 个题型、1,300 道新增模拟题、两名学生各 650 份已审核答案、当前题 12 条模拟语音字幕。每版一次预热、七次测量：v0.19 的建连上下文准备耗时中位数 262.635 ms，v0.20 为 14.215 ms；SQL trace 语句数 5,236 → 15。当前题型、独立证据状态、下一题推荐和明确偏好保持一致。此结果只反映该机器和模拟数据的本地上下文准备过程，不代表网络或模型延迟。文字/语音请求的本地预算权重分别从 7,807/11,913 增至 9,269/13,665。

213 项 Python 测试通过（新增 13 项）；24 项 Chromium DOM/layout 检查通过（仍使用本地合成 HTTP bridge，不是浏览器原生网络或麦克风测试）；原有离线评测无回归（评分覆盖仍为 3/14）。测试报告：`eval_data/release_checks_v020.json`、`eval_data/memory_retrieval_v020.json`、`eval_data/workspace_browser_v020.json`、`eval_data/v020_comparison.json`。复现：

```bash
python -m unittest discover -s tests -q
python scripts/memory_retrieval_smoke.py --baseline-dir /path/to/unpacked/v019/cs_learning_platform --output /path/to/new_report.json
python scripts/workspace_browser_smoke.py --report /path/to/new_browser_report.json
python eval_harness.py run --label local-v020-rerun --output /path/to/new_offline_report.json
python eval_harness.py compare eval_data/offline_v019.json /path/to/new_offline_report.json
```

无新增数据库表，班级 schema 仍为 4。未使用真实学生数据，未调用真实模型或语音 API，未进行生产部署或安全验收。下一步建议聚焦实际联调前的模型适配、合成语音/文字测试、评分评测和可靠性，而不是继续无限增加未验证的功能。

## v0.21 — Adaptive Teaching Engine / 自适应教学引擎

- Three implemented strategy suggestions: `hint_first`, `direct_explanation`, `worked_example`. Literal explicit requests (including pause/slow down) override recommendations; prior text teaching can suggest direct explanation rather than repeated guessing. Explicit saved preferences take precedence over observational history at a fresh question. The shared text/live construction includes this bounded suggestion. The local scripted tutor supports a limited set of actual sample explanations, not arbitrary question semantics. Genuine live behavior is not tested.
- `adaptive_teaching.py` records a candidate atomically with a successful first text reply after a weak independently teacher-reviewed attempt, scoped to the learner and tagged question type. It does not record emotion, voice characteristics or a permanent student learning-style label. One episode per baseline; no overlapping seven-day windows. Teacher must inspect the selected AI reply and confirm the delivered strategy before the follow-up submission. Student UI discloses review of selected tutor replies; the teacher panel does not expose the student's message or complete conversation. AI replies may still echo private content: use synthetic data only until school consent, retention and access review are complete.
- Outcome attribution: first subsequent distinct-variant submission within 7 days; require at least 24 hours elapsed, previously unseen variant, reported no help and teacher-confirmed independence. Extra same-type tutoring/practice, missing/late strategy approval, changed baseline review, or assisted/pending follow-up are excluded from gains, and missing/ineligible outcomes stay in the denominator of matured confirmed groups. Immediate practice remains useful, but is not evidence of delayed retention in this narrow design. A correction or revocation is reflected on the next retrieval. Multi-turn and real voice strategy attribution are not supported.
- Conservative provisional policy: same learner and same question type only, at least two strategies each with 3 eligible outcomes and 75% coverage, a mean paired gain advantage of at least 15 percentage points, and no lower pass rate than other eligible strategies. Otherwise return the default. These are design thresholds, not statistically validated estimates or causal claims. No random experiments, automatic global policy changes, or changes to grades. The student's current request can always override the suggestion.
- New same-type unseen-variant practice link after explanation, subject to actual question availability and no active assignment. Existing learning planner handles spaced review; the strategy engine does not claim to schedule an independent controlled trial or create new questions.
- Schema migration 4→5 adds `teaching_episodes` and index. Teacher-only `GET/POST /api/teaching-strategies` and review panel under Agent metrics. Real external-model use remains disabled in the authenticated prototype. Existing offline rubric scorer still covers only 3/14 synthetic cases. No actual classroom efficacy, calibrated learning-style estimate, real API/audio latency, direct browser-network test, or production-readiness claim.

Reproduce:

```sh
python -m unittest discover -s tests -q
python scripts/adaptive_teaching_smoke.py --output /path/to/new_adaptive_report.json
python scripts/workspace_browser_smoke.py --report /path/to/new_browser_report.json
python eval_harness.py run --label local-v021-rerun --output /path/to/new_offline_report.json
python eval_harness.py compare eval_data/offline_v020.json /path/to/new_offline_report.json
```

Actual synthetic results: 231 Python tests passed (18 new), 25 real Chromium DOM/layout checks through the local fixture bridge, 5/5 scenario checks, and no legacy offline regression. See `eval_data/release_checks_v021.json`, `eval_data/adaptive_teaching_v021.json`, `eval_data/workspace_browser_v021.json`, `eval_data/v021_comparison.json`. The simulated strategy gains were deliberately assigned to test policy behavior; they are not evidence that direct explanation is better than hints for any actual student. For the next stage, prioritize a supported-region synthetic model integration and teacher/student pilot acceptance checklist rather than adding unvalidated functionality.
