# 墨爪动作的支撑与接触

![伸懒腰、叼鱼干、洗脸、转身、摔键盘和侧身蜷睡的同机位对照](comparison.jpg)

左边取自本轮调整前的 Blender 分支工作区，右边取自调整后的客户端。左右都加载完整 GLB，使用红项圈、桌面茶杯和相同观察角度。网格只用来标记测试桌面。画面上的秒数是从触发动作起算的采样时刻，客户端按最接近的 60 Hz 模拟帧取样。

## 观察重点

| 动作 | 放慢后看哪里 | 检查方式 |
| --- | --- | --- |
| 喝水、吃东西 | 先看碗，分步退到桌上。水碗留在原位，鱼干被咬住后才离开碟子 | 前后爪支撑高度、餐碟底面、鱼干位置、第一口舌头和嘴的位置。另在跳过绘制时复测 |
| 伸懒腰、趴卧、蜷睡 | 伸展时前爪不跟着下巴滑。蜷睡时髋部倾斜，底侧大腿承重，脸颊仍能枕在前爪上 | 检查蒙皮顶点和桌面高度，测两侧髋关节高度差、脸颊到腕部的距离 |
| 洗脸 | 先翻腕，舔湿爪背，再闭眼擦过眉毛和脸颊 | 舌尖到爪背三角面的距离。脚底标记离嘴较远，不能用它来判断舌尖接触 |
| 转身 | 先看向身后，再退步让开键盘。抬脚时另一侧的支撑脚留在原处 | 整圈的脚掌接触、尾巴避让和八种中断 |
| 推杯、踩奶、摔键盘 | 爪垫碰到杯壁再推动，踩奶时轮流承重，双爪提键盘时手肘不高过胸口 | 测杯壁与掌肉的重叠、抓握点和键盘后沿的偏差 |
| 空格、连续输入 | 尾尖按到键帽后收回，给下一只前爪让路 | 在七种布局里检查单按空格和空格接 F，并检测尾巴和腿部的穿插 |

洗脸的先后顺序参考[家猫理毛动作的观察研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC13631463/)，饮水时舌尖接触水面和收回的节奏参考[麻省理工学院的猫饮水高速摄影研究](https://news.mit.edu/2010/cat-lapping-1112)。键盘和手柄动作保留拟人表演。

## 复测

在仓库根目录执行。预览使用 Playwright 和 Chromium，报告依赖 NumPy、Pillow。可以通过环境变量 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 选择本机安装。

```sh
INKPAW_CONTACTS=1 node tests/full-figure-review/action-audit.cjs build/pose-samples
python3 tests/full-figure-review/action-report.py build/pose-samples build/pose-report --check
node tests/inkpaw-floor-support.cjs
node tests/inkpaw-sleep-motion.cjs
node tests/inkpaw-face-motion.cjs
node tests/inkpaw-paw-transitions.cjs
node tests/inkpaw-turn-handoff.cjs
node tests/inkpaw-tail-contact.cjs
node tests/inkpaw-paw-clearance.cjs
node tests/inkpaw-care.cjs
```

[40 个预览动作的关节记录](joints.csv)来自 24 Hz 下的 3,812 个样本。前爪检查另覆盖 32 Hz 和 60 Hz 下的 8,221 帧。碰撞检测排除了肩部与胸部、尾根与身体的缝合面。键盘支撑高度采用连续近似，后沿和键帽间有高度差，毛皮接触允许少量重叠。按空格时仍允许尾部纵向伸长，默认预览的尾骨总长由约 1.73 增至 2.21 个场景单位。手柄检查使用模拟输入。这些采样无法覆盖所有装扮、键盘布局和连续输入组合。
