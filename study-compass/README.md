# Study Compass

一个陪你学习和成长的本地应用：管理项目、积累知识、写笔记、读书、存照片。所有内容都是你电脑上的普通文件，可以接入 AI 帮你翻译、讲解和整理。

A local-first companion for learning and personal growth — projects, a knowledge base, notes, reading and photos, stored as plain files on your own computer, with optional AI for translation, explanations and turning what you read into knowledge.

![首页](docs/home.png)

## 它能做什么

| 板块 | 用来做什么 |
| --- | --- |
| **首页** | 问候、今天的日期、你的项目、最近编辑过的内容。不催促、不提醒到期，只是陪着你 |
| **项目** | 一个项目一页：要走的步骤（时间线）、现在在做什么、成长记录、项目文档、随手记；可以把相关的笔记和知识点加入「项目资料」，随时在侧边打开参考；记下项目文件夹和配置文件在电脑上的位置，一点就能打开；登记代码文件夹后，可以看改动、提交、拉取、推送，让 AI 写提交说明、检查改动、回答关于代码的问题 |
| **知识库** | 按分类整理知识点。**问我的知识库**：先找到你资料里的相关段落，再让 AI 根据它们回答，每句话标出出处；**写一页新知识**：AI 写一页知识文档，你可以修改、继续追问；两种都可以勾选「同时上网搜索」。导入 Word、PDF、EPUB、TXT、网页文件时，长文档会按章节拆成互相链接的多页。**知识图谱**把所有知识点和它们的关系画成一张图 |
| **笔记** | 所见即所得的编辑器，不用写任何符号；支持标题、列表、待办、表格、图片、手绘和流程图；整理好的笔记可以一键归档到知识库 |
| **搜索** | 在所有笔记、知识点、项目文档和书里查找 |
| **阅读** | 导入 EPUB、PDF、Word、TXT、Markdown、网页文件，或者粘贴文章链接。选中文字可以翻译、解释、摘录；打开对照翻译，滚到哪里译到哪里；读完让 AI 提炼要点和概念，确认后存进知识库 |
| **摄影** | 按相册存放照片和图片，每张都能写下想法和日期 |
| **探索** | 看看其他人公开分享的项目和笔记，有用的可以收藏到自己的知识库，也可以去对方的 GitHub 留言讨论 |

知识、笔记和项目**默认都是私人的**，只保存在你的电脑上。想分享的页面、文件夹或项目，可以在「⋯ → 公开设置」里设为公开，再在「设置 → 发布与分享」里一键发布成你自己的网站（GitHub Pages）。

每个板块都能自己整理文件：新建文件夹、重命名、移动、复制、删除（点「⋯」或右键）。重命名后，其他页面里指向它的链接会自动更新。

| 阅读与对照翻译 | AI 生成知识文档并继续追问 |
| --- | --- |
| ![阅读](docs/reader.png) | ![知识库](docs/knowledge-ai.png) |

| 问我的知识库（带出处） | 知识图谱 |
| --- | --- |
| ![问答](docs/kb-ask.png) | ![图谱](docs/graph.png) |

| 项目里的代码助手 | 发布出去的个人网站 |
| --- | --- |
| ![代码](docs/code.png) | ![网站](docs/site.png) |

三套外观可以在「设置」里切换：晨光（默认）、夜读、清爽。界面支持中文和 English。电脑、iPad、手机都能用。

| 夜读 | 清爽 | 手机 |
| --- | --- | --- |
| ![夜读](docs/theme-night.png) | ![清爽](docs/theme-clear.png) | ![手机](docs/phone.png) |

## 安装（推荐用 Git，以后更新和修改都不用重新下载）

需要两样东西：**Python 3.9+**（安装时勾选 Add to PATH）和 **Git**（<https://git-scm.com>）。不需要安装任何 Python 依赖。

```bash
cd D:\                                   # 放在你喜欢的位置
git clone https://github.com/<你的用户名>/study-compass.git
cd study-compass
```

然后双击 **`install-desktop-shortcut.bat`**，桌面和开始菜单会出现「Study Compass」图标。以后就像普通软件一样，双击图标打开，它会在自己的窗口里运行（用电脑自带的 Edge 或 Chrome，没有浏览器地址栏）。退出：设置 → 退出 Study Compass。

