# OpenAI Realtime 语音辅导

学生从练习页点击「进入语音辅导」，确认同意把本次音频和当前公开题干发送给 OpenAI，再点击「开始通话」。独立语音页也支持学生令牌登录。原练习页只把一次性票据传给已验证的同源窗口，项目 API 密钥始终由学校服务器持有。

## 配置

在服务端设置 `OPENAI_API_KEY` 或 `OPENAI_API_KEY_FILE`。通过学校管理命令为测试学生授予 `voice` 用途。默认模型为 `gpt-realtime-2.1-mini`，可用 `OPENAI_REALTIME_MODEL` 指定学校项目可访问、兼容 Realtime GA 的模型。服务端固定连接 `wss://api.openai.com/v1/realtime`，使用标准 TLS 验证和 Bearer 认证。API 密钥不写入浏览器或 Redis。[OpenAI Realtime WebSocket 指南](https://developers.openai.com/api/docs/guides/voice-websockets?voice-api=realtime) · [gpt-realtime-2.1-mini 模型说明](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini)

平台跨 API 进程共享 5 个学生席位，语音也最多允许 5 路，每位学生 1 路。已有学生可在自己的会话内填写作业和发起语音。教师账号无法占用学生语音席位。每张票仅能兑换一次、30 秒过期，每位学生每分钟最多领取 12 张票。缺少学校项目密钥返回 503，缺少用途许可或本次同意返回 403。测试负载可用 HTTPS 终结代理；浏览器麦克风要求安全上下文或回环地址。生产 ASGI 服务应限制上行 WebSocket 消息大小至 4800 字节、队列长度至 8。

## 音频与隐私

浏览器采集和播放 24 kHz、16 位、小端、单声道 PCM。服务端在收到 `session.created` 后发送 `session.update`，核对 `session.updated` 回显的输入输出采样率，然后开启浏览器麦克风。上行使用 `input_audio_buffer.append`，下行使用 `response.output_audio.delta`。OpenAI 负责识别话轮并原生生成语音，单个回复上限为 256 个输出 token。

使用者讲话时，`server_vad` 中断正在生成的回复。服务端收到 `input_audio_buffer.speech_started` 后要求浏览器停止排队音频，并根据浏览器反馈的已播放毫秒数发出 `conversation.item.truncate`，让下一轮模型上下文只保留已经听到的部分。确认完整生成以 `response.done` 的状态为准。中途取消和不完整输出单独处理。[OpenAI Realtime 对话与打断](https://developers.openai.com/api/docs/guides/realtime-conversations)

对外发送的数据包括本次主动开启的麦克风音频、教学指令和所选公开练习的题干与满分。账户、原始档案、历史作答、教师反馈、Student Memory 和评分标准留在校内。音频本身可能含可识别信息；开麦前界面提示学生避免说出姓名或联系方式。平台不保存本次音频和转写，供应商侧的数据处理取决于学校 OpenAI 项目的设置。[OpenAI API 数据控制](https://developers.openai.com/api/docs/guides/your-data)

## 退出与故障处理

服务器独占每个学生的上游 WebSocket。结束、掉线、长期无输入、达到 15 分钟、失去全局学生席位、访问令牌失效、语音批准撤销、Redis 或 PostgreSQL 校验失败时，服务器会关闭上游再释放语音席位。界面提示的关闭确认指服务端已关闭连接。签票时在校内临时记录令牌摘要、用途和学习者作用域，兑换与每 10 秒续租时重新校验。进程骤停后语音租约在 30 秒内回收。Redis 从空状态启动时设有 35 秒恢复窗口，阻止旧租约仍存活时超额接纳。代理应屏蔽 Authorization、Sec-WebSocket-Protocol 和消息正文的日志。

## 验收

- `scripts/realtime_voice_contract.py` 使用真正的 PostgreSQL 临时表、专用非零 Redis 测试库、ASGI WebSocket 和本地 GA 事件夹具。设置 `CS_VOICE_TEST_POSTGRES` 与 `CS_VOICE_TEST_REDIS` 为回环测试连接串。测试覆盖 5 路同时在线、第 6 人被拒、重复会话、票据重放、同意和权限、通话中撤销并重新授权后旧连接失效、24 kHz 合成音频、打断后截断和回收席位。加上 `--browser` 可用 Playwright 与 Chromium 虚拟麦克风核验同意、采集、打断时的播放位置、结束与同意重置。结果见 `eval_data/realtime_voice_contract.json`。
- `scripts/realtime_voice_live.py --api-url http://127.0.0.1:8000 --send-synthetic-to-openai` 默认执行一路付费合成音验收。加上 `--sessions 5` 后，标准输入需提供五名独立且已获授权的合成测试学生令牌，每行一枚。所有已就绪会话同时发送仓库中的固定合成问句。工具输出实际完成数和成功率、失败类型、末个非零输入样本至首个非零回复 PCM 的每路延迟，以及可测样本数和 p95。可用 `--output` 保存报告。这是测试客户端的采样时间；教室扬声器、浏览器播放排队、无线网络和实际听感需单独验收。浏览器默认每 40 毫秒提交 1920 字节 PCM，部署的上行帧上限 4800 字节可容纳 100 毫秒。

## GPT-Realtime-2.1 mini 合成问句实测

2026 年 12 月 14 日，五条独立连接使用学校项目密钥、生产的会话初始化代码，直接向 OpenAI 同步发送仓库中相同的合成英文问句。每条连接收到非静音音频及完成事件。五次首音延迟在 1.219 至 1.618 秒之间，平均回复长度为 5.31 秒。计时从固定文件中最后一段非静音采样至客户端收到首段非静音回复。数据仅覆盖此次独立模型测试。浏览器、校内网络、长对话和其他语言需要另行测量。

当前采用精简的语音教学指令，先用一句话解释最相关的概念，学生追问时补充。单次上限为 1024 tokens。脚本记录上游提供的文字、音频、缓存命中和推理用量计数。报告中的推理量属于输出明细；按模态合计时请勿重复计算。[测试记录](eval_data/economy_model_checks.json)

## v0.24 五路平台复测

通过校内 API 签票并建立五路 WebSocket，连接真实的 `gpt-realtime-2.1-mini`。五路固定合成英文音频均收到非静音回复与完成事件。签票至上游就绪 P95 为 2.314 秒。说完至首段非静音回包 P50 为 1.255 秒，P95 为 1.588 秒。样本共五个，P95 等于本轮最大值。这项测试没有测量真实设备拾音、外放和校园网延迟。[机器可读记录](eval_data/openai_voice_v024.json)

## 较早的 GPT-Realtime 整个平台测试

学校项目通过运行中的平台完成两轮五路并发测试。每路均使用相同的固定合成英文问句。首轮五路都收到语音，但上游的最终状态均为 `incomplete`，当时未采集终止原因。应用已把单次输出上限从 256 调至 1024 tokens，要求每次用两三句讲清一步，并在测试客户端记录上游提供的终止原因及用量计数。

复测中五路全部收到非静音回复和 `completed` 事件，输出量为每路 318–401 tokens。从签票请求到服务就绪的 P95 为 1.40 秒。从最后一个有声输入样本到第一段非静音回包的中位数为 1.07 秒，P95 为 1.31 秒。每轮只有五个样本，最近秩法的 P95 就是该轮最大值。实际用户设备的拾音、扬声器播放和无线网络仍会影响体验。
