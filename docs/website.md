# 墨爪官网

在仓库根目录使用 Node.js 22 构建。构建脚本会重新创建 `build/site/`，其中包含站点源码、经过校验的集市索引、预览所用的桌面场景脚本和墨爪 GLB，以及许可和来源说明。修改桌宠代码后重新构建即可同步。页面需要使用 HTTP 或 HTTPS 加载。

```sh
node tools/build-site.cjs
python3 -m http.server 8731 --bind 127.0.0.1 --directory build/site
```

打开 [本地官网](http://127.0.0.1:8731/)。首屏、放映厅、试搭台各自按可见性加载及暂停。网页只在试玩台可见时响应当前页面的物理按键位置，失焦释放。页面本地存储只用来记住主动选择的语言和配色。桌面客户端的预览仍然静音，网页的预览通过构建时写入的 `data-site-preview` 开启试玩和呼噜。

## 验收

```sh
node tools/validate-plaza.cjs
node tools/build-site.cjs
node tests/site-check.cjs build/site-review
```

测试需要 Playwright 和 Chromium。可用 `PLAYWRIGHT_MODULE` 指定 playwright-core 模块，用 `CHROME_PATH` 指定本机浏览器。测试使用临时回环端口和项目子路径，验证两种视口、两套主题、五种语言、真实模型与按键、三处舞台、集市和复制。Windows 识别通过浏览器平台信息模拟。

## 投稿

通过 GitHub Issue 模板提交预览。审核素材及授权后，将缩略图放进 `companion/web/portraits/`，向 `plaza/index.json` 追加卡片。只允许本地 PNG，最多 512 KiB，长宽均不超过 1024 像素。每张卡片应有唯一短码、desk 或 skin 分类、图片文件名和五语标题与简介。构建与 PR 校验限制文件路径、PNG 文件头、尺寸和元数据。图片版权及实际内容仍需人工审核。

当前展示的是示例设计和可复制的作品编号。桌面端尚未接入按短码导入。官网的配色模板只复制文本，不访问模型服务。

## 部署与双端发布

- GitHub Pages 选择 GitHub Actions 作为来源后，手动运行 Publish InkPaw website 工作流。Cloudflare Pages 使用构建命令 `node tools/build-site.cjs`，输出目录为 `build/site`。站内地址均为相对路径。
- 两个平台的安装按钮默认指向仓库 Releases 列表。发布时，将现有双端构建脚本生成的 ZIP 分别重命名为 `InkPaw-VERSION-macOS.zip` 与 `InkPaw-VERSION-Windows-x64.zip`，发布在 `vVERSION` 标签下。保留 Windows 压缩包内的 WebView2Loader.dll。
- 将 `packaging/homebrew/inkpaw.rb` 和 `packaging/winget/SeraphWL.InkPaw.yaml.in` 中的 REPLACE_VERSION 和 REPLACE_SHA256 替换为实际版本与相应压缩包的 SHA-256。将 WinGet 模板另存为 YAML。在各自平台验证安装与卸载，再发布到对应渠道。
- 在 `site/release.js` 中按平台填入已验证的镜像 HTTPS 地址和正式生效的安装命令。未配置的入口保持隐藏。
