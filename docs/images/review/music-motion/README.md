# 墨爪听歌时也能跟着敲键

在「脾气与专注 → 听歌陪伴」开启听歌陪伴，再点「预览听歌动作」，无需打开播放器。在「墨爪杂货铺 → 耳机」点「试戴」可以看墨爪戴上耳机。退出试戴后恢复原装扮。

![从戴上耳机到边听歌边敲键，音符和按键提示分别留在头部两侧和键盘附近](listening.jpg)

墨爪轻轻偏过头，眼睛慢慢眯起，右前爪按轻重交替的节拍抬起。两小节末尾有一次停顿。敲键时前爪和尾巴优先回应真实输入。音乐动作不会触发键盘事件，也不增加按键统计。

从左右两枚音符起拍。粉色八分音符、橙色双音符、紫色十六分音符和青绿色四分音符轮流飘起。进入循环后，通常同时能看见三到四枚。连续打字、按空格和使用鼠标时，音符的数量、尺寸、轨迹和存留时间保持一致。停止播放后，音符和耳机一起淡出，恢复当前选中的头饰。暂停桌宠、进入安全输入或关闭功能时会隐藏听歌效果。

## 试戴耳机

![四款单品和八个主题系列的耳机侧面实拍](headphones.jpg)

前四款在「耳机」里单独选择。焦糖复古免费，薄荷星翼、樱花、黑胶唱片分别需要 12、16、22 枚活字。后八款来自「主题系列」。换取一个系列即可单独搭配它的耳机。

墨爪的网格、骨骼、校正形态和四段可编辑动作保存在 Blender 工程中。键盘外壳、键帽、鼠标、杯子和耳机在 Three.js 场景中有独立的立体形状。键帽上的字和部分装饰图案使用贴图。四枚音符是跟随头部位置、始终朝向相机的透明图形。

## 播放状态

跟随默认关闭。Mac 版接收支持的音乐应用发出的播放通知，macOS 14.2 及以上还会对已知播放器检查[进程是否正在输出声音](https://developer.apple.com/documentation/coreaudio/kaudioprocesspropertyisrunningoutput)。Windows 版使用[系统媒体会话](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessionmanager?view=winrt-26100)。没有播放状态的应用可能不会触发跟随。歌名和耳机可分别关闭。

桌宠不录音，不使用麦克风。摆动采用本地每拍 0.6 秒的节奏，和歌曲的实际速度可能不同。选择「实时歌词」可在键盘下方显示同步歌词。预览使用本地示例，实际播放时仅用歌名和歌手查询 LRCLIB。

## 动作复看

![坐姿、趴卧、两种空格键、喝水、伸展、踩奶和听歌的运行时画面](poses.jpg)

- 从背面看髋部和尾根。坐姿时尾巴绕过后腿，长按空格时逐节展开，尾尖落到键帽。松开后让出下一只爪子的落点。
- 从侧面比较趴着歇、枕爪睡和侧睡。先落肘，再让脸颊贴住手腕。侧睡时一边髋部接地。起身时先卸掉脸颊的重量，再抬胸去够鼠标。
- 在喝水、推杯、伸展和按键时看哪只爪承重。抬起前爪时，肘部先弯，腕部随后向目标展开。落爪时外趾张开，离开时趾尖收拢。动作参考[猫伸爪的运动学分析](https://pubmed.ncbi.nlm.nih.gov/7737385/)、[前爪抓取的 X 光观察](https://pubmed.ncbi.nlm.nih.gov/9875365/)和[伸爪时的姿势调整](https://journals.physiology.org/doi/full/10.1152/jn.00339.2003)。
- 侧耳倾听时先动靠声源一侧的耳朵，视线和头颈依次跟上。慢眨眼保留半闭眼的过程。分别参考[猫定位声源时的耳廓运动](https://pmc.ncbi.nlm.nih.gov/articles/PMC6792787/)和[猫与人交流时的眼部动作](https://pmc.ncbi.nlm.nih.gov/articles/PMC7536207/)。

## 复测

从仓库根目录运行。预览测试使用 Playwright 和 Chromium。动作报告需要 NumPy 和 Pillow。查看[本轮 41 个动作的测量记录](joints.csv)时，可一并打开报告生成的桌面、侧面和后侧分镜，核对实际画面。

```sh
node tests/companion-links.cjs
node tests/inkpaw-preview-switch.cjs
node tests/shop-check.cjs
node tests/editions.cjs
node tests/inkpaw-limb-motion.cjs
node tests/inkpaw-paw-transitions.cjs
node tests/inkpaw-tail-contact.cjs
node tests/inkpaw-cloth.cjs
INKPAW_CONTACTS=1 node tests/full-figure-review/action-audit.cjs build/pose-samples
python3 tests/full-figure-review/action-report.py build/pose-samples build/motion-review --check
```

听歌检查以相同的起拍位置分别录制静听和连续敲键的两小节。逐帧比较音符种类、出现位置的左右侧、可见数量、尺寸和透明度。伸爪检查覆盖从侧睡中醒来、握住鼠标、回到桌面的整个过程。铃铛检查会跳过绘制，确认钟摆仍能跟随扣环向两边摆动。
