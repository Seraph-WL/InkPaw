# 墨爪连续动作复查

对照版本为 `c287dd9`。在同一个设置窗口里中途切换动作，保留同一个 GLB 和相机。图中左右两版都取选择端坐后的第二帧。

![从拖鼠标、跟打和抬爪哈欠切回端坐](comparison.png)

## 观察结果

| 操作 | 原版 | 本版 |
|---|---|---|
| 拖鼠标、跟打、快打、哈欠分别切到端坐 | 前爪还在鼠标、键盘或脸旁回收 | 第一帧的双肘和爪尖均回到端坐位置 |
| 侧躺 60 帧后切到枕爪入睡 | 第 8 帧侧翻权重为 0.588 | 第 8 帧为 0 |
| 霸占键盘切换到趴着歇会儿 | 切换时多画一次端坐 | 直接画新动作，演示期间隔离随机待机动作 |
| 抖耳后连续移动指针 | 演示结束后仍可能屏蔽移动 | 约 0.7 秒后连续两次移动均送达 |
| 趴着歇会儿的前 6 帧 | 双肘相邻帧最大位移 0.139 | 0.007，单位为场景坐标 |
| 转身的前 195 帧 | 全身求解 370 次，切换前另有 1 次重置绘制 | 求解 195 次，无重置绘制 |

设置预览使用 24 Hz 虚拟时钟。转身按每次恢复胸骨初始变换统计求解次数，排除切换前的绘制。另在 Chromium 桌面场景禁用绘制，两版交替各预热 3 次，测量 11 次 `cat.test('turnaround'); cat.step(8.2)` 中的模拟推进。每次推进 492 个 60 Hz 步长，中位耗时由 29.8 ms 降至 22.2 ms。这项测量不含 GPU 绘制和宿主开销。

[Mac 原生窗口逐帧截图](native.png)涵盖远端按键、鼠标、入睡唤醒与转身。[40 个动作的关节数据](joints.csv)来自独立预览的 3,704 个姿态。另用原 Blender 机位检查六个角度，正面轮廓 IoU 为 0.9547。

## 复测

从仓库根目录运行。Node 使用 Playwright 和 Chrome，报告脚本使用 NumPy 与 Pillow。可通过 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指定本机路径。

```sh
node tests/inkpaw-preview-switch.cjs build/preview-switch
node tests/inkpaw-rigid-contact.cjs
node tests/full-figure-review/action-audit.cjs build/preview-actions
python3 tests/full-figure-review/action-report.py --check build/preview-actions build/preview-report
```
