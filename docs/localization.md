# 墨爪五语文案

日常只写简体中文。工具复用仓库里已校对的译文，只翻译改过的句子和缺失的语言。生成结果随官网和桌面应用一起分发。访客和客户端都不需要翻译服务。

## 改文案

| 场景 | 中文写在哪里 |
| --- | --- |
| 官网界面 | [site.zh-CN.json](../i18n/site.zh-CN.json)。新增标签用 `data-t="键名"`，无障碍名称用 `data-label="键名"`。同步时已有的中文 HTML 占位文字也会更新。 |
| 配色工坊 | [plaza.zh-CN.json](../i18n/plaza.zh-CN.json)。每个官网限定方案包含编号、试搭图、中文标题和简介、六色、款式和摆件。 |
| 设置与手账 | 直接改 `settings.html` 和 `stats.html` 的文字、title、placeholder 或 aria-label。 |
| 客户端脚本和原生菜单 | 直接传给 `InkLocale.text`、`InkLanguage.text`、`language::text` 的单行中文常量会自动收集。表格里的新标签可写成 `/*i18n*/ '换个杯子'`。其他动态键在 [desktop.zh-CN.json](../i18n/desktop.zh-CN.json) 登记，同时更新调用处的中文原句。 |
| 好友和 AI 伙伴 | `partners.js` 的中文标签自动收集。保留 `{action}`、`{status}` 等占位符。 |
| 品牌和套装名称 | [glossary.json](../i18n/glossary.json)。单独出现的术语直接采用指定译名。长句只向模型提供命中的术语，由校对者确认语境。 |

自动收集只识别简单的引号字面量，不执行应用代码。动态拼接、复数规则、商店内特定语境的覆盖文案仍由对应组件处理。新增文案应复用现有查表和插值机制。标记只帮助提取，界面仍须使用翻译结果。

## 增量更新

在仓库根目录用 Python 3.9 或更高版本运行，无第三方依赖。

```sh
python3 tools/i18n.py plan
python3 tools/i18n.py translate
python3 tools/i18n.py check
```

- `plan` 只列出待翻译的原文和目标语言。空对象表示没有待译内容。
- `translate` 有待译项时才调用模型，并同步静态文件。首次使用需设置环境变量 `INKPAW_I18N_MODEL`。默认服务地址为 `http://127.0.0.1:11434/v1/chat/completions`，可用 `INKPAW_I18N_URL` 指向兼容 Chat Completions 的完整 HTTPS 地址。可选的 `INKPAW_I18N_KEY` 只从环境读取。请勿提交密钥。
- `sync` 只同步本地已有内容，适合调整术语、删除文案或导入译稿。
- `check` 只读且离线，检查缺键、格式、占位符、标题标签、技术字段和生成结果。官网构建会自动执行。桌面打包使用 `check --desktop-only`，不受官网草稿影响。

只有显式运行 `translate` 才会向配置的服务发送待译原文、所属模块、目标语言和相关术语。一次最多 12 条。返回结构错误、校验失败或翻译期间源文件发生变化时不会覆盖词典。

### 没有翻译接口时

```sh
mkdir -p build
python3 tools/i18n.py plan > build/translations.json
```

让 Codex 或译者为每项添加 `translations`，只填 `languages` 要求的语言，保留原文和键。例如某条只缺日语时，填好的文件如下。

```json
{
  "site.navInstall": {
    "source": "安装",
    "languages": ["ja"],
    "translations": {"ja": "インストール"}
  }
}
```

```sh
python3 tools/i18n.py sync --from-file build/translations.json
python3 tools/i18n.py check
```

## 校对和提交

查看 Git 差异，检查按钮长度、语气、专有名词和换行。已校对的译文保存在 `site/i18n.js`、`plaza/index.json`、`companion/web/locales/catalog.js`、`companion/web/locales/partners-ja.js`。可以直接校对这些文件的外语列，保留中文和格式。它们同时是下次增量更新的翻译记忆，请和源文件一起提交。客户端列顺序固定为简中、英语、日语、繁中、韩语。

```sh
python3 tests/check_i18n.py
node tools/validate-plaza.cjs
node tools/build-site.cjs
node tests/site-check.cjs build/site-review
node tests/language-check.cjs
```

增量测试只在临时副本和本机模拟服务上运行。浏览器测试环境见[官网验收说明](website.md)。
