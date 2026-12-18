# 学生 HTTPS 入口

这套文件供学校在 Linux 服务器上单独运行 NGINX。执行检查不会配置 DNS、防火墙或系统服务。原有 [Compose 部署](../README.md) 继续只向本机 `127.0.0.1:8000` 发布 HAProxy。学生入口只转发到这一端口，绝不能指向个人预览、数据库或模型服务。教师端使用另一个受保护的地址。

## 在发布前离线验证

从应用源码根目录执行以下命令。第一条只用 Python 标准库。第二条还需要应用依赖，导入 FastAPI 的路由定义并核对允许的方法和路径，不执行应用启动过程。新增接口默认不开放，核对身份要求后再决定是否加入清单。

```sh
python3 -B deploy/internet/preflight.py
python3 -B deploy/internet/preflight.py --routes
```

在安装了 NGINX 和 OpenSSL 的 Linux 主机上，还可以单独运行以下检查。

```sh
python3 -B deploy/internet/loopback.py
```

回环验收在临时目录生成一次性证书，使用随机的 127.0.0.1 端口启动合成后端和临时 NGINX。它先运行 `nginx -t`，再检查 TLS、错误域名、教师与令牌拦截、注册登录请求、限流、Cookie 传递、请求体上限、重复查询参数及 SSE 首条消息能否及时到达。另一个临时本机入口检查私有 WebSocket 的 Upgrade 与子协议头。测试结束关闭进程和监听并删除临时证书。测试不读取校方证书、账号或学生数据，不调用外部服务。其结果无法证明真实会话、防火墙、教师 VPN、域名证书链或语音推理已经可用。

## 生成待审查的独立配置

用学校实际分配的专用域名替换示例。使用标准 HTTPS 端口，不要包含协议、端口、通配符或路径。将生成文件保存在管理员专用目录。以下命令只输出配置。

```sh
python3 -B deploy/internet/preflight.py --routes --render students.example.edu > student.nginx.conf
```

- 这是完整的 NGINX 配置，应独立运行在拥有专用地址及 443 端口的服务上。不要将整个文件放入已有的 `http` 区块或与其他站点共享监听。模板只监听 IPv4。若校方要求 IPv6，先单独验证默认站点及学生站点的 IPv6 监听限制。
- 证书链和私钥默认位于 `/etc/school/tls/fullchain.pem` 和 `/etc/school/tls/private.key`。仅允许受信任的管理员及 NGINX 主进程读取私钥。使用专用运行目录作为 NGINX 的 `-p` 前缀，并确认工作进程为受限账号。模板将 PID 和临时目录置于该前缀下。学校需自行安排证书更新与到期监控。
- 该模板假定学校直接在此入口终止 TLS，保留标准主机名。限制只向学生开放 HTTPS。禁止公开应用入口 8000、预览 18086、数据库、Redis、管理控制台和监测接口。不要使用会记录请求参数、注入脚本或共享缓存的中间代理。
- 在学生入口尚关闭时，请管理员将待审配置放到预定路径并执行 `nginx -t -p /var/lib/cs-students/ -c /etc/nginx/student.nginx.conf`。检查通过后仍需在隔离网络完成下文验收，按学校值班流程决定是否启用。不要用普通浏览器直接访问 8000 来验证公网身份。

## 可用功能与限制

学生打开 `https://students.example.edu/?login=1`，用教师单独发放的一次性邀请码注册，之后使用账号和密码。邀请链接若由教师内网地址生成，请只向学生单独提供学生域名和邀请码，保留原有邀请片段格式，不要把邀请码放到查询参数里。公网入口拒绝 `Authorization` 和 `X-CS-Workspace`，即使页面里仍有旧版登录控件，教师和令牌都无法通过这个代理访问。匿名请求只能访问登录页、受应用限制的静态资源、注册及登录接口。

代理先检查请求的 Host、SNI、方法、路径、Origin 和会话 Cookie 外形。应用再检查数据库中的会话有效期、账号状态、角色和班级权限。代理仅向后端传递列明的请求头，保留 `X-CS-Session-Tag` 以拒绝已换账号的旧页面。登录及注册共用每个来源地址每分钟 15 次的入口限流，允许短时突发。应用的席位和 Redis 限流仍独立生效。教室共用一个公网地址时应实测集中登录及输错密码后的重试。

一次请求最多 64 KiB。SSE 不启用缓存或缓冲。独立实例关闭访问日志并丢弃可能包含请求细节的错误日志。值班监控宜只采集匿名状态码、时延和资源占用，并核对主机及上游组件未记录请求体、URL 参数、Cookie、授权头或 WebSocket 子协议。排障时在隔离环境重现，避免在真实课堂打开调试日志。

学生入口禁用麦克风及所有语音接口。当前语音准入与续租依赖独立的学生令牌。教师私有站点须使用独立域名、独立地址及校内网络或 VPN 的访问控制，可以基于 [校内示例](../nginx.example.conf) 保留教师审核和大文件上传。旧版学生语音若已在独立私有站点获准，可在其 HTTPS `server` 中使用 [私有 WebSocket 片段](private-voice.inc)，同时限制授权和一次性票据接口仅供获准用户访问。该片段本身不提供网络隔离，禁止加入公网配置。

## 切换检查

1. 使用两个不同的合成学生账号和一个教师测试身份，确认受限入口的注册、登录、状态切换、密码重置、旧会话撤销与注销。用已过期及伪造 Cookie 验证真实后端拒绝访问。教师接口、令牌和预览标头应在入口被拒。
2. 以学校实际网络核验域名、证书链、Cookie 的 Secure、HttpOnly 和 SameSite 属性、原题截图、个人复习、同题讨论、教师审核后的自动更新以及第五和第六个学生席位。对公网来源测试所有非预期端口都不可达。
3. 先使用合成数据演练回退。需要停止服务时关闭学生入口，并保留受控的教师访问及数据库，不把流量临时改送到本机预览。
   
TLS 默认站点采用 [NGINX 的握手拒绝机制](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_reject_handshake)。SSE 与标头处理参考 [反向代理指令](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering)，私有语音参考 [WebSocket 代理说明](https://nginx.org/en/docs/http/websocket.html)，入口节流参考 [请求限流指令](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html#limit_req)。
