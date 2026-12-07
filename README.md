# music-taste-report 音乐口味报告工作流

> **English summary:** `music-taste-report` is a reusable [Muse](https://muse.ai)
> workflow that turns a listener's own play-count / liked-song data (NetEase
> Cloud Music, Spotify, QQ Music, Apple Music, or a manual list) into a
> structured taste report. It combines Spotify-style audio features, the
> Rentfrow MUSIC model, the Orphea four axes, melody-contour and
> chord-progression analysis (Royal Road IV–V–iii–vi, Komuro vi–IV–V–I), and
> voice / lyrics / behaviour analysis — then verifies its own output.
> **Audio-feature numbers are qualitative mappings, not DSP measurements,
> unless you supply measured data.** MIT licensed. Details in Chinese below.

一个可复用的 Muse 工作流：给它一个人的听歌数据（总播放榜、红心收藏、
最近听单），它还你一份不止于「你爱听什么流派」的音乐口味报告——
细到旋律轮廓、和弦进行、声线、歌词主题和口味的未来去向。

## 它适合谁

- 想认真复盘自己听歌史的人（年度总结之外，更想知道「我为什么循环这首」）；
- 手里有网易云 / Spotify / QQ 音乐 / Apple Music 的歌单或听歌排行，
  不满足于平台自带年度报告的人；
- 想给朋友做一份口味报告的人——**前提是得到对方同意**（见「隐私」）。

不适合：想拿它做心理测评、人格诊断的场景。本工作流只分析听歌数据本身。

## 方法（概念来源）

| 维度 | 方法 | 出处 |
|---|---|---|
| 音频特征 | valence / energy / danceability / tempo / 调式等 12 项 | Spotify audio features 定义体系 |
| 偏好结构 | Mellow / Unpretentious / Sophisticated / Intense / Contemporary 五因子，0–5 打分 | Rentfrow et al. (2011) MUSIC 模型 |
| 四轴画像 | Beat / Lyrics / Structure / Emotion，0–5 打分 | Orphea 四轴框架 |
| 旋律 | 拱形 / 细胞重复 / 下行叹息 / groove 小碎步 四种轮廓 + 密度与音域 | 旋律轮廓分析 |
| 和弦 | 王道进行 IV–V–iii–vi、小室进行 vi–IV–V–I、Axis I–V–vi–IV 对比 | J-Pop 和声进行研究与通称 |
| 声线 / 歌词 / 行为 | 音色偏好、歌词主题权重（收藏 vs 循环分开算）、归档与出清习惯 | 本工作流的定性分析框架 |

每种方法的详细说明、产出形态与边界见 [`docs/methods.md`](docs/methods.md)。

## 工作流怎么跑（5 个阶段）

1. **Intake** — 数据审计：条数、时间跨度、语言分布、置信度；先说清这份数据能证明什么、不能证明什么。
2. **Parallel Analysis** — 四路并行：音频特征 / MUSIC × Orphea / 旋律与和弦 / 声线·歌词·行为。
3. **Synthesis** — 合成一句话结论、口味指纹、避雷清单、口味变迁、3 条去向预测。
4. **Build Report** — 生成报告页（优先网页，退化为 Markdown 文件）。
5. **Verify** — 按清单复核（数字对源数据、定性标注、无标签充数）；可修复的问题自动修复一次并复核。

## 在 Muse 里使用

1. 把 `workflow/music-taste-report.js` 的内容保存为一个 Muse 工作流
   （或直接把脚本交给 Muse，让它按工作流方式运行）。
2. 准备输入 JSON，格式见 [`templates/input.example.json`](templates/input.example.json)
   （里面是一个**虚构**听众的示例数据）。
3. 以该 JSON 作为工作流的 `args` 启动，等待报告生成。

### 输入格式

```jsonc
{
  "subject_name": "显示名或昵称（不要填账号 ID / 真实姓名）",
  "source_platform": "netease | spotify | qq-music | apple-music | manual",
  "top_songs":    [{ "title": "歌名", "artist": "歌手", "plays": 123, "year": 2024, "language": "ja" }],
  "liked_songs":  [{ "title": "歌名", "artist": "歌手" }],
  "recent_songs": [{ "title": "歌名", "artist": "歌手", "plays": 6 }],
  "playlists":    [{ "name": "歌单名", "songs": ["歌名", "歌名"] }],
  "notes": "自愿补充的背景，如数据导出方式、某段时间主要在别的设备上听",
  "measured_audio_features": null   // 一般留空；只有真有实测音频数据时才填
}
```

- 每首歌也可以写成字符串 `"歌名 — 歌手"`，但带 `plays` 的对象格式能让结论更准。
- **数量建议**：总计至少约 15 首才能跑；50–100 首总播放榜是理想样本。
  数据为空时工作流会直接中止并说明原因，不会硬编一份报告。
- **从平台拿数据**：网易云看「听歌排行 + 我喜欢的音乐 + 最近听歌」，
  Spotify 看 Top Tracks / Liked Songs，QQ 音乐 / Apple Music 同理——
  能拿到什么就给什么，缺的字段在 Intake 阶段会如实标注。

### 输出结构

报告固定包含：数据概览与置信度 → 一句话结论与口味指纹 → 听歌史分期与
语言版图 → 音频特征画像（早期 vs 最近）→ MUSIC × Orphea 打分 →
旋律轮廓与和弦进行 → 声线 / 歌词主题 / 听歌行为 → 避雷清单 →
音乐去向预测 → 方法、局限与隐私说明。

## 局限（请认真读）

- **音频特征不是实测**：没有原始音频做 DSP 分析时，valence、energy、BPM 等
  全部是依据曲目构成推断的**定性映射区间**，报告里会明确标注，不要拿它
  当测量数据引用。只有在输入中附带 `measured_audio_features` 时才有实测值。
- **和弦进行是模式层面分析**：讨论的是曲目群反复使用的进行套路，
  不是对某一首歌做过乐谱核对。
- **样本决定上限**：平台数据常有缺口（如某几年主要在别的设备上听），
  报告的置信度以 Intake 审计为准；收藏多 ≠ 循环多，两者分开解读。
- **预测是倾向，不是预言**：去向预测基于近期数据的趋势外推。
- 本工作流**不做**人格、心理健康或任何敏感属性的推断。

## 隐私

- 只分析**你自己的**听歌数据，或**已明确同意**的人的数据；
  不要把别人的歌单、账号信息上传到任何地方。
- 输入里用昵称即可，不要填账号 ID、邮箱、手机号等真实标识。
- 本仓库的示例数据全部为虚构，不包含任何真实用户的数据。
- 生成的报告同样属于个人数据，分享前请再想一想。

## 仓库结构

```
.
├── README.md
├── LICENSE                     # MIT
├── workflow/
│   └── music-taste-report.js   # 工作流脚本（复制到 Muse 中运行）
├── templates/
│   └── input.example.json      # 虚构示例输入
└── docs/
    └── methods.md              # 方法逐项说明与来源
```

## License

MIT，见 [`LICENSE`](LICENSE)。
