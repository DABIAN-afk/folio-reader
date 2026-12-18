<div align="center">

# 纸页 · Folio

**在电脑上，重建纸质书的空间记忆**

一款面向桌面阅读的本地纸质书模拟阅读器——固定双页排版、动态书口厚度、拇指快翻、彩色探出索引贴与全书版面鸟瞰墙，解决「电子书读完就忘内容在哪一页」的痛点。

[![License: MIT](https://img.shields.io/badge/License-MIT-a65336.svg)](./LICENSE)
[![Live Demo](https://img.shields.io/badge/Live_Demo-%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%8E%A9-d96b52.svg)](https://dabian-afk.github.io/folio-reader/)
[![Python](https://img.shields.io/badge/Python-3.10%2B_%E9%9B%B6%E4%BE%9D%E8%B5%96-3776ab.svg)](#方式二源码本地运行跨平台零依赖)
[![Formats](https://img.shields.io/badge/Formats-EPUB_%7C_PDF_%7C_TXT_%7C_Markdown-55826d.svg)](#核心特性)
[![Local-First](https://img.shields.io/badge/Storage-Local--First_%E7%BA%AF%E6%9C%AC%E5%9C%B0-6d4332.svg)](#数据持久化与隐私说明)

<br/>

![纸页 · Folio 固定双页摊开阅读界面](./docs/screenshots/hero-spread.png)

</div>

### 宣传视频演示（41 秒速览核心功能）

https://github.com/user-attachments/assets/8e32e6dd-783a-43ea-b364-e54588aa2b45

---

## 为什么做「纸页 · Folio」？

读完一本纸质书的几周后，你可能早忘了页码，但脑海里往往仍有一幅清晰的画面：**「那段话在全书前三分之一处，摊开后的左页下半部分，旁边有张插图，右上角还折了角。」**

认知心理学把这称为**文本的空间认知地图（Cognitive Map of Text）**。而绝大多数电子书阅读器恰恰摧毁了它：

| 维度 | 传统电子书阅读器 | 纸页 · Folio |
| --- | --- | --- |
| **页面坐标** | 拉宽窗口、改字号立刻重新折行，内容满屏漂移 | **定版即锁定**：缩放窗口只做原生矢量等比缩放，左页上方那段话永远在左页上方 |
| **进度感知** | 冰冷的细滚动条或抽象百分比 | **动态书口厚度**：左右纸叠随进度物理消长，侧边透出高亮色痕、折角与常翻热度 |
| **快速回找** | 记不住精确关键词时 `Ctrl+F` 无从下手 | **拇指快翻 + 全书版面鸟瞰墙**：凭段落节奏、插图框与标记颜色 3 秒一眼认出原页 |
| **阅读沉淀** | 笔记锁在云端专有格式里 | **本地硬盘持久化 + 一键导出 Markdown**：无缝导入 Obsidian / 思源笔记 / Notion |

---

## 核心特性

- **固定纸张版式 + 双页 / 单页无缝切换（`V`）**
  - 提供口袋本、经典 32 开、大 16 开三种固定物理开本；常规屏幕下自动吸附 `1:1` 原生清晰像素，支持微软雅黑（雅黑清读）/ 思源黑体 / 楷体 / 仿宋四种字体。
  - 半屏对照写笔记时按 **`V`** 键可切至单页聚焦视图，依然锁定同一套固定页码与文字坐标，绝不重排。
- **动态书口厚度 · 拇指哗啦快翻 · 彩色边缘索引贴**
  - 书口两侧直观呈现已读/剩余厚度，并投影出高亮色痕、折角点与阅读热度印记；悬停或按住拖动书口即可实时预览微型双页版面轮廓，松手直达。
  - 支持给任意页贴上探出书边的彩色便利贴（`T`）与 3D 折角，无论翻到全书何处都能一键跳回。
- **荧光笔高亮 · 页边批注 · 静默阅读留痕**
  - 拖选正文（支持 EPUB / TXT / Markdown 及 PDF 可选文本层）即可四色高亮或钉下页边批注；后台静默记录每页停留与回看次数，在书口和鸟瞰墙形成温润的「常翻热点」印记。
- **全书版面鸟瞰墙（`G`）**
  - 按真实对开页序铺展整本书每一页的真实视觉轮廓（标题、段落长短、引文、插图框或 PDF 缩略图），叠加所有高亮、折角、贴签与热度，支持按标记筛选和全文实时检索。
- **一键导出 Markdown 阅读笔记（`E`）**
  - 按章节顺序汇总高亮、批注、折角、索引贴与常翻热点页，完整附带精确页码与左右页方位，开箱兼容 Obsidian / 思源笔记 / Notion。
- **全格式离线解析 & 三套护眼纸色**
  - 支持拖入 **`.epub`**（含书内插图与目录）、**`.pdf`**（高分屏超采样画布 + 可选文本层）、**`.txt`**（自动兼容 UTF-8 与中文 GB18030/GBK 编码，杜绝乱码，智能分章）、**`.md`**。
  - 内置**晨光暖纸 / 羊皮古卷 / 夜读胡桃**三套低眩光纸桌主题。

### 界面一览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/dogear-highlight.png" alt="3D折角与荧光笔高亮" />
      <br/><sub><b>3D 折角书签 · 荧光笔高亮 · 书内插图</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/thumb-riffle.png" alt="书口厚度与拇指快翻预览" />
      <br/><sub><b>动态书口厚度 · 悬停「拇指快翻」微型版面预览</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/spatial-wall.png" alt="全书版面鸟瞰墙" />
      <br/><sub><b>按 G 键展开「全书版面鸟瞰墙」与实时检索</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/night-mode.png" alt="夜读胡桃深色模式" />
      <br/><sub><b>夜读胡桃主题 · 昼夜切换纸色，坐标纹丝不动</b></sub>
    </td>
  </tr>
</table>

---

## 快速开始

软件内置了一本原创体验样本书 **《纸页的地图》**，打开即可直接试玩所有纸质书记忆功能，无需提前准备电子书。

### 方式一：Windows 绿色便携版（推荐普通读者）

无需安装 Python 或任何运行环境：

1. 前往本仓库右侧的 **[Releases](../../releases)** 页面，下载 `FolioReader-v1.0.0-win64-portable.zip`；
2. 解压到任意文件夹，双击 **`FolioReader.exe`** 即可自动在浏览器中打开；
3. 所有导入的电子书与笔记都会自动保存在 `FolioReader.exe` 同级的 `library/` 文件夹中，换电脑时拷贝整个文件夹即可全部带走。

### 方式二：源码本地运行（跨平台，零依赖）

只需本机已安装 **Python 3.10+**，**不需要 Node.js，也不需要 `pip install` 任何第三方包**：

```bash
git clone https://github.com/DABIAN-afk/folio-reader.git
cd folio-reader
python server.py --open
```

- **Windows**：直接双击 `start.bat`
- **macOS / Linux**：终端运行 `chmod +x start.sh && ./start.sh`（或 `python3 server.py --open`）
- 启动后访问 `http://127.0.0.1:8765`（端口被占用时会自动顺延寻找空闲端口）

### 方式三：GitHub Pages 纯静态在线试玩

👉 **直接打开在线试玩版**：https://dabian-afk.github.io/folio-reader/

本项目前端内置自动探测机制：当脱离本地后端、直接部署在 GitHub Pages 等静态托管平台时，会自动切换至**浏览器本地模式（IndexedDB + localStorage）**，访客打开链接即可在线试玩体验书或拖入本地书籍阅读，数据完全留在访客自己的浏览器里，不上传任何服务器。

> **作者一键开启在线试玩**：将仓库推送到 GitHub 后，在仓库页面进入 `Settings → Pages → Build and deployment → Source`，选择 **`GitHub Actions`**，内置的 `.github/workflows/deploy-pages.yml` 即可自动完成构建与发布。

---

## 快捷键速查

| 快捷键 | 功能 |
| --- | --- |
| `←` / `→` / `Space` / `PageUp` / `PageDown` | 翻到上一页 / 下一页 |
| `G` | 打开 / 关闭 **全书版面鸟瞰墙** |
| `V` | 切换 **双页摊开 / 单页聚焦** 视图（保持固定页码坐标不重排） |
| `M` | 打开 / 关闭 **目录、折角、高亮与批注抽屉** |
| `E` | **一键导出当前书籍阅读笔记为 Markdown (`.md`)** |
| `T` | 在当前页贴一张 **彩色边缘索引贴** |
| `N` | 在当前页写一条 **页边批注** |
| `+` / `-` / `0` | 整书等比放大 / 缩小 / 适应窗口 |
| `Esc` | 关闭当前弹窗、鸟瞰墙或抽屉 |

---

## 自行打包 Windows 便携版

如果你想修改源码后重新打包 `FolioReader.exe`：

```bash
pip install pyinstaller pillow
python scripts/build_win_portable.py
```

打包完成后会输出：
- `dist/FolioReader.exe`（单文件绿色可执行程序）
- `release/FolioReader-v1.0.0-win64-portable.zip`（含使用说明，可直接上传至 GitHub Releases）

---

## 数据持久化与隐私说明

- **100% Local-First**：服务端仅监听 `127.0.0.1` 本机回环地址，不收集遥测数据，不上传任何书籍或笔记。
- **本地目录结构**：所有导入的原始电子书存于 `library/files/`，每本书的版式锁定参数、高亮、页边批注、折角、彩色贴签与阅读热度存于 `library/meta/<bookId>.json`，格式开放可读，随时可备份迁移。
- **离线可用**：核心前端依赖（`pdf.js`、`JSZip`、`marked`）均已本地化在 `static/vendor/` 中，断网环境亦可顺畅阅读。（注：极少数未内嵌中文字体的特殊 PDF 会按需通过 jsdelivr 加载 CMap 映射表。）

---

## 开源协议与致谢

- 本项目基于 [MIT License](./LICENSE) 开源，欢迎提 Issue、PR 或基于本项目二次开发。
- 前端解析依赖详见 [第三方开源组件许可声明（THIRD_PARTY_LICENSES.md）](./THIRD_PARTY_LICENSES.md)。
- 版本记录见 [CHANGELOG.md](./CHANGELOG.md)。
