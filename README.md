# dsh-tela-remake

DeepSeek Harness（DSH）的 **Viggle Remake Edit 帧钉选视频编辑** 插件：在 DSH Web 客户端里填写源视频、1–4 个「帧号 + 已编辑参考帧图片」pin，可选地让外部模型把简短需求编译成 Remake 提示词，然后提交到本机 **TELA** 服务器渲染，实时查看进度，并预览 / 打开 / 下载成片。

不调用 ComfyUI，不自动下载多 GB 权重，不改动 DSH 核心。

## 文件结构

| 文件 | 作用 |
| --- | --- |
| `package.json` | DSH bundle / client 清单（`dsh.bundle.patch`、`dsh.client`、`exports`） |
| `cordis.patch.yml` | 向 profile 插入 `id: dsh-tela-remake` 的 host + Web 插件行 |
| `index.js` | Host 入口：注册 `/dsh-tela-remake/api` 前缀路由（owner + 同源校验） |
| `lib/config.js` | 配置归一化与安全默认值（不保存、不回显 API key） |
| `lib/validate.js` | 本地路径校验、pin/帧号/尺寸/提示词校验、TELA 请求体构造 |
| `lib/tela.js` | TELA HTTP 客户端、状态探测、Remake 模型解析、权重扫描、修复提示 |
| `lib/compiler.js` | 提示词编译器：OpenAI 兼容 `/chat/completions` 或 DSH 模型服务 `ctx.llm` |
| `lib/status.js` | 汇总依赖状态、权重状态、阻塞原因 |
| `lib/jobs.js` | 内存任务队列：提交 → 轮询进度 → 下载成片 → 清理 TELA 任务 |
| `lib/http.js` | `/status`、`/compile`、`/jobs`、`/jobs/:id/content`（支持 Range） |
| `client.js` | DSH Web 客户端 UI（侧栏图标 + `main` 面板） |
| `locale/en.json`、`locale/zh.json` | 插件管理器的显示标题 / 描述 |
| `icon.svg` | 原创插件图标 |
| `test/plugin.test.mjs` | 19 个 `node:test` 单元/集成测试（假 TELA、假 OpenAI、假 DSH LLM、模型列表与本地端口校验） |
| `test/live-status.mjs` | 对本机真实 TELA 打印一次依赖状态 |
| `test/client-smoke.cjs` | 客户端模块加载、locale key 对齐、slot 注册冒烟 |

## 安装 / 挂载到 DSH

### 方式 A：官方 CLI（推荐）

```powershell
$env:DSH_HOME = "$env:USERPROFILE\.dsh"
dsh plugin --profile desktop add file:<PLUGIN_DIR>
```

`dsh plugin` 会把包加入 profile 的 `dependencies`，并把它（因为声明了 `dsh.bundle.patch`）加入 `dsh.profile.bundles`。安装后在 **Plugins** 页面确认 `dsh-tela-remake` 行已启用；左侧栏出现 **TELA 重拍** 图标，点开即进入面板。

### 方式 B：DSH 界面

**Plugins → Add plugin** 选择本地目录 `<PLUGIN_DIR>`。

### 方式 C：手动挂载

编辑 `<DSH_HOME>\profiles\desktop\package.json`：

```json
{
  "dependencies": {
    "dsh-tela-remake": "file:<PLUGIN_DIR>"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "...已有 bundles...",
        "dsh-tela-remake"
      ]
    }
  }
}
```

并确保 `node_modules\dsh-tela-remake` 指向/复制到本包目录（`pnpm install` 或目录联接）。

### 生效方式

- 安装完成后，DSH 的 HMR 可能在下次 profile 重新组合时自动加载新 bundle；若侧栏没有出现 **TELA 重拍**，刷新页面或重启 DSH 客户端后生效。
- 不需要修改 DSH 核心文件。卸载：`dsh plugin --profile desktop remove dsh-tela-remake`。

## 配置

在 `<DSH_HOME>\profiles\desktop\cordis.patch.yml` 里按 `id` 覆盖（与 bundle patch 中的 `dsh-tela-remake` 行合并替换）：

```yaml
- id: dsh-tela-remake
  name: dsh-tela-remake
  config:
    telaUrl: http://127.0.0.1:8766        # 可选，默认 http://127.0.0.1:8765
    model: auto                            # auto 或明确的 checkpoint id
    modelsDirs:
      - <MODELS_DIR>
    outputDir: <PLUGIN_DIR>\outputs
    keyframeUntil: 0.9
    promptCompiler:
      mode: auto                           # auto | openai | dsh | off
      # --- OpenAI 兼容端点 ---
      baseUrl: ""                          # 如 https://api.openai.com/v1 或 http://127.0.0.1:11434/v1
      model: ""
      apiKeyEnv: OPENAI_API_KEY            # 只保存环境变量名，不保存 key 值
      # --- 或使用 DSH 已配置的模型服务（ctx.llm） ---
      provider: ""
      # model 同时用于上面两种模式
      timeoutMs: 60000
      maxTokens: 800
      temperature: 0.4
```

