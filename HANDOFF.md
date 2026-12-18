# 在另一台电脑继续开发

这是教师自用的私有开发仓库。请勿改为公开仓库或直接邀请学生。服务端包含校对规则和答案。班级协作使用隔离的学生项目。

## 从这里开始

用同一 GitHub 账号登录 GitHub Desktop，选择 File → Clone Repository，选 cs-learning-platform 的 main 分支。也可以在终端执行以下命令。

```shell
git clone https://github.com/haoni0818/cs-learning-platform.git
cd cs-learning-platform
```

用 Codex 打开这个目录。新会话可以直接粘贴下面这段。

> 继续开发 CS Learning Platform v0.50，先读 HANDOFF.md。基于已有源码，尽可能并行，优先学生功能与简洁的手机界面。使用合成数据，先跑通 home_preview.py，检查首页、第一章短练、闪卡和错题本。一次突出一个主要行动。避免重复跑大套件或压测。不要接入真实学生资料、对外发布、购买云资源或启用付费 API。保留校方实名审核和 IT 部署流程。

## 本地预览

Windows 安装 Python 3.13 和 Docker Desktop，启动 Docker Desktop 的 Linux 容器环境。在项目根目录执行下列命令。

```powershell
py -3.13 home_preview.py
```

macOS 或 Linux 可用 `python3.13 home_preview.py`。首次需要联网下载缺少的 Python 依赖和容器镜像。脚本使用本机临时 PostgreSQL 和 Redis，打开 [学生端](http://127.0.0.1:18050/) 或 [教师端](http://127.0.0.1:18050/?view=teacher)。仅限本人电脑本地预览。Ctrl+C 结束，练习数据不保留。此环境不启用外部模型、语音和评分进程。使用 4 道合成题，无法显示校内原卷。没有 Docker 也可先打开 [上版离线界面预览](docs/ui-preview-v049.html) 看样式和流程。

## 当前进度

- v0.49 已在原机运行。手机首页优先推荐第一章，闪卡结束页突出重练。第一章 6 组 24 道原卷小问依赖校内题库。离线预览使用虚拟账号和样张。
- v0.50 开发中。原卷小问出错时可返回订正。订正成功后按上海时间次日换新题，连续答对后间隔 3 天、7 天再练。仅使用本地原创练习。个人错题本不改变正式成绩或 XP。首页尊重既有教师任务和未完章节。
- 首先核对 v0.50 的实际浏览器体验和首次 Docker 启动。新换题流程还需在有授权题库的校内测试环境走完整流程，含次日、重试与跨设备继续。开发分支尚未由学校部署。
- 页面代码在 web/school.html、web/school.js 和 web/school-ui/。首页看 study-plan.js 和 lesson-path.js，错题本看 recall.js，原卷看 paper-drill.js。API 从 production_api.py 开始。student_path.py、recall.py、paper_practice.py 和 paper_variants.py 负责推荐和回练。数据库结构为 26。
- 更新前先 `git pull --ff-only`。完成后明确选择改动文件，检查 `git diff --cached`，提交并推送。回到另一台电脑时先拉取。聊天记录、本机运行环境和未提交的文件不会跟着 Git 同步。

## 发布边界

仅申请 G11 指定 7 名学生和 1 名任课教师，最多同时在线 5 名学生。学生希望在家中访问。校方要求每位访问者实名审核，需由 IT 确认身份映射、网络入口、校外 HTTPS 和内容管控。邀请码和教师令牌不能代替学校审核。合并稳定改动后提交给 IT 统一部署。GitHub 不会自动发布。详见 [SCHOOL-IT.md](SCHOOL-IT.md)。

学生姓名及成绩、历史作答、账号、原卷库、扫描件、正式评分文件、凭据、真实数据库、运行报告没有随代码上传。不要从开发环境回填校内数据。部分历史文档链接指向仅原机存在的报告。
