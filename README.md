# 泥间 · ClaySpin

**[在线试玩《泥间》](https://zonejay.github.io/ClaySpin/)**

一款中文 3D 陶艺小游戏。打开即从“清晨茶盏”的实心泥团开始。Vue 3、TypeScript、Vite、Three.js，纯前端，无需账号、密钥或外部资源服务。

## 开始

使用 Node.js 22.12+ 或 24、npm 和支持 WebGL 2 的现代浏览器。在仓库根目录运行

```bash
npm ci --no-audit --no-fund
npm run dev
```

开发服务监听 `0.0.0.0`，端口取 `PORT`，默认 5173。使用平台为该端口配置的 HTTP 预览，或在本机浏览器访问该端口。生产包使用相对资源路径，支持子目录部署。

1. 按住泥团顶部向下压到开孔。抓住左右任一侧往上提，向外扩口、向内收腰，压住杯沿往下可压矮。
2. 点「修坯」，用海绵抹平、按住刻刀刻纹，或直接点「定型」。选釉色后在器身上向下拖动浸釉，换色再用笔刷画一圈。
3. 点「入窑」，冷却后点「开窑」。可以命名、导出图片或 STL、收藏和交付。左上角可换委托或进入不计分的自由创作。

拖动空白处环视，滚轮或双指缩放。「正视」配合「目标线」对照器型，「俯视」查看内腔。停转后可画局部图案。Ctrl / ⌘ + Z 撤销，增加 Shift 重做。点金币查看釉色匣。作品架可回看、复制或陈列作品。已收藏的委托也可以稍后从架上交付，不影响当前草稿。

## 构建和验证

```bash
npm run format:check
npm run typecheck
npm test
npm run build
npm run portable
npm run test:e2e
```

- `build` 执行类型检查并输出 `dist/`。`portable` 把脚本、样式、纹理和图标内嵌到 `portable/index.html`，便于离线试玩。若浏览器限制本地文件，请通过 HTTP 服务访问。第三方许可清单位于 `dist/THIRD_PARTY_LICENSES.md`，单文件版内含同一份许可。
- Vitest 覆盖截面、网格、手势、修坯、历史、釉面、评分、存档事务与 STL。Playwright 使用真实鼠标和触控事件，覆盖 1440×900、390×844、三个订单和自由创作。过程截图在 `test-results/`。
- 端到端测试默认复用或启动 5173 服务。验证生产包时，在单独终端运行 `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`，然后执行 `TEST_URL=http://127.0.0.1:4173 npm run test:e2e`。优先用 `CHROMIUM_PATH` 或系统 `/usr/bin/chromium`，没有时先运行 `npx playwright install chromium`。云端可用软件 WebGL，性能随浏览器和设备变化。

## GitHub Pages

每次推送到 `main` 都会触发[自动部署](https://github.com/zonejay/ClaySpin/actions/workflows/pages.yml)。单元测试、类型检查和生产构建通过后，工作流将 `dist/` 的内容发布到 `gh-pages` 分支根目录。游戏源码只需在 `main` 更新。

发布后，工作流会核对[线上版本](https://zonejay.github.io/ClaySpin/version.txt)与本次提交号，并用 Chrome 打开游戏、拖动开孔、检查修坯按钮。需要重新发布时，可在 Actions 中选择该工作流，点击 **Run workflow** 并选择 `main`。

## 实现与边界

- `src/model` 以厘米记录 113 个截面环，按相邻圆台估算泥量，局部调整壁厚。内底厚 0.63 cm，最小壁厚 0.28 cm。采用近似守恒，未模拟坍塌、真实流体或烧结收缩。单元测试按截面估算量检查漂移，不计圆角和修坯切削。
- `src/studio` 管理三维工作台、动态网格、射线拾取、着色、声音和成品展示。窗景及木纹为本项目生成的本地美术素材，工具、陶器和摆件使用程序化几何。音效由 Web Audio 合成。
- `src/game` 管理手势提交、阶段、计分和存档。轮廓 50 分、尺寸 25 分、主釉覆盖 15 分、表面 10 分。交付自动归档，每件只结算一次。首次解锁琥珀，乌金和粉青分别需 45 和 65 金币。
- 作品、草稿与金币存于当前浏览器来源的 IndexedDB，少量偏好使用 localStorage。换协议、主机、端口或浏览器会使用另一份存储。隐私模式或清除网站数据可能丢失进度。存储不可用时仍可在当前页面完成并导出作品。
- PNG 以当前视角单独拍摄器物。STL 使用毫米、Z 轴向上，导出前检查封闭性，仅包含实际陶器网格，不含釉面颜色、转盘或摆件。打印前仍应在切片软件中复核尺寸、厚度和支撑。
