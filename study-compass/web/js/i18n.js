/* Study Compass — English interface.
   The app is written in Chinese; when English is chosen, this layer swaps the interface
   text as it appears. Your own content (notes, books, file names) is never changed. */
"use strict";

const EN_TEXT = {
  // navigation & common
  "主导航": "Main navigation", "底部导航": "Bottom navigation", "知识库目录": "Knowledge folders", "笔记目录": "Note folders",
  "首页": "Home", "项目": "Projects", "知识库": "Knowledge", "笔记": "Notes", "搜索": "Search", "阅读": "Reading", "摄影": "Photos", "设置": "Settings", "更多": "More",
  "确定": "OK", "取消": "Cancel", "关闭": "Close", "保存": "Save", "创建": "Create", "新建": "New", "删除": "Delete", "完成": "Done", "打开": "Open", "添加": "Add", "修改": "Edit", "移除": "Remove", "复制": "Copy", "导入": "Import", "生成": "Generate", "返回": "Back", "全部": "All", "名称": "Name", "描述": "Description", "颜色": "Color", "标签": "Tags", "日期": "Date", "路径": "Path", "标题": "Title", "分类": "Category", "摘要": "Summary", "想法": "Thoughts", "目录": "Contents", "筛选": "Filter", "更多操作": "More actions",
  "连不上 Study Compass，确认电脑上的程序还开着": "Can't reach Study Compass. Make sure it is still running on your computer.",
  "这一页没有打开：": "This page could not open: ", "还有内容在保存，确定离开吗？": "Something is still saving. Leave anyway?",
  // dates
  "刚刚": "just now", "昨天": "yesterday",
  // kinds
  "知识点": "Knowledge", "项目文档": "Project doc",
  // file actions
  "新建文件夹": "New folder", "放到这里": "Put it here", "输入名字查找": "Type to search", "没有找到": "Nothing found", "已新建文件夹": "Folder created",
  "重命名": "Rename", "文件夹名称": "Folder name", "新的名字": "New name", "已重命名": "Renamed", "移动到…": "Move to…", "已移动": "Moved", "复制一份": "Duplicate", "已复制": "Copied",
  "归档到知识库": "Archive to knowledge", "已归档到知识库": "Archived to knowledge", "已删除": "Deleted",
  "文件夹和里面的所有内容都会被删除，不能恢复。": "The folder and everything in it will be deleted. This cannot be undone.", "删除后不能恢复。": "This cannot be undone.",
  "要在知识库里新建它吗？": "Create it in your knowledge base?", "流程图写法有误，双击修改": "The diagram has an error. Double-click to fix it.",
  "收件箱": "Inbox", "空文件夹": "Empty folder", "在这里新建": "New page here", "文件夹操作": "Folder actions", "文档操作": "Page actions",
  // editor
  "已保存": "Saved", "保存中…": "Saving…", "没有保存成功": "Not saved", "编辑中": "Editing", "重命名、移动、复制、删除": "Rename, move, duplicate, delete",
  "格式": "Formatting", "段落样式": "Paragraph style", "正文": "Text", "大标题": "Title", "小标题": "Subheading",
  "加粗 (Ctrl+B)": "Bold (Ctrl+B)", "加粗": "Bold", "斜体 (Ctrl+I)": "Italic (Ctrl+I)", "斜体": "Italic", "列表": "List", "编号列表": "Numbered list", "待办清单": "Checklist", "引用": "Quote",
  "链接到其他笔记或知识点": "Link to another note or page", "链接": "Link", "插入图片": "Insert image", "手绘": "Sketch", "流程图": "Diagram", "表格": "Table",
  "从这里开始写…": "Start writing…", "继续追问": "Keep asking", "对这一页还有什么想深入了解的？": "What would you like to explore further about this page?", "问 AI": "Ask AI",
  "正在思考…": "Thinking…", "加到这一页": "Add to this page", "已加到页面末尾": "Added to the end of the page", "提到这一页的地方": "Pages that mention this",
  "这一页刚被更新，已刷新": "This page was just updated and has been refreshed", "链接到哪一页？": "Link to which page?",
  "每行写一步，用箭头连接，例如：A[读论文] --> B[做笔记]。右边会实时显示图。": "Write one step per line and connect them with arrows, e.g. A[Read paper] --> B[Take notes]. The diagram updates on the right.",
  "画笔": "Pen", "橡皮": "Eraser", "粗细": "Size", "撤销": "Undo", "清空": "Clear", "插入": "Insert", "墨色": "Ink", "红色": "Red", "蓝色": "Blue", "绿色": "Green", "橙色": "Orange",
  // home
  "慢慢来，每一步都算数。": "Take your time. Every step counts.", "今天也在一点点长出来。": "Growing a little, today too.",
  "记下来的东西，会悄悄变成你的一部分。": "What you write down quietly becomes part of you.", "不必赶路，沿途的风景也是收获。": "No need to rush; the view along the way counts too.",
  "学过的东西，总会在某一天帮到你。": "What you learn will help you someday.", "每一个小小的开始，都值得被记住。": "Every small beginning is worth remembering.",
  "今天想了解点什么新东西？": "What would you like to learn today?",
  "个知识点": " knowledge pages", "篇笔记": " notes", "本书和文章": " books & articles", "张照片": " photos",
  "我的项目": "My projects", "全部项目": "All projects", "开始一个新项目": "Start a new project", "最近编辑": "Recently edited",
  "现在在做": "Now:", "每一步都走完了": "Every step is done", "还没有安排步骤": "No steps yet",
  "写下第一篇笔记，它会出现在这里。": "Write your first note and it will show up here.", "写笔记": "Write a note",
  // projects
  "还没开始": "Not started", "正在做": "In progress", "完成了": "Done", "先放一放": "On hold",
  "文件夹": "Folder", "配置文件": "Config file", "数据": "Data", "环境": "Environment", "其他": "Other",
  "计划中": "Planned", "进行中": "Active", "暂停": "Paused", "已完成": "Finished",
  "项目名称": "Project name", "例如：学会做数据分析": "e.g. Learn data analysis", "想做成什么样？": "What would you like it to become?", "一两句话就好，以后可以再改": "A sentence or two is enough; you can change it later.",
  "每个项目一页：要走的步骤、相关的笔记和资料、电脑上的文件位置。": "One page per project: the steps ahead, related notes and materials, and where its files live on your computer.",
  "新项目": "New project", "还没有项目。可以是一门课、一个比赛、一个想学会的技能。": "No projects yet. It could be a course, a competition, or a skill you want to learn.", "开始第一个项目": "Start your first project",
  "还没有安排步骤。展开下面的「编辑步骤」添加，或者让 Claude 帮你拆分。": "No steps yet. Open Edit steps below to add some, or ask Claude to break the project down.",
  "今天": "Today", "项目步骤时间线": "Project timeline", "找不到这个项目。": "This project could not be found.", "回到项目列表": "Back to projects",
  "编辑信息": "Edit details", "还没有项目描述。": "No description yet.", "所有步骤都完成了": "All steps are done", "先给这个项目安排几步吧": "Plan a few steps for this project",
  "可以回顾一下这段旅程": "A good moment to look back on the journey", "把大目标拆成几个 1 到 3 周能完成的小步骤": "Break the big goal into small steps of one to three weeks",
  "步骤": "Steps", "编辑步骤": "Edit steps", "开始": "Start", "结束": "End", "状态": "Status", "进度": "Progress", "备注": "Note", "步骤名称": "Step name", "删除这一步": "Delete this step",
  "添加一步": "Add a step", "有改动还没保存": "Unsaved changes", "Claude 帮你更新进度后，这里会自动刷新": "Refreshes automatically when Claude updates your progress",
  "项目文档": "Project pages", "新文档": "New page", "成长记录": "Journal", "今天在这个项目上做了什么、想到了什么？": "What did you do or think about on this project today?",
  "记下": "Save", "我": "Me", "还没有记录": "Nothing yet", "随手记": "Quick notes",
  "看项目时想到什么就写下来，会存进这个项目的「随手记」文档": "Jot down anything while you look at the project. It goes into this project's Quick notes page.",
  "项目资料": "References", "把相关的笔记和知识点放在这里，随时点开参考。": "Keep related notes and knowledge pages here to open any time.", "移出项目资料": "Remove from references", "还没有添加资料": "No references yet",
  "电脑上的位置": "On this computer", "记下项目文件夹、配置文件、数据集的位置，以后一点就能打开。": "Save where the project folder, config files and datasets live, and open them with one click.",
  "名称，例如 项目代码": "Name, e.g. Source code", "还没有文档": "No pages yet", "新的一步": "New step", "记下了": "Saved",
  "把哪一页加入项目资料？": "Add which page to references?", "已加入项目资料": "Added to references", "已移出项目资料": "Removed from references", "已修改": "Updated", "已添加": "Added",
  "复制路径": "Copy path", "已复制路径": "Path copied", "复制这个路径": "Copy this path", "保存修改": "Save changes", "已移除（电脑上的文件不受影响）": "Removed (files on your computer are untouched)",
  "文档名称": "Page name", "删除这个项目": "Delete this project",
  "项目的步骤、记录和文档都会被删除，不能恢复。电脑上登记的文件夹不受影响。": "The project's steps, journal and pages will be deleted. This cannot be undone. Folders on your computer are untouched.",
  "目标日期（可不填）": "Target date (optional)", "用逗号分开": "Separate with commas", "项目信息已保存": "Project details saved", "项目刚被更新，已刷新": "The project was just updated and has been refreshed",
  "这一页已经不在了，可能被移动或删除": "This page is gone; it may have been moved or deleted", "打开编辑": "Open to edit", "回到项目": "Back to project", "回到项目列表": "Back to projects",
  // knowledge & notes
  "新知识点": "New page", "还没有知识点": "No knowledge pages yet", "新笔记": "New note", "还没有笔记": "No notes yet", "知识点名称": "Page name", "笔记标题": "Note title",
  "想了解什么？": "What would you like to learn?",
  "输入一个关键词或问题，AI 会为你写一页知识文档，存进知识库。之后你可以修改，也可以继续追问。": "Type a keyword or question and AI will write a knowledge page for you. You can edit it afterwards and keep asking follow-up questions.",
  "例如：贝叶斯定理、注意力机制、怎么写文献综述": "e.g. Bayes' theorem, attention mechanism, how to write a literature review",
  "导入文件": "Import files", "把 Word、PDF、EPUB、TXT、网页等文件变成知识点": "Turn Word, PDF, EPUB, TXT or web pages into knowledge pages",
  "还是空的": "Still empty", "未分类": "Uncategorized", "知识库还是空的。试试上面的 AI 生成，或者点左上角的加号新建。": "Your knowledge base is empty. Try AI above, or press + at the top left to add a page.",
  "存到知识库的哪个分类？": "Save to which category?", "正在写…": "Writing…",
  "课堂笔记、想法、草图都可以放在这里。整理好的笔记可以归档到知识库。": "Class notes, ideas and sketches all go here. Archive polished notes into your knowledge base.",
  "还没有笔记。写下今天学到的一件事吧。": "No notes yet. Write down one thing you learned today.",
  "导入到知识库的哪个分类？": "Import into which category?", "导入文件到知识库": "Import files into knowledge", "把文件拖到这里，或点击选择": "Drag files here, or click to choose",
  "Word（.docx）、PDF、EPUB、TXT、Markdown、网页（.html）": "Word (.docx), PDF, EPUB, TXT, Markdown, web page (.html)", "正在导入…": "Importing…", "已存为知识点": "Saved as a knowledge page",
  "问我的知识库": "Ask my knowledge", "写一页新知识": "Write a new page", "同时上网搜索": "Also search the web", "知识图谱": "Knowledge graph",
  "从你的知识库和笔记里找到相关段落，再让 AI 根据它们回答，并标出出处。": "Finds matching passages in your knowledge base and notes, then AI answers from them and shows where each point came from.",
  "例如：过拟合怎么判断？RAG 有哪几种检索方式？": "e.g. How do I tell if a model is overfitting?", "长文档按章节自动拆成多页": "Split long documents into pages by chapter", "拆分成多页…": "Split into pages…",
  "公开设置…": "Sharing…", "公开": "Public", "私人": "Private", "发布与分享": "Publish & share", "已连接 GitHub": "GitHub connected", "还没有连接": "Not connected",
  "把设为公开的知识、笔记和项目发布成一个网站（GitHub Pages），任何拿到链接的人都能看，也会出现在其他人的「探索」里。私人内容永远不会被上传。": "Publish the knowledge, notes and projects you marked public as a website (GitHub Pages). Anyone with the link can read it, and it shows up in other people's Explore. Private content is never uploaded.",
  "网站名称": "Site name", "一句话介绍": "Short bio", "GitHub 仓库名": "GitHub repository", "例如：电子信息专业，在学机器学习和嵌入式": "e.g. EE student learning machine learning and embedded systems",
  "发布公开内容": "Publish public content", "导出网站文件": "Export site files", "打开我的网站": "Open my site",
  "探索": "Explore", "看看其他人用 Study Compass 公开分享的项目和笔记。遇到有用的，可以收藏到自己的知识库。": "See projects and notes other people share from Study Compass. Save anything useful to your own knowledge base.",
  "分享我的内容": "Share my content", "搜索花园，例如 机器学习、考研、嵌入式": "Search gardens, e.g. machine learning, embedded", "正在加载…": "Loading…",
  // reading
  "未读": "Unread", "在读": "Reading", "读完": "Finished", "文章": "Articles",
  "导入书和文章，读的时候可以翻译、摘录，读完让 AI 帮你整理成知识点。": "Import books and articles. Translate and highlight as you read, then let AI turn them into knowledge.",
  "导入书或文章": "Import a book or article", "书架还是空的。可以导入 EPUB、PDF、Word、TXT，或者粘贴一篇网页文章的链接。": "Your shelf is empty. Import an EPUB, PDF, Word or TXT file, or paste a link to an article.",
  "导入第一本": "Import your first book", "读完了": "Finished", "这里还没有内容": "Nothing here yet",
  "放到书架…": "Put on a shelf…", "放到哪个书架？": "Which shelf?", "书架名称，例如 专业书、小说、论文": "Shelf name, e.g. Textbooks, Novels, Papers", "放好": "Done",
  "移出书架": "Remove from shelf", "已移出书架": "Removed from shelf", "标为在读": "Mark as reading", "标为读完": "Mark as finished", "已更新": "Updated",
  "书和摘录记录会被删除；已经写进读书笔记的内容会保留。": "The book and its highlights will be deleted; what's already in your reading notes stays.",
  "EPUB、PDF、Word（.docx）、TXT、Markdown、网页（.html）": "EPUB, PDF, Word (.docx), TXT, Markdown, web page (.html)", "或者粘贴一篇网页文章的链接": "Or paste a link to an article",
  "已加入书架": "Added to your shelf", "开始读": "Start reading", "找不到这本书，可能已被删除。": "This book could not be found. It may have been deleted.", "回到书架": "Back to shelf",
  "对照翻译": "Side-by-side translation", "我的摘录": "My highlights", "整理成知识点": "Turn into knowledge", "字小一点": "Smaller text", "字大一点": "Larger text",
  "翻译": "Translate", "解释": "Explain", "摘录": "Highlight", "写点想法（可不写）": "Add a thought (optional)", "保存摘录": "Save highlight", "已摘录，也写进了读书笔记": "Highlighted and added to your reading notes",
  "已摘录": "Highlighted", "去设置": "Open Settings", "回到原文": "Back to text", "删除摘录": "Delete highlight",
  "选中文字，点「摘录」就会保存在这里，同时写进读书笔记。": "Select text and press Highlight to keep it here and in your reading notes.", "打开读书笔记": "Open reading notes",
  "问任何关于这本书或这篇文章的问题。": "Ask anything about this book or article.", "例如：这一章的核心观点是什么？": "e.g. What is the main idea of this chapter?", "提问": "Ask",
  "AI 正在阅读…": "AI is reading…", "AI 正在通读全文，提炼要点和概念…": "AI is reading the whole text and pulling out key points and ideas…", "AI 正在翻译…": "AI is translating…", "AI 正在思考…": "AI is thinking…",
  "建议存进知识库的概念": "Ideas worth keeping", "存进知识库": "Save to knowledge", "整理好了": "All set", "连同译文一起摘录": "Highlight with translation", "连同解释一起摘录": "Highlight with explanation",
  "翻译中…": "Translating…", "（没有译出来）": "(not translated)", "对照翻译已打开，滚动到哪里就翻译到哪里": "Side-by-side translation is on. It translates as you scroll.",
  "正在打开 PDF…": "Opening PDF…", "（无标题）": "(untitled)",
  // photos
  "按相册存放照片和图片，每张都可以写下当时的想法。": "Keep photos and images in albums, with a note on each.", "新相册": "New album", "比如：旅行、日常、作品": "e.g. Travel, Everyday, Work",
  "相册名称": "Album name", "重命名相册": "Rename album", "删除相册": "Delete album", "只能删除空相册。照片可以先移动到别的相册。": "Only empty albums can be deleted. Move the photos to another album first.",
  "找不到这个相册。": "This album could not be found.", "回到摄影": "Back to photos", "全部相册": "All albums", "相册操作": "Album actions", "给这个相册写一句话": "Write a line about this album",
  "添加照片": "Add photos", "把照片拖到这里，或点击选择": "Drag photos here, or click to choose", "上一张": "Previous", "下一张": "Next", "这张照片背后的故事…": "The story behind this photo…",
  "移动到新相册": "Move to a new album", "复制到新相册": "Copy to a new album", "移动到哪个相册？": "Move to which album?", "复制到哪个相册？": "Copy to which album?",
  "移动到其他相册": "Move to another album", "复制到其他相册": "Copy to another album", "下载原图": "Download original", "删除照片": "Delete photo", "删除这张照片？": "Delete this photo?", "照片": "Photo",
  // search & settings
  "搜索笔记、知识点、项目文档和书": "Search notes, knowledge, project pages and books",
  "在 console.anthropic.com 申请 API Key": "Get an API key at console.anthropic.com", "在 platform.deepseek.com 申请 API Key": "Get an API key at platform.deepseek.com",
  "通义千问": "Qwen", "在阿里云百炼控制台申请 API Key": "Get an API key in the Alibaba Cloud Model Studio console", "在 platform.moonshot.cn 申请 API Key": "Get an API key at platform.moonshot.cn",
  "本地模型（Ollama）": "Local model (Ollama)", "装好 Ollama 并下载模型后即可使用，不需要 Key，也不联网": "Works once Ollama and a model are installed. No key needed, no internet.",
  "其他（OpenAI 兼容）": "Other (OpenAI-compatible)", "填写服务商提供的接口地址、模型名和 Key": "Enter the endpoint, model name and key from your provider",
  "你的名字": "Your name", "首页会用它和你打招呼": "Used to greet you on the home page", "外观": "Appearance", "晨光": "Morning", "暖纸色，衬线标题": "Warm paper, serif headings",
  "夜读": "Night", "深色，适合晚上": "Dark, easy on the eyes at night", "清爽": "Clear", "明亮简洁": "Bright and simple",
  "AI 助手": "AI assistant", "已设置": "Set up", "还没有设置": "Not set up",
  "用于阅读时的翻译和解释、知识库里的 AI 生成与追问、把书整理成知识点。选一个服务商，填入 API Key 就能用。": "Used for translating and explaining while you read, writing and answering questions in your knowledge base, and turning books into knowledge. Choose a provider and add an API key.",
  "接口地址": "Endpoint", "模型": "Model", "模型名以服务商官网为准，可以随时修改。": "Check your provider's website for current model names. You can change it any time.",
  "粘贴你的 API Key": "Paste your API key", "翻译成": "Translate into", "选中文时，中文内容会翻译成英文。": "When this is Chinese, Chinese text is translated into English.",
  "测试连接": "Test connection", "AI 设置已保存": "AI settings saved", "正在连接…": "Connecting…", "连接成功，可以用了": "Connected. Ready to use.",
  "所有内容都是普通文件，存在你电脑上的这个文件夹里，可以直接用文件管理器、Obsidian 或 Claude 打开。": "Everything is stored as plain files in this folder on your computer. Open them with your file manager, Obsidian or Claude.",
  "在 iPad 或手机上使用": "Use it on an iPad or phone", "语言": "Language", "重新打开新手引导": "Show the welcome guide again",
  "检查更新": "Check for updates", "已经是最新版本": "You're up to date", "正在重新启动…": "Restarting…",
  "这个文件夹不是用 git 安装的，请按 README 重新用 git clone 安装后再用自动更新": "This copy wasn't installed with git. Reinstall with git clone (see README) to use automatic updates.", "更新": "Updates", "退出 Study Compass": "Quit Study Compass", "正在检查…": "Checking…", "重新启动": "Restart",
  // server messages
  "找不到这个文件，它可能已被移动或删除": "This file could not be found. It may have been moved or deleted.",
  "顶层文件夹（项目、知识库、笔记等）不能移动或删除": "Top-level folders (Projects, Knowledge, Notes…) can't be moved or deleted",
  "目标位置已经有同名的文件或文件夹": "Something with that name already exists there", "不能把文件夹移动到它自己里面": "A folder can't be moved into itself",
  "请选择一个具体的文件夹": "Please choose a folder", "已经在这个相册里了": "It's already in this album", "已经有这个名字的相册": "An album with this name already exists",
  "只能在运行 Study Compass 的那台电脑上打开文件夹": "Folders can only be opened on the computer running Study Compass",
  "这份读物的文字太少，或者是扫描版 PDF，AI 暂时整理不了": "This text is too short, or it's a scanned PDF, so AI can't summarize it yet",
  "API Key 无效或没有权限，请在「设置」里检查。": "The API key is invalid or lacks permission. Check it in Settings.",
  "找不到这个模型或接口地址，请检查「设置」里的模型名和接口地址。": "Model or endpoint not found. Check them in Settings.",
  "请求太频繁或额度用完了，稍后再试。": "Too many requests or out of credit. Try again later.",
  "AI 返回的内容看不懂，换个模型试试。": "The AI's reply couldn't be read. Try another model.",
  "AI 没有按格式返回，请再试一次。": "The AI's reply wasn't in the expected format. Please try again.", "AI 返回的格式有误，请再试一次。": "The AI's reply wasn't in the expected format. Please try again.",
};