也支持环境变量回退：`TELA_SERVER_URL`、`TELA_MODELS`、`TELA_CACHE`、`TELA_API_KEY`、`TELA_REMAKE_COMPILER_MODE`、`TELA_REMAKE_COMPILER_BASE_URL`、`TELA_REMAKE_COMPILER_MODEL`、`TELA_REMAKE_COMPILER_API_KEY_ENV`、`TELA_REMAKE_COMPILER_PROVIDER`。

`telaUrl` 只接受本机 loopback 地址（`127.0.0.1`、`localhost`、`[::1]`）；远程地址或 VPN 地址会被拒绝。插件对 TELA 的 HTTP 请求直接走本机回环连接，不经过 `HTTP_PROXY` / `HTTPS_PROXY` / VPN，也不依赖系统代理。

**安全默认值**：不配置 `promptCompiler` 时编译器为不可用状态，UI 仍可手动填写提示词；`apiKeyEnv` 只是变量名，host 不会把 key 值回传/写入日志。编译器只向模型发送需求文本、目标帧数/秒数与 pin 数量，不发送本地文件路径。

## TELA 前置条件与权重

本插件不启动、不下载任何 TELA / 模型文件；它只调用已运行的 TELA HTTP 服务并报告依赖状态。

### 需要的东西

- TELA 0.5.26+（`<TELA_BIN>`），HTTP 服务带 `--allow-local-paths`（插件会把本地路径放在 JSON `refs` 里）。
- `GET /v1/models` 中必须出现一个 **Viggle Remake Edit** checkpoint（任一即可）：
  - `viggle-remake-edit-int4.safetensors`（11.78 GB，`dit=w4a8`，推荐 12G 显存）
  - `viggle_remake_edit_pruned_int8_convrot.safetensors`（21.0 GB，`dit=int8`）
- 以及 Remake 依赖的共享组件：Qwen3-VL 32B 文本编码器、Video VAE、Audio VAE（`<MODELS_DIR>` 已有对应文件即可）。

### 下载权重（手动执行一次）

```powershell
New-Item -ItemType Directory -Force "<MODELS_DIR>\diffusion_models" | Out-Null
huggingface-cli download sfumato-ai/Viggle-Remake-INT4 dit/viggle-remake-edit-int4.safetensors --local-dir "<MODELS_DIR>\_viggle_edit_dl"
Move-Item -Force "<MODELS_DIR>\_viggle_edit_dl\dit\viggle-remake-edit-int4.safetensors" "<MODELS_DIR>\diffusion_models\viggle-remake-edit-int4.safetensors"
```

INT8 替代方案：

```powershell
huggingface-cli download Viggle/Viggle-Remake int8/viggle_remake_edit_pruned_int8_convrot.safetensors --local-dir "<MODELS_DIR>\_viggle_edit_dl"
Move-Item -Force "<MODELS_DIR>\_viggle_edit_dl\int8\viggle_remake_edit_pruned_int8_convrot.safetensors" "<MODELS_DIR>\diffusion_models\viggle_remake_edit_pruned_int8_convrot.safetensors"
```

来源：
- <https://huggingface.co/sfumato-ai/Viggle-Remake-INT4/blob/main/dit/viggle-remake-edit-int4.safetensors>
- <https://huggingface.co/Viggle/Viggle-Remake/blob/main/int8/viggle_remake_edit_pruned_int8_convrot.safetensors>

### 启动 TELA

TELA 一次只服务一个模型家族启动参数，`quant` 只能在 `tela serve` 启动时设置（HTTP 请求里的 `quant` 被拒绝）。如果 8765 已常驻其他模型，可以**另起一个端口**专门跑 Remake Edit，无需切换或打断现有模型：

```powershell
$env:TELA_MODELS = "<MODELS_DIR>"
$env:TELA_CACHE  = "<TELA_CACHE>"
& "<TELA_BIN>" serve `
  --checkpoint viggle-remake-edit-int4.safetensors `
  --quant dit=w4a8 `
  --vram-budget 10gb --ram-budget 24gb `
  --spill-dir "<TELA_CACHE>\spill" `
  --listen 127.0.0.1:8766 --allow-local-paths
```

然后把插件配置里的 `telaUrl` 设为 `http://127.0.0.1:8766`（或在面板顶部看到「修复命令」），点 **刷新状态**。如果坚持复用 8765，则需要用 Remake checkpoint 重启 8765（会中断 8765 上的现有模型服务）。

