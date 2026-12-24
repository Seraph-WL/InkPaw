# 公测更新与发布

正式发布和同域直下的执行顺序详见[多产品发布手册](product-release.md)。官网安装包按版本命名。下面的固定附件名仅用于 GitHub 和客户端更新协议。

## 用户会看到什么

登录自启和自动下载默认开启，两个开关相互独立。全新安装在第一次启动时登记当前用户的登录项。首次登记失败会保留待办状态，在 macOS 上稍后重试一次，仍失败则下次启动再试。旧用户和手动关闭过的用户不会被自动重新开启。Mac 使用系统的 `SMAppService.mainApp`，需要批准时在设置里显示说明。Windows 沿用托盘开关的当前用户登记逻辑。卸载时仅清除指向该安装路径的登录项，更新不会清除它。Mac 可以运行 `"/Applications/墨爪键盘猫.app/Contents/MacOS/InkPaw" --startup-status` 查看系统报告的登录项状态和自动下载开关。

桌宠启动至少一分钟后检查正式版，后续间隔约一天。默认自动下载，验证完成后显示独立的「软件更新」窗口。关闭自动下载后仍会定期检查，发现新版本时先询问。两端都可以立即安装并重启，也可以选择「退出应用时安装」。关闭窗口不会代替用户选择退出安装。

从菜单或「关于墨爪」手动检查时会显示当前进度、最新版本或具体错误，并允许重试。「跳过这个版本」只影响相同版本的后台提醒，手动检查仍能找回它。「稍后提醒」保留下一次定期提醒。

从 1.0.4 起，Mac 先检查 `https://inkpaw.wgpstudio.site/updates/appcast.xml`，Windows 先检查同目录的 `latest.json`，文件由官网 `/downloads/` 提供。传输失败时可转到 GitHub 备用源。签名或版本不符时停止。1.0.3 及更早版本仍经 GitHub 升级。

发布时传入 `--release-notes`，将专供应用内阅读的 Markdown 放入两端清单。没有附带正文时，客户端会按正式版本标签向对应公开仓库查询发布说明。正文仅用于显示，图片和链接都不会加载。

「下载独立安装包」仅在已验证的更新准备好时出现。用户点击后，由系统打开对应版本的官网或 GitHub 安装包直链。Mac 取 DMG，Windows 取当前用户的安装程序。网址和版本由原生宿主确定，设置页不能传入外部网址。这是可选的独立下载，不会消耗或替换已下载的自动更新。

