# GG-Bond 的小站

一个挂在 GitHub Pages 上的静态博客：首页用卡片列出已有的网页文章，点卡片直接在新标签页打开原网页。
原网页不需要改代码，放进 `public/projects/` 就行。本目录位于 `G:\GG-Bond`，是这份博客的唯一管理目录。

- 生成器：Eleventy 3（纯 Node.js，无前端框架、无原生依赖）
- 样式：手写 CSS，自带明暗主题切换（记住选择）与标签筛选
- 部署：GitHub Actions 自动构建并发布到 GitHub Pages

## 快速开始

需要 Node.js 18 或更高版本（推荐 22）。

```bash
npm install
npm run dev      # 本地预览 http://localhost:8080
npm run build    # 构建到 _site/
```

## 还需要改的占位信息

| 位置 | 改什么 |
| --- | --- |
| `public/CNAME` | 改成你的域名（只有一行，不要带 `https://`）；当前为占位 `example.com` |
| `src/_data/site.js` | 站点标题、标语、作者名、`url` 域名；`url` 目前仍是占位 `https://example.com` |
| `public/` 下的图标 | 已用你的头像生成：`avatar.jpg`（原图，也用于分享封面）、`favicon-64.png`（标签页图标）、`avatar-128.png`（顶栏头像）、`apple-touch-icon.png`（添加到主屏幕） |

`src/_data/site.js` 里的 `url` 要和 `public/CNAME` 的域名一致，例如都写 `example.com`。
如果暂时不绑定自定义域名，可以先删掉 `public/CNAME`，或改成 `JiaZhengJingXianSheng.github.io`。

## 新增一个网页作品

1. 把网页文件夹放进 `public/projects/<slug>/`，入口文件名保持 `index.html`。
   例如 `public/projects/my-tool/index.html`，发布后的地址就是 `/projects/my-tool/`。
   如果网页还依赖同目录的 css、js、图片，把整个文件夹一起放进来。
2. 打开 `src/_data/projects.js`，在 `raw` 数组里加一条：

```js
{
  slug: 'my-tool',              // 对应 public/projects/ 下的文件夹名
  title: '我的小工具',
  description: '一句话介绍它是什么、能做什么。',
  tags: ['工具', 'JavaScript'],  // 首页的筛选按钮由所有标签自动生成
  date: '2026-12',              // 用于排序和显示在卡片角标上
  // cover: '/covers/my-tool.jpg',  // 可选：封面图放到 public/covers/ 下
},
```

3. 保存后刷新，卡片、标签筛选和排序都会自动更新（按日期从新到旧）。

原网页写法上的注意点：

- 引用同目录资源请用相对路径（`./style.css` 或 `style.css`），不要写 `/style.css`，否则换到子路径下会 404。
- 页面里不要放 API 密钥之类的敏感信息，前端代码和仓库都是公开的。

## 当前已收录的文章

| slug | 标题 | 源文件 |
| --- | --- | --- |
| `yi-ri-wei-jian` | 以日为鉴 · 30 分钟精华版 | `G:\电子书网页版\以日为鉴-30分钟精华版.html` |
| `da-li-yi` | 大礼议：嘉靖帝的礼制改革与皇权重塑 | `G:\电子书网页版\大礼议.html` |

源文件目前仍是复制进 `public/projects/<slug>/index.html` 的；以后在 `G:\电子书网页版` 改了原文，需要重新复制覆盖一次。

## 首页的交互说明

- **卡片**：整张卡片是一个链接，点击在新标签页打开 `/projects/<slug>/`。
- **标签筛选**：纯前端脚本，按卡片的 `data-tags` 过滤，无需刷新。
- **明暗主题**：默认跟随系统，点右上角按钮切换并写入 `localStorage`；在 `<head>` 里有内联脚本避免闪烁。

## 部署到 GitHub Pages（JiaZhengJingXianSheng.github.io + 自定义域名）

仓库已初始化并关联好远程地址（SSH）：

```bash
# 远程：git@github.com:JiaZhengJingXianSheng/JiaZhengJingXianSheng.github.io.git
git remote -v
```

1. 在 GitHub 新建公开仓库，名字就叫 `JiaZhengJingXianSheng.github.io`（**不要**勾选 README、.gitignore、License，保持空仓库）。
2. 在 `G:\GG-Bond` 里把本地提交推上去：

```bash
cd /g/GG-Bond
git push -u origin main
```

3. 仓库 **Settings → Pages → Build and deployment**，Source 选 **GitHub Actions**。
   推送后 Actions 里的 `Deploy to GitHub Pages` 会自动安装依赖、构建 `_site/` 并发布。
4. 同一页面的 **Custom domain** 填你的域名并保存（`public/CNAME` 会随构建一起输出；记得先把 `example.com` 换成真实域名）。
5. 到域名服务商处添加 DNS 记录：

   - 用根域名（如 `example.com`）：
     - `A` 记录指向 `185.199.108.153`、`185.199.109.153`、`185.199.110.153`、`185.199.111.153`
     - `AAAA` 记录指向 `2606:50c0:8000::153`、`2606:50c0:8001::153`、`2606:50c0:8002::153`、`2606:50c0:8003::153`
     - 可选：`www` 的 `CNAME` 记录指向 `JiaZhengJingXianSheng.github.io`
   - 用子域名（如 `blog.example.com`）：加一条 `CNAME` 记录指向 `JiaZhengJingXianSheng.github.io`
6. DNS 生效后回到 Pages 设置勾选 **Enforce HTTPS**。

之后每次 `git push` 到 `main`，Actions 会自动重新构建发布。

## 目录结构

```
public/
  CNAME                 自定义域名（GitHub Pages 用）
  avatar.jpg            头像原图（1024×1024，分享封面用）
  favicon-64.png        浏览器标签页图标（64×64）
  avatar-128.png        顶栏站点头像（128×128）
  apple-touch-icon.png  添加到主屏幕图标（180×180）
  styles/global.css     全站样式（含明暗主题变量）
  projects/             你的原网页，原样放在这里
    yi-ri-wei-jian/     《以日为鉴 · 30 分钟精华版》
    da-li-yi/           《大礼议：嘉靖帝的礼制改革与皇权重塑》
src/
  _data/
    site.js             站点信息
    projects.js         作品清单（加网页改这里）
    tags.js             从作品清单汇总标签
  _includes/
    layouts/base.njk    页面骨架
    partials/header.njk 顶栏 + 主题切换
    partials/footer.njk 页脚
    partials/card.njk   卡片宏
  index.njk             首页（卡片 + 筛选）
  404.njk               404 页面
eleventy.config.js
.github/workflows/deploy.yml
```