// text that contains names, numbers or file names
const EN_PATTERNS = [
  [/^(早上好|中午好|下午好|晚上好|夜深了)(，(.+))?$/, (m, g, _, n) => ({ 早上好: "Good morning", 中午好: "Good afternoon", 下午好: "Good afternoon", 晚上好: "Good evening", 夜深了: "Still up late" }[g] + (n ? `, ${n}` : ""))],
  [/^现在在做：(.+)$/, "Now: $1"],
  [/^第 (\d+) 步，共 (\d+) 步( · 目标日期 (.+))?$/, (m, a, b, c, d) => `Step ${a} of ${b}${d ? ` · target ${d}` : ""}`],
  [/^目标日期 (.+)$/, "Target $1"],
  [/^读到 (\d+)%$/, "$1% read"],
  [/^(\d+) 张$/, "$1 photos"], [/^(\d+) 张( · )(.+)$/, "$1 photos$2$3"],
  [/^(.*) · (\d+) 条摘录(.*)$/, "$1 · $2 highlights$3"], [/ · 读到 (\d+)%/, " · $1% read"],
  [/^我的摘录（(\d+)）$/, "My highlights ($1)"],
  [/^新增或补充了 (\d+) 个知识点，摘要写进了读书笔记。$/, "Added or updated $1 knowledge pages; the summary went into your reading notes."],
  [/^正在添加 (\d+) \/ (\d+)…$/, "Adding $1 / $2…"], [/^添加了 (\d+) 张照片$/, "Added $1 photos"],
  [/^已放到书架「(.*)」$/, "Put on shelf: $1"], [/^已移动到「(.*)」$/, "Moved to $1"], [/^已复制到「(.*)」$/, "Copied to $1"],
  [/^删除「(.*)」？$/, "Delete “$1”?"], [/^删除相册「(.*)」？$/, "Delete album “$1”?"],
  [/^把「(.*)」移动到$/, "Move “$1” to"], [/^把「(.*)」归档到知识库的哪个分类？$/, "Archive “$1” into which category?"],
  [/^在「(.*)」里新建$/, "New inside “$1”"], [/^在(知识库|笔记)里新建$/, (m, a) => `New in ${a === "知识库" ? "Knowledge" : "Notes"}`],
  [/^还没有「(.*)」这一页$/, "There's no page called “$1” yet"], [/^新建知识点：(.*)$/, "New page: $1"],
  [/^已重命名，并更新了 (\d+) 处链接$/, "Renamed and updated $1 links"], [/^打不开这一页：(.*)$/, "Couldn't open this page: $1"],
  [/^没有找到「(.*)」。换个短一点的词试试。$/, "Nothing found for “$1”. Try a shorter word."],
  [/^已有书架：(.*)；输入新名字可以新建$/, "Existing shelves: $1. Type a new name to create one."],
  [/^已存进「随手记」$/, "Saved to Quick notes"], [/^在「(.*)」里新建$/, "New inside “$1”"],
  [/^已保存（(.*)），不改就留空$/, "Saved ($1). Leave empty to keep it."],
  [/^Key 只保存在你自己电脑上的 (.*)，不会放进数据文件夹，也不会上传到 GitHub。$/, "Your key is stored only on this computer in $1. It is never placed in your data folder or uploaded to GitHub."],
  [/^在电脑上用$/, "On your computer, start it with"], [/^启动，再用平板或手机打开窗口里显示的链接（同一个 Wi-Fi）。$/, ", then open the link it shows on your tablet or phone (same Wi-Fi)."],
  [/^Ctrl \+ Enter 保存$/, "Ctrl + Enter to save"],
  [/^(.+)（(还没开始|正在做|完成了|先放一放)，(\d+)%）([\s\S]*)$/, (m, a, b, c, d) => `${a} (${EN_TEXT[b]}, ${c}%)${d}`],
  [/^(.+)的笔记$/, "Note $1"], [/^笔记 · (.+)$/, "Notes · $1"], [/^知识点 · (.+)$/, "Knowledge · $1"], [/^项目文档 · (.+)$/, "Project page · $1"],
  [/^(\d+) 分钟前$/, "$1 min ago"], [/^(\d+) 小时前$/, "$1 h ago"],
  [/^查看照片 (.*)$/, "View photo $1"], [/^颜色 (\d)$/, "Color $1"], [/^(.+) · Claude$/, "$1 · Claude"], [/^(.+) · 我$/, "$1 · Me"],
  [/^更新没有成功（可能是网络问题，或者你改过程序文件）：/, "The update didn't finish (a network problem, or program files were changed locally):"],
  [/^检查更新失败：(.*)$/, "Couldn't check for updates: $1"],
  [/^(.+) 的知识花园$/, "$1's knowledge garden"],
  [/^已保存（(.*)），不改就留空$/, "Saved ($1). Leave empty to keep it."],
  [/^token 在 GitHub → Settings → Developer settings → Personal access tokens 里创建，勾选 public_repo 权限即可。它只保存在你电脑上的 (.*)。$/, "Create a token in GitHub → Settings → Developer settings → Personal access tokens with the public_repo scope. It is stored only on this computer in $1."],
  [/^联网搜索没有结果，可能是网络连不上搜索引擎。/, "The web search returned nothing; the search engine may be unreachable from this network."],
  [/^这个文件夹没有登记在项目里$/, "This folder isn't registered under the project"],
  [/^没有需要提交的改动。$/, "Nothing to commit."], [/^请先写一句提交说明$/, "Write a commit message first"],
  [/^这台电脑上还没有安装 Git。/, "Git isn't installed on this computer. Install it from https://git-scm.com and try again."],
  [/^推送或拉取需要登录 GitHub。/, "Pushing or pulling needs a GitHub sign-in. Run git push once in your own terminal (Windows shows a sign-in window); it works here afterwards. "],
  [/^远程仓库有你本地没有的提交。先点「拉取」，再推送。/, "The remote has commits you don't have yet. Pull first, then push. "],
  [/^Git 还不知道你是谁。/, "Git doesn't know who you are yet. In a terminal, run git config --global user.name \"Your Name\" and git config --global user.email \"you@example.com\"."],
  [/^需要访问口令/, "An access code is needed: open the full link shown in the Study Compass window on your computer."],
];