插件提交的字段（供排查）：`model`、`remake: true`、`pins: "12,190"`、`keyframe_until: 0.9`、`refs: [source.mp4, edited_12.png, edited_190.png]`、`frames`/`seconds`、`size`、`seed`、`options: ["lora=none","sampler=euler","cfg=1","knots=1.0,0.983607,0.96,0.923077,0.857143,0.705882,0.0","audio=forced","spark=on","megapixels=0.38"]`。这等价于 TELA 的 `--preset viggle-remake`，但把 knots 换成官方 Edit 6 步 ladder（HTTP 不能传 `preset`）。

## 面板用法

1. 左侧栏点击 **TELA 重拍**。
2. **依赖状态**：查看 TELA 是否可达/就绪、服务器是否暴露 Remake Edit checkpoint、磁盘是否找到权重；未就绪时页面会列出阻塞项、下载命令和独立启动命令，点 **刷新状态** 重新探测。
3. **源视频路径**：填 `D:\path\to\source.mp4`（绝对路径，TELA/DSH 可读）。
4. **编辑参考帧与帧号**：每条 pin 填帧号（从 0 开始，必须小于 `frames`，不能重复）+ 一张编辑好的参考帧图片路径；1–4 条，可增删。
5. **可选参数**：`size`（`1024x576` 或 `0.38mp`）、`frames`（17k+5，向上取整）、`seconds`（与 frames 二选一）、`seed`、`keyframe_until`。
6. **提示词**：在「简短需求」里写一句要求（如“去掉画面里的风力发电机，保持人物动作和镜头不变”）。面板的 **提示词编译器模型** 下拉框会列出 DSH 当前已接入的模型（`provider / model`），默认使用插件配置里的 `promptCompiler`；选择其他模型后点 **编译提示词** 会仅对本次编译使用该模型。成功后写入下方可编辑的提示词框；未配置或编译失败时，直接在提示词框手写英文即可。
7. 点 **生成**：面板提交任务并每 1.5s 刷新进度，依次显示 准备中 → 提交 → 排队/渲染 → 下载成片 → 完成（或失败原因）。
8. 完成后出现视频预览、**打开**、**下载**按钮，以及输出文件路径；可切换最近的任务标签。

## HTTP 接口（owner-only 同源）

| 方法与路径 | 作用 |
| --- | --- |
| `GET /dsh-tela-remake/api/status` | 依赖状态、权重扫描、阻塞项、修复命令、编译器状态 |
| `POST /dsh-tela-remake/api/compile` | `{request, meta}` → `{prompt, compiler}` |
| `POST /dsh-tela-remake/api/jobs` | 校验并创建任务，返回 `202 {job}` |
| `GET /dsh-tela-remake/api/jobs` | 最近任务列表 |
| `GET /dsh-tela-remake/api/jobs/{id}` | 单任务状态/进度/错误/输出 |
| `GET /dsh-tela-remake/api/jobs/{id}/content` | 成片 mp4（支持 `Range`、`?download=1`） |

所有路由经 `auth: 'required'` + owner peer + 同源检查；body 最大 128 KB；不接受任意 shell 命令，也不 `exec` 任何进程。

## 测试与验证

```powershell
cd <PLUGIN_DIR>
node --check index.js
node --test test/plugin.test.mjs          # 19 个测试：配置/校验/请求体/假TELA任务流/错误/编译器/模型选择/本地端口/HTTP鉴权
node test/live-status.mjs                 # 对真实 TELA 打印依赖状态（无副作用）
node test/client-smoke.cjs                # locale key 对齐 + client 模块加载
```

验证状态：`node --test` 19/19 通过。live status 需要运行中的 TELA；若服务器尚未暴露 Remake Edit checkpoint 或磁盘找不到权重，会返回 `REMAKE_MODEL_MISSING` / `REMAKE_WEIGHTS_MISSING`。补齐权重并用 Remake checkpoint 启动 TELA 后即可生成。

## 已知限制

- 不自动下载多 GB 权重，不自动重启/切换 TELA 服务器；需要用户手动准备权重与独立端口。
- TELA 的 `quant` 是启动级参数；换 checkpoint、换精度需要重启或另起 TELA 实例，然后把插件 `telaUrl` 指向该实例。
- 任务状态保存在 DSH 进程内存里：重载/重启 DSH 后列表清空，但输出文件仍保留在 `outputDir`。
- 生成中的任务不支持从本插件取消（TELA 的 DELETE 对已完成/失败/排队任务有效；本插件下载后会自动尽力清理）。
- 不提供 TELA 实时预览帧（仅进度百分比）；成片可播放取决于 TELA 输出为 H.264 MP4。
- 提示词编译器需要用户配置 `promptCompiler`；默认关闭（手动提示词始终可用）。
- 该面板是本地 DSH owner 面板，依赖主机 `webServer` 与 `connection` 服务；不适用于没有这两个服务的 profile。
