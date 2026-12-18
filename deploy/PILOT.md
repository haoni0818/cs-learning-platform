# 校内首次试用 · 七个空档案

适用于学校新建的独立平台。建档本身只会新增七条空的复习档案。不会创建学生账号、初始密码、教师令牌、成绩或 AI 授权。教师与学生使用不同的 HTTPS 入口。不要将教师端、本机个人预览或数据库暴露在学生入口。

**如果准备沿用现有学生历史记录，请先停在这里。** 请负责学生数据的同事核对原班级和学生的随机身份映射、授权与学习记录来源，审查后复用原映射迁移。先用随机新编号再导入旧记录，可能为同一学生建立两个身份。下面的命令只供新部署使用。

## 1. 由 IT 准备并保管离线映射

从应用源码根目录运行。校内 Linux 主机上使用 Python 3.10 或更新版本，无需安装应用依赖。把示例路径改为校方专用的、已加密的管理员存储区。目录的上一级须已存在，目标目录须尚未创建，并且位于源码、打包目录、Web 站点与共享同步区以外。

```sh
umask 077
PILOT_DIR=/srv/school-private/cs-pilot
python3 -B deploy/pilot.py plan "$PILOT_DIR"
```

[规划脚本](pilot.py)独占创建权限为 0700 的目录和权限为 0600 的 `roster.json`，不会覆盖已有文件。也可在使用 Python 3.13 或更新版本的受控 Windows 管理机规划，需在受保护文件系统上核对[目录访问权限](https://docs.python.org/3.13/library/os.html#os.mkdir)，通过校方安全渠道交给 Linux 部署管理员。

文件中有一个班级 UUID、一个教师 UUID 和七个学生 UUID，均随机生成。`students` 中每行的 `account_slot` 对应教师端的学生位置，`nickname` 是注册前显示的“学生”加短编号。请通过校方的独立、受控名册记录每位学生领到的昵称。学生姓名、学号及联系方式不要写入 JSON。映射本身需要保护和备份，不发给学生，不提交 Git，不复制到聊天、工单或系统日志。

## 2. 在校内服务器建档

按[部署说明](README.md)完成 PostgreSQL、容器构建、迁移与权限配置。使用同一 Compose 项目和 `SCHOOL_SECRET_DIR`。保持学生入口关闭，暂停写入，确认学校数据库与备份无误。在这个版本中，目标是 `learning` 数据库的 `public` 架构，结构版本为 25。

```sh
docker compose -f deploy/compose.yaml run --rm -T --no-deps \
  -v "$PWD/deploy/pilot.py:/app/pilot.py:ro" \
  migrate python /app/pilot.py apply < "$PILOT_DIR/roster.json"
```

[Compose 一次性命令](https://docs.docker.com/reference/cli/docker/compose/run/)沿用 `migrate` 的 `DB_ROLE=school_owner` 与[启动适配器](launch.py)。脚本只读挂载，映射从标准输入传入，不把整份映射目录挂进容器。不要改用超级用户、API 或评分角色。首次成功输出 `profiles=7 result=created accounts_created=0`。用同一份映射复核，输出 `result=unchanged`，不重写任何档案，包括已登记的学生后来积累的记录。

独立题库可以预先存在。如果发现另一份名册、只建了一部分的名册，或者没有档案却已有学习记录或账号，脚本拒绝新建。此时保留原数据并核实部署目标、版本及名册来源。遇到锁等待或中断，先恢复无写入状态，再用原映射复核。不要删除旧记录、手改数据库版本或另生成一套学生编号。

## 3. 单独签发教师限时令牌

只在获准开放教师端时执行。以下示例在受保护的上级目录内创建独立交付目录，容器应用用户的 UID 为 65532。按学校实际的容器用户映射调整目录所有权。请使用具备相应权限的部署管理员身份，避免将令牌目录与学生映射、数据库密钥放在同一个挂载目录。

```sh
TENANT_UUID=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1], encoding="utf8"))["tenant_id"])' "$PILOT_DIR/roster.json")
TEACHER_UUID=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1], encoding="utf8"))["teacher_id"])' "$PILOT_DIR/roster.json")
DELIVERY=$(mktemp -d "$PILOT_DIR/teacher.XXXXXXXX")
chown 65532:65532 "$DELIVERY"
docker compose -f deploy/compose.yaml run --rm -T --no-deps \
  -v "$DELIVERY:/delivery:rw" \
  migrate python production_admin.py issue-token \
  --tenant "$TENANT_UUID" --subject "$TEACHER_UUID" --role teacher \
  --hours 8 --output /delivery/teacher-token
```

[管理命令](../production_admin.py)把限时令牌写到交付目录内的新文件 `teacher-token`。保护该文件，按校方认可的安全渠道单独交给教师。教师在校内网络或 VPN 的教师专用 HTTPS 站点登录。令牌只供授权教师使用，不能当成学生邀请码。若需立即撤销该教师的令牌，使用同一组 UUID 执行以下命令。

```sh
docker compose -f deploy/compose.yaml run --rm -T --no-deps \
  migrate python production_admin.py revoke \
  --tenant "$TENANT_UUID" --subject "$TEACHER_UUID"
```

## 4. 教师逐人发放邀请码

1. 在教师名册核对七个昵称与七份空档案。按校方留存的对应关系逐人点击「生成邀请码」。只选「复制邀请码」。页面生成的整条注册链接使用当前教师端域名，不能直接转发给学生。
2. 告知学生使用学校的[独立学生入口](internet/README.md)，例如 `https://students.example.edu/?login=1`，在「注册」中手动输入各自的 24 位邀请码和自设的账号密码。示例域名必须替换为校方配置并验证的地址。
3. 每个邀请码仅供一人使用，24 小时有效。重新生成会使旧码失效。重置已注册账号会使原密码和旧会话失效，先核实身份，再单独发放新码。
4. 检查学生端仅能访问本人的档案和空白复习进度。七个档案共用当前五个同时在线的学生席位，首次试用请分批进入。教师检查学生入口无法使用教师令牌、访问教师接口或选择个人预览身份。
5. 未单独获准前保持外部 AI 授权关闭。学校需另行核验真实域名、TLS、网络隔离和备份恢复。
