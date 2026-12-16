# 墨爪动作复查

上排为 2f7c13f，下排为调整后的同机位实拍。两次都在 Chromium 中加载客户端场景，开启桌面茶杯、红项圈，关闭节日装饰和服装。画布为 380 × 390，像素比为 2。

![捂眼、哈欠、喝水的前后对比](comparison.png)

## 关键帧

![捂眼两帧、哈欠三帧和喝水到收碗三帧](poses.png)

- 调用 `cat.setSecureInput(true)`，在 0.40 和 1.00 秒检查爪背、眉眼和胸口。爪尖朝两眼之间收，腕部略低于爪尖。
- 调用 `cat.test('yawn')`，在 0.55、0.95 和 1.45 秒检查支撑、抬头和张口。官网使用 0.95 秒帧。另用设置预览复查洗脸，保留舔爪再擦脸的动作。
- 调用 `cat.test('drink')`，在 1.95 和 2.85 秒检查水碗，在 6.30 秒检查茶杯恢复。键盘打断和关闭茶杯的情况见 `tests/inkpaw-care.cjs`。

## 回归

将 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指向本机的 Playwright 和 Chromium，以下命令从仓库根目录运行。最后一项需要安装 bpy 和 NumPy 的 Python 环境。

```sh
node tests/companion-links.cjs
node tests/inkpaw-paw-clearance.cjs
node tests/inkpaw-desk-pose.cjs
node tests/inkpaw-authored-actions.cjs
node tests/inkpaw-care.cjs
python3 tests/full-figure-review/check-mouth.py assets/blender/inkpaw-full.blend
```
