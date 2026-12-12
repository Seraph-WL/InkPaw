# 墨爪 · 腰胯和前肢动作复查

两段视频左侧为 737f290，右侧为本轮版本。先看[转身与拖鼠标](motion.mp4)，再看[坐姿同机位转台](orbit.mp4)。动作片中伸爪一段放慢至半速，便于观察支撑肘。转台固定正交相机，每 5° 采一张，共 72 张。

## 模型

[六视图](profile.png) · [实体](solid.png) · [线框](wire.png) · [正面测量](front-metrics.json) · [资产检查](qa.json)

去掉埋在腰里的大腿内侧面，让左右大腿与躯干各共用 20 个接缝位置，并调整骨盆到后腿的权重。前肢各有 12 个接缝位置。Blender 中这五块是一个连续表面，GLB 按原部件名拆分，导出后复查接缝位置、法线和权重。后脚仍为独立部件。尾根沿臀后缘转出，前肘和腕部增加了支撑环。

| 项目 | 737f290 | 本轮 |
| --- | ---: | ---: |
| 正面与原画轮廓 IoU | 96.16% | 96.27% |
| 表面三角面 | 5,982 | 5,778 |
| 含描边三角面 | 11,968 | 11,560 |
| GLB 字节 | 574,280 | 560,820 |

29 根骨骼，一张 1024 × 1024 图集。绑定姿势与四段 Blender 动作的 188 帧未检出躯干连续表面自相交。这项检查不覆盖独立物件之间的碰撞。资产检查无错误，仍有多边形端盖、虹膜切面、部分 UV 重叠及嘴和右胡须被包围的警告。导出会三角化，平涂图集复用了色块，若要逐面独立烘焙需先分离重叠 UV。嘴和胡须另做动作检查。

## 动作

[转身与趴卧](turn-rest.png) · [支撑腿](support.png) · [原生预览](native.png) · [关节采样](joints.csv) · [键鼠测试](typing.jsonl) · [原生接触数据](native-metrics.json)

转身时先让骨骼静止轴跟随身体旋转，再解算指向，避免脚掌到位而腿部蒙皮反拧。握鼠标时限制肘部向后折，另一侧肩胛随负重滑动，保留原抬爪起步时刻。

| 同输入回放 | 737f290 | 本轮 |
| --- | ---: | ---: |
| 伸出侧肘部单帧最大位移（场景单位） | 0.5169 | 0.1986 |
| 支撑侧肘部单帧最大位移（场景单位） | 0.4284 | 0.0812 |
| 背向镜头时后腿相对骨盆的最大朝向变化 | 179.98° | 39.64° |

[回放数据](motion-metrics.json)取自 480 × 490 视口、每步 1/60 秒的单次测试。握鼠标取前 30 步，转身从 480 步中取骨盆转过至少 171° 的 98 步。角度衡量四段后腿相对起始姿势的朝向变化，不能用作解剖关节活动度。初始闲置姿势会使复跑数值略有波动。另对 40 个预览动作采样 3,704 帧。极侧面腰胯仍有浅折痕，腕部大幅屈曲时轮廓略硬。

## 复查

在仓库根目录设置好 Playwright、Chrome 和装有 bpy 的 Python 环境后运行以下命令。对照旧版时可用 INKPAW_TEST_WEB 指向旧版 companion/web，旧版预期会触发新回归断言。

```sh
"$BPY_PYTHON" tests/full-figure-review/check-shoulders.py
node tests/inkpaw-limb-motion.cjs
node tests/mouse-reach.cjs
node tests/inkpaw-rigid-contact.cjs
node tests/full-figure-review/action-audit.cjs build/review/hip-audit
"$BPY_PYTHON" tests/full-figure-review/action-report.py --check build/review/hip-audit build/review/hip-report
bash tests/full-figure-review/run.sh
```
