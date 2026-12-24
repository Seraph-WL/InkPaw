# 墨爪键盘猫

墨爪是一只坐在键盘后面的黑白桌宠。默认跟随你左右手的打字节奏。选择「精确键位」后，你按下哪个键，它就伸爪拍哪颗键帽，按空格时改用尾巴。移动鼠标，它会转头追着指针看，把爪子搭到小鼠标上。角色采用绘本风格的 3D 模型，支持 macOS 和 Windows。

![墨爪伸爪按键的插画](docs/images/inkpaw.png)

在[墨爪官网](https://inkpaw.wgpstudio.site/)下载最新正式版。内置 [19 个全身 Blender 角色](docs/images/review/cast/README.md)，每个桌宠窗口按需读取当前角色的模型。

在设置右侧「活态桌面预览 → 更多互动动作」可以试播 41 个动作，包括敲键、握鼠、趴睡、洗脸、喝水和进食。预览独立播放，桌面上的伙伴可以继续回应你的键鼠操作。想对照角色原画，或从侧面和背面逐帧看动作，可以生成[离线动作册](#离线动作册)。

## 第一次使用

新安装的主窗口会邀请你敲三下键盘，回敲后送出一枚「初」。摸摸头就能给伙伴起名。随时可点「跳过」。赠字会点亮图鉴，三个按键仍正常计入进度。已有桌宠记录的设备升级后直接回到桌面。

**Mac（macOS 13 或更新版本）**　双击 `InkPaw-macOS.dmg`，把「墨爪键盘猫」拖进右侧「应用程序」，从那里打开。Apple 芯片和 Intel 电脑使用同一个包。若从应用程序目录外打开，可以点「一键移入应用程序」。墨爪会验证副本，再从安装位置启动。

想让伙伴跟着敲键时，可从初见引导或「系统与连接 → 常规与权限」直达「输入监控」。列表里已有墨爪时，打开它旁边的开关即可。找不到时，点列表左下角的「＋」并按提示验证身份。将整条悬浮提示拖进弹出的文件选择器，或从「应用程序」选择墨爪，点「添加」并开启开关。若系统要求重启，请按提示重新打开墨爪。可以随时跳过。[Apple 的输入监控说明](https://support.apple.com/zh-cn/guide/mac-help/mchl4cedafb6/mac)

**Windows 10 / 11 x64**　双击 `InkPaw-Windows-x64-setup.exe`，按向导安装到当前用户目录。便携版请完整解压 ZIP 并保留同目录的文件，再双击 `InkPaw.exe`。桌面显示使用 Microsoft Edge WebView2 Runtime。

在 Mac 菜单栏或 Windows 托盘点击爪印即可打开设置。

按住宠物的身体可以拖动，在桌面预览下方可以调大小。拖到屏幕左右边缘松开，伙伴会扒住屏边探出约 64 像素，动画降至每秒最多 15 帧。鼠标停在脑袋上会再探出一点。单击、向内拖动或在菜单选「回到桌面」即可恢复。在「桌面工坊 → 窗口与穿透」可以选择其他应用全屏时隐藏或改为探头。

开启「鼠标穿透」后，点击会落到下层窗口，宠物继续响应键鼠。按住 Option（Mac）或 Alt（Windows）可以临时操作宠物。

## 角色与互动

- **选宠。** 在「我的伙伴」里点全身卡片即可切换。内置 17 款猫、英国可卡犬和蓝色大肥鱼，共 19 款。在「多猫陪伴」选择 1 到 3 只。外观细节可以改眼睛颜色、项圈和节日装扮。衣饰在「墨爪杂货铺」试穿或换下，也能编辑并收藏自定义伙伴。换设备时用「留影与手账」里的完整桌面存档迁移。
- **穿衣与配饰。** 在「墨爪杂货铺 → 衣服头饰」试穿暖冬麻花针织毛衣（18 枚）和明黄连帽小雨衣（20 枚）。衣着、领口、帽子和发夹分别选择。手动选择优先，节日填补空位。高领雨衣会收起颈饰，摘下耳机后帽子和发夹会归位。蓝色大肥鱼换整套裙装和鞋色，项圈颜色用于领结小饰物，点「原装」恢复蓝白女仆裙。
- **打字与用鼠标。** 精确模式下墨爪落爪时，按到的键帽变成浅绿色，键名从对应位置飘起。开启「隐藏按键提示」后只显示键帽变色。轻点桌宠画面里的键帽或鼠标也可以让墨爪跟着拍一下，拖动则移动窗口。
- **叫醒墨爪。** 趴桌、趴键盘或侧睡时，按键、点击、移动鼠标或滚动滚轮都会让墨爪起身。起身时敲下的首键会等它坐稳再拍。休息提醒期间继续用键鼠会推迟提醒。
- **摸头与休息。** 摸头会眯眼，摸久了可能不耐烦。墨爪默认在键盘后方的桌面休息和侧睡。在「脾气与专注」里把「睡多久后霸占键盘」设为大于 0 的分钟数，墨爪睡到指定时间后就会把前爪搭在键盘上。
- **商店。** 在「墨爪杂货铺」用活字换取零食、玩具、衣饰或摆件。装饰可以先试戴，食物和玩具按当前伙伴显示。

## 桌面与工具

「桌面工坊 → 主题键鼠套装」提供跟随系统以及 61、68、84、87、98、104、108 键布局。键帽面向宠物。十四套「精选案头套装」可以整套应用。下方「桌面主题」提供九种独立配色和自定义配色。展开「单件混搭与自定义图案」可单独更换键盘材质、鼠标造型和番茄钟外观，导入本机图案，或选择键鼠、跟随手柄和常驻手柄。杯子和摆件在「杯子与摆件」更换。

「声音与触感」里的键盘音量、呼噜音量随对应的声音控件启用。关闭时保留上次的音量。在「窗口与穿透」把穿透时悬停不透明度设为 100%，指针经过时就不会变淡。番茄钟大小在「脾气与专注 → 睡眠与番茄钟」调整。

「墨爪杂货铺 → 主题系列」有桂月夜、鱼灯巷、樱吹雪、雪松邮局、夏日汽水铺、万圣南瓜屋、复古咖啡馆、深海研究所。点主题试搭整套，点一件只试这一件。键盘、鼠标和杯子免费，每套另用 36 枚活字一次换取饰品、听歌耳机和互动摆件，全年都能换。可在「我的收藏」里重新搭配。点游鱼花灯开关灯，点雪景球看雪落，望月灯会在本地夜晚亮起。

在「留影与手账」可以指定姿势拍 PNG、录制三秒 GIF，或导出包含外观、自定义素材和可选陪伴记录的备份，再到另一台设备导入。「系统与连接」提供简体中文、繁體中文、英文、日文、한국어五种界面语言，以及 OBS、好友联机和 AI 伙伴设置。

## 陪伴与专注

- **输入隐私**　在「系统与连接 → 常规与权限」选择节奏反馈、精确键位或暂停。选中「精确键位」后可以开启「隐藏按键提示」。节奏模式只把左右分区和节拍传给桌宠。暂停会停止键鼠监听并让窗口穿透。通过托盘或快捷键切换暂停与恢复，Mac 用 `Control + Option + P`，Windows 用 `Ctrl + Alt + P`。若快捷键冲突，请使用托盘。
- **密码输入**　系统报告安全输入或密码控件时，墨爪捂眼、清除键名并停止响应键鼠。自定义密码框可能无法识别，检测也有延迟。输入敏感内容前建议主动暂停。
- **听歌陪伴**　在「脾气与专注」开启听歌陪伴，选择「只飘音符」「切歌曲名」（默认）或「实时歌词」。点「预览听歌动作」可用内置示例试播。Mac 使用播放器通知，Windows 使用系统媒体会话。节拍由本地动画生成，不使用麦克风。耳机可单独关闭，也可在「墨爪杂货铺」[试戴 12 款耳机](docs/images/review/music-motion/README.md)。
- **性格与习惯**　可以选择随和、高冷、粘人、急性子或机灵，再用「日常互动偏好」决定是否允许烦躁时捶桌与摔键盘、快速晃鼠标时张望、只用鼠标时主动找你。性格切换可撤销。16 个日常场景共 80 句本地短语，五种语言逐句最多 14 个字符。换衣、换耳机和进食只改变下一次日常气泡的话题。平时的闲聊单独计时，选词和换装不会提前下次提醒。专注时收起闲聊和深夜催睡。每周邮简沿用同一套性格。
- **一句话目标**　在「脾气与专注」填写目标再开启番茄钟。本轮目标显示在桌宠计时旁，完成后记入手账。分享手账或含记录的备份前，请检查目标内容。
- **墨爪杂货铺**　每敲满 300 键收进 1 枚活字。每天首次完成专注、起身休息和对眨眼，分别收进 2、1、1 枚。136 个字面从本地字库随机选出，与实际按键内容和键位无关。所有伙伴共用活字，换取物品后已点亮的字仍在图鉴里。猫咪吃小鱼干或鲑鱼肉泥，狗狗吃骨头饼干或鸡肉脆粒，鲸鱼伙伴吃磷虾干。
- **案头活字印台**　展开杂货铺的「今日字盘」，点选已收进的单字，再点「摆上桌角」。最多排三枚，取下不消耗活字。点印台可以压印，每敲满 300 键时铜边会亮一下。
- **每周陪伴邮简**　从「留影与手账」进入手账，在顶部切换「今日日报」和「本周邮简」。每周五当地时间 17 点后，或累计相伴满 7、30、100 天时，桌角会出现一封信。点击查看本周敲键次数、最忙时段、专注次数、本周主字和伙伴的评语。可保存分享图。日报在节气当天加朱红竖印，以北京时间编排节气日期，运行时按手账的本地日历日期离线盖印。[紫金山天文台 2026、2027 年日历资料](https://pmo.cas.cn/xwdt2019/kpdt2019/202203/t20220309_6386774.html)覆盖到 2028 年 2 月，已逐项核对这 52 个日期。五年完整日期同时对照[香港天文台历表](https://www.hko.gov.hk/tc/gts/time/conversion.htm)。
- **编程伴侣**　在「系统与连接 → AI 伙伴」打开本机接收，为想连接的开发工具打开开关。可同时选择多款，无需配置模型、API 密钥或另装 Node.js。根据工具提示确认信任后开始一次任务。墨爪会戴眼镜思考、敲杯等确认、歪镜提示异常、完工撒花。模拟敲键不计入统计。[支持的 19 款工具与移除办法](packages/inkpaw-connect/README.md) · [手动配置和 MCP](packages/inkpaw-mcp/README.md)

## 版本与更新

「系统与连接 → 常规与权限」中的「登录后自动启动墨爪」和「自动下载并安装更新」默认开启，两者可分别关闭。已安装的分发版会在首次启动时登记登录项。首次登记失败会重试，等待系统批准时会提示。手动关闭后不会在下次启动或升级时重新登记。若 Mac 标为等待批准，在这张卡片里可直接进入系统登录项设置。

从菜单或「系统与连接 → 常规与权限 → 关于墨爪」点击「检查更新」即可打开独立窗口，查看更新日志与下载进度。默认每天检查并自动下载。关闭自动下载后，仍会检查并提醒，有你的确认才下载。验证通过后可立即安装并重启，或选择退出应用时安装。跳过某一版后，手动检查仍可找回。

从 1.0.4 起，更新优先通过墨爪官网检查和下载，遇到网络故障可自动尝试 GitHub Releases。更新请求不发送陪伴手账、键鼠输入、音乐或对话内容。未发布正式版时显示「暂无公开的正式版」。旧版首次切换到带更新器的版本仍需安装一次。

## 隐私与网络

听歌陪伴的音符和曲名模式完全离线。仅「实时歌词」会将当前歌名与歌手发往 LRCLIB，最多在内存中暂存 80 首。查询超时、无同步歌词或纯音乐时显示曲名。Mac 可授权读取 Apple Music 或 Spotify 的进度。仅提供切歌通知时从通知开始计时，跳转进度后可能有偏差。安全输入、睡眠、OBS、拍照和录制动图时隐藏铭牌。

日常桌宠可离线使用。键鼠事件只用于驱动当前动作，应用不会读取输入法文本、剪贴板或保存按键顺序。手账在本机保留最近 35 天的敲键次数、每小时计数、活字频次、抚摸时长和睡眠时长等汇总。里程碑只需记录最先相伴的 100 个不同日期。初见时填写的昵称保存在本地，邮简分享图不带昵称或专注目标。OBS 启用后仅监听本机地址。好友联机由用户主动配对，AI 伙伴只向配置的服务发送在专用对话框提交的内容。

## 从源码构建

发版、官网同域直下、签名校验和回滚参见[多产品发布手册](docs/product-release.md)。改图标时只编辑 `assets/inkpaw-icon-master.svg`，再运行 `./tools/icons.sh` 同步所有派生资源。

- **macOS 通用包。** 安装 Xcode 命令行工具、OpenSSL、rcodesign 和 Rust，用 `rustup target add aarch64-apple-darwin x86_64-apple-darwin` 准备本机接入程序的双架构标准库。在仓库根目录运行 `./build-mac.sh`。首次构建会校验固定版本 Sparkle 和 DMG 排版依赖，输出拖拽安装用的 DMG 及更新用的 ZIP。本机预览运行 `./build-mac.sh --preview`，然后打开 `build/review/墨爪键盘猫.app`。预览和通用包共用签名身份，以便系统在更新后识别原有的输入监控授权。默认本地签名密钥保存在用户目录 `~/Library/Application Support/InkPawBuild/`。
  打包时会静态检查主程序的 arm64 和 x86_64 两种架构，以及包内各个原生组件的 arm64 支持。可用 `python3 tools/check-mac-architectures.py /Applications/墨爪键盘猫.app` 复查已安装的包。在 Apple 芯片上按原生架构运行截图测试，强制用 Intel 架构启动会触发 [Rosetta 兼容性提示](https://support.apple.com/zh-cn/102527)。
- **Windows x64 包。** 在 Mac 上安装 Rust 的 `x86_64-pc-windows-gnu` 目标，将 llvm-mingw 的 `x86_64-w64-mingw32` 工具加入 PATH，再运行 `./build-windows.sh`。两个平台的开发包均输出到 `build/development/`。生成安装程序与更新签名使用 `./build-windows.sh --setup`。参见[签名、测试及正式版附件](docs/updates.md)。
- **验证。** `./tests/check-mac.sh` 静态检查打包脚本能否拦下缺少架构的主程序及嵌套插件，再检查 Mac 原生窗口与穿透。`node tests/scene-check.cjs` 检查键位落爪、唤醒、摸头等场景交互。需要 Playwright 和 Chromium，可通过 `PLAYWRIGHT_MODULE` 与 `CHROME_PATH` 指定安装位置。Windows 的全局输入与窗口行为仍待真机验证。

## 角色建模与动作

可以在 Blender 中打开[墨爪源模型](assets/blender/inkpaw-full.blend)调整网格、骨骼、表情和贴图。桌宠使用[导出的 GLB](companion/web/pet-art/inkpaw-full.glb)。选择墨爪时才读取这个二进制文件。重新导出后，运行 `python3 tests/full-figure-review/check-export.py` 检查面数、骨骼、表情与内嵌的 1024 × 1024 贴图。

建模沿用原画正面，侧面与背面参考[三视图](assets/pose-sources/inkpaw-turnaround.png)。打开源模型，在大纲视图中显示 `Model guides • front, side, back` 集合即可对齐参考。四个动作保存在 Blender 的 Action Editor 中。要把动作修改保留到下次构建，请编辑[动作关键帧](tools/inkpaw_actions.py)并运行[模型构建脚本](tools/build-inkpaw-full.py)。它会重新生成源模型，把同一套动作写入 GLB 骨架的 `inkpawActions` 属性，供桌宠和设置预览播放。

其余 16 只猫的[源模型](assets/blender/breeds)共用猫骨架，每只都有单独的头部、身体轮廓和毛色图集。金渐层和银渐层的编号是 `golden` 和 `shaded`，美短银虎斑为 `silver`。可卡犬有单独的[长耳、口鼻和尾巴](assets/blender/spaniel.blend)，蓝色大肥鱼使用[蓝发、双手和鲸尾的独立模型](assets/blender/)。它们的[模型文件](companion/web/pet-art/figures)和颜色编辑用的遮罩分开存放。原装角色只加载 GLB，改色时再读取相应遮罩。

在装有 `bpy`、NumPy 和 Pillow 的环境中，可用以下命令重建其他角色。猫的两条命令也可以带上要更新的角色编号，例如 `python3 tools/build-cat-breeds.py golden shaded`。

```sh
python3 tools/build-cat-breeds.py
python3 tools/bake-breed-pigments.py
python3 tools/build-inkpaw-spaniel.py
python3 tools/build-inkpaw-blue.py
```

修改腮毛、花纹或毛色分区后，运行 `python3 tools/bake-breed-pigments.py --check` 可逐像素核对 16 只品种猫的改色贴图。检查只报告缺失或过期的角色，不写入贴图。按输出的编号重建即可，例如 `python3 tools/bake-breed-pigments.py ragdoll maine`。

### 原画与镜头

17 只猫按圆脸宽胸、修长、长毛披肩、古画厚身四组调整端坐体态。[坐姿参数](tools/inkpaw_coat.py)随网格写入模型。布偶、缅因、狸奴和金狸奴的毛束接在腮边、颈肩和后腿上，会跟着同一副骨架活动。桌面镜头使用 28° 垂直视场、25° 俯角和 17.92 的距离。为了保持键盘占屏比例，构图框取完整画幅中央的一半，框内垂直视场约 14.2°。调试用的 `?cam=` 仍按单个构图框设置。

加粗布偶或缅因的尾巴后，窄窗口会为尾尖和外侧白边预留空间。在 360 × 368 的窗口里，画面最多向左移 3.8 像素。整个动作期间，机位和比例保持固定。用 `node tests/viewport-proportions.cjs` 检查 360、328 和 270 像素宽窗口里的转身、甩尾接空格及切回默认体型后的构图。

运行 `node tests/full-figure-review/cast.cjs` 可以从桌宠场景拍摄原画对照。打开 `build/cast-review/` 下的 `cast-1.png` 至 `cast-4.png` 查看 19 个角色，`views-1.png` 至 `views-4.png` 另有七个转面角度。`faces.png` 中 16 只品种猫按双瞳间距对齐。布偶和缅因在这张图是 07、08，在全员图是 14、15。

`aligned.png` 将 19 位伙伴的原画左半张脸和 3D 右半张脸拼在一起。每组只按两眼的中点和间距平移、等比缩放，保留原画中的头部倾斜。比较脸宽、耳高和下巴时，可以从两眼向外看。

拍完带 `--before` 的图册后，用 `python3 tests/full-figure-review/measure-portraits.py > build/cast-review/portraits.json` 复测头部轮廓。这个脚本使用 Pillow 和 NumPy。所有距离以该图的双瞳间距为单位。`top` 和 `forehead` 分别量到最高点和额心，`eyes`、`cheeks`、`jaw`、`neck` 分别量过瞳心以及向下 0.37、0.66、0.97 个瞳距处的轮廓宽度。原画的贴纸白边也包含在轮廓内。总表对 17 只猫逐项取绝对误差的平均值，保留可卡犬和大肥鱼各自的单独数据。

`species.png` 并排展示墨爪、英国可卡犬和大肥鱼的蹭脸、喝水、哈欠和入睡。喝水时从连续帧里选取猫狗舌尖碰到水面、或大肥鱼把杯口送到唇边的时刻。每格按轮廓等比排版。要检查同一角色在动作中的体积变化，请用下方的四视角回放。

拍摄时会检查当前版猫狗两只前爪的分趾线。猫的两条线要沿爪背跨过贴图接缝，可卡犬的三条线要对准脚背趾缝。加上 `--wear` 还会生成 `wear-1.png` 和 `wear-2.png`。每行前三张从同一听歌时刻取景，可以顺着耳罩、头带和肩缝检查穿戴。后两张单独试戴头饰、穿格纹领按 F。`paws.png` 从同一批实拍按原始像素截取前爪和手指，方便查看分趾线。设置 `INKPAW_TEST_WEB` 可改拍安装包内的渲染器和模型，原画仍取自项目里的 `companion/web/pet-art/`。

如有上版完整的 `companion/web` 目录，可用以下命令生成 `before-after.png`、长毛头颈特写 `longhair.png`、深色桌面对照 `desktop-dark.png` 和可拖动分界线的 `compare.html`。深色桌面图将 19 组新旧截图放在同一深色背景上，保留透明边缘和完整桌面取景。普通机位的新旧截图共用同一裁切范围与倍率，方便看出实际身高与脸宽的变化。

选「原画与旧版」或「原画与新版」会按双瞳中点和间距对齐脸部。例如打开 `compare.html#ragdoll/aligned`，放大到 2×，拖到下巴，再切换到「原画与旧版」。原画和分割线会停在原位，方便比较腮毛与围脖的衔接。打开网页时请保留旁边的 `renders` 目录。

19 位角色还可以切换头颈近景和转身时刻。打开 `compare.html#ragdoll/profile`，在「头颈正面」「斜侧 43°」「侧面 90°」间切换，观察腮下与颈肩的衔接。打开 `compare.html#maine/step` 看转身时的腰背、后腿与尾根。每组三张都保留相同的倍率和拖动位置。拍摄两版时，动作时钟、摆尾起点和随机序列相同。试穿放在成对拍摄之后。

```sh
node tests/full-figure-review/cast.cjs --before "$PREVIOUS_WEB"
node tests/full-figure-review/album/compare.cjs build/cast-review
node tests/full-figure-review/album/check-compare.cjs build/cast-review
```

`stance.png` 把 17 只猫静坐时的胸口、后腿和前爪按同一窗口原尺寸截出。胸高从前爪着地处量到胸骨，耳尖位置不计入高度。上胯宽度和两腕内侧间隙各取模型上 20 个水平截面的平均值。图里的变化量来自拍摄这一帧的骨骼和网格，呼吸会使胸高略有起伏。

用 `--before` 还会生成 `rest-1.png` 至 `rest-4.png`。每行的八张实拍共用裁切和倍率。入睡的 90° 侧面和 180° 背面取自同一帧，切换机位时角色和尾巴都保持原位。在 `compare.html#inkpaw/pillow` 放大到 2× 并拖到后腿，再点「入睡背面」，可以保留放大倍率和拖动位置。其他三个入口分别是 `loaf`、`haunch` 和 `curl`。

### 动作检查

用 `node tests/figure-loading.cjs` 验证按需加载、切换后关闭旧贴图、改色后恢复原色和解码失败时的处理。用 `node tests/inkpaw-sleep-motion.cjs --all` 检查猫狗的头部支撑，再加 `--sizes` 可逐帧检查 17 只猫在不同体宽和尾围下的胸口、手腕和后腿接触。布偶与缅因还会单独交叉调整两项尺寸。脚本从尾巴的实际毛面测量桌面间隙，覆盖趴下、枕爪、趴键盘、翻身中途和蜷睡后唤醒。用 `node tests/tail-handoff.cjs` 检查 19 个角色在起身、拍桌及进食时收到空格的响应。

另用 `node tests/inkpaw-sleep-motion.cjs --all --sizes --roll-rates` 专门复查翻身时的尾根。17 只猫各试默认体型和六种体宽、尾围组合，在 24、30、60、120 Hz 下分别于翻身中途和枕爪侧睡后按 G 唤醒。体宽调至最大、尾围调至最小时，还会在 120 Hz 下连续检查翻身前的 8 秒，捕捉呼吸和摆尾时尾毛短暂穿过后腿的情况。逐帧检查尾毛与躯干、四肢的交界，并验证翻身进度与唤醒结果。

用 `node tests/inkpaw-blush.cjs` 检查 17 只猫和可卡犬的腮红。在同一头部网格上分别开关腮红，对比正面、左右侧面和背面的实际渲染像素，确认两边都有颜色，耳根和后脑没有粉色拖带。

用 `node tests/pet-motion-alignment.cjs` 检查 17 只猫在两种窗口尺寸下的眼神跟随。用 `node tests/inkpaw-iris-depth.cjs` 将暹罗眼睛从 0.80 倍调到 1.30 倍，在同一机位分别渲染虹膜与全脸，核对五个注视方向的蓝色虹膜有没有被眼窝或面皮遮掉。

用 `node tests/anger-placement.cjs` 检查五种窗口下的气泡和表情。布偶、缅因转身时，气泡会借用尾尖旁的空位。测试逐帧检查文字大小、位置和被遮住的像素，也会在 144 和 324 像素宽的窗口复查最大体宽和尾围下的日文气泡。

用 `node tests/inkpaw-cloth.cjs` 检查 17 只猫与可卡犬穿围裙、水手服时的肩部贴合。沿 13 条线检查端坐、转身、洗脸、伸展、趴下、趴键盘、枕爪和侧睡时的布面，捕捉肩缝旁边的折回。另用 `node tests/scene-fitting.cjs` 复查所有角色趴下换衣时的贴合度。

用 `node tests/space-chords.cjs --all --sizes` 逐帧检查三组体型在七种键盘布局上前爪、手指和尾巴交替按键时的接触与避让。17 只猫还会在卷尾轻摆或短甩尾的途中同时按下修饰键和空格，检查回卷时尾尖有没有擦过后腿。布偶和缅因还会在 108 键布局下按住 Ctrl，再按下和松开空格，检查长毛尾巴回卷时的弧长与体积。在拍桌起摆和收尾时插入同一组按键，检查尾毛是否折叠、擦过手腕或后腿。另有一组测试固定甩尾的起始相位和按键时刻，在 30、60 和 120 帧下逐帧检查后腿旁的毛有没有陷进桌面、最外侧的毛尖有没有超出窗口。用 `node tests/mixed-input.cjs --all` 检查握鼠时跨区敲键、松键回收，以及摸头后继续操作键鼠时睁眼和伸爪的顺序。

动作册按角色显示 [17 只猫的行为参照](docs/cat-motion.md)、[可卡犬的行为参照](docs/spaniel-motion.md)或[蓝色大肥鱼的人物动作](docs/blue-fish-motion.md)。每份都有 41 项，注明真实动作和拟人设计。选择角色和动作后可以直接看对照说明，点击资料链接时才访问外部网站。

用 `node tests/rest-support.cjs --all` 检查猫狗在 61 键与 108 键布局下如何迈步、趴卧、进食、伸展和起身。逐帧看前爪与桌面、键盘边缘或键帽的距离，检查是否穿过键帽，以及唤醒时的第一个键有没有按下。

用 `node tests/blue-3d/drink.cjs` 检查大肥鱼怎样使用每一款桌杯。脚本跟踪同一个杯身网格的身份、尺寸、透明度、杯托位置和三次入口，检查手指与杯壁、嘴与杯沿或吸管之间的距离。在七种键盘布局上连续喝两次，核对原位和水位。把杯子推偏后，再用回车、空格、G 和鼠标分别打断，核对落点和首次输入。桌杯已隐藏或掉落时，她才会另取随身杯。

用 `node tests/meal-contact.cjs --all` 检查猫狗的下巴、前爪和垂耳是否避开碗沿。喝水和逐口进食时，在每秒 24 帧和 60 帧下检查舌尖是否碰到水面、干粮或慕斯，以及干粮是否真的送到嘴边。

用 `node tests/ball-contact.cjs --all` 在每秒 24、60、120 帧下检查 19 个角色拨毛线球和可卡犬拨网球。逐次核对爪尖或手指与球面的距离、球贴桌滚动、线头留在原地，以及收手后继续看球的动作。

在上面的 Blender Python 环境中运行 `python3 tests/breed-models/check-jaws.py`，分别检查 17 只猫的普通张嘴和打哈欠。用 `node tests/inkpaw-form.cjs --all` 逐一运行设置里的 41 个动作，检查模型是否被替换、颅骨比例、猫狗的身体体积、猫的尾巴截面、洗脸时的掌面朝向和哈欠的收势。用 `node tests/reach-silhouette.cjs --all` 检查 17 只猫伸爪握鼠时的肩胸比例和身体侧缘描边。用 `node tests/inkpaw-tail-contact.cjs --all --sizes` 加测不同体型下的尾尖落点、摆尾长度和接触时的毛量。把尾巴和体宽调到最大后，测试还会从四个不同的摆尾时机开始转身，逐帧检查尾巴有没有蹭进后腿，并检查布偶和缅因的整条尾巴能否留在画面内。检查结果要和同一镜位的连续画面一起看。

用 `node tests/inkpaw-paw-transitions.cjs` 检查墨爪轻拍时的抬爪高度、腕部厚度和视线。腕部取趾根上方同一圈蒙皮顶点，测量爪背和掌侧的距离。再用 `node tests/mixed-input.cjs --all` 检查握住鼠标时伸向小键盘的前臂是否相交。

运行 `node tests/inkpaw-expression-timing.cjs --all`，在每秒 24、60、120 帧下逐一复查 17 只猫。测试让自然眨眼恰好落在洗脸、打哈欠和听歌的收尾阶段，检查睁眼时有没有多眨一下。另测追玩具时胡须的收放，以及从枕爪入睡到接住 J 键的顺序。`node tests/inkpaw-cloth.cjs` 会在左右张望和歪头时沿项圈取样，检查它与实际毛面的距离。

运行 `node tests/inkpaw-form.cjs --all --by-action`，可查看每个动作的极值和对应帧号。额外的 `tapVolume` 默认记录轻敲 Q 和 I 时的身体体积范围。加上 `--all-taps` 可逐只检查 26 个字母和空格。`taps` 逐键记录首次触键、接触帧数、毛面或爪面到键帽的距离、身体体积比的上下界。每个键位额外检查 24 帧，单独计数。猫狗以各自端坐时的身体体积为基准，分别检查落下、翻身、起身和完全伏下的画面。连续敲键和按空格时，测试会沿着尾巴末段逐圈测量毛面半径，单独记录靠近键帽的最后一圈。用 `node tests/inkpaw-sleep-motion.cjs --all --sizes --roll-rates` 在每秒 24、30、60、120 帧下复查半途唤醒和翻身后唤醒，包含宽身体配细尾巴的组合。

用 `node tests/inkpaw-turn-handoff.cjs --all` 在全部 17 只猫转身时分别插入短按键、空格、点击鼠标、喝水、睡觉和坐下等操作。测试会检查每一步的落脚、尾巴与后腿的间隙，以及回身后是否接住了刚才的操作。`inkpaw-form.cjs` 还会检查斜向迈步的胯部轮廓、转到正侧面时的背线、背对镜头停住时的大腿外缘、尾根相对骨盆的高度和从尾根开始的举尾弧度。用 `--before` 生成的 `turnaround.png` 保留同一只猫迈步到停稳时的相对大小，便于核对背线和尾尖位置。

要查尾巴绕到身后再伸出来时有没有突然变细，可运行 `node tests/inkpaw-form.cjs --all --every-frame`。这个选项以每秒 24 帧逐帧检查 41 个动作。猫狗端坐、摆尾和转身时，测试沿尾巴取 18 个截面，分别和端坐的相同位置比较。`freeMeanRadius` 记录这些半径比值的平均数在动作中的变化范围，`freeRadiusStep` 记录单个截面在相邻帧之间的最大变化量。两项都从三维网格测量，尾巴被后腿挡住时也能继续追踪。敲键和按空格时会另外比较尾端的第 12 到 18 圈。`brushMeanRadius` 记录这七圈相对各自端坐半径的比值均值，`capRadius` 单独记录接触点前的第 18 圈。这样能发现平均半径正常、尾尖却突然变细的情况。键帽接触位置仍由上面的接触测试检查。

要区分趴下过程和睡稳后的体积变化，可用 `node tests/inkpaw-form.cjs --all --by-action > form.json`。这个选项也会逐帧检查，按角色和动作输出 JSON。比如 `actions.sleeping.volume` 是相对该角色端坐第一帧的身体体积比，`minFrame` 和 `maxFrame` 从动作第一帧算起，`last` 是动作最后一帧的值。趴下、枕爪和侧睡的 `reclinedVolume` 单独统计身体伏下超过 94% 的帧，排除刚开始屈腿和已经起身的阶段。这三种动作在过渡时的体积偏差须小于 5.5%，伏稳后小于 4%。四视角录像另有准备和收势帧。大肥鱼的服装是开放曲面，只在此表记录面部变化。

用 `node tests/inkpaw-tail-release.cjs` 检查 17 只猫起身、摆尾、趴睡、喝水与敲空格时的尾巴。先以每秒 120 帧追踪毛面截面的运动，再以每秒 60 帧打断短甩尾和长摆尾，逐一试按 D、按空格和趴下。测试同时检查收尾时的位移、键帽接触和后腿穿插。

墨爪等 17 只猫和可卡犬拍桌时，同一条命令会以 24、30、60、120 帧采样，从尾根到尾尖追踪 20 个截面。测试会等情绪自然平复，再检查最后一次拍桌到恢复轻摆的速度、尾巴弧长与体积，以及随机动作有没有抢在收尾之前开始。另用最大尾围的布偶和缅因、最小尾围的可卡犬，在每秒 3.5 次及 5 次拍桌时复测。

`inkpaw-form.cjs` 还会在趴下、枕爪、趴键盘和侧睡时检查后腿贴近地面的折角。测试先按静止位置合并贴图接缝上的重复顶点，再测量变形后各点到相邻顶点平均位置的距离。`folds` 记录各姿势的最大距离，单位是模型坐标。看局部形状可对照睡姿图，检查整段起伏可在动作册中转到背面慢放。

### 资源、性格和界面回归

使用 `python3 tests/run-scene-suite.py --jobs 2` 运行桌面脚本测试。`python3 tests/run-scene-suite.py --contacts --jobs 2` 另跑全身形态、敲键、空格、尾巴和睡姿长测。两组都可用 `--web` 指定打包后的网页目录。单项日志和结果保存在 `build/scene-tests/`。
- `node tools/patch-three-r128.cjs --check` 校验随包 Three.js 的形态键释放补丁。`node tests/figure-resources.cjs` 对照同一姿势的几何体、纹理、材质释放事件和原生 WebGL 缓冲区，并复测快速切换、解码失败、停歌与拆下摆件。基础和混搭两种场景都轮换全员三遍。`node tests/full-figure-review/check-retired.cjs` 只在测试浏览器里请求垃圾回收，通过弱引用检查卸下的模型、骨骼、贴图、衣物与印台是否仍被持有。用 `node tests/wireless-desk.cjs` 核验 18 种无线鼠标外形以及切回经典款时的贴图回收。
- `node tests/companion-voice.cjs` 核对五语词库、口吻、星期与时段、避重和触发间隔。`node tests/companion-rhythm.cjs` 比较静置和连续换装 160 次的自然闲聊时刻。用 `node tests/voice-fit.cjs` 与 `node tests/anger-placement.cjs` 检查转身、醒来和戴帽时的气泡可读性。
- `node tests/update-settings.cjs` 在隔离页面验证五语更新卡。用 `node tests/settings-review.cjs` 输出亮暗两种全页图到 `build/settings-review/`。其中下载进度、待安装和网络状态图使用模拟响应。

### 新衣、桌边探头和陪伴邮简

- 用 `node tests/wardrobe-check.cjs` 和 `node tests/shop-outfits.cjs` 复验槽位、购买、试穿、原装恢复和存档。运行 `node tools/outfit-catalog.cjs` 可重新绘制两件衣服的透明商品图。
- 用 `node tests/fitted-outfits.cjs` 和 `node tests/blue-3d/outfits.cjs` 检查蒙皮、袖口、帽兜和换装。运行 `node tests/soul-wardrobe.cjs --all` 覆盖 19 位伙伴各两件衣服与 12 款耳机的搭配。`node tests/layered-headwear.cjs --all` 在三档头围下检测发夹与帽檐、垂珠与镜腿之间的相交。
- 用 `node tests/soul-compatibility.cjs --all`、`node tests/agent-stage.cjs`、`node tests/soul-settings.cjs` 检查穿戴与摆放、敲杯接触和预览。用 `node tests/soul-desktop.cjs --all` 检查 3 个窗口尺寸、双侧探头和初见引导。macOS 另外运行 `tests/check-onboarding.sh` 验证原生点击和输入法，用 `sh tests/run-wk-scene.sh tests/soul-wk.swift companion/web/index.html` 检查全部伙伴的 WebKit 实拍。
- 用 `node tests/postcard-delivery.cjs`、`node tests/weekly-postcard.cjs` 验证离线历表、送达与已读、五种语言和分享图。运行 `node tools/soul-review.cjs` 可从当前 WebGL 场景生成 `build/soul-review/` 对照图。在 Mac 上加 `--webkit` 可以同时生成原生窗口图版。打开图册中的「逐位试衣对照」，可锁定角度和动作，拖动分界线比较原装与两套新衣。已安装 FFmpeg 时可加 `--movie`，录制四个角色同步演出的 38 秒无声视频。用 `node tests/outfit-actions.cjs --all` 可复测全部角色穿两件新衣时的 41 个动作。

### 离线动作册

运行 `node tests/full-figure-review/album/build.cjs` 生成离线动作册。直接用浏览器打开 `build/cast-review/index.html`，可把 19 个角色的原画和实机姿势并排对照，拖动转向，慢放、循环或逐帧查看 41 个动作。按「深色底」切换背景，光照和动作进度保持不变，便于检查深色毛发和外轮廓。

先拍好静帧再生成动作册，首页的「对照图册」会收录同目录下已有的对照图。打开 `plates.html#faces/1/2538/965` 直接查看布偶眼睛附近。选「原像素」时，图像的一个像素对应屏幕的一个像素，包含 Retina 屏幕。双击放大局部，按住拖动平移，按 Esc 返回整张。左右方向键换图。图册旁有 `compare.html` 与完整的 `renders/` 时，点图上的角色名可直接查看同一只的对照。角色编号按各自图页排列，链接用角色标识匹配。

单独打包时，先把要随附的对照图、`compare.html` 与配套的 `renders/`、`motion-comparison.html` 与同名 MP4 放入新目录。给 `album/build.cjs` 和 `album/check.cjs` 都传入 `--out <目录>`。首页仅显示该目录已有的对照入口，检查时会在断网环境下核对链接。

要直接复看一个动作，在文件地址末尾加上 `#角色编号/动作编号/角度`。例如 `#blueFish/drink/90` 从右侧看大肥鱼端杯，`#inkpaw/groom/0` 从正面看墨爪洗脸。省略角度会回到桌面视角。通过这些链接打开的动作会循环播放，点「循环」可以关闭。

还可以在角度后面指定穿戴和道具。打开 `index.html#inkpaw/sidelying/-114/apron` 看墨爪翻身时的围裙，打开 `index.html#ragdoll/music/43/sailor/phonesMint` 看布偶的水手领和薄荷色耳机。用 `index.html#blueFish/drink/-60/none/soda` 观察吸管对准嘴唇，再从「桌杯」切换到海盐餐车杯，查看取杯和放回时杯托的位置。

点动作册右上角「看尾巴」，可在同一帧淡化身体和道具，查看藏在身后的整条尾巴。按下空格时，橙圈跟随尾尖或尾鳍上的接触点。暂停后切换角度，可以同时核对尾根、毛量和落键位置。再点一次恢复正常遮挡。也可以直接打开 `index.html#inkpaw/space/90/tail` 或 `index.html#ragdoll/turnaround/0/tail`。这一层只在离线动作册中按需绘制。

在参照面板的「中途试试」里点「敲 G」「按空格」或「握鼠标」，能看角色如何从当前姿势接住输入。暂停时试按会先前进一帧，可继续逐帧看落爪或尾鳍触键。用 `node tests/full-figure-review/album/check.cjs` 验证离线播放、动作打断与角色切换。动作册把所有模型嵌入单个 HTML 文件，开发包和正式包都不包含它。

要同时看同一帧的四个角度，请准备好 `ffmpeg` 和 `ffprobe`，用以下命令生成并检查 `build/cast-review/watch.html`。保留同目录的 MP4，每个角色一部，每秒 24 帧。用 `--resume` 可在检查资源与视频后复用已完成的角色。只想抽查部分角色时，可把 `--all` 换成 `--ids inkpaw,ragdoll,maine` 来录制，并在检查命令中去掉 `--all`。

```sh
node tests/full-figure-review/album/watch.cjs --all --quality fine --resume
node tests/full-figure-review/album/check-watch.cjs --all
node tests/full-figure-review/album/closeups.cjs
```

在回放里，角色名下的「并排查看」可以直接选「端坐与入睡」「转身前后」「尾巴按空格」等对照。猫咪的「舔爪与洗脸」、可卡犬的「前爪擦脸」和大肥鱼的「手背蹭脸」各自取不同的时刻。大肥鱼还可以选「拿起桌杯」与「喝完放回」。

也可以自己点「固定此帧」，左边会保留这一帧，右边可以继续播放或换一个动作。拖动分割线看轮廓，点「并排查看」看完整姿势。四格模式的分割线会同步移动。切换角色时解除固定。

暂停后可以复制地址保存两帧和对照方式。例如 `watch.html#ragdoll/sleeping/right/115/sitting/9/49` 用布偶端坐的第 9 帧对照枕爪入睡的第 115 帧，固定画面占 49%。把末尾的 `49` 换成 `pair` 可并排查看。打开 `watch.html#inkpaw/space/right/16/space/1/pair` 对比墨爪按下空格前后尾巴的走向。

第三条命令从每个角色的录像中截取 40 张近景，拼出 `motion-角色编号.png`，并把图上的帧号位置写入 `motion-frames.json`。重新运行 `album/build.cjs` 后，在 `plates.html` 的「动作近景」中点击帧号，就会在对应机位和帧暂停。按空格的两排采用相同帧号，可从桌面和右侧对照。若只复制了图片，图册会自动隐藏回放链接。

用 `node tests/full-figure-review/album/desk-cup.cjs --before "$PREVIOUS_WEB" --movie` 单独录制 87 键布局下的取杯动作。`Blue-Drink.png` 把六个时刻并排放在一起，`cup-variants.png` 按相同的像素比例截取十五款杯子的近景。`InkPaw-Blue-Set-Down.mp4` 依次播放新旧动作、带杯垫的杯子、吸管杯和中途敲 G 的情况。重新运行 `album/build.cjs` 后，在 `plates.html#cup-variants` 点杯名即可用这一款杯子重看 3D 动作。

在 Mac 上还可接着运行 `node tests/full-figure-review/album/live-cup.cjs`。它在四个独立的临时 WebKit 窗口中按桌宠实际速度点杯，只记录桌宠画布。省电模式保留实际刷新间隔，右下格在第一口时敲 G。检查杯子、杯垫、入口次数和按键顺序后，输出 `InkPaw-Blue-WebKit.mp4` 与 `cup-webkit.json`。重新构建动作册后，两张喝水图的页脚可选「Mac 原速」和「取杯对照」。若要验证打包版本，录制和构建时把 `INKPAW_TEST_WEB` 指向包内的 `Contents/Resources/web`。

用 `node tests/full-figure-review/album/compare-motion.cjs --before "$PREVIOUS_WEB"` 生成 `build/cast-review/motion-comparison.mp4`。短片由 19 位伙伴分演 41 个动作，洗脸分别看布偶、可卡犬和蓝色大肥鱼，喝水和按空格各有两段，共 45 章。左右两版按同一时钟接收操作，保留起势与收势。桌面视角使用各版自己的镜头，左右侧和背面采用共用机位。播放时可以用章节菜单跳到特定动作。完整录制期间需要约 9 GB 临时空间。

打开同目录的 `motion-comparison.html`，在「并排」「拖动对照」「带原画」之间切换，可以保持同一帧。地址末尾加 `#ragdoll/groom/split/55` 查看布偶洗脸，或加 `#inkpaw/space/pair/16` 核对墨爪的尾尖与空格键。用 `node tests/full-figure-review/album/check-motion.cjs` 检查章节定位、拖动分割线、慢放及逐帧操作。

生成同机位特写需要上一个版本的完整网页目录。下例用 `.51` 作左栏，右栏读取本次构建的版本。换旧包时也请相应修改 `--before-version`。

```sh
node tests/full-figure-review/album/posture.cjs --before "$PREVIOUS_WEB" --before-version 0.9.0-dev.51 --acting
node tests/full-figure-review/album/posture.cjs --before "$PREVIOUS_WEB" --before-version 0.9.0-dev.51
node tests/full-figure-review/album/check-motion.cjs
```

- 加 `--acting` 生成 十段神态与动作特写 `acting-52.html`。两边跟随同一演示时钟，狸花猫固定轻敲 Q 键。点击四张特写图上的动作标题，可跳到相同一帧，拖动分界线核对眼神、后腿、长耳和手势。
- 省略 `--acting` 生成 七段趴睡与尾尖特写 `posture-52.html`。三段趴睡按原速播放，四段尾巴接触按三分之一速播放。打开 `posture-52.html#inkpaw/sleeping1/pair/71` 查看枕爪，打开 `posture-52.html#inkpaw/typing4/split/49` 查看触键。
- 在生成整套动作短片后运行最后一条命令，它会逐章检查两段视频的定位和拖动分界线的像素对齐。

用 `node tests/full-figure-review/album/tail-transitions.cjs --before "$PREVIOUS_WEB"` 生成 `tail-transitions.mp4` 和逐帧页 `tail-transitions.html`。重建动作册后，点「看尾巴」即可在画面下方打开对照。红线标出输入或自然收势的时刻，画面标记「已触键」的帧来自实际键帽状态。用「输入前一帧」「开始响应」「首次触键」定位关键帧。

- 前七段以每秒 60 帧录制，半速播放。前两段从正面和斜侧面重放墨爪摆尾时收到 D 键的同一次输入。打开 `tail-transitions.html#ragdoll/sleeping/pair/209` 可看布偶枕爪后的侧面。点「敲 G 唤醒」看它离开前爪，再点「首次触键」检查它何时按到键帽。
- 第八段起以每秒 120 帧录制，四分之一速播放。缅因和布偶在 61 键布局上同时按下 ⌘ 和空格，布偶的体宽和尾围调到最大。打开 `tail-transitions.html#ragdoll/chord/split/44` 可看布偶回卷。切到 `tail-transitions.html#maine/ctrl/split/105`，可看最细尾围的缅因在 108 键布局上按住 Ctrl、松开空格时的尾尖。
- 第十一、十二段专看最大体宽、最大尾围的缅因。`tail-transitions.html#maine/hock/pair/173` 贴近桌面看后腿旁的毛，`tail-transitions.html#maine/window/pair/185` 在 360 × 368 窗口里看甩尾转按空格。两边各用自己的桌面镜头，细框标出完整窗口。
- 第十三、十四段让墨爪和可卡犬自行停下拍桌。用 `tail-transitions.html#inkpaw/settle/pair/49` 和 `tail-transitions.html#spaniel/settle/pair/49` 从收势第一帧看尾根和尾尖的先后变化。
- 最后两段在 108 键布局上用拍桌中的长毛猫演示 Ctrl 与空格。前爪先按下 Ctrl，约 67 毫秒后尾巴开始响应空格。打开 `tail-transitions.html#ragdoll/first/pair/19` 看起拍，或 `tail-transitions.html#maine/last/pair/33` 看收尾。点「首次触键」定位两个键同时按下的第一帧。

先生成对照页、动作短片和四视角录像，再构建离线动作册。桌面宽度下，首页会显示同目录中已有的对照资料入口。另可运行 `node tests/breed-models/review.cjs build/breed-review`，检查 16 只品种猫的多组姿势。

### 本地调试

浏览器调试可在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory companion/web`，然后打开 `http://127.0.0.1:8000/index.html?dev`。macOS 面板和设置预览由 WKURLSchemeHandler 按文件名读取包内角色模型和改色遮罩，Windows 使用应用自身的资源地址。

在 Mac 上运行 `sh tests/run-wk-scene.sh tests/desk-perf-wk.swift companion/web/index.html`，可以测量墨爪静坐、打字和隐藏时的帧率，以及 WebContent 进程的 CPU 使用率和常驻内存。命令末尾可加角色编号，如 `maine`、`spaniel` 或 `blueFish`。探针等目标模型显示后再开始采样。数值只包含这个网页进程。

其他使用 Playwright 的本地录制脚本可在单独的 Node 进程使用 `NODE_OPTIONS="--require=$PWD/tests/chromium-file-scene.cjs"`。测试适配器仅向本地页面提供随包模型和改色遮罩。`PLAYWRIGHT_MODULE` 可指定录制脚本使用的 Playwright 安装，`INKPAW_TEST_WEB` 可指向待测版本的 `companion/web`。

官网、配色工坊和客户端共用[五语文案与增量翻译流程](docs/localization.md)。构建时会离线校验词典。

## 许可与来源

Seraph-WL 自有的项目代码采用 PolyForm Noncommercial 1.0.0。第三方依赖、社区捏猫参数和角色参考形象的来源另列于随包说明。[代码许可](LICENSE) · [素材与依赖来源](companion/NOTICE.txt)

## 官网与在线试玩

在仓库根目录运行 `node tools/build-site.cjs` 生成静态站点。参见[本地预览、验收、配色工坊与双端发布](docs/website.md)。
