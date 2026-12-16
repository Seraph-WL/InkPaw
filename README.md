# 墨爪键盘猫

墨爪是一只坐在键盘后面的黑白桌宠。默认跟随你左右手的打字节奏。选择「精确键位」后，你按下哪个键，它就伸爪拍哪颗键帽，按空格时改用尾巴。移动鼠标，它会转头追着指针看，把爪子搭到小鼠标上。桌宠使用本地插画，支持 macOS 和 Windows。

![墨爪伸爪按键的插画](docs/images/inkpaw.png)

当前开发版为 `0.9.0-dev.44`，首个正式版计划为 `1.0.0`。墨爪使用全身 Blender 骨骼模型，运行时从本机加载。

可以在 Blender 中打开[墨爪源模型](assets/blender/inkpaw-full.blend)调整网格、骨骼、表情和贴图。桌宠使用[导出的 GLB](companion/web/pet-art/inkpaw-full.glb)。选择墨爪时才读取这个二进制文件。重新导出后，运行 `python3 tests/full-figure-review/check-export.py` 检查面数、骨骼、表情与内嵌的 1024 × 1024 贴图。

选中墨爪后，打开「设置 → 脾气与专注 → 试试看」，可以让它侧耳倾听、抬起左爪、抬头仰望或卷尾轻摆。打字会打断演示，前爪接着去落键。[桌宠动作录像](docs/images/review/volume/desktop-actions.mp4)

建模沿用原画正面，侧面与背面参考[三视图](assets/pose-sources/inkpaw-turnaround.png)。打开源模型，在大纲视图中显示 `Model guides • front, side, back` 集合即可对齐参考。四个动作保存在 Blender 的 Action Editor 中。要把动作修改保留到下次构建，请编辑[动作关键帧](tools/inkpaw_actions.py)并运行[模型构建脚本](tools/build-inkpaw-full.py)。它会重新生成源模型，把同一套动作写入 GLB 骨架的 `inkpawActions` 属性，供桌宠和设置预览播放。

浏览器调试可在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory companion/web`，然后打开 `http://127.0.0.1:8000/index.html?dev`。macOS 面板和设置预览由 WKURLSchemeHandler 读取包内唯一的 GLB，Windows 使用应用自身的资源地址。独立 WebKit 性能探针可用 `tests/run-wk-scene.sh tests/desk-perf-wk.swift companion/web/index.html` 启动。

其他使用 Playwright 的本地录制脚本可在单独的 Node 进程使用 `NODE_OPTIONS="--require=$PWD/tests/chromium-file-scene.cjs"`。测试适配器仅向本地页面提供当前模型文件。`PLAYWRIGHT_MODULE` 可指定录制脚本使用的 Playwright 安装，`INKPAW_TEST_WEB` 可指向待测版本的 `companion/web`。

## 第一次使用

**Mac。** 支持 macOS 13 及以上的 Apple 芯片和 Intel 电脑。打开「墨爪键盘猫.app」，点击菜单栏的爪印打开设置。要让它在你使用其他应用时也跟着打字，从「系统与连接」打开「输入监控」，授权正在运行的这份墨爪，再按系统提示重新打开。

**Windows。** 在已安装 Microsoft Edge WebView2 Runtime 的 Windows 10 或 11 x64 电脑上，将压缩包完整解压，双击 `InkPaw.exe`。同目录的 `WebView2Loader.dll` 需要一起保留。点击托盘里的爪印打开设置。

按住宠物的身体可以拖动，在桌面预览下方可以调大小。开启「鼠标穿透」后，点击会落到下层窗口，宠物继续响应键鼠。按住 Option（Mac）或 Alt（Windows）可以临时操作宠物。

## 角色与互动

- **选宠。** 在「我的伙伴」里点全身卡片即可切换。内置 17 款猫、英国可卡犬和蓝色大肥鱼，共 19 款。可以同时放多只宠物，也可以导入自己的角色。[自定义形象指南](companion/web/pet-templates/自定义形象指南.md)
- **打字与用鼠标。** 精确模式下墨爪落爪时，按到的键帽变成浅绿色，键名从对应位置飘起。开启「隐藏按键提示」后只显示键帽变色。轻点桌宠画面里的键帽或鼠标也可以让墨爪跟着拍一下，拖动则移动窗口。
- **叫醒墨爪。** 趴桌、趴键盘或侧睡时，按键、点击、移动鼠标或滚动滚轮都会让墨爪起身。起身时敲下的首键会等它坐稳再拍。休息提醒期间继续用键鼠会推迟提醒。
- **摸头与休息。** 摸头会眯眼，摸久了可能不耐烦。墨爪默认在键盘后方的桌面休息和侧睡。在「脾气与专注」里把「睡多久后霸占键盘」设为大于 0 的分钟数，墨爪睡到指定时间后就会把前爪搭在键盘上。
- **商店。** 在「墨爪杂货铺」用本地陪伴奖励兑换食物、玩具、衣饰或摆件。装饰可以先试戴，猫和狗分别有适合自己的食物及玩具。

