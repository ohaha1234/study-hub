# 知屿 · Study Hub

使用 Node.js 22 和 npm。首次安装执行 `npm ci`，随后运行 `npm run dev`，打开 http://127.0.0.1:3000 。初始化脚本只补齐缺失的初始数据。生产模式使用 `npm run build` 和 `npm start -- -H 127.0.0.1`。

## 手机访问

在可信 Wi-Fi 内运行 `npm run dev:lan`。Mac 可用 `ipconfig getifaddr en0` 查看 Wi-Fi 地址，若为空请查看系统设置中的 Wi-Fi 详情。iPhone 在同一网络用 Safari 打开 http://Mac地址:3000 ，点分享，添加到主屏幕。Mac 需保持唤醒，允许局域网连接。跨设备切换时先等待一秒再打开另一端，已打开的阅读页需刷新。

默认没有密码，局域网内可访问该端口的人都能读取和修改数据。可在项目 .env.local 中设置 STUDY_PASSWORD 为自选强 ASCII 密码，重启后用 study 登录。HTTP 不加密，请仅在私人网络使用，勿转发端口。只导入可信文件。查词只向 dictionaryapi.dev 发送所点英文词，无法联网时可自行填写。

## 数据

- src/lib/storage/index.ts 封装本地读写，单进程运行。备份需同时保留 data、uploads/books 和 feedback 下的内容。
- 上传限每本 64 MB。EPUB 按 spine 排序，使用目录和标题，保留文字，忽略原排版、图片与脚本。不支持加密书。PDF.js 在浏览器逐页绘制。
- 进度按章节等权和章内滚动比例计算，PDF 按页计算。书库中的阅读状态可独立调整。
- feedback/FEEDBACK_QUEUE.md 为提交时的追加记录。列表取 data/feedback.json 中的 status。第二、三期入口仅展示规划。当前版本需要连接 Mac，无离线书库。
