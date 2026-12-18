# OpenAI 文本导师与评测

在生产 API 中，学生通过 `POST /v1/attempts/{attempt_id}/tutor` 讨论自己已提交的练习。教师控制本班大纲映射。学校管理员通过 `ai_permissions.py` 按学员发布或撤回 `tutor` 权限。客户端每轮需要获得学员明确同意。服务端使用 Responses API，默认模型为 `gpt-6-luna`，部署可用 `OPENAI_TEXT_MODEL` 覆盖。密钥由 `openai_settings.api_key()` 在服务器读取。

文字导师使用 Luna 的 `none` 推理设置，结构化评分使用 `low`。如学校为 `OPENAI_GRADING_MODEL` 或 `OPENAI_TEXT_MODEL` 指定 `gpt-6.2-sol`，服务使用 `low`。服务端为每项任务选择一个模型。未设置评分模型时使用文字模型。

2026 年 12 月 14 日使用原创二进制题直接调用真实 Responses 接口。Luna 在 3.75 秒给出正确位权提示，在 2.68 秒识别出两个答案中仅一项正确，返回 1/2 的评分建议、引文与检查计算的提示类别。仅验证这一例，未向上游发送校内题库与学生资料。[测试记录](eval_data/economy_model_checks.json)

## 共享范围

请求体由 `request_id`、`message`、`consent` 和 `include_answer` 组成。`consent` 必须为 true。`include_answer` 默认为 false。学员确认本轮提问已去标识后，服务器可以发送题干、题分、提问，以及与本题或本班教师已核对主题相关的有限数值证据和枚举状态。选择共享本次作答时，服务器额外检查该作答。公开给模型的最多四轮历史必须属于同一份作答、同一权限版本和相同证据与作答共享范围。

模型输入通过字段白名单构造。租户或学生标识、原始档案、隐藏评分标准、教师自由评语及旧版会话保留在校内。发送前在本机检查常见姓名自述、联系方式、部分地址和身份证号等格式，命中后直接返回 422，用户可以编辑后重试。此检查无法判定任意一段文字是否含有可识别个人信息。界面上的逐轮确认和学校按学员授权仍然必要。授权或学习证据在请求途中变更时，应用抑制相应回复并要求重新开始。此前已送达 OpenAI 的请求内容无法撤回。

出站目的地固定为 `https://api.openai.com/v1/responses`。文本传输禁用重定向，强制 `store:false`，将配额、限流、服务拒绝、超时等映射为固定诊断。模型输出不会直接发布正式分数。`store:false` 控制 Responses 应用状态；服务商的滥用监控日志有独立的数据保留规则，学校需核实自己的账户设置。[Responses 接口](https://developers.openai.com/api/reference/resources/responses/methods/create) · [OpenAI 数据控制](https://developers.openai.com/api/docs/guides/your-data) · [默认模型文档](https://developers.openai.com/api/docs/models/gpt-6-luna)

## 运行评测

```sh
python eval_harness.py run --label offline --output /private/eval/offline-new.json
python scripts/school_model_eval.py --allow-synthetic-api --output /private/eval/openai-new.json
python eval_harness.py compare /private/eval/offline-new.json /private/eval/openai-new.json
```

第二条命令需要学校服务器的密钥并产生 OpenAI 用量。仅附带的、内容哈希经核对的合成数据可以通过该入口出站。10 道导师样例和 14 道批改样例共用最多 24 次调用的上限，评测通过与生产相同的文本请求构造器和传输层。结果按答复状态、使用量、延迟及对合成标准分的偏差汇总。学校上线前还需要独立的教学内容审阅。

2026 年 12 月 14 日，较早的 GPT-4.1 mini 校内导师接口使用真实 OpenAI 项目完成一次独立合成提问。学生要求只提示三位二进制数的位权，导师在 3.94 秒后解释了从高位到低位对应的三个 2 的幂次。原请求重放耗时 9.6 毫秒，返回同一份已保存的答复。此次单题联调用于验证实际教学路径。
