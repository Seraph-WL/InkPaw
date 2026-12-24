# 桌面与移动产品发布手册

一次发布绑定一个产品、一个稳定版号、一个提交和一份已校验的安装包集合。官网与应用内更新可以使用不同的域名和文件名，文件内容必须一致。推送 main 本身不会自动发布。只有维护者发起正式发布并完成验收后才向用户开放。

## 先攒一批，再发一次

日常修复先在开发分支实现、验证，记录同一批待发布改动。图标、提示文字、交互细节等小调整随下一批统一上线。需要发版时集中回归，合并到 main，统一升一次版本，构建并发布一次。单独的紧急修复先写明影响范围与原因。官网静态改动可独立部署，保留原有下载文件和已签名的更新清单。

## 职责和发布顺序

| 阶段 | 通过条件 | 失败处理 |
| --- | --- | --- |
| 合并 | 工作树中的模型、资源和代码都已提交。在主检出目录取回远端 main，按项目规则完成快进或合并 PR | 有分叉时先解决冲突并重新测试，不强推 |
| 版本 | 核对应用内显示、平台版本、构建号、锁文件、包标识和更新公钥 | 版本不一致或构建号回退就停止 |
| 构建 | 从同一提交分别生成各平台正式包，使用受控构建机上的签名材料 | 开发包不能改名冒充正式版，不把签名材料放入站点或仓库 |
| 验收 | 验证签名、实际安装、数据保留、上版到新版的更新路径、图标和引导，记录未实测的平台 | 发现问题先修复并重打，已公开的版本不覆盖 |
| 预备 | 生成校验文件、更新清单、发布说明，使用同批字节构建官网。验收本地下载，在服务器独立目录逐文件校验 | 线上仍服务上一版。传输中断可在同一候选目录续传 |
| 发布 | 推送 main 和带注释的版本标签。上传 GitHub 草稿，核对文件名、SHA-256、标签和说明。确认后才设为 latest | 上传失败只补齐草稿里缺少的文件，不覆盖同名附件 |
| 切换 | 验证公开更新源后，按产品原子交换站点目录，核对外网首页、资源、下载文件与版本 | 站点回滚只影响本产品。若安装包有误，另发补丁，不降级已安装客户端 |
| 复核 | 从上一正式版走一次真实升级。核实版本、权限和个人设置。记录提交、标签、附件摘要、访问地址、测试系统和回退位置 | 单独记录官网和更新源状态，不能用一个渠道的成功替代另一个 |

## 各产品需要填的内容

| 项目 | InkPaw | ClassMemo 及后续产品 |
| --- | --- | --- |
| 版本来源 | Info.plist、Windows package.json 和 package-lock.json，Mac 构建号递增 | 对照各应用自己的版本来源。ClassMemo 按当次发布平台核对桌面端和 Android 的 versionName、versionCode、签名身份 |
| 构建 | 见下方命令，Mac 通用 DMG 和 ZIP，Windows x64 安装器和便携 ZIP | ClassMemo 依照自己的构建脚本，分别检查原生 worker、FFmpeg、离线模型和平台架构。移动端核实 APK 签名及覆盖安装 |
| 应用内更新 | Mac 使用 Sparkle 的 appcast.xml，Windows 使用 Tauri 的 latest.json，自 1.0.4 起优先请求官网 /updates/，GitHub Releases 供旧版与网络故障时使用 | 按各产品实际更新协议填写。没有自动更新器的产品只检查下载安装，不使用墨爪的签名或清单 |
| 官网 | 本仓库 build/site，下载区为同域 downloads/，静态入口为 release.js | ClassMemo 核实对应站点构建目录、downloads.json 和所引用下载域名的实际文件，外部文件另做校验。部署产物禁止包含课堂原始数据 |
| 真机重点 | 拖入应用程序、输入权限、下载进度、重启、陪伴记录 | ClassMemo 以空白或匿名课堂样本检查录入、离线导出和旧档迁移。新产品填写其真实核心路径 |

每个产品使用独立的发布仓库、签名配置、站点目录和回滚记录。共用脚本不代表共用权限。私有源代码需要单独的公开下载仓库时，在已配置的发行仓库中操作，不能将私有源码直接推至公开仓库。

## InkPaw 操作清单

在功能分支完成测试和提交，进入 main 所在工作树，确保没有未提交的其他改动。可快进时使用下列命令。若使用 PR，以合并后的 main 提交构建。