第一次打开会有一个简短的引导：选择中文或 English、选外观、填称呼、选你想用它做什么（会自动建好知识库分类）。之后都可以在「设置」里改。

![引导](docs/onboarding.png)

不想装 Git 也可以下载 ZIP 解压，双击 `start.bat` 运行，只是以后更新要重新下载。

### 更新

- 在应用里：**设置 → 检查更新**，下载好后点「重新启动」；
- 或者双击 `update.bat`（macOS / Linux 运行 `./update.sh`）。

更新只会改动程序文件。你的内容在 `vault/` 文件夹里，AI 设置和 Key 在 `~/.study-compass/config.json`，两者都不在 Git 管理范围内，更新时不会被碰到。

### 自己修改这个应用

clone 下来的文件夹就是正在运行的程序，没有编译步骤：

| 改了什么 | 怎么看到效果 |
| --- | --- |
| `web/` 里的界面文件（HTML / CSS / JS） | 在窗口里按 `Ctrl + R` 刷新 |
| `server.py`、`ai.py`、`library.py` | 设置 → 退出，再从桌面图标打开 |

改完想保存到 GitHub：

```bash
git add -A
git commit -m "说明你改了什么"
git push
```

如果你在本地改过程序文件，「检查更新」会提示无法自动合并；先 `git commit` 你的改动，再运行 `git pull` 即可。

### 其他启动方式

```bash
python server.py                         # 在浏览器标签页里打开
python server.py --app                   # 在独立窗口里打开（桌面图标用的就是这个）
python server.py --vault D:/StudyVault   # 把内容放在别的文件夹（比如同步盘）
python server.py --port 9000             # 换端口
python server.py --lan                   # 让同一 Wi-Fi 下的 iPad / 手机也能打开
```

第一次运行时，程序会把 `vault.example/`（示例内容）复制成 `vault/`，以后你的内容都存在 `vault/` 里。

### 在 iPad 或手机上使用

1. 在电脑上用 `python server.py --lan` 启动；
2. 窗口里会显示一个带访问口令的链接，在 iPad 或手机的浏览器里打开它；
3. Safari 里选「添加到主屏幕」，用起来就像一个 App。

口令每次启动都会变，可以用环境变量 `SC_TOKEN` 固定。Windows 第一次使用时，防火墙会询问是否允许，选「专用网络」即可。

## 接入 AI

在「设置 → AI 助手」里选一个服务商，填入 API Key 即可：Claude、DeepSeek、通义千问、Kimi，或者任何兼容 OpenAI 接口的服务；也可以用 Ollama 在本机运行模型，不需要 Key，也不联网。

API Key 只保存在你自己电脑的 `~/.study-compass/config.json`，不在数据文件夹里，也不会进入 Git 仓库。没有设置 AI 时，除了翻译、生成和整理，其他功能都能正常使用。

## 让 Claude 帮你更新项目进度

`skills/project-timeline/SKILL.md` 是一个 Claude skill。装上之后，你和 Claude 一起做项目时，Claude 会读这个项目的步骤，做完一步就先告诉你打算怎么更新进度，你同意后再写入 `timeline.json`，应用里的时间线会自动刷新。

- Claude 网页 / 桌面版：在 Settings → Capabilities → Skills 里上传 `skills/project-timeline` 文件夹
- Claude Code：把 `skills/project-timeline` 复制到 `~/.claude/skills/`

## 公开、发布与探索

1. 在页面、文件夹或项目上点「⋯ → 公开设置」，选「公开」。没有设置过的内容都是私人的。
2. 在 GitHub → Settings → Developer settings → Personal access tokens 创建一个 token（勾选 `public_repo`），填到「设置 → 发布与分享」。token 只保存在 `~/.study-compass/config.json`。
3. 点「发布公开内容」，确认列表后发布。程序会在你的账号下建一个仓库（默认叫 `study-compass-garden`），打开 GitHub Pages，网址是 `https://你的用户名.github.io/study-compass-garden/`。

发布时只上传公开的页面：指向私人页面的链接会变成普通文字；项目只分享名称、描述、步骤和公开的项目文档，**电脑上的路径和成长记录不会上传**。不用 GitHub 的话，可以点「导出网站文件」，把压缩包放到任何静态网站上。

