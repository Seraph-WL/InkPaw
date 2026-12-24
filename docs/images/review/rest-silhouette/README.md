# 墨爪的趴卧、翻身与尾巴

![六组同机位对照](comparison.jpg)

两侧分别来自本轮开始和结束时的 Blender 分支工作区。用相同的键盘、茶杯、红项圈和观察相机渲染。网格代表桌面，时间从触发动作算起。最后一组是静坐，展示尾巴收好以后的轮廓。

## 从连续动作看支撑

| 观察角度 | 动作 | 复看重点 |
| --- | --- | --- |
| 斜前方 | 趴着歇会儿、提醒休息 | 两只前爪先落稳。视线先动，头随之转向，爪尖留在原位。 |
| 另一侧 | 枕爪入睡、睡醒起身 | 找支点时还看得见眼睛。前肘放稳以后，颈部放松，脸颊压在腕上。醒来先抬脸，再撑起胸口。 |
| 后侧 | 侧身蜷睡 | 上侧膝盖前收，另一侧髋部承重。前爪留在键盘后方，尾根绕过大腿，尾尖落在桌上。 |
| 侧面 | 喝水、吃东西、伸懒腰 | 进食时腰背连到收拢的腿部。伸展时后脚支撑，尾根随髋部抬高。 |
| 键盘一侧 | 长按空格、空格紧接 F、试敲键 | 身体侧让，五节尾骨依次转动，尾尖接触空格。观察松开后的回卷和下一只前爪的路径。 |

## 模型与播放

`tools/build-inkpaw-full.py` 在躯干和四肢缝合后调用 `tools/inkpaw_coat.py`。造型参考帧保存在 `tools/inkpaw_rest_poses.json`，每根骨骼对应一组 3×4 变换矩阵。坐姿、趴卧、侧卧、趴键盘、进食和伸展各有独立的校正形态。躯干在拆分 UV 面板前统一调整，尾巴的截面沿弧线转向。重新导出后，GLB 在桌宠中由 `inkpaw-full.js` 按动作进度混合，爪与键帽通过实时骨骼求解接触。

Blender 的动作编辑器中保留四个可编辑动作。这组对照录制时有 40 个预览。加入[听歌陪伴](../music-motion/README.md)后共有 41 个。完整的动作还依赖桌宠的键盘、鼠标、表情和道具状态，可以从设置的动作选择器逐项播放。

## 复测

在仓库根目录运行。浏览器检查需要 Playwright 和 Chromium，报告需要 NumPy 和 Pillow。可用 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指向本机安装。

```sh
INKPAW_CONTACTS=1 node tests/full-figure-review/action-audit.cjs build/pose-samples
python3 tests/full-figure-review/action-report.py build/pose-samples build/motion-review --check
node tests/inkpaw-sleep-motion.cjs
node tests/inkpaw-floor-support.cjs
node tests/inkpaw-resume.cjs
node tests/inkpaw-front-stance.cjs
node tests/inkpaw-tail-contact.cjs
```

录制会固定模拟时间，并从桌面、侧面和后侧采样。报告检查抬头与闭眼顺序、前爪横移、接触和骨段长度。尾巴专测覆盖 61、68、84、87、98、104、108 键布局。尾巴弯曲时毛面可变形，尾骨长度保持不变。
