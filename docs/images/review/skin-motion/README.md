# 墨爪全身模型和动作复查

左侧为 5e99020，右侧为本版。两版都从可编辑的 Blender 文件和各自的运行时资源重新渲染。参考模型只用于观察结构。

- [转台视频](orbit.mp4) 和 [六视图](profile.png) 使用场景原有的正交相机，绕竖轴每 5° 取一帧。两侧都保留垂直视野，横向加宽以容纳尾尖。转台不含运行时佩饰。
- [支撑与抬爪](support.png) 和 [转身与休息](turn-rest.png) 是同时间、同机位的 GLB 画面。[Mac 逐帧图](native.png) 和 [原生窗口测量](native-metrics.json) 记录本版。60 Hz 是测试驱动步长，桌宠限帧保持不变。
- [40 项动作的关节记录](joints.csv) 来自设置预览，以 24 Hz 采样 3,704 帧。表中角度来自模型关节向量，用于比较动作和查找突变，不能直接当作真猫的临床活动范围。

## 模型

[原画轮廓重合度](front-metrics.json) 由 95.47% 提至 96.16%。GLB 从 578,800 字节降到 574,280 字节，29 个关节，单张 1024 × 1024 图集。表面从 5,974 增至 5,982 个三角形，含轮廓绘制共 11,968 个。肩口每侧共享 12 个顶点，导出前后权重一致。屈肘 40°、80°、110° 的截面积分别保留 99.9%、99.5%、99.0%。

[灰模](solid.png) 和 [线框](wire.png) 展示主要形体。[网格检查](qa.json) 列出各物件面数和告警。端盖和虹膜裁切区域保留多边形，导出时三角化。躯干、左耳、尾部和口部有复用图集的 UV 重叠，不适合直接按独占 UV 烘焙。包围检查将嘴部和右胡须标为内含部件，已另测五档张嘴和正侧面胡须显隐。

新增 check-deformation.py 检查绑定姿态下每个网格内部的自相交、权重归一化和最多四个骨骼影响。另逐帧检查四个 Blender 动作的躯干和相连前肢，188 帧通过，末帧回到绑定姿态。该检查不涵盖所有部件之间的碰撞。后腿仍是独立蒙皮，侧后方能看出大腿和躯干的交界。

## 接触与动作

[按键与组合键记录](typing.jsonl) 每行是一轮回放。支撑肘偏移取屏幕上肘点到肩腕连线的垂距，除以肩腕间距。380 × 390 窗口按下 F1 后第六个模拟帧，偏移从 34.1% 降到 0.34%。七个单键都保留一只支撑爪，偏移最大 1.06%。压力回放额外强制触发夜间哈欠，避免白天漏测。两轮均无前腿交叉，前臂投影长度最大与最小之比均低于 1.05。

原生窗口的 F1 和小键盘 1 都在 33.3 ms 落键。折腕至鼠标接触时掌部俯仰从 −71.5° 变到 −46.1°。侧躺和起身的肘部单步最大位移分别为 0.0404 和 0.1929 个场景单位。

在仓库根目录使用带 bpy、Pillow、NumPy 的 Python 运行以下检查。浏览器脚本沿用项目的 PLAYWRIGHT_MODULE 和 CHROME_PATH。

```sh
for test in deformation shoulders elbows mouth export; do
  "$BPY_PYTHON" "tests/full-figure-review/check-$test.py" || exit 1
done
node tests/inkpaw-rigid-contact.cjs
bash tests/full-figure-review/run.sh assets/blender/inkpaw-full.blend build/review/native
node tests/full-figure-review/action-audit.cjs build/review/action-frames
"$BPY_PYTHON" tests/full-figure-review/action-report.py --check build/review/action-frames build/review/skin-motion
```
