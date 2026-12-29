# owlbear_extension
BGM for DND

# 月幕 · Battle Lyrics

为 Owlbear Rodeo 的多地图战斗设计。DM 用 Windows 的网易云音乐或 QQ 音乐正常播放，桌面助手向 Now Playing 读取当前进度和歌词。只在你开启字幕后向房间发送当前行。音频共享需要你另外点击确认。也可以播放自己有权使用的本地音频和 LRC。项目不包含曲目、歌词库、登录凭据或下载器。

## 安装

1. [下载本仓库 ZIP](https://github.com/uuz233/owlbear_extension/archive/refs/heads/main.zip) 并解压。
2. 若 Pages 尚未开启，在 Settings → Pages → Deploy from a branch 选择 main、/docs 并保存。
3. 等 https://uuz233.github.io/owlbear_extension/manifest.json 能显示 JSON 后，在 Owlbear 个人页 Add Extension 中粘贴该地址，并在房间启用月幕。不要把 desktop/manifest.json 填到 Owlbear。
4. 只有 DM 需要在 Chrome 的 chrome://extensions 或 Edge 的 edge://extensions 开发者模式里选「加载已解压的扩展程序」，选择 desktop 文件夹，刷新房间。把助手图标固定在浏览器工具栏。不要将插件和房间分开到不同浏览器个人资料。

## 两分钟测试

1. 在场景里打开两张 Map 图层图片。在月幕中选择地图 A，设为水平 50%、垂直 85%，按本机预览，保存。再选 B，设为 50%、15%，保存。下拉列表附带 ID 前缀方便区分同名图。也可先把视野中心移到要放字的地方，再按「用当前视野中心」和保存。
2. 「全员试字幕」会显示短句。取消某张图的勾选并保存即可单独停用。位置跟随地图外接矩形，字号相对地图宽度。旋转图按外接框计算。多个场景单独保存，复制地图后要为新 ID 重新设置。玩家可自由移动视角，移出地图看不到对应字幕。字幕不接受点击，位置不宜太靠边。
3. DM 在 Owlbear 标签上点浏览器工具栏的月幕助手，保留打开的新标签。看见已连接的房间号后再播放。助手无响应时刷新房间后重开，只保留一个助手窗口。
4. 启动 [Now Playing](https://github.com/Widdit/now-playing-service/releases) 和一个音乐客户端。确认本机 http://127.0.0.1:9863/api/query 能显示当前歌名。助手里点「连接本机歌词」，核对预览后点「向房间显示字幕」。可调翻译和时间差，正值让字幕提前。歌词来自本机服务的匹配结果，版本和曲目可影响准确性，无结果可选自己的 UTF-8 LRC。手动字幕按钮可插入 5 秒台词。
5. 在助手点「共享音频」并在浏览器选择带音频的来源。桌面客户端可能需要 Windows 整个屏幕加系统音频。助手立即停止视频轨，只发送音轨。整个系统音频包含语音、私聊提示及其他应用，可能造成回声，开团前请确认输出隔离。可只用字幕，音乐走现有语音软件。播放器音频受限时请使用自己有权分享的本地文件。
6. 玩家在 Owlbear 面板按「接收 / 重连音乐」，调节音量。切源或刷新后按重连。结束时 DM 分别关闭字幕和共享。切场景前请先停止字幕，避免下一场景已启用的位置提前出现内容。

## 边界与排错

- 本地助手只读取 Now Playing 标准端口的 /api/query、/api/query/progress 和 /api/lyric，不接管账号。若浏览器提示本地网络权限，请核对来源。只使用可共享的音频与字幕。开始后切歌也会自动共享，注意隐私。
- 所有房间成员均可能接收到字幕文本和连接协商信息。地图设置只控制绘制位置，不能用于私密线索。DM 预览仅在自己本地绘制。每张图分别保存，不上传歌曲到仓库。
- 音频通过 WebRTC 点对点传输，使用 Google 公共 STUN，未配置 TURN。直连会向对端暴露网络地址信息。五位玩家需要 DM 发送五路音频。严格 NAT、防火墙、浏览器自动播放和后台节流可能导致无声或延迟。先找一位玩家实测，再逐人加入。无声时可保留字幕、关闭音乐共享，改用已有的语音通道。
- Windows 桌面端、真实 Owlbear 房间、真实多人音频和 GitHub 发布仍待实机验证。程序不保证跨客户端逐字同步。没有后台服务费用或专用服务器要求。
- npm ci 后 npm run build 重建。npm test 测试歌词时间轴。Python Playwright 配合 CHROMIUM 环境变量可运行 tests/browser.py（MOCK_BRIDGE=1 模拟 Chrome 消息通道和房间），tests/rtc.py 检查无声轨道协商，只有两端 connected 才表示直连成功。测试不需要真实歌单。
