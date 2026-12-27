window.__ModuleLoader__.load({
  id: 'dsh-tela-remake',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-tela-remake'
    const API = '/dsh-tela-remake/api'
    const PANEL_ID = 'tela-remake'
    const ACTIVE_STATUSES = ['preparing', 'submitting', 'queued', 'running', 'downloading']

    const zh = {
      panel: 'TELA 重拍',
      title: 'Viggle Remake Edit',
      subtitle: '基于 TELA 的帧钉选视频编辑：用源视频和 1–4 张编辑参考帧锁定改动，生成成片。',
      statusLoading: '正在检查依赖…',
      statusReady: '可以生成',
      statusBlocked: '依赖未就绪',
      refresh: '刷新状态',
      refreshing: '刷新中…',
      dependenciesTitle: '依赖状态',
      depTela: 'TELA 服务',
      depTelaOk: '已连接并已就绪',
      depTelaNotReady: '已连接，但尚未就绪',
      depTelaOff: '无法连接',
      depModel: 'Remake Edit 权重（服务器）',
      depModelOk: '服务器已暴露 Remake Edit checkpoint',
      depModelMissing: '服务器未列出 Remake Edit checkpoint',
      depWeights: 'Remake Edit 权重（磁盘）',
      depWeightsOk: '已在模型目录找到',
      depWeightsMissing: '模型目录未找到',
      depCompiler: '提示词编译器',
      depCompilerOk: '使用 {mode} · {model}',
      depCompilerOff: '未配置（仍可手动填写提示词）',
      compilerModel: '提示词编译器模型',
      compilerDefault: '默认：{model}',
      compilerModelHint: '选择 DSH 中已接入的模型；TELA 端口仍是本机 127.0.0.1，不走 VPN。',
      depOutput: '输出目录',
      vramFree: '空闲显存 {mb} MB',
      blockingTitle: '需要先解决以下问题才能生成',
      blockTelaUnreachable: 'TELA 服务无法连接',
      blockTelaNotReady: 'TELA 服务尚未就绪',
      blockModelMissing: 'TELA 服务器上没有 Remake Edit checkpoint',
      blockWeightsMissing: '本机缺少 Remake Edit 权重文件',
      hintsTitle: '修复命令与权重下载说明',
      hintDownload: '下载权重（不会自动执行）',
      hintStart: '启动独立的 TELA 实例（不会自动执行）',
      hintStartNote: '启动后把插件配置的 telaUrl 指向 {url}，再点“刷新状态”。',
      expectedTitle: '需要的 checkpoint 文件名',
      sourceTitle: '源视频与编辑参考帧',
      sourceNote: '填写本机绝对路径（Windows 路径如 D:\\work\\clip.mp4）。TELA 与 DSH 需要能读取这些文件。',
      sourceVideo: '源视频路径',
      sourcePlaceholder: 'D:\\path\\to\\source.mp4',
      pinsTitle: '编辑参考帧与帧号',
      pinsHint: '1–4 个 pin；每个 pin 对应一张编辑好的参考帧图片和一个源视频帧号（从 0 开始）。',
      pinFrame: '帧号（从 0 开始）',
      pinFramePlaceholder: '如 12',
      pinImage: '编辑后的参考帧图片路径',
      pinImagePlaceholder: 'D:\\path\\to\\edited_frame.png',
      addPin: '＋ 添加参考帧',
      removePin: '移除参考帧 {index}',
      optionsTitle: '可选参数',
      optionsNote: '留空使用默认值：源视频长度截断到 17k+5 帧（24fps），大小为 0.38MP 的 1:1 中心裁剪。',
      size: '尺寸',
      sizeHint: '如 1024x576（32 的倍数）或 0.38mp；留空使用默认',
      sizePlaceholder: '留空或 1024x576',
      frames: '帧数',
      framesHint: '例如 226（TELA 会向上取整到 17k+5）',
      framesPlaceholder: '留空 / 226',
      seconds: '秒数',
      secondsHint: '与帧数二选一；24fps 下会取整到 17k+5',
      secondsPlaceholder: '留空 / 9.4',
      seed: '随机种子',
      seedHint: '留空则随机；固定整数可复现',
      seedPlaceholder: '留空 / 42',
      keyframeUntil: '关键帧阈值（keyframe_until）',
      keyframeUntilHint: '默认 0.9（Remake 预设值），范围 0–1',
      promptTitle: '提示词',
      requestLabel: '简短需求（用于编译）',
      requestPlaceholder: '例如：把画面里的风力发电机去掉，保持人物动作和镜头不变。',
      compile: '编译提示词',
      compiling: '编译中…',
      compilerUsing: '编译器：{model}',
      compilerManual: '未配置外部编译器，可直接手动填写下方提示词',
      compileDone: '已由 {model} 编译，可继续手动修改',
      promptLabel: 'Remake 提示词（可手动编辑）',
      promptPlaceholder: '用英文描述最终画面：只描述改完后的可见结果，不要提被移除的东西、遮罩或帧号。',
      promptHint: '编译失败也可手动填写；生成时直接使用此处内容。',
      promptCounter: '{count}/4000',
      generate: '生成',
      generating: '提交中…',
      generateBlocked: '当前依赖未就绪，先解决上方问题或刷新状态。',
      jobTitle: '任务与结果',
      noJobs: '暂无任务',
      emptyJobs: '还没有任务。填写表单后点“生成”，进度与成片会显示在这里。',
      phasePreparing: '准备中',
      phaseSubmitting: '提交到 TELA',
      phaseQueued: '排队中',
      phaseRendering: '渲染中',
      phaseDownloading: '下载成片',
      phaseDone: '已完成',
      phaseFailed: '失败',
      elapsed: '耗时 {seconds}s',
      progressLabel: '任务进度',
      open: '打开',
      download: '下载',
      outputPath: '输出文件',
      jobDetails: '任务详情',
      source: '源视频',
      pinFrameShort: '帧 {frame} 参考图',
      model: '模型',
      telaJob: 'TELA 任务',
      jobSize: '输出尺寸/帧数',
      outputBytes: '文件大小',
      selectJob: '查看任务 {id}',
      statusErrorTitle: '状态查询失败',
      errValidation: '输入有误：{message}',
      errTelaUnreachable: '无法连接 TELA 服务',
      errTelaNotReady: 'TELA 服务尚未就绪',
      errTelaAuth: 'TELA 服务要求 API key',
      errModelMissing: 'TELA 服务器缺少 Remake Edit checkpoint',
      errWeightsMissing: '缺少 Remake Edit 权重文件',
      errTelaRejected: 'TELA 拒绝了生成请求',
      errTelaFailed: 'TELA 渲染失败',
      errTimeout: '任务超时',
      errDownload: '下载成片失败',
      errCompilerOff: '提示词编译器未配置',
      errCompilerFailed: '提示词编译失败',
      errBadRequest: '请求无效：{message}',
      errJobNotFound: '找不到这个任务',
      errGeneric: '操作失败',
    }

    const en = {
      panel: 'Tela Remake',
      title: 'Viggle Remake Edit',
      subtitle: 'Frame-pinned video editing on a TELA server: lock edits with 1–4 edited reference frames and generate the resulting clip.',
      statusLoading: 'Checking dependencies…',
      statusReady: 'Ready to generate',
      statusBlocked: 'Dependencies missing',
      refresh: 'Refresh status',
      refreshing: 'Refreshing…',
      dependenciesTitle: 'Dependency status',
      depTela: 'TELA server',
      depTelaOk: 'Connected and ready',
      depTelaNotReady: 'Connected, not ready yet',
      depTelaOff: 'Unreachable',
      depModel: 'Remake Edit checkpoint (server)',
      depModelOk: 'Remake Edit checkpoint exposed by the server',
      depModelMissing: 'No Remake Edit checkpoint listed by the server',
      depWeights: 'Remake Edit weights (disk)',
      depWeightsOk: 'Found in the model directory',
      depWeightsMissing: 'Not found in the model directories',
      depCompiler: 'Prompt compiler',
      depCompilerOk: 'Using {mode} · {model}',
      depCompilerOff: 'Not configured (manual prompt works)',
      compilerModel: 'Prompt compiler model',
      compilerDefault: 'Default: {model}',
      compilerModelHint: 'Choose a model already connected to DSH; the TELA endpoint stays local at 127.0.0.1 and never uses the VPN.',
      depOutput: 'Output folder',
      vramFree: '{mb} MB VRAM free',
      blockingTitle: 'Fix these before generating',
      blockTelaUnreachable: 'TELA server is unreachable',
      blockTelaNotReady: 'TELA server is not ready',
      blockModelMissing: 'The TELA server has no Remake Edit checkpoint',
      blockWeightsMissing: 'Remake Edit weights are missing on disk',
      hintsTitle: 'Fix commands and weight download notes',
      hintDownload: 'Download weights (not executed automatically)',
      hintStart: 'Start a dedicated TELA instance (not executed automatically)',
      hintStartNote: 'After it starts, point the plugin config telaUrl at {url} and click “Refresh status”.',
      expectedTitle: 'Expected checkpoint filenames',
      sourceTitle: 'Source video and edited reference frames',
      sourceNote: 'Use absolute local paths, for example D:\\work\\clip.mp4. TELA and DSH must be able to read the files.',
      sourceVideo: 'Source video path',
      sourcePlaceholder: 'D:\\path\\to\\source.mp4',
      pinsTitle: 'Edited reference frames and pins',
      pinsHint: '1–4 pins; each pin combines one edited frame image with a source frame index (0-based).',
      pinFrame: 'Frame index (0-based)',
      pinFramePlaceholder: 'e.g. 12',
      pinImage: 'Edited reference image path',
      pinImagePlaceholder: 'D:\\path\\to\\edited_frame.png',
      addPin: '+ Add reference frame',
      removePin: 'Remove reference frame {index}',
      optionsTitle: 'Optional parameters',
      optionsNote: 'Leave blank for defaults: source length clipped to 17k+5 frames at 24 fps, 0.38 MP 1:1 center crop.',
      size: 'Size',
      sizeHint: 'e.g. 1024x576 (multiples of 32) or 0.38mp; blank uses the default',
      sizePlaceholder: 'blank or 1024x576',
      frames: 'Frames',
      framesHint: 'e.g. 226 (TELA rounds up to 17k+5)',
      framesPlaceholder: 'blank / 226',
      seconds: 'Seconds',
      secondsHint: 'Mutually exclusive with frames; snaps to 17k+5 at 24 fps',
      secondsPlaceholder: 'blank / 9.4',
      seed: 'Seed',
      seedHint: 'Blank is random; a fixed integer reproduces the run',
      seedPlaceholder: 'blank / 42',
      keyframeUntil: 'Keyframe until',
      keyframeUntilHint: 'Default 0.9 (Remake preset value), range 0–1',
      promptTitle: 'Prompt',
      requestLabel: 'Short request (for compilation)',
      requestPlaceholder: 'Example: remove the wind turbines from the scene and keep the actor motion and camera unchanged.',
      compile: 'Compile prompt',
      compiling: 'Compiling…',
      compilerUsing: 'Compiler: {model}',
      compilerManual: 'No external compiler configured — type the prompt below manually',
      compileDone: 'Compiled by {model}; you can keep editing it',
      promptLabel: 'Remake prompt (editable)',
      promptPlaceholder: 'Describe the finished shot in English: only the visible result after the edit, without removed objects, masks, or frame numbers.',
      promptHint: 'Manual text works even when compilation fails; generation uses exactly this text.',
      promptCounter: '{count}/4000',
      generate: 'Generate',
      generating: 'Submitting…',
      generateBlocked: 'Dependencies are not ready; fix the items above or refresh status.',
      jobTitle: 'Jobs and results',
      noJobs: 'No jobs yet',
      emptyJobs: 'No jobs yet. Fill the form and click “Generate”; progress and the finished video appear here.',
      phasePreparing: 'Preparing',
      phaseSubmitting: 'Submitting to TELA',
      phaseQueued: 'Queued',
      phaseRendering: 'Rendering',
      phaseDownloading: 'Downloading result',
      phaseDone: 'Completed',
      phaseFailed: 'Failed',
      elapsed: '{seconds}s elapsed',
      progressLabel: 'Job progress',
      open: 'Open',
      download: 'Download',
      outputPath: 'Output file',
      jobDetails: 'Job details',
      source: 'Source video',
      pinFrameShort: 'Frame {frame} reference',
      model: 'Model',
      telaJob: 'TELA job',
      jobSize: 'Output size / frames',
      outputBytes: 'File size',
      selectJob: 'Show job {id}',
      statusErrorTitle: 'Status check failed',
      errValidation: 'Invalid input: {message}',
      errTelaUnreachable: 'Cannot reach the TELA server',
      errTelaNotReady: 'The TELA server is not ready',
      errTelaAuth: 'The TELA server requires an API key',
      errModelMissing: 'The TELA server has no Remake Edit checkpoint',
      errWeightsMissing: 'Remake Edit weights are missing',
      errTelaRejected: 'TELA rejected the generation request',
      errTelaFailed: 'TELA render failed',
      errTimeout: 'Job timed out',
      errDownload: 'Could not download the finished video',
      errCompilerOff: 'Prompt compiler is not configured',
      errCompilerFailed: 'Prompt compilation failed',
      errBadRequest: 'Invalid request: {message}',
      errJobNotFound: 'Job not found',
      errGeneric: 'Operation failed',
    }

    const CSS = [
      '.dtr-page{height:100%;overflow-y:auto;box-sizing:border-box;padding:calc(24px + var(--dsh-frame-top-clearance,0px)) clamp(16px,3vw,40px) 48px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55}',
      '.dtr-inner{max-width:980px;margin:0 auto;display:flex;flex-direction:column;gap:14px}',
      '.dtr-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-bottom:4px}',
      '.dtr-h1{margin:0;font-size:20px;font-weight:600;line-height:1.3}',
      '.dtr-sub{margin:4px 0 0;color:var(--dsw-alias-label-secondary);max-width:640px}',
      '.dtr-header-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.dtr-card{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px 18px}',
      '.dtr-h2{margin:0 0 8px;font-size:14px;font-weight:600;line-height:1.4}',
      '.dtr-h3{margin:0;font-size:13px;font-weight:600}',
      '.dtr-note{margin:0 0 12px;color:var(--dsw-alias-label-secondary);font-size:12.5px}',
      '.dtr-muted{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dtr-field{display:flex;flex-direction:column;gap:5px;min-width:0}',
      '.dtr-label{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dtr-field-hint{font-size:11.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}',
      '.dtr-input,.dtr-textarea{box-sizing:border-box;width:100%;min-height:32px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5;outline:none}',
      '.dtr-textarea{resize:vertical;min-height:64px}',
      '.dtr-input::placeholder,.dtr-textarea::placeholder{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));opacity:.8}',
      '.dtr-input:focus-visible,.dtr-textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;border-color:var(--dsw-alias-brand-primary)}',
      '.dtr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}',
      '.dtr-pins-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:16px 0 8px}',
      '.dtr-pin-row{display:grid;grid-template-columns:32px minmax(110px,150px) minmax(180px,1fr) 34px;gap:10px;align-items:end;margin-bottom:8px}',
      '.dtr-pin-index{font-size:12px;color:var(--dsw-alias-label-secondary);padding-bottom:9px}',
      '.dtr-pin-remove{min-height:32px;width:32px;padding:0;font-size:16px;line-height:1}',
      '.dtr-add-pin{align-self:flex-start;margin-top:2px}',
      '.dtr-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;min-height:32px;padding:0 14px;border:1px solid transparent;border-radius:8px;font:inherit;font-size:13px;line-height:1;text-decoration:none;cursor:pointer;white-space:nowrap}',
      '.dtr-btn:disabled{opacity:.5;cursor:default}',
      '.dtr-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dtr-btn-primary{border-color:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-on-color,#fff)}',
      '.dtr-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary));filter:brightness(1.05)}',
      '.dtr-btn-secondary{border-color:var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}',
      '.dtr-btn-secondary:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}',
      '.dtr-btn-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}',
      '.dtr-btn-ghost:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dtr-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);background:transparent;white-space:nowrap}',
      '.dtr-badge-success{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent)}',
      '.dtr-badge-warn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,transparent)}',
      '.dtr-badge-error{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent)}',
      '.dtr-badge-info{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}',
      '.dtr-dep-list{display:flex;flex-direction:column;gap:8px}',
      '.dtr-dep{display:grid;grid-template-columns:190px 1fr;gap:10px;align-items:baseline}',
      '.dtr-dep-name{color:var(--dsw-alias-label-secondary);font-size:12.5px}',
      '.dtr-dep-value{min-width:0;overflow-wrap:anywhere}',
      '.dtr-dep-detail{color:var(--dsw-alias-label-secondary);font-size:12px;margin-top:2px;overflow-wrap:anywhere}',
      '.dtr-block{border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);border-radius:10px;padding:10px 12px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);margin-top:8px}',
      '.dtr-block-title{font-weight:600;font-size:12.5px;color:var(--dsw-alias-state-error-primary)}',
      '.dtr-block-msg,.dtr-block-hint{margin-top:3px;font-size:12px;overflow-wrap:anywhere}',
      '.dtr-block-hint{color:var(--dsw-alias-label-secondary)}',
      '.dtr-block-inline{margin-top:12px}',
      '.dtr-error{margin-top:10px;padding:8px 10px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12.5px}',
      '.dtr-ok{margin-top:10px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);border-radius:8px;color:var(--dsw-alias-state-success-primary);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12.5px}',
      '.dtr-details{margin-top:12px}',
      '.dtr-details>summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:12.5px;user-select:none}',
      '.dtr-details>summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dtr-pre{margin:6px 0 0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.dtr-hint-block{margin-top:10px}',
      '.dtr-hint-label{font-size:12px;color:var(--dsw-alias-label-secondary);margin-top:8px}',
      '.dtr-compile-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0}',
      '.dtr-prompt-foot{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:6px}',
      '.dtr-submit-row{display:flex;justify-content:flex-end;margin-top:14px}',
      '.dtr-jobs-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}',
      '.dtr-job-list{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 12px}',
      '.dtr-job-tab{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}',
      '.dtr-job-tab:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dtr-job-tab-active{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}',
      '.dtr-job{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:12px 14px;background:var(--dsw-alias-bg-layer-1)}',
      '.dtr-job-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.dtr-job-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.dtr-mono{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:12px}',
      '.dtr-progress{position:relative;height:8px;margin-top:10px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
      '.dtr-progress-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .3s ease}',
      '.dtr-progress-active{background-image:linear-gradient(90deg,var(--dsw-alias-brand-primary) 0%,color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-bg-base)) 50%,var(--dsw-alias-brand-primary) 100%);background-size:200% 100%;animation:dtr-shimmer 1.8s linear infinite}',
      '@keyframes dtr-shimmer{from{background-position:200% 0}to{background-position:-200% 0}}',
      '.dtr-progress-meta{display:flex;justify-content:space-between;margin-top:5px;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dtr-result{margin-top:12px}',
      '.dtr-video{display:block;width:100%;max-height:520px;border-radius:10px;background:#000;border:1px solid var(--dsw-alias-border-l1)}',
      '.dtr-result-actions{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}',
      '.dtr-kv{display:grid;grid-template-columns:140px 1fr;gap:10px;margin-top:6px;font-size:12px}',
      '.dtr-kv>span{color:var(--dsw-alias-label-secondary)}',
      '.dtr-kv>code{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}',
      '.dtr-empty{padding:18px;text-align:center;color:var(--dsw-alias-label-secondary);border:1px dashed var(--dsw-alias-border-l2);border-radius:10px}',
      '.dtr-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-secondary)}',
      '.dtr-dot-completed{background:var(--dsw-alias-state-success-primary)}',
      '.dtr-dot-failed{background:var(--dsw-alias-state-error-primary)}',
      '.dtr-dot-running,.dtr-dot-queued,.dtr-dot-submitting,.dtr-dot-preparing,.dtr-dot-downloading{background:var(--dsw-alias-brand-primary)}',
      '@media (max-width:640px){.dtr-pin-row{grid-template-columns:1fr 1fr;align-items:end}.dtr-pin-index{display:none}.dtr-pin-remove{justify-self:start}.dtr-dep{grid-template-columns:1fr}.dtr-kv{grid-template-columns:1fr}}',
      '@media (prefers-reduced-motion:reduce){.dtr-progress-fill{transition:none}.dtr-progress-active{animation:none}}',
    ].join('\n')

    const draft = {
      sourceVideo: '',
      pins: [{ frame: '', image: '' }],
      size: '',
      frames: '',
      seconds: '',
      seed: '',
      keyframeUntil: '0.9',
      request: '',
      prompt: '',
    }

    function useDraft() {
      const [form, setForm] = React.useState(() => ({ ...draft, pins: draft.pins.map(pin => ({ ...pin })) }))
      const update = React.useCallback((patch) => {
        setForm((previous) => {
          const next = { ...previous, ...patch }
          draft.sourceVideo = next.sourceVideo
          draft.pins = next.pins.map(pin => ({ ...pin }))
          draft.size = next.size
          draft.frames = next.frames
          draft.seconds = next.seconds
          draft.seed = next.seed
          draft.keyframeUntil = next.keyframeUntil
          draft.request = next.request
          draft.prompt = next.prompt
          return next
        })
      }, [])
      return [form, update]
    }

    async function apiFetch(path, options) {
      const init = { credentials: 'same-origin', ...(options || {}) }
      if (init.body !== undefined && typeof init.body !== 'string') {
        init.body = JSON.stringify(init.body)
        init.headers = { 'content-type': 'application/json', ...(init.headers || {}) }
      }
      const response = await fetch(API + path, init)
      let data = null
      try {
        data = await response.json()
      } catch {
        /* non-JSON error body */
      }
      if (!response.ok || !data || data.ok !== true) {
        const failure = new Error((data && (data.message || data.error)) || ('HTTP ' + response.status))
        failure.code = (data && data.code) || ('HTTP_' + response.status)
        failure.hint = (data && data.hint) || ''
        throw failure
      }
      return data
    }

    function joinText() {
      const parts = []
      for (const part of arguments) {
        if (typeof part === 'string' && part.trim() !== '') parts.push(part)
      }
      return parts.join('\n')
    }

    function describeError(t, error) {
      const code = error && error.code
      const message = error && error.message ? String(error.message) : String(error || '')
      const hint = error && error.hint ? String(error.hint) : ''
      switch (code) {
        case 'VALIDATION_ERROR': return t('errValidation', { message })
        case 'TELA_UNREACHABLE': return joinText(t('errTelaUnreachable'), message, hint)
        case 'TELA_TIMEOUT': return joinText(t('errTelaUnreachable'), message, hint)
        case 'TELA_NOT_READY': return joinText(t('errTelaNotReady'), message, hint)
        case 'TELA_AUTH': return joinText(t('errTelaAuth'), message, hint)
        case 'REMAKE_MODEL_MISSING':
        case 'TELA_MODELS_UNAVAILABLE': return joinText(t('errModelMissing'), message, hint)
        case 'REMAKE_WEIGHTS_MISSING': return joinText(t('errWeightsMissing'), message, hint)
        case 'TELA_REJECTED': return joinText(t('errTelaRejected'), message, hint)
        case 'TELA_FAILED': return joinText(t('errTelaFailed'), message, hint)
        case 'TELA_HTTP_ERROR': return joinText(t('errTelaFailed'), message, hint)
        case 'JOB_TIMEOUT': return joinText(t('errTimeout'), message, hint)
        case 'DOWNLOAD_FAILED': return joinText(t('errDownload'), message, hint)
        case 'JOB_NOT_READY': return joinText(t('errJobNotFound'), message, hint)
        case 'COMPILER_NOT_CONFIGURED': return joinText(t('errCompilerOff'), message, hint)
        case 'COMPILER_FAILED':
        case 'COMPILER_AUTH': return joinText(t('errCompilerFailed'), message, hint)
        case 'BAD_REQUEST': return t('errBadRequest', { message })
        case 'JOB_NOT_FOUND': return t('errJobNotFound')
        default: return joinText(t('errGeneric'), message, hint)
      }
    }

    function blockingLabel(t, code) {
      switch (code) {
        case 'TELA_UNREACHABLE': return t('blockTelaUnreachable')
        case 'TELA_NOT_READY': return t('blockTelaNotReady')
        case 'REMAKE_MODEL_MISSING':
        case 'TELA_MODELS_UNAVAILABLE': return t('blockModelMissing')
        case 'REMAKE_WEIGHTS_MISSING': return t('blockWeightsMissing')
        default: return String(code || '')
      }
    }

    function phaseKey(status) {
      switch (status) {
        case 'preparing': return 'phasePreparing'
        case 'submitting': return 'phaseSubmitting'
        case 'queued': return 'phaseQueued'
        case 'running': return 'phaseRendering'
        case 'downloading': return 'phaseDownloading'
        case 'completed': return 'phaseDone'
        case 'failed': return 'phaseFailed'
        default: return 'phaseQueued'
      }
    }

    function formatBytes(bytes) {
      const n = Number(bytes)
      if (!Number.isFinite(n) || n <= 0) return '0 B'
      if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
      if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB'
      if (n >= 1024) return (n / 1024).toFixed(1) + ' KB'
      return n + ' B'
    }

    function SidebarIcon(props) {
      const size = props && typeof props.size === 'number' && props.size > 0 ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false',
      },
      h('rect', { x: 2.5, y: 4.5, width: 19, height: 15, rx: 2.5 }),
      h('path', { d: 'M7.2 4.5v15M16.8 4.5v15M2.5 9.2h4.7M2.5 14.8h4.7M16.8 9.2h4.7M16.8 14.8h4.7' }),
      h('circle', { cx: 12, cy: 12, r: 2.1 }),
      h('path', { d: 'M12 8.4v1.2M12 14.4v1.2' }))
    }

    function Badge(props) {
      return h('span', { className: 'dtr-badge dtr-badge-' + (props.tone || 'neutral') }, props.children)
    }

    function Field(props) {
      return h('label', { className: 'dtr-field' },
        h('span', { className: 'dtr-label' }, props.label),
        props.children,
        props.hint ? h('span', { className: 'dtr-field-hint' }, props.hint) : null)
    }

    function PinRow(props) {
      const { t, index, pin, canRemove, onChange, onRemove } = props
      return h('div', { className: 'dtr-pin-row' },
        h('span', { className: 'dtr-pin-index' }, '#' + (index + 1)),
        h('label', { className: 'dtr-field' },
          h('span', { className: 'dtr-label' }, t('pinFrame')),
          h('input', {
            className: 'dtr-input', type: 'number', min: 0, step: 1, value: pin.frame,
            onChange: event => onChange({ frame: event.target.value }),
            placeholder: t('pinFramePlaceholder'),
          })),
        h('label', { className: 'dtr-field' },
          h('span', { className: 'dtr-label' }, t('pinImage')),
          h('input', {
            className: 'dtr-input', type: 'text', value: pin.image,
            onChange: event => onChange({ image: event.target.value }),
            placeholder: t('pinImagePlaceholder'), spellCheck: false, autoComplete: 'off',
          })),
        h('button', {
          type: 'button', className: 'dtr-btn dtr-btn-ghost dtr-pin-remove',
          onClick: onRemove, disabled: !canRemove, 'aria-label': t('removePin', { index: index + 1 }),
        }, '×'))
    }

    function DependencyCard(props) {
      const { t, status, loading, error, onRefresh } = props
      const tela = status && status.tela
      const telaReachable = !!(tela && tela.reachable)
      const telaReady = !!(tela && tela.reachable && tela.ready)
      const remakeModels = tela && Array.isArray(tela.remakeModels) ? tela.remakeModels : []
      const weights = status && status.weights
      const hasWeights = !!(weights && weights.hasRemake)
      const compiler = status && status.compiler
      const compilerAvailable = !!(compiler && compiler.available)
      const hints = status && status.hints

      let telaDetail = ''
      if (telaReady) {
        const pieces = []
        if (tela.version) pieces.push('TELA ' + tela.version)
        if (tela.gpu) pieces.push(tela.gpu)
        if (tela.vramFreeMb != null) pieces.push(t('vramFree', { mb: String(tela.vramFreeMb) }))
        telaDetail = pieces.join(' · ')
      } else if (telaReachable) {
        telaDetail = t('depTelaNotReady')
      } else if (tela) {
        telaDetail = t('depTelaOff') + (status.config ? ' · ' + status.config.telaUrl : '')
      }

      let modelDetail = t('depModelMissing')
      if (remakeModels.length > 0) modelDetail = remakeModels.map(model => model.id).join(', ')

      let weightsDetail = t('depWeightsMissing')
      if (hasWeights) {
        weightsDetail = weights.remakeFiles.map(file => file.name + ' (' + formatBytes(file.bytes) + ')').join(', ')
      }

      let compilerDetail = t('depCompilerOff')
      if (compilerAvailable) {
        const modelName = compiler.mode === 'dsh' ? (compiler.provider + ' / ' + compiler.model) : compiler.model
        compilerDetail = t('depCompilerOk', { mode: compiler.mode, model: modelName })
      }

      const children = []
      if (loading && !status) {
        children.push(h('div', { key: 'loading', className: 'dtr-muted' }, t('statusLoading')))
      }
      if (error) {
        children.push(h('div', { key: 'status-error', className: 'dtr-error', role: 'alert' },
          t('statusErrorTitle') + '\n' + describeError(t, error)))
      }
      if (status) {
        children.push(h('div', { key: 'deps', className: 'dtr-dep-list' },
          h('div', { className: 'dtr-dep' },
            h('span', { className: 'dtr-dep-name' }, t('depTela')),
            h('div', { className: 'dtr-dep-value' },
              h(Badge, { tone: telaReady ? 'success' : telaReachable ? 'warn' : 'error' }, telaReady ? t('depTelaOk') : telaReachable ? t('depTelaNotReady') : t('depTelaOff')),
              telaDetail ? h('div', { className: 'dtr-dep-detail' }, telaDetail) : null)),
          h('div', { className: 'dtr-dep' },
            h('span', { className: 'dtr-dep-name' }, t('depModel')),
            h('div', { className: 'dtr-dep-value' },
              h(Badge, { tone: remakeModels.length > 0 ? 'success' : 'error' }, remakeModels.length > 0 ? t('depModelOk') : t('depModelMissing')),
              h('div', { className: 'dtr-dep-detail' }, modelDetail))),
          h('div', { className: 'dtr-dep' },
            h('span', { className: 'dtr-dep-name' }, t('depWeights')),
            h('div', { className: 'dtr-dep-value' },
              h(Badge, { tone: hasWeights ? 'success' : 'warn' }, hasWeights ? t('depWeightsOk') : t('depWeightsMissing')),
              h('div', { className: 'dtr-dep-detail' }, weightsDetail))),
          h('div', { className: 'dtr-dep' },
            h('span', { className: 'dtr-dep-name' }, t('depCompiler')),
            h('div', { className: 'dtr-dep-value' },
              h(Badge, { tone: compilerAvailable ? 'success' : 'neutral' }, compilerAvailable ? compiler.mode : t('compilerManual')),
              h('div', { className: 'dtr-dep-detail' }, compilerDetail))),
          status.config && status.config.outputDir
            ? h('div', { className: 'dtr-dep' },
              h('span', { className: 'dtr-dep-name' }, t('depOutput')),
              h('div', { className: 'dtr-dep-value dtr-mono' }, status.config.outputDir))
            : null))
      }
      if (status && Array.isArray(status.blocking) && status.blocking.length > 0) {
        children.push(h('div', { key: 'blocking' },
          h('div', { className: 'dtr-note', style: { marginTop: '12px', marginBottom: '0' } }, t('blockingTitle')),
          status.blocking.map((item, index) => h('div', { key: index, className: 'dtr-block', role: 'status' },
            h('div', { className: 'dtr-block-title' }, blockingLabel(t, item.code)),
            item.message ? h('div', { className: 'dtr-block-msg' }, item.message) : null,
            item.hint ? h('div', { className: 'dtr-block-hint' }, item.hint) : null))))
      }
      if (status && weights && Array.isArray(weights.expected)) {
        children.push(h('details', { key: 'expected', className: 'dtr-details' },
          h('summary', null, t('expectedTitle')),
          h('div', { className: 'dtr-kv-list' },
            weights.expected.map(item => h('div', { key: item.name, className: 'dtr-kv' },
              h('span', null, item.name),
              h('code', null, item.size + ' · ' + item.quant))),
            h('div', { className: 'dtr-kv' },
              h('span', null, 'INT4'),
              h('code', null, 'https://huggingface.co/sfumato-ai/Viggle-Remake-INT4/blob/main/dit/viggle-remake-edit-int4.safetensors')),
            h('div', { className: 'dtr-kv' },
              h('span', null, 'INT8'),
              h('code', null, 'https://huggingface.co/Viggle/Viggle-Remake/blob/main/int8/viggle_remake_edit_pruned_int8_convrot.safetensors')))))
      }
      if (status && hints && (!telaReady || remakeModels.length === 0 || !hasWeights)) {
        children.push(h('details', { key: 'hints', className: 'dtr-details', open: !status.readyForRemake },
          h('summary', null, t('hintsTitle')),
          !hasWeights && hints.downloadWeights
            ? h('div', { className: 'dtr-hint-block' },
              h('div', { className: 'dtr-hint-label' }, t('hintDownload')),
              h('pre', { className: 'dtr-pre' }, hints.downloadWeights))
            : null,
          (!telaReady || remakeModels.length === 0) && hints.startTela
            ? h('div', { className: 'dtr-hint-block' },
              h('div', { className: 'dtr-hint-label' }, t('hintStart')),
              h('pre', { className: 'dtr-pre' }, hints.startTela),
              h('div', { className: 'dtr-note', style: { marginTop: '6px', marginBottom: '0' } },
                t('hintStartNote', { url: hints.suggestedTelaUrl })))
            : null))
      }
      return h('section', { className: 'dtr-card' },
        h('div', { className: 'dtr-jobs-head' },
          h('h2', { className: 'dtr-h2', style: { marginBottom: '8px' } }, t('dependenciesTitle')),
          h('button', {
            type: 'button', className: 'dtr-btn dtr-btn-secondary',
            onClick: onRefresh, disabled: loading,
          }, loading ? t('refreshing') : t('refresh'))),
        children.length > 0 ? children : h('div', { className: 'dtr-muted' }, t('statusLoading')))
    }

    function JobCard(props) {
      const { t, job } = props
      if (!job) return null
      const active = ACTIVE_STATUSES.indexOf(job.status) !== -1
      const tone = job.status === 'completed' ? 'success' : job.status === 'failed' ? 'error' : 'info'
      const key = phaseKey(job.status)
      const rows = [
        h('div', { key: 'source', className: 'dtr-kv' }, h('span', null, t('source')), h('code', null, job.sourceVideo)),
      ]
      for (const pin of job.pins || []) {
        rows.push(h('div', { key: 'pin-' + pin.frame, className: 'dtr-kv' },
          h('span', null, t('pinFrameShort', { frame: String(pin.frame) })),
          h('code', null, pin.image)))
      }
      rows.push(h('div', { key: 'model', className: 'dtr-kv' }, h('span', null, t('model')), h('code', null, job.model || '—')))
      rows.push(h('div', { key: 'tela-job', className: 'dtr-kv' }, h('span', null, t('telaJob')), h('code', null, job.telaJobId || '—')))
      if (job.telaSize || job.telaFrames) {
        rows.push(h('div', { key: 'job-size', className: 'dtr-kv' },
          h('span', null, t('jobSize')),
          h('code', null, [job.telaSize, job.telaFrames ? job.telaFrames + 'f' : ''].filter(Boolean).join(' · '))))
      }
      if (job.outputBytes != null) {
        rows.push(h('div', { key: 'bytes', className: 'dtr-kv' }, h('span', null, t('outputBytes')), h('code', null, formatBytes(job.outputBytes))))
      }
      return h('div', { className: 'dtr-job' },
        h('div', { className: 'dtr-job-head' },
          h('div', { className: 'dtr-job-title' },
            h(Badge, { tone }, t(key)),
            h('span', { className: 'dtr-mono' }, job.id)),
          job.elapsedS != null
            ? h('span', { className: 'dtr-muted' }, t('elapsed', { seconds: Number(job.elapsedS).toFixed(1) }))
            : null),
        h('div', {
          className: 'dtr-progress', role: 'progressbar', 'aria-label': t('progressLabel'),
          'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(job.progress || 0),
        }, h('div', {
          className: 'dtr-progress-fill' + (active ? ' dtr-progress-active' : ''),
          style: { width: Math.max(0, Math.min(100, Number(job.progress) || 0)) + '%' },
        })),
        h('div', { className: 'dtr-progress-meta' },
          h('span', null, t(key)),
          h('span', null, Math.round(job.progress || 0) + '%')),
        job.error ? h('div', { className: 'dtr-error', role: 'alert' }, describeError(t, job.error)) : null,
        job.status === 'completed' && job.contentUrl
          ? h('div', { className: 'dtr-result' },
            h('video', { className: 'dtr-video', controls: true, playsInline: true, preload: 'metadata', src: job.contentUrl }),
            h('div', { className: 'dtr-result-actions' },
              h('a', { className: 'dtr-btn dtr-btn-secondary', href: job.contentUrl, target: '_blank', rel: 'noreferrer' }, t('open')),
              h('a', { className: 'dtr-btn dtr-btn-secondary', href: job.downloadUrl || (job.contentUrl + '?download=1'), download: true }, t('download'))),
            job.outputPath
              ? h('div', { className: 'dtr-kv' }, h('span', null, t('outputPath')), h('code', null, job.outputPath))
              : null)
          : null,
        h('details', { className: 'dtr-details' },
          h('summary', null, t('jobDetails')),
          rows))
    }

    function RemakePage(props) {
      const t = props.t
      const [form, update] = useDraft()
      const [status, setStatus] = React.useState(null)
      const [statusLoading, setStatusLoading] = React.useState(true)
      const [statusError, setStatusError] = React.useState(null)
      const [jobs, setJobs] = React.useState([])
      const [activeJobId, setActiveJobId] = React.useState(null)
      const [compileBusy, setCompileBusy] = React.useState(false)
      const [compileError, setCompileError] = React.useState(null)
      const [compileInfo, setCompileInfo] = React.useState(null)
      const [compilerChoice, setCompilerChoice] = React.useState('')
      const [submitting, setSubmitting] = React.useState(false)
      const [submitError, setSubmitError] = React.useState(null)
      const statusAbort = React.useRef(null)
      const jobsAbort = React.useRef(null)

      const refreshStatus = React.useCallback(async () => {
        if (statusAbort.current) {
          try { statusAbort.current.abort() } catch { /* ignore */ }
        }
        const controller = new AbortController()
        statusAbort.current = controller
        setStatusLoading(true)
        try {
          const data = await apiFetch('/status', { signal: controller.signal })
          if (!controller.signal.aborted) {
            setStatus(data)
            setStatusError(null)
          }
        } catch (error) {
          if (!controller.signal.aborted && error && error.name !== 'AbortError') setStatusError(error)
        } finally {
          if (statusAbort.current === controller) {
            statusAbort.current = null
            if (!controller.signal.aborted) setStatusLoading(false)
          }
        }
      }, [])

      const refreshJobs = React.useCallback(async () => {
        if (jobsAbort.current) {
          try { jobsAbort.current.abort() } catch { /* ignore */ }
        }
        const controller = new AbortController()
        jobsAbort.current = controller
        try {
          const data = await apiFetch('/jobs', { signal: controller.signal })
          if (!controller.signal.aborted) setJobs(Array.isArray(data.jobs) ? data.jobs : [])
        } catch {
          /* keep the last known job list on transient refresh failures */
        } finally {
          if (jobsAbort.current === controller) jobsAbort.current = null
        }
      }, [])

      React.useEffect(() => {
        refreshStatus()
        const timer = setInterval(() => {
          if (typeof document === 'undefined' || !document.hidden) refreshStatus()
        }, 20000)
        return () => {
          clearInterval(timer)
          if (statusAbort.current) {
            try { statusAbort.current.abort() } catch { /* ignore */ }
            statusAbort.current = null
          }
        }
      }, [refreshStatus])

      React.useEffect(() => {
        refreshJobs()
        return () => {
          if (jobsAbort.current) {
            try { jobsAbort.current.abort() } catch { /* ignore */ }
            jobsAbort.current = null
          }
        }
      }, [refreshJobs])

      const hasActive = jobs.some(job => ACTIVE_STATUSES.indexOf(job.status) !== -1)
      React.useEffect(() => {
        if (!hasActive) return undefined
        const timer = setInterval(() => {
          if (typeof document === 'undefined' || !document.hidden) refreshJobs()
        }, 1500)
        return () => clearInterval(timer)
      }, [hasActive, refreshJobs])

      const activeJob = jobs.find(job => job.id === activeJobId) || jobs[0] || null
      const compiler = status && status.compiler
      const compilerCatalog = compiler && Array.isArray(compiler.catalog) ? compiler.catalog : []
      const defaultCompilerLabel = compiler && compiler.available
        ? (compiler.mode === 'dsh' ? ((compiler.provider || '') + ' / ' + compiler.model) : compiler.model)
        : (compiler && compiler.mode ? compiler.mode : '—')
      const blocked = !!(status && status.readyForRemake === false)

      const compile = async () => {
        if (compileBusy) return
        setCompileBusy(true)
        setCompileError(null)
        setCompileInfo(null)
        try {
          const selectedCompiler = compilerChoice
            ? compilerCatalog.find(item => `${item.provider}/${item.id}` === compilerChoice)
            : null
          const data = await apiFetch('/compile', {
            method: 'POST',
            body: {
              request: form.request,
              meta: {
                frames: form.frames.trim() !== '' ? Number(form.frames) : undefined,
                seconds: form.seconds.trim() !== '' ? Number(form.seconds) : undefined,
                pins: form.pins.filter(pin => pin.frame !== '' && pin.image.trim() !== '').length,
              },
              ...(selectedCompiler ? {
                compiler: { mode: 'dsh', provider: selectedCompiler.provider, model: selectedCompiler.id },
              } : {}),
            },
          })
          if (typeof data.prompt === 'string' && data.prompt.trim() !== '') update({ prompt: data.prompt })
          setCompileInfo(data.compiler || { mode: 'unknown', model: 'model' })
        } catch (error) {
          setCompileError(error)
        } finally {
          setCompileBusy(false)
        }
      }

      const generate = async () => {
        if (submitting || blocked) return
        setSubmitting(true)
        setSubmitError(null)
        try {
          const body = {
            sourceVideo: form.sourceVideo.trim(),
            pins: form.pins.map(pin => ({
              frame: pin.frame === '' ? -1 : Number(pin.frame),
              image: pin.image.trim(),
            })),
            prompt: form.prompt.trim(),
            size: form.size.trim() || undefined,
            frames: form.frames.trim() !== '' ? Number(form.frames) : undefined,
            seconds: form.seconds.trim() !== '' ? Number(form.seconds) : undefined,
            seed: form.seed.trim() !== '' ? Number(form.seed) : undefined,
            keyframeUntil: form.keyframeUntil.trim() !== '' ? Number(form.keyframeUntil) : undefined,
          }
          const data = await apiFetch('/jobs', { method: 'POST', body })
          if (data.job && typeof data.job.id === 'string') {
            const job = data.job
            setJobs(previous => [job, ...previous.filter(item => item.id !== job.id)])
            setActiveJobId(job.id)
          }
          refreshJobs()
        } catch (error) {
          setSubmitError(error)
        } finally {
          setSubmitting(false)
        }
      }

      const selectedCompiler = compilerChoice
        ? compilerCatalog.find(item => `${item.provider}/${item.id}` === compilerChoice)
        : null
      const compilerNote = selectedCompiler
        ? t('compilerUsing', { model: selectedCompiler.provider + ' / ' + selectedCompiler.id })
        : compiler && compiler.available
          ? t('compilerUsing', { model: compiler.mode === 'dsh' ? (compiler.provider + ' / ' + compiler.model) : compiler.model })
          : t('compilerManual')
      const compileModelLabel = compileInfo
        ? (compileInfo.mode === 'dsh' ? ((compileInfo.provider || '') + ' / ' + compileInfo.model) : compileInfo.model)
        : ''

      const setPin = (index, patch) => update({
        pins: form.pins.map((pin, i) => (i === index ? { ...pin, ...patch } : pin)),
      })

      return h('div', { className: 'dtr-page' },
        h('div', { className: 'dtr-inner' },
          h('header', { className: 'dtr-header' },
            h('div', null,
              h('h1', { className: 'dtr-h1' }, t('title')),
              h('p', { className: 'dtr-sub' }, t('subtitle'))),
            h('div', { className: 'dtr-header-actions' },
              h(Badge, { tone: status ? (status.readyForRemake ? 'success' : 'warn') : 'neutral' },
                status ? (status.readyForRemake ? t('statusReady') : t('statusBlocked')) : t('statusLoading')))),

          h(DependencyCard, { t, status, loading: statusLoading, error: statusError, onRefresh: refreshStatus }),

          h('section', { className: 'dtr-card' },
            h('h2', { className: 'dtr-h2' }, t('sourceTitle')),
            h('p', { className: 'dtr-note' }, t('sourceNote')),
            h(Field, { label: t('sourceVideo') },
              h('input', {
                className: 'dtr-input', type: 'text', value: form.sourceVideo,
                onChange: event => update({ sourceVideo: event.target.value }),
                placeholder: t('sourcePlaceholder'), spellCheck: false, autoComplete: 'off',
              })),
            h('div', { className: 'dtr-pins-head' },
              h('h3', { className: 'dtr-h3' }, t('pinsTitle')),
              h('span', { className: 'dtr-muted' }, t('pinsHint'))),
            form.pins.map((pin, index) => h(PinRow, {
              key: index, t, index, pin, canRemove: form.pins.length > 1,
              onChange: patch => setPin(index, patch),
              onRemove: () => update({ pins: form.pins.filter((_, i) => i !== index) }),
            })),
            h('button', {
              type: 'button', className: 'dtr-btn dtr-btn-secondary dtr-add-pin',
              disabled: form.pins.length >= 4,
              onClick: () => update({ pins: [...form.pins, { frame: '', image: '' }] }),
            }, t('addPin'))),

          h('section', { className: 'dtr-card' },
            h('h2', { className: 'dtr-h2' }, t('optionsTitle')),
            h('p', { className: 'dtr-note' }, t('optionsNote')),
            h('div', { className: 'dtr-grid' },
              h(Field, { label: t('size'), hint: t('sizeHint') },
                h('input', { className: 'dtr-input', type: 'text', value: form.size, onChange: event => update({ size: event.target.value }), placeholder: t('sizePlaceholder'), spellCheck: false, autoComplete: 'off' })),
              h(Field, { label: t('frames'), hint: t('framesHint') },
                h('input', { className: 'dtr-input', type: 'number', min: 5, step: 1, value: form.frames, onChange: event => update({ frames: event.target.value }), placeholder: t('framesPlaceholder') })),
              h(Field, { label: t('seconds'), hint: t('secondsHint') },
                h('input', { className: 'dtr-input', type: 'number', min: 0.2, step: 0.1, value: form.seconds, onChange: event => update({ seconds: event.target.value }), placeholder: t('secondsPlaceholder') })),
              h(Field, { label: t('seed'), hint: t('seedHint') },
                h('input', { className: 'dtr-input', type: 'number', min: 0, step: 1, value: form.seed, onChange: event => update({ seed: event.target.value }), placeholder: t('seedPlaceholder') })),
              h(Field, { label: t('keyframeUntil'), hint: t('keyframeUntilHint') },
                h('input', { className: 'dtr-input', type: 'number', min: 0, max: 1, step: 0.05, value: form.keyframeUntil, onChange: event => update({ keyframeUntil: event.target.value }), placeholder: '0.9' })))),

          h('section', { className: 'dtr-card' },
            h('h2', { className: 'dtr-h2' }, t('promptTitle')),
            h(Field, { label: t('requestLabel') },
              h('textarea', { className: 'dtr-textarea', rows: 3, value: form.request, onChange: event => update({ request: event.target.value }), placeholder: t('requestPlaceholder') })),
            h(Field, { label: t('compilerModel'), hint: t('compilerModelHint') },
              h('select', {
                className: 'dtr-input',
                value: compilerChoice,
                onChange: event => setCompilerChoice(event.target.value),
              },
                h('option', { value: '' }, t('compilerDefault', { model: defaultCompilerLabel })),
                compilerCatalog.map(item => h('option', {
                  key: `${item.provider}/${item.id}`,
                  value: `${item.provider}/${item.id}`,
                }, `${item.provider} / ${item.id}${item.name && item.name !== item.id ? ' · ' + item.name : ''}`)))),
            h('div', { className: 'dtr-compile-row' },
              h('button', { type: 'button', className: 'dtr-btn dtr-btn-secondary', onClick: compile, disabled: compileBusy }, compileBusy ? t('compiling') : t('compile')),
              h('span', { className: 'dtr-muted' }, compilerNote)),
            compileError ? h('div', { className: 'dtr-error', role: 'alert' }, describeError(t, compileError)) : null,
            compileInfo ? h('div', { className: 'dtr-ok', role: 'status' }, t('compileDone', { model: compileModelLabel })) : null,
            h(Field, { label: t('promptLabel') },
              h('textarea', {
                className: 'dtr-textarea', rows: 7, value: form.prompt,
                onChange: event => update({ prompt: event.target.value }),
                placeholder: t('promptPlaceholder'),
              })),
            h('div', { className: 'dtr-prompt-foot' },
              h('span', { className: 'dtr-muted' }, t('promptHint')),
              h('span', { className: 'dtr-muted' }, t('promptCounter', { count: String(form.prompt.length) }))),
            submitError ? h('div', { className: 'dtr-error', role: 'alert' }, describeError(t, submitError)) : null,
            blocked ? h('div', { className: 'dtr-block dtr-block-inline' }, h('div', { className: 'dtr-block-title' }, t('generateBlocked'))) : null,
            h('div', { className: 'dtr-submit-row' },
              h('button', {
                type: 'button', className: 'dtr-btn dtr-btn-primary',
                onClick: generate, disabled: submitting || blocked,
              }, submitting ? t('generating') : t('generate')))),

          h('section', { className: 'dtr-card' },
            h('div', { className: 'dtr-jobs-head' },
              h('h2', { className: 'dtr-h2' }, t('jobTitle')),
              h('span', { className: 'dtr-muted' }, jobs.length === 0 ? t('noJobs') : '')),
            jobs.length > 0
              ? h('div', { className: 'dtr-job-list' },
                jobs.slice(0, 10).map(job => h('button', {
                  key: job.id, type: 'button',
                  className: 'dtr-job-tab' + (activeJob && activeJob.id === job.id ? ' dtr-job-tab-active' : ''),
                  title: t('selectJob', { id: job.id }),
                  onClick: () => setActiveJobId(job.id),
                },
                h('span', { className: 'dtr-dot dtr-dot-' + job.status }),
                h('span', { className: 'dtr-mono' }, job.id),
                h('span', { className: 'dtr-muted' }, t(phaseKey(job.status))))))
              : null,
            activeJob
              ? h(JobCard, { t, job: activeJob })
              : h('div', { className: 'dtr-empty' }, t('emptyJobs')))))
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-tela-remake: dictionaries')
      const t = ctx.locale.bind(NS)

      const style = document.createElement('style')
      style.id = 'dsh-tela-remake-style'
      style.textContent = CSS
      document.head.appendChild(style)
      ctx.effect(() => () => { style.remove() }, 'dsh-tela-remake: style')

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 30,
        label: () => t('panel'),
        locale: NS,
      }, SidebarIcon))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, RemakePage))
    }

    return { inject: ['slots', 'locale'], apply }
  },
})
