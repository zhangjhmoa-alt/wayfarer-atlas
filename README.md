# Wayfarer Atlas（行者图志）

**0 成本、纯静态部署于 GitHub Pages 的全球智能旅行地图、攻略规划与真实足迹存档 PWA 应用**，深度适配 **iPhone（竖屏单手三段式抽屉）** 与 **iPad（横屏三栏分屏规划）**。

## 核心亮点
- **开箱即用 · 0 成本运行**：内置「日本关西 5 日高性价比经典线（大阪 + 京都）」完整示范数据，无需任何 API Key 即可使用全球地图搜索、OSRM 算路、8 种交通方式对比、美食交叉评分、酒店比价、拖拽行程、足迹打卡与离线票夹。
- **五大核心模块**：
  1. **全球高精度地图与全交通路由引擎**：标准/卫星/地形/深色底图、8 方式同屏对比、末班车/换乘缓冲/大件行李防坑校验、全平台打车与城际购票 Deep-Link。
  2. **全景旅行攻略百科**：景点闭馆日提醒、购物退税门槛、美食本地榜单 vs 游客种草交叉校验 + 小红书卡片收录、酒店多平台实查比价与智能选店评分引擎。
  3. **双模式智能行程规划工作台**：多城串联 AI 自动规划（内置 0 成本引擎 + 可选 BYOK Gemini/OpenAI/DeepSeek）、触摸拖拽排序、一键顺路优化与雨天室内备选切换。
  4. **真实行程足迹与影音账本**：Plan 虚线 vs Reality 实线双轨对比、GPS 一键打卡、照片与短视频压缩缩略图存入 IndexedDB、多币种/人民币人均账本、一键导出时间轴长图 PNG 与独立 HTML 游记纪念册。
  5. **全球旅行离线生存工具箱**：全屏高亮离线电子票夹、按天数季节智能行李清单、紧急电话/支付比例/全屏超大字双语沟通卡。

---

## 一、本地运行（Windows PowerShell / macOS 终端）

确保电脑已安装 Node.js（推荐 v20 LTS）：

```bash
npm install
npm run dev
```

浏览器打开终端提示的 `http://localhost:5173/` 即可预览。

---

## 二、0 成本一键部署到 GitHub Pages

本项目已配置 `base: './'` 与 `.github/workflows/deploy.yml`，推送到 GitHub 后自动构建发布：

1. 在 GitHub 新建一个 **Public（公开）** 仓库，命名为 `wayfarer-atlas`。
2. 在本地项目根目录打开 PowerShell，依次运行（把 `你的用户名` 换成你的 GitHub 用户名）：

```bash
git init
git add .
git commit -m "feat: initial release of Wayfarer Atlas"
git branch -M main
git remote add origin https://github.com/你的用户名/wayfarer-atlas.git
git push -u origin main
```

3. 打开 GitHub 仓库页面 → **Settings** → **Pages** → **Build and deployment / Source** 选择 **GitHub Actions**。
4. 等待约 1-2 分钟（可在 **Actions** 标签查看绿色对勾），访问：
   `https://你的用户名.github.io/wayfarer-atlas/`

---

## 三、iPhone & iPad 安装为原生级离线 PWA App

1. 在 **iPhone 或 iPad 的 Safari 浏览器**打开你部署好的 GitHub Pages 网址。
2. 点击浏览器底部（iPad 在右上角）的 **分享按钮（方框向上箭头）**。
3. 向下滑动并点击 **「添加到主屏幕」** → 点击右上角 **「添加」**。
4. 从桌面图标启动即可获得无浏览器地址栏的全屏体验，支持刘海屏/灵动岛安全区与离线秒开电子票夹。

---

## 四、iPhone 与 iPad 跨设备 0 成本同步数据

点击应用内的 **⚙️ 设置中心**：
- **方式 A（最简单）**：点击「导出 JSON 备份」→ 通过 **AirDrop** 或 **iCloud 文件** 传到另一台设备 → 点击「导入恢复备份」。
- **方式 B（云端一键同步）**：在 GitHub Settings → Developer settings → Personal access tokens 生成一个仅勾选 `gist` 权限的 Token，填入两台设备的设置中心，即可一键上传/拉取私人 Gist 同步全部行程与账本。
