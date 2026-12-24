# 墨爪官网

在仓库根目录使用 Node.js 22 和 Python 3.9+ 构建。构建脚本会重新创建 `build/site/`，其中包含站点源码、经过校验的配色索引、预览所用的桌面场景脚本和墨爪 GLB，以及许可和来源说明。修改桌宠代码后重新构建即可同步。页面需要使用 HTTP 或 HTTPS 加载。

```sh
node tools/build-site.cjs
python3 -m http.server 8731 --bind 127.0.0.1 --directory build/site
```

打开 [本地官网](http://127.0.0.1:8731/)。首屏、放映厅、试搭台和创作工坊各自按可见性加载及暂停。网页只在试玩台可见时响应当前页面的物理按键位置，失焦释放。页面本地存储只用来记住主动选择的语言和配色。桌面客户端的预览仍然静音，网页的预览通过构建时写入的 `data-site-preview` 开启试玩和呼噜。

### 试装本机包

正常构建使用公开发布地址。在 Mac 和 Windows 两端都打包并通过 `python3 tests/check-packages.py` 后，运行 `node tools/build-site.cjs --local-packages` 可生成专用的试装站。页底的「下载与安装」会标出版本号，四个附件和配套的 `SHA256SUMS` 只从本机站点下载。继续使用上面的回环地址。不带参数时只构建 GitHub 直链站。生产官网请使用下方正式镜像命令。

运行 `node tests/site-local-downloads.cjs` 可在临时本机端口逐个下载附件并校验实际文件。已安装对应 Playwright 浏览器时可指定 `INKPAW_BROWSERS=chromium,webkit,firefox`。要复验正在提供服务的试装站，设置 `INKPAW_INSTALL_URL=http://127.0.0.1:8731/`。工具只接受本机回环地址。

首屏自动推荐本机安装包，点击主按钮直接下载，浮动提示条提供页底安装引导。另一平台按钮会选中相应系统并跳到页底，顶部的「免费下载」也指向同一区域。iPad、手机、Linux 和无法确定的平台先选择目标电脑。切换系统或选择备用 ZIP 后，常驻的三步图示会同步更新。

## 五语文案

在 [中文源文件](../i18n/site.zh-CN.json) 修改文字。运行 `python3 tools/i18n.py plan` 查看待译项。配置和校对流程见[五语文案说明](localization.md)。构建只做离线检查。

## 官网实拍与配色

- 在项目根目录运行 `node tools/site-art.cjs`。它从 19 个角色的实际三维场景拍摄正面、侧面、按空格与侧睡。按空格时检查键帽已经按下，探头保持实际的边缘镜头。官网按需加载墨爪的 GLB，其他伙伴使用透明的实拍图。开发版内部的角色存档编号不会写入官网。
- 首屏和放映厅使用同一个桌宠预览协议。歌词来自本地示例，AI 按钮只驱动动作。案头印台复用桌宠模型，选字列表来自完整的 136 枚字库。手账与邮简用隔离示例数据分别生成五语分享图。仅重拍卡片可加 `--journal`，只拍桌面主题和自定义色卡可加 `--desks`。
- 「小书桌」展示内置 8 套绘本主题和 6 套经典主题。「配色工坊」展示官网限定的 4 至 6 套原创方案。编辑 [配色源文件](../i18n/plaza.zh-CN.json) 后执行五语同步、实拍和构建。校验会拒绝重复配色、与主题相同的颜色组、异常图片和未支持的款式。
- 用户可以直接试搭、编辑六色、保存海报、复制分享码或下载文件。拖入设置窗口的文件与键入的分享码共用 [InkDesk](../companion/web/inkdesk.js) 校验。模板只复制一段提示词，网站不代用户调用模型或上传配色。

## 验收

```sh
node tools/validate-plaza.cjs
node tools/build-site.cjs
node tests/site-check.cjs build/site-review
node tests/site-portability.cjs build/beta-review/palettes
node tests/site-resources.cjs
node tests/site-review.cjs
```

需要 Playwright 与 Chromium。可在 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指定本机工具。测试使用临时回环端口和项目子路径。下载测试拦截外部链接并返回模拟附件。跨端试搭测试把五种语言的全部分享码和文件导进桌面设置页，观察键鼠和杯子是否变色。验收入口在 `build/site-review/index.html`，有 1360 和 390 像素两档亮暗对照。

资源测试在真实 WebGL 场景中循环排字两轮，每轮遍历 136 枚活字，检查几何体、材质、纹理和文字画布的回收。还会分别让首屏和印台丢失、恢复 WebGL 上下文两次，验证首次恢复后不会失去控制。

### 离线合订校样

完成上面的截图后再执行以下命令。默认使用源码中的桌面场景，设置 `INKPAW_TEST_WEB` 可切换到实际安装包。

```sh
node tests/settings-review.cjs
node tests/voice-review.cjs
INKPAW_GPU_REPORT=build/beta-review node tests/figure-resources.cjs
node tools/sprint-review.cjs
node tests/site-gallery.cjs
```

打开 `build/beta-review/index.html` 可切换明暗、查看五语台词、导出五套配色，并按角色核验三轮 Three.js 计数。分享时请一并保留同级的 `site-review` 和 `settings-review` 目录。更新进度及待安装状态使用模拟数据。

## 部署

[生产官网](https://inkpaw.wgpstudio.site/) 使用 `node tools/build-site.cjs --release-packages` 从已签名的 `release/vX.Y.Z/` 制作同域下载站。命令核对每个原始附件的 SHA-256，按版本命名，输出当前版本的四个安装文件及配套下载清单。首页、备用链接、无脚本入口都从同一个目录取文件。官网不再保留旧直链。旧版和应用内更新使用 GitHub Releases 的固定附件名。每次发布按[发布手册](product-release.md)在独立目录验收，再整站切换。

### 其他托管方式

- GitHub Pages 选择 GitHub Actions 作为来源后，手动运行 Publish InkPaw website 工作流。Cloudflare Pages 使用构建命令 `node tools/build-site.cjs`，输出目录为 `build/site`。站内地址均为相对路径。
- 不带参数构建时，首屏使用 GitHub 最新公开正式版的固定附件名。macOS 主推通用拖拽安装 DMG，备用 ZIP 也供 Sparkle 更新使用。Windows 主按钮对应当前用户安装向导，同时提供便携 ZIP。检查更新、校验清单和包管理器模板的约定见[版本发布说明](updates.md)。在公开发布之前，GitHub 下载源可能返回 404。
- 在 `site/release.js` 中按平台填入已验证的镜像 HTTPS 地址和正式生效的安装命令。未配置的入口保持隐藏。可直接替换各平台的 `url`，跨域下载需返回 `Content-Disposition: attachment`。更换域名后重新构建以更新内容安全策略。