- Mac 使用 [Sparkle](https://sparkle-project.org/documentation/)。应用先验证绑定包标识的签名清单，再检查安装包签名。准备完成后，选择「退出应用时安装」或「安装并重启应用」。只读目录或不支持的位置需要先把应用移入可写的「应用程序」目录。
- Windows x64 使用 [Tauri Updater](https://v2.tauri.app/plugin/updater/)。清单只允许官方仓库中版本号对应的固定文件名。下载安装程序后核对签名和签名内版本，重启取缓存、开始安装时再次验证。原便携包的首次升级会安装到当前用户目录，保留原便携目录。
- [GitHub 附件摘要](https://docs.github.com/en/rest/releases/assets)和 `SHA256SUMS` 方便用户自行核对下载内容。客户端另外验证更新签名。Windows 代码签名和 Apple 公证属于操作系统的发行认证流程，与应用内更新签名分开管理。

## 源码与公开下载可以分开

[GitHub 的 Release 权限](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)跟随仓库。发布私有源码时，可将安装包、更新清单、签名及校验文件放在单独的公开仓库。匿名客户端不能依赖私有附件，网站和应用里也不应放 GitHub 凭据。官网本身可单独部署，使用 GitHub Pages 时还须核对[仓库可见性与方案](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)。

在有独立发布仓库后，运行 `python3 tools/release_target.py --set OWNER/REPO`，再运行 `python3 tools/release_target.py --check`。命令只改本地源码，统一双端更新白名单、官网、反馈链接、清单生成器和包管理器模板，保留签名身份与公钥。请在目标仓库提供许可信息及反馈入口，重建两端和官网。官网使用独立 CDN 时，先切换仓库再配置镜像。

**已分发的旧客户端仍会查询打包时的地址。** 在转私有之前，需用旧公开地址分发指向新地址的过渡版，并给用户留出升级时间。若旧地址已不可访问，旧版本需先从官网手动升级一次。

## 构建与密钥

1. 同步 `Info.plist`、`companion/win/package.json` 及对应锁文件。正式版号为 `x.y.z`，且 Mac 的 `CFBundleVersion` 必须严格高于所有已分发的构建号。开发版另带 `-dev.构建号`。运行 `python3 tools/package-name.py` 核实。
2. `./build-mac.sh` 打包通用应用。构建脚本只展开与指定 SHA-256 一致的 Sparkle 2.11.0 归档，核对原生组件架构与嵌套签名。开发包使用本机签名身份。若采用 Developer ID 与公证，应在最终生成更新签名之前完成签名、公证与重新压包。
3. 使用仓库锁定的 Tauri CLI。在 `companion/win` 里运行 `npm ci`，随后回到仓库根目录。交叉构建需要 Rust Windows GNU 目标、llvm-mingw、NSIS 和 7-Zip。运行 `./build-windows.sh --setup` 构建便携 ZIP、安装程序与签名。打包器从单独目录读取可执行文件，防止安装版标记污染便携包。验证会提取安装程序中的实际文件，并用客户端公钥核对签名及版本。
4. 私钥保存在仓库外。默认本机目录为 `~/Library/Application Support/InkPawBuild/updates/`，目录权限应为 0700，文件为 0600。Mac 通过 `INKPAW_SPARKLE_KEY` 或 `sparkle.key` 选择 Sparkle 签名文件。Windows 通过 `TAURI_SIGNING_PRIVATE_KEY` 和 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`，或该目录中的 `tauri.key` 及 `tauri.pass` 读取签名材料。将签名材料安全备份，切勿随代码、日志或分发包上传。
5. 客户端公钥分别固定在 `Info.plist` 的 `SUPublicEDKey` 和 `companion/win/tauri.conf.json` 的 `plugins.updater.pubkey`。变更签名密钥前应制定并验证旧版迁移方案。已有安装包不接受不匹配的签名。

## 验证与发布

- `python3 tests/check-release-target.py` 在临时副本验证公开发行地址切换和回切。
- `node tests/update-dialog.cjs build/install-review` 检查五语、明暗主题、进度和 Markdown 渲染，并生成六张预览图。运行 `zsh tests/check-permission-guide.sh` 可验证临时应用的安装、回滚、权限浮条和独立更新窗口。
- `python3 tests/check-updates-mac.py` 在临时应用和回环服务中完成签名、下载、校验、替换、重启，检查错误签名、错误包标识、未发布和下载取消。使用临时标识与测试密钥。
- 在 `companion/win` 运行 `cargo test --locked`。真实安装程序验签单独随打包运行，也可设置 `INKPAW_NSIS` 为安装程序绝对路径后运行 `cargo test --locked -- --include-ignored`。Windows 安装、重启、便携版迁移和 SmartScreen 交互仍需在 Windows 真机复核。
- 在安装包齐备后运行 `python3 tests/check-packages.py` 验证实际生成的安装附件、资源一致性及客户端公钥，离线演练生成清单。演练只写临时目录。
- 正式版运行 `python3 tools/release_updates.py`，在本地生成 GitHub 附件目录 `release/vx.y.z/` 和官网更新清单目录 `release/site-vx.y.z/`，拒绝开发版本与重写同名目录。此命令不创建标签、不访问用户会话、不上传文件。

| 固定附件名 | 用途 |
| --- | --- |
| `InkPaw-macOS.dmg` | 官网首次安装，打开后拖到「应用程序」 |
| `InkPaw-macOS.zip` | 备用下载及已签名的 Sparkle 更新 |
| `InkPaw-Windows-x64-setup.exe`、`InkPaw-Windows-x64-setup.exe.sig` | Windows 安装程序与 Tauri 签名 |
| `InkPaw-Windows-x64.zip` | 便携下载 |
| `appcast.xml` | Sparkle 签名清单 |
| `latest.json` | Windows 更新清单，内嵌签名及版本化下载链接 |
| `SHA256SUMS` | 以上文件的 SHA-256 值 |

对照 [GitHub 发布验证说明](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/verify-release-integrity) 检查附件。在 `Seraph-WL/InkPaw` 的 `vx.y.z` Release 草稿中先上传所有文件，核对无误后再标记为最新正式版。只有正式版对外可见时，两个 `releases/latest/download/` 更新入口才会生效。官网同域下载还要完成独立站点切换和外网验证。若启用不可变发布，发现问题后发布一个更高版本。Homebrew 和 WinGet 模板分别填写 Mac ZIP 和 Windows 安装程序的哈希。