const SKIP_I18N = ".prose, .reading, .pdf-pages, .ai-out, .quote, .excerpt p, .excerpt .tr2, .fu-a, .fu-q, .tr, .cover .ct, .cover .ca, .bt, .pcard .pname, .proj-head h1 > .pn, .recent .t b, .hit b, .list-item, .chip, .journey li > div:not(.meta), .places b, .places code, textarea, [contenteditable=true], #lbCap, .snip, .mentions a, .group-label .t, .shelf h2, .album:not(.add) b, .articles b, .sp-head > span:first-child, .reader-bar .title, .page-head h1.album-name, #graph, .graph-side h3, .graph-side .rel a, .graph-legend span, .concepts, .sources, .kb-prose, .split-list, .garden-card, .garden-head h1, .garden-head .sub, .garden-projects, .garden-list, .garden-page article, .changes, .commits, .code-answer, .code-out, .diff-box, .code-path, .pub-list, .tag";

function translateString(s) {
  if (!s || !/[一-鿿「」（）]/.test(s)) return s;
  const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0], core = s.trim();
  if (EN_TEXT[core] !== undefined) return lead + EN_TEXT[core] + trail;
  for (const [re, rep] of EN_PATTERNS) if (re.test(core)) return lead + core.replace(re, rep) + trail;
  return s;
}