发布的仓库带有 `study-compass-garden` 标签，所以会出现在其他人的「探索」里。别人的内容在显示前会经过 DOMPurify 清理，收藏时会注明来源。

## 联网搜索

勾选「同时上网搜索」后，程序会用 Bing（连不上时用 DuckDuckGo）搜索，读取前几个网页的正文交给 AI，回答里会列出网页来源。离开你电脑的只有搜索词，不会有你的笔记内容。

## 项目里的代码助手

在项目的「电脑上的位置」登记代码文件夹（类型选「文件夹」），项目页就会出现「代码」卡片：

- 看改动、点文件看差异，勾选要提交的文件后提交，可以顺便记一条成长记录；
- 拉取、推送、切换或新建分支，连接 GitHub 仓库；
- 「AI 写说明」根据改动写提交说明，「AI 检查改动」找可能的 bug，「问问这段代码」选几个文件后提问。

推送需要 Git 已经登录 GitHub：第一次在终端里运行一次 `git push`（Windows 会弹出登录窗口），之后在应用里就能直接推送。

## 给 Claude 用的技能

`skills/` 里有两个技能，可以加到 Claude（Claude Code 或 claude.ai）里：

- `project-timeline`：根据你和 Claude 的实际进度更新项目时间线；
- `project-code`：帮你写项目代码——先读懂仓库，小步修改、测试、写清楚的提交说明，不经同意不推送，并同步更新时间线。

## 内容都是普通文件

```
vault/
├── projects/<项目>/        project.json（信息、资料、电脑位置）、timeline.json（步骤与记录）、docs/
├── knowledge/<分类>/        每个知识点一个 Markdown 文件
├── notes/                   笔记；读书笔记在 notes/读书笔记/
├── library/<书>/            导入的书和文章、摘录、译文缓存
├── photos/<相册>/           照片和缩略图，album.json 里是说明和日期
├── assets/                  笔记里的图片和手绘
└── .study/                  公开设置（visibility.json）和 AI 整理的知识关系（graph.json）
```

- 可以用文件管理器、Obsidian、VS Code 或 Claude 直接打开和修改，应用会自动刷新。
- 页面之间的链接存成 `[[页面名]]`，和 Obsidian 兼容；在应用里它们显示成可点击的链接，不会看到符号。
- `vault/` 已写进 `.gitignore`，**你的个人内容不会被推到公开仓库**。想备份，可以把它单独放进一个私有仓库或同步盘。

## 安全

- 默认只监听 `127.0.0.1`，同一网络里的其他设备访问不到；用 `--lan` 时，其他设备必须带访问口令。
- 拒绝跨站请求和非本机 Host（防 DNS rebinding）；所有读写都限制在数据文件夹内。
- 「在电脑上打开」和代码卡片里的 Git 操作只对项目里登记过的文件夹有效，并且只能在运行程序的那台电脑上用；Git 命令不经过 shell。
- 发布只上传设为公开的内容；GitHub token 和 AI Key 只保存在 `~/.study-compass/config.json`。
- 「探索」里别人的内容用 DOMPurify 清理后才显示，不会执行其中的脚本。

## 技术栈

- 后端：Python 标准库（`server.py`、`library.py`、`ai.py`、`kb.py` 检索与图谱、`websearch.py`、`publish.py`、`repo.py`）
- 知识库检索：BM25，中文按两个字一组建索引，不需要向量模型
- 前端：原生 HTML / CSS / JavaScript，无需构建
- 已内置在 `web/vendor/`（离线可用）：[marked](https://github.com/markedjs/marked)、[Turndown](https://github.com/mixmark-io/turndown)、[Mermaid](https://github.com/mermaid-js/mermaid)、[PDF.js](https://github.com/mozilla/pdf.js)、[DOMPurify](https://github.com/cure53/DOMPurify)
- 字体来自 Google Fonts，离线时自动使用系统字体

## 接下来可能做的

- [ ] 阅读时高亮显示已摘录的句子
- [ ] 打包成可执行文件（不用装 Python）
- [ ] 知识库检索加入向量模型（可选，本地 Ollama）

## License

[MIT](LICENSE)
