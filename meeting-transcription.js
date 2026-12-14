import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;

self.onmessage = async ({ data: { samples, language } }) => {
  try {
    const transcribe = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
      revision: 'ce70c25689c3694faf5ec8206517cd53f0cfb03f',
      device: 'wasm',
      dtype: 'q8',
      progress_callback({ status }) {
        if (status === 'initiate') self.postMessage({ stage: '正在加载语音模型，首次使用需要下载…' });
      },
    });
    self.postMessage({ stage: '正在本机识别录音…' });
    const result = await transcribe(samples, {
      task: 'transcribe',
      ...(language ? { language } : {}),
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    });
    const chunks = (result.chunks || []).filter(chunk => chunk.text.trim());
    const text = chunks.length ? chunks.map(chunk => {
      const seconds = Math.floor(chunk.timestamp?.[0] ?? 0);
      return '[' + String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0') + '] ' + chunk.text.trim();
    }).join('\n') : result.text?.trim();
    self.postMessage(text ? { text } : { error: '未识别到语音。请试听录音或手动粘贴转写。' });
  } catch {
    self.postMessage({ error: '本机转写暂不可用。请检查网络和浏览器，或粘贴已有转写。' });
  }
};