```sh
git fetch origin
git merge --ff-only origin/main
git merge --ff-only "$FEATURE_BRANCH"
python3 tools/package-name.py
python3 tools/release_target.py --check
python3 tools/i18n.py check
```

图标原件是 `assets/inkpaw-icon-master.svg`。变更后运行 `./tools/icons.sh`，将生成的网页、图标和安装器资源一同提交。签名环境与工具链见[更新与发布](updates.md)。以下命令使用仓库根目录和已配置的平台工具。首次安装、升级和发布都必须面向批准的具体版本。

```sh
set -eu
V=$(node -p "require('./companion/win/package.json').version")
NOTES="build/InkPaw-$V.md"
APP_NOTES="build/InkPaw-$V-app.md"
test -s "$NOTES"
test -s "$APP_NOTES"
./build-mac.sh
./build-windows.sh --setup
python3 tests/check-packages.py
python3 tools/release_updates.py --release-notes "$APP_NOTES"
node tools/build-site.cjs --release-packages
node tests/site-check.cjs
node tests/site-local-downloads.cjs
node tests/site-review.cjs build/site-review
```

应用内说明只写用户能感受到的变化和操作。首次安装、下载文件名、系统发行认证与校验清单留给官网和 GitHub。预部署时核对官网清单中的版本、下载网址与签名。发布后观察上一版实际升级，再用新客户端通过官网检查一次。

在 Finder 双击最终 DMG，检查图标、背景、两行拖拽说明、箭头、链接与标签。只读挂载检查不能替代双击验收。可用 `swift tests/installer-art.swift /Volumes/InkPaw` 生成布局校样。Windows 真机另测安装、卸载及升级。Mac 本地签名、Sparkle 更新签名、Windows 更新签名和系统发行认证是不同的验证项。

### 输入监控实机验收

在独立的 macOS 用户下测试首次授权，不要清除日常账号的授权。自动化测试只覆盖浮条、文件类型、界面状态和注入的登录项状态，不能代替真实系统的接收结果。

1. 在「应用程序」启动正式包。确认新安装已登记到系统登录项，或明确显示正在等待批准。手动关闭自启动，再启动时应保持关闭。
2. 从初见和设置页分别打开「输入监控」。已有记录时只需要用户确认开关，不要删掉已有授权做演示。
3. 对空列表点「＋」，由用户完成系统身份确认。从浮条标题、正文、图标三处分别起拖，目标是弹出的文件选择器。确认选中当前安装路径的应用、「添加」按钮可用，不代替用户批准。
4. 直接拖入隐私列表、拖到无效目标、按 Esc 时应提示正确投放路径或恢复浮条。拖放本身不能显示授权成功。只有系统返回许可且键盘已连接时，才显示已连接。
5. 若测试用户同意授权，按提示点击「添加」并开启开关。检查重新启动后的连接状态和权限是否保留。状态栏应随系统明暗变化，应用和安装包保留彩色图标。

### 不发布的安装与升级回归

在独立目录中使用开发版号，保留正式包和线上清单原样。先运行 `zsh tests/check-onboarding.sh`、`zsh tests/check-permission-guide.sh`、`python3 tests/check-updates-mac.py`。Windows 宿主在 `companion/win` 运行 `cargo check --locked --target x86_64-pc-windows-gnu` 和 `cargo test --locked`。两端本地构建后运行 `python3 tests/check-packages.py`，核对安装器内容和更新签名。以下项目还需在独立系统账户或测试机上核对。

| 场景 | 预期结果 |
|---|---|
| 从 DMG 启动 | 只显示安装浮条。未安装时不注册自启动，不请求输入监控。 |
| 先拖拽安装，再从 DMG 一键安装 | 识别已存在的中文或英文副本。取消替换后回到原提示，原应用保持可用。 |
| 首次命名中途退出 | 下次启动可继续引导，已收集的「初」不重复发放。完成或跳过后不再显示。 |
| 登录项待批准、取消或登记失败 | 从系统设置返回后核对真实状态。取消待批准的登录项后再次启动不自动添加。 |
| Windows 便携版和安装版共存 | 对照实际程序路径核实启动项。关闭当前副本的自启动不会删除另一份的登录项。 |
| 更新未返回时关窗，或下载中取消 | 手动检查仍可重试。关闭检查窗口不占用下一次检查，取消下载后不在下一个刷新周期立刻重下。 |
| 下载过程中切换备用源 | 同一版本、同一构建可继续，签名异常或构建不一致则停止。 |

