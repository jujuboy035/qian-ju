# 通行密钥专用登录

网站内不再使用密码、PIN 或手动输入的 token 登录。原 login 接口返回 410。SESSION_VERSION 前缀使旧的登录会话全部失效；现有 Passkey 凭据保留。Passkey 验证后仍签发安全 HttpOnly / Secure / SameSite 会话 cookie，避免每次操作都要求设备验证。

首次设置：尚无任何密钥的账号，只允许携带 Sites 验证身份头的访问者选择账号并创建首个 Passkey。该流程依赖外层访问名单，开放外层访问前必须先让 AccountA 和 AccountB 都完成绑定。外部身份只用于首次绑定，不能覆盖已有账号凭据。挑战绑定外部身份且五分钟过期；首次凭据以原子 SQL 条件写入，避免并发抢占。

后续登录必须验证已有 Passkey。新增或删除密钥要求五分钟内完成一次 Passkey 验证，且不能删除账号最后一个密钥。设备丢失且所有同步密钥均不可用时，需要管理者独立核验身份再处理恢复，不提供公开重置入口。

将 `PASSKEY_ORIGIN` 设为部署站点的 HTTPS 来源，例如 `https://journal.example.com`。ACCOUNT_A_PIN 和 ACCOUNT_B_PIN 已停用并移除。第三方业务 API 密钥与本次登录改造无关。

凭据、一次性挑战和频率限制分别存储在独立 D1 表中，不修改业务记录。校验 RP ID、origin、用户验证标志、签名、用户句柄及计数器。每 IP 每分钟二十次 Passkey 请求。IP 仅以散列形式用于短期限流。

验证命令：
- node tests/passkeys.test.mjs
- PASSKEY_WORKER=1 node tests/passkeys.test.mjs
- node node_modules/typescript/bin/tsc --noEmit

测试使用隔离数据库和临时测试密钥，不会绑定真实设备或修改线上账号。