function translateTree(root) {
  if (!EN()) return;
  if (root.nodeType === 3) {
    const p = root.parentElement;
    if (p && !p.closest(SKIP_I18N) && !["SCRIPT", "STYLE"].includes(p.nodeName)) {
      const t = translateString(root.nodeValue);
      if (t !== root.nodeValue) root.nodeValue = t;
    }
    return;
  }
  if (root.nodeType !== 1) return;
  if (root.closest && root.closest(SKIP_I18N) && !root.matches?.("textarea, input")) return;
  for (const el of [root, ...root.querySelectorAll("[placeholder], [title], [aria-label], [data-placeholder]")]) {
    if (!el.getAttribute) continue;
    for (const a of ["placeholder", "title", "aria-label", "data-placeholder"]) {
      const v = el.getAttribute(a);
      if (v) { const t = translateString(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP_I18N) || p.nodeName === "SCRIPT" || p.nodeName === "STYLE") continue;
    const t = translateString(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
}

const i18nObserver = new MutationObserver((muts) => {
  if (!EN()) return;
  for (const m of muts) {
    if (m.type === "characterData") translateTree(m.target);
    else m.addedNodes.forEach(translateTree);
  }
});

function setLang(lang) {
  LANG = lang === "en" ? "en" : "zh";
  try { localStorage.setItem("sc.lang", LANG); } catch { /* ignore */ }
  document.documentElement.lang = EN() ? "en" : "zh-CN";
  i18nObserver.disconnect();
  if (EN()) {
    i18nObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    translateTree(document.body);
  }
}
setLang(LANG);