### 预部署、发布、切换

以下命令会改变远端状态，分阶段执行。用本机环境提供已授权的 `DEPLOY_HOST` 和 `DEPLOY_BASE`，不要把服务器凭据写入源代码。SSH 使用已有主机信任记录。部署工具面向现有 Linux 网关，要求 Python 3、rsync、同一文件系统上的 sites 和 releases 目录、可用的 renameat2，以及 Web 容器挂载 sites 父目录。

```sh
release_inkpaw_site() {
  python3 tools/deploy-site.py "$1" --product inkpaw --version "$V" \
    --source build/site --origin https://inkpaw.wgpstudio.site \
    --check companion/web/pet-art/inkpaw-full.glb
}
release_inkpaw_github() {
  python3 tools/publish-release.py "$1" --repo Seraph-WL/InkPaw \
    --version "$V" --assets "release/v$V" --notes "$NOTES" \
    --title "InkPaw 墨爪键盘猫 $V"
}
release_inkpaw_site stage
release_inkpaw_github draft
# 审阅草稿，确认没有误发文件后执行下一步
release_inkpaw_github publish
release_inkpaw_github verify
# 确认 GitHub 最新更新清单、版本化下载链接和附件签名
release_inkpaw_site activate
release_inkpaw_site verify
```

- `stage` 只上传构建目录，逐文件核对并记录新旧站点摘要。中断时将打印的 incoming-… 名称传给 `--resume`。仅当源文件没有改变时续传。
- `activate` 在锁内核对新旧目录，交换单个产品站点。重复调用或期间出现额外改动会拒绝覆盖。`verify` 重新下载官网文件并核对摘要。
- 站点出现问题时运行 `release_inkpaw_site rollback`，再验证原版本。上一版在 `releases/产品名/版本号/standby`，不在公开目录内。回滚不能撤回 GitHub 更新，不能自动替用户降级。
- 仅发布官网静态内容时也应产生可追溯的新部署记录，不得复用已有候选目录。切换后保持下载区只含本版本，历史版本由 GitHub Release 保存。
- 其他产品可复用两份工具。GitHub 工具适用于源和发行同库、main 分支、vX.Y.Z 标签及平铺的 SHA256SUMS；使用其他策略时按产品配置适配。官网工具只处理明确给出的单个站点，不修改 DNS、证书或网关路由。

## 官网下载次数

首页的数字汇总两部分，满 100 次后自动显示，每十分钟刷新一次。它表示安装包传输次数，不能推算独立用户或活跃设备数。

- 服务器按现存网关日志起算，统计与当前或存档安装包大小相同的完整 GET 200 响应。网页下载、可识别的客户端更新、其他来源单独汇总。过滤常见脚本和爬虫、HEAD、校验清单、失败和中断请求。多段 206 续传可能少计。没有记录可供核对的时间段不补估。
- GitHub 读取正式 Release 的四类安装附件，按附件 ID 保留累计最大值。检查更新使用的元数据、签名、源码和草稿不计。GitHub 历史数据可能含验收下载，无法还原每次的来源。请求使用 gzip 压缩和分页面的 ETag 条件查询，每天完整复核一次。接口不可用时保留上次汇总，不把两次查询的累积值相加。
- 自动更新实际下载时计入对应的服务器或 GitHub 数据，不再额外加一次。浏览器只获取同域的 `download-stats.json`。低于门槛只提供空值，不公开内部明细。统计程序不另存 IP、访问日志或设备标识。
- 定时任务由 `tools/inkpaw-downloads.service` 和同名 timer 管理。脚本安装在 `/usr/local/lib/inkpaw/download-stats.py`。使用 `systemctl status inkpaw-downloads.timer` 和 `journalctl -u inkpaw-downloads.service -n 10` 核验。迁移网关应一并保存私有的 `/var/lib/inkpaw-downloads/counts.json`，其中包含日志游标和历史汇总。
- 静态改动可用 `--version x.y.z-site.N` 独立部署，沿用正式版安装包和更新清单。切换和回滚与统计写入使用同一把锁，保留线上总数。运行 `python3 tests/download-stats.py` 检查统计口径，在官网构建后运行 `node tests/site-download-count.cjs` 验证两种设备与五语展示。示例截图中的 100 是本地样例，不可写入线上数据。