## 桌面与工具

「桌面工坊 → 主题键鼠套装」提供跟随系统以及 61、68、84、87、98、104、108 键布局。键帽面向宠物。六套桌面主题可以整套应用，也能分别更换键盘、鼠标、杯子和摆件。支持导入本机图片，自定义键盘、鼠标或番茄钟外观。

在「留影与手账」可以指定姿势拍 PNG、录制三秒 GIF，或导出包含外观、自定义素材和可选陪伴记录的备份，再到另一台设备导入。「系统与连接」提供简体中文、繁體中文、英文、日文、한국어五种界面语言，以及 OBS、好友联机和 AI 伙伴设置。

## 陪伴与专注

- **输入隐私**　在「系统与连接 → 常规与权限」选择节奏反馈、精确键位或暂停。节奏模式只把左右分区和节拍传给桌宠。暂停会停止键鼠监听并让窗口穿透。通过托盘或快捷键切换暂停与恢复，Mac 用 `Control + Option + P`，Windows 用 `Ctrl + Alt + P`。若快捷键冲突，请使用托盘。
- **密码输入**　系统报告安全输入或密码控件时，墨爪捂眼、清除键名并停止响应键鼠。自定义密码框可能无法识别，检测也有延迟。输入敏感内容前建议主动暂停。
- **听歌陪伴**　在「脾气与专注」开启，可分别关闭耳机和歌名。Mac 使用支持的播放器通知和播放状态，Windows 使用系统媒体会话。只读取播放信息，不用麦克风，不录音。晃动使用动画节拍。播放器没有提供状态时，墨爪可能无法跟随。
- **一句话目标**　在「脾气与专注」填写目标再开启番茄钟。本轮目标显示在桌宠计时旁，完成后记入手账。分享手账或含记录的备份前，请检查目标内容。
- **编程伴侣**　在「系统与连接 → AI 伙伴」开启本机状态接收，使用 Node.js 和应用附带的脚本复制 [Claude Code、Codex 或 Cursor 的 Hook / MCP 配置](packages/inkpaw-mcp/README.md)。模拟敲键不计入按键数与小鱼干。请保密配置中的本机令牌，关闭联动即可撤销。

## 隐私与网络

日常桌宠可离线使用。键鼠事件只用于驱动当前动作，应用不会读取输入法文本、剪贴板或保存按键顺序。「今日陪伴手账」在本机保留最近 35 天的按键次数、抚摸时长、睡眠时长等汇总。OBS 启用后仅监听本机地址。好友联机由用户主动配对，AI 伙伴只向配置的服务发送在专用对话框提交的内容。

## 从源码构建

- **macOS 通用包。** 安装 Xcode 命令行工具、OpenSSL 和 rcodesign，在仓库根目录运行 `./build-mac.sh`。本机预览运行 `./build-mac.sh --preview`，然后打开 `build/review/墨爪键盘猫.app`。预览和通用包共用签名身份，以便系统在更新后识别原有的输入监控授权。默认本地签名密钥保存在用户目录 `~/Library/Application Support/InkPawBuild/`。
- **Windows x64 包。** 在 Mac 上安装 Rust 的 `x86_64-pc-windows-gnu` 目标，将 llvm-mingw 的 `x86_64-w64-mingw32` 工具加入 PATH，再运行 `./build-windows.sh`。两个平台的开发包均输出到 `build/development/`。
- **验证。** `./tests/check-mac.sh` 检查 Mac 原生窗口与穿透。`node tests/scene-check.cjs` 检查键位落爪、唤醒、摸头等场景交互；需要 Playwright 和 Chromium，可通过 `PLAYWRIGHT_MODULE` 与 `CHROME_PATH` 指定安装位置。Windows 的全局输入与窗口行为仍待真机验证。

## 许可与来源

Seraph-WL 自有的项目代码采用 PolyForm Noncommercial 1.0.0。第三方依赖、社区捏猫参数和角色参考形象的来源另列于随包说明。[代码许可](LICENSE) · [素材与依赖来源](companion/NOTICE.txt)

## 官网与在线试玩

在仓库根目录运行 `node tools/build-site.cjs` 生成静态站点。参见[本地预览、验收、集市投稿与双端发布](docs/website.md)。
