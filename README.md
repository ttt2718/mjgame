# 雀研 · 四人日麻训练室

[启动雀研](https://ttt2718.github.io/mjgame/)

一个独立、可移动的静态 PWA 项目。没有登录、服务器依赖或远程推理。牌局与个人数据留在浏览器。首次进入自动开始半庄战，自己坐庄，默认三家对手和实战教练共用本机的 Epsilon-Prism v760。Mortal S42 仍可分别选作对手或推荐模型，旧对局保留其原模型。旧版强档存档会在后续决策时启用 Epsilon，保留已发生的动作和点数。也可在新对局中选标准档和原强档。

## 打一局

- 点一下手牌选中，再点同一张或按「打出」确认。手机上可长按放大、左右滑动挑牌，松手只选中。
- 先选「立直」再选宣言牌。立直后自动摸切，遇到合法和牌或暗杠时停下。鸣牌会逐一列出可以使用的组合。点头像可看牌河和副露，点宝牌指示查看实际宝牌。
- 「新对局」可选一局战、东风战或半庄战。每家 25,000 点，三枚赤五，有食断、一发和里宝牌，禁止食替。可双响，三家和流局。东风和半庄启用听牌连庄、击飞与延长。
- 实时推荐默认关闭，牌桌「推荐」开关会记住选择，不影响对手或复盘。设置可独立选择 Epsilon-Prism 或 Mortal S42 作为前五推荐引擎并持久化。打开后最多显示五种不同的合法切牌。点推荐行可以预选，仍需确认后才会打出。设置里可以隐藏提示、调速度和开关音效。
- 「读牌器」可以读取当前牌局，也可以手动录入 13 或 14 张门清手牌、场风、自风、宝牌指示与其他已见牌。风险、筋和现物要按对手分别看。
- 「进阶课」包括 24 课和 24 道测验，可以把完整门清例题送入读牌器。「复盘」保留最近 80 次出牌，可筛选与 AI 首选不同的选择，再看当时的有效进张和牌河。

## 在 iPhone 上离线使用

用 Safari 打开站点，从分享菜单选择「添加到主屏幕」。从主屏幕启动后保持联网直到显示「双模型离线就绪」。首次约 58 MB，建议使用 Wi-Fi。Mortal 有 42 个独立分块，Epsilon 有权重、索引和查找表三个文件，重开会校验本地缓存，只补缺失或损坏的资源。两套模型都缓存后可离线切换；运行时只实例化当前对手和推荐需要的模型。若跳过或下载失败，规则对手和牌效分析仍可用，在设置的离线安装页可重试。升级时若仍显示旧页面，联网关闭后重开。建议在飞行模式下关掉再打开一次。缓存与 localStorage 受设备可用空间、站点数据清理和浏览器隔离影响。Safari 与主屏幕应用的存档可能相互独立。

## Epsilon-Prism 训练桌

- 默认对手和前五推荐使用四人麻将 **Epsilon-Prism v760** 正式权重。权重 © 2026 KoutaChan，MIT；浏览器实现复用 [mahjong-practice](https://github.com/ryubosteri-art/mahjong-practice/tree/85376ddca2d01ed1579ffdf8844529f2ee71ff06) 的 `epsilon/model.js` 与 `epsilon/tokenizer.js`，其来源为 [EpsilonJAX](https://github.com/nanomena/EpsilonJAX)（GPL-3.0-only）和 [Epsilon](https://github.com/KoutaChan/Epsilon)（GPL-3.0）。
- `src/epsilon.js` 把每个座位自己的 MJAI 事件转成 Epsilon `state v1`，独立处理座位、赤五、摸切、立直、鸣牌、杠和公开宝牌，不复用 Mortal 的特征或动作编号。所有输出仍由现有规则引擎校验。前五按真实模型评分排序，每种物理切牌保留最高分的合法动作。
- 权重、索引和 `hand-shape-v4.bin` 均同源部署，SHA-256 与字节数见 `epsilon/model-identity.json`。原权重仅重排 float32，没有训练或量化。模型、查找表来源及 ShantenNumber（LGPL-3.0）、Nyanten（MIT）声明随 `epsilon/` 和线上 `NOTICE.txt` 保留。

## Mortal 训练桌

- 实战使用 [Mortal v4](https://github.com/Equim-chan/Mortal) 的公开社区权重 [haor/Mortal-S42](https://huggingface.co/haor/Mortal-S42)，经 [xzhe121 导出](https://huggingface.co/xzhe121/Mortal-S42-onnx)。这是四人半庄模型，实际段位未标定。本应用没有连接任何线上麻将服务。
- 三个对手和教练从各自可见的信息重建局面。向网络输入 1012 × 34 个特征和 46 个动作标志。规则引擎再校验动作。吃、碰、杠、过、和牌、九种九牌都能参与选择。若首选立直，就追加宣言事件再评估一次宣言牌。若同时有多种自家杠牌可选，另算杠牌选择。强制动作直接执行。
- 前五名按可执行切牌去重，区分赤五和普通五。首选立直时显示二次决策选出的宣言牌，其他不同牌种保持初始不立直的 Q 值排序。鸣牌、和牌、杠牌等决定在切牌列表之外单独提示。复盘保存当时的决策。Q 值只用于相同局面内的比较。
- 半庄启用上游的终局和牌保护。东风战、一局战保留真实场风，模型的顺位判断仍有半庄假设。旧版复盘缺少完整模型决策，沿用原来的牌效分析。
- 读牌器独立计算向听、进张、危险度和牌形提示。手动录入东、南场的 14 张门清手牌和一张指示牌，其他已见留空，可模拟均点首巡，最后录入的一张视为摸牌。其余录牌以「牌效分析」标明，避免猜测缺失的牌河与分差。
- 浏览器需支持 WebAssembly SIMD、Worker 和安全上下文。模型始终在本地运行，网络请求只用于同源静态资源。模型不兼容或不可用时界面会说明，规则模式可继续对局。

## 开发

使用 Node.js 22 或以上、npm、Python 3。在本项目目录下运行以下命令。

```sh
npm ci
npm test
npm run build
npm run serve
```

在浏览器打开 <http://127.0.0.1:5173/>。生产环境只需部署 dist 目录内的文件到任意 HTTPS 子目录。所有资源都用相对路径，服务工作线程只在当前目录下启用。构建脚本生成资源清单和按内容更新的缓存版本。源码保存在 main，gh-pages 分支根目录只存放发布文件。更新时先完成测试和构建，再将 dist 内的文件同步到 gh-pages。新旧站点的离线缓存相互隔离。

| 文件 | 责任 |
| --- | --- |
| src/engine.js | 四人对局、动作合法性、三档对手、结算和恢复 |
| encoder/、src/encoder.js、src/mjai.js | Mortal 局面编码、座位转换和暗牌隔离 |
| epsilon/、src/epsilon.js、src/epsilon-model.js | Epsilon v760 权重、独立状态编码、动作映射和 FP32 权重推理 |
| network/、src/network.js、src/mortal.js | S42 模型、WASM 推理、合法动作和推荐 |
| src/store.js | 两套模型按需启动、下载校验、缓存和续传 |
| src/analysis.js | 向听与进张、役与打点、立直判断、公开信息风险估计 |
| src/worker.js | 后台运行规则引擎与分析，避免阻塞触摸 |
| src/art.js、src/ui.js | 矢量牌面、图标、牌桌和推荐控件 |
| src/lessons.js、src/pages.js | 教程、题目、录牌、复盘和结果展示 |
| src/app.js、src/style.css | 交互、计时、持久化和响应式界面 |
| src/sw.js、build.mjs | 静态资源打包、离线缓存和版本切换 |

完整牌山仅用于本地规则结算与恢复。对手接收规则引擎为各自座位生成的消息。推荐器只使用玩家已知的手牌和公开牌面。未见枚数包括王牌与他家暗手。规则模式下根据牌效、潜在役种、宝牌、听牌可得点和威胁等因素推荐。风险提示不代表放铳概率。

## 验证

- `npm test` 覆盖规则、役种、双响、抢和限制、出牌、存档恢复、整场对局、课程结构、分析器及 Epsilon 的 59 个上游真实推理样本。
- `node tests/play-epsilon.mjs` 使用真实 v760 权重完成一场自动半庄，逐步检查合法动作、去重推荐、存档恢复与推理耗时。
- `node tests/strength.mjs 192` 运行 192 组配对牌山。每组让同一座位分别使用强档和标准档，其他三家始终为标准档。轮换庄家，使用相同初始牌山，鸣牌会改变实际摸牌顺序。
- 如需浏览器测试，另装 Playwright 及其 Chromium、WebKit 浏览器。启动本地服务器后可运行 `node tests/browser.cjs full` 和 `node tests/browser.cjs webkit`。运行 `node tests/offline.cjs` 会另开本地服务，在缓存完成后关闭服务，再检查两个浏览器重新打开时的牌局一致性。

## Mortal 复现与测试

模型来源、许可与重建方法见 [network/README.md](network/README.md) 和 [encoder/README.md](encoder/README.md)。运行实战对照需要约 80 MB 临时空间，另取下文指明的原始 ONNX 文件，安装 Python 的 onnx 和 numpy。

```sh
MJAI_HANDS=64 node --test tests/mjai.test.js
MODE=south node tests/play-mortal.mjs 1 /tmp/decisions.bin
python tests/reference.py model.onnx /tmp/decisions.bin
```

固定种子 73917 的一次完整半庄共 11 局、591 次网络推理。用原始权重独立执行 NumPy 前向计算，共比较 5,253 个合法分值。首选、前五顺序和全部合法动作排序均为 591/591 一致。最大绝对误差约 0.000011。这项检查验证移植数值，不用于推断实战胜率。另有针对南四局确四、二阶段立直、双暗杠、碰后恢复及模型文件损坏的回归测试。

## 旧版两种规则对手的对照

以下固定样本只比较强档与标准档。

| 测试座位 | 和牌 | 放铳 | 净得点 |
| --- | ---: | ---: | ---: |
| 强档 | 45 / 192 | 15 / 192 | +106,800 |
| 标准档 | 41 / 192 | 37 / 192 | −43,300 |

强档相对标准档的配对均值为每局多 782 点，配对均值标准误约 275 点。测试范围限于单局和固定对手池，不能外推为真人水平或多人半庄成绩。

## 依赖

本版集成程序按 [AGPL-3.0-or-later](network/LICENSE.AGPL) 提供，保留各组件原许可与声明。Mortal © 2021–2022 Equim，模型权重 Apache-2.0。Epsilon-Prism v760 权重 © 2026 KoutaChan，MIT；EpsilonJAX 与浏览器移植代码 GPL-3.0-only，查找表保留 ShantenNumber LGPL-3.0 和 Nyanten MIT 声明。使用 Satoshi Kobayashi 的 [majiang-core](https://github.com/kobalab/majiang-core) 1.4.1 和 [majiang-ai](https://github.com/kobalab/majiang-ai) 1.3.0，保留 [MIT 许可](./LICENSE-majiang.txt)。本项目自绘 SVG 牌面，牌桌和角色图为本项目生成的原创素材。
