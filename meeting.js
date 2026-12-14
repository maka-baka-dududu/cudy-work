(() => {
  const audioLimit = 100 * 1024 * 1024;
  const durationLimit = 60 * 60;
  const transcriptLimit = 60_000;
  const translateLimit = 10_000;
  const sourceLanguages = [
    ['zh', '中文'], ['en', '英语'], ['ja', '日语'], ['ko', '韩语'], ['es', '西班牙语'],
    ['fr', '法语'], ['de', '德语'], ['ar', '阿拉伯语'], ['pt', '葡萄牙语'], ['ru', '俄语'],
    ['vi', '越南语'], ['th', '泰语'], ['id', '印尼语'],
  ];
  const workerUrl = new URL('meeting-transcription.js?v=1', document.currentScript.src);

  async function decode(file) {
    const AudioContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AudioContext) throw Error('当前浏览器无法解码录音。请用 Chrome，或直接粘贴转写。');
    let audio;
    try {
      audio = await new AudioContext(1, 1, 16000).decodeAudioData(await file.arrayBuffer());
    } catch {
      throw Error('这份录音无法解码，请换 MP3、WAV 或浏览器可播放的 M4A。');
    }
    if (!audio.length || audio.duration > durationLimit) throw Error('单次最多转写 60 分钟，请把录音分段。');
    if (audio.numberOfChannels === 1) return audio.getChannelData(0);
    const samples = new Float32Array(audio.length);
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      const data = audio.getChannelData(channel);
      for (let i = 0; i < data.length; i++) samples[i] += data[i] / audio.numberOfChannels;
    }
    return samples;
  }

  function mount(modal, { show, date, translate, ownerHandoff }) {
    show(`<form class="meeting-tool form-stack">
      <div class="modal-head"><h2 id="meetingToolTitle">会议录音与纪要</h2><button type="button" data-close aria-label="关闭">×</button></div>
      <div class="formgrid">
        <label>会议日期<input type="date" name="day" value="${date}" required></label>
        <label>录音语言<select name="language"><option value="">自动识别</option>${sourceLanguages.map(([code, label]) => `<option value="${code}">${label}</option>`).join('')}</select></label>
      </div>
      <p class="muted">已获参会方许可后，可上传已有录音或现场录音。转写在浏览器处理，首次需下载语音模型。</p>
      <input type="file" accept="audio/*,.m4a,.mp3,.wav,.aac,.ogg,.flac,.webm" hidden data-audio>
      <div class="actions meeting-buttons">
        <button type="button" data-pick>选择录音</button><button type="button" data-record>开始录音</button>
        <button type="button" data-stop hidden>结束录音</button><button type="button" class="primary" data-transcribe disabled>转写录音</button>
      </div>
      <div data-player hidden><div class="minute-filename"><b></b><button type="button" data-clear>移除</button></div>
        <audio controls preload="metadata" aria-label="本机试听" disableRemotePlayback></audio></div>
      <label>原文转写<textarea name="transcript" rows="7" maxlength="60000" placeholder="转写后可以校对，也可以直接粘贴会议转写"></textarea></label>
      <label>输出语言<select name="target"><option>简体中文</option><option>英语</option><option>日语</option><option>韩语</option><option>西班牙语</option><option>法语</option><option>德语</option><option>阿拉伯语</option><option>葡萄牙语</option><option>俄语</option><option>越南语</option><option>泰语</option><option>印尼语</option></select></label>
      <label class="guest-check"><input type="checkbox" name="consent"> 我已核对转写，允许将文字发给 DeepSeek 翻译或整理纪要。</label>
      <div class="actions meeting-buttons"><button type="button" data-translate>翻译文字</button><button type="button" class="primary" data-summary>生成纪要</button></div>
      <p data-status role="status"></p>
      <label data-result="translation" hidden>译文<textarea rows="6"></textarea></label>
      <label data-result="summary" hidden>会议纪要草稿<textarea rows="8"></textarea></label>
      <div class="actions meeting-buttons">
        <button type="button" data-export hidden>下载纪要草稿</button>
        <button type="button" data-personal>打开个人站的会议归档</button>
      </div>
    </form>`);
    const form = modal.querySelector('.meeting-tool');
    modal.setAttribute('aria-labelledby', 'meetingToolTitle');
    const find = selector => form.querySelector(selector);
    const fields = form.elements;
    const audio = find('audio'), picker = find('[data-audio]');
    const status = find('[data-status]');
    const actions = ['pick', 'record', 'transcribe', 'clear', 'translate', 'summary'].map(name => find('[data-' + name + ']'));
    let file, objectUrl, worker, stream, recorder, recordingTimer, busy = false, disposed = false;

    function sync() {
      for (const action of actions) action.disabled = busy || !!recorder;
      find('[data-transcribe]').disabled = busy || !!recorder || !file;
      find('[data-stop]').hidden = !recorder;
      find('[data-record]').hidden = !!recorder;
    }
    function setFile(next) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      file = next;
      objectUrl = file ? URL.createObjectURL(file) : '';
      if (objectUrl) audio.src = objectUrl;
      else audio.removeAttribute('src');
      find('[data-player]').hidden = !file;
      find('.minute-filename b').textContent = file?.name || '';
      sync();
    }
    function releaseMic() {
      clearTimeout(recordingTimer);
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
    }
    function close() {
      disposed = true;
      worker?.terminate();
      if (recorder?.state === 'recording') recorder.stop();
      releaseMic();
      setFile(null);
      if (form.parentNode === modal) {
        modal.removeAttribute('aria-labelledby');
        form.remove();
      }
    }
    modal.addEventListener('close', close, { once: true });
    find('[data-close]').onclick = () => modal.close();
    form.onsubmit = event => event.preventDefault();
    find('[data-pick]').onclick = () => picker.click();
    find('[data-clear]').onclick = () => { setFile(null); status.textContent = ''; };
    find('[data-personal]').onclick = () => ownerHandoff(fields.day.value);
    picker.onchange = () => {
      const next = picker.files[0];
      picker.value = '';
      if (!next) return;
      if (!next.size || next.size > audioLimit) {
        status.textContent = '请选择非空录音，单份最大 100 MiB。';
        return;
      }
      setFile(next);
      status.textContent = '';
    };
    find('[data-record]').onclick = async () => {
      if (busy || recorder) return;
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        status.textContent = '当前浏览器无法录音，可以选择录音文件或粘贴转写。';
        return;
      }
      busy = true;
      sync();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (disposed) return releaseMic();
        const capture = new MediaRecorder(stream);
        const chunks = [];
        capture.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        capture.onstop = () => {
          releaseMic();
          recorder = null;
          if (disposed) return;
          const type = capture.mimeType || chunks[0]?.type || 'audio/webm';
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          const recording = new File(chunks, '会议录音.' + ext, { type });
          if (recording.size && recording.size <= audioLimit) {
            setFile(recording);
            status.textContent = '录音结束，可以试听后转写。';
          } else {
            sync();
            status.textContent = '录音为空或超过 100 MiB，请分段录制。';
          }
        };
        capture.onerror = () => {
          releaseMic();
          recorder = null;
          sync();
          status.textContent = '录音中断，请重试。';
        };
        capture.start(1000);
        recorder = capture;
        recordingTimer = setTimeout(() => { if (recorder?.state === 'recording') recorder.stop(); }, durationLimit * 1000);
        status.textContent = '正在录音，结束后点击转写。';
      } catch {
        releaseMic();
        status.textContent = '无法使用麦克风，请检查权限，或上传录音。';
      } finally {
        busy = false;
        sync();
      }
    };
    find('[data-stop]').onclick = () => { if (recorder?.state === 'recording') recorder.stop(); };
    find('[data-transcribe]').onclick = async () => {
      if (busy || !file || (fields.transcript.value.trim() && !confirm('用这份录音的识别结果替换现有转写？'))) return;
      busy = true;
      sync();
      status.textContent = '正在读取录音…';
      try {
        const samples = await decode(file);
        if (disposed) return;
        worker = new Worker(workerUrl, { type: 'module' });
        const text = await new Promise((resolve, reject) => {
          worker.onmessage = ({ data }) => {
            if (data.stage) status.textContent = data.stage;
            else if (data.error) reject(Error(data.error));
            else resolve(data.text);
          };
          worker.onerror = () => reject(Error('语音模型未能加载。请检查网络后重试。'));
          worker.postMessage({ samples, language: fields.language.value }, [samples.buffer]);
        });
        if (!disposed) {
          fields.transcript.value = text;
          fields.consent.checked = false;
          status.textContent = '转写完成。请校对人名、型号和数字，再翻译或整理。';
        }
      } catch (error) {
        if (!disposed) status.textContent = error.message;
      } finally {
        worker?.terminate();
        worker = null;
        busy = false;
        sync();
      }
    };
    fields.transcript.oninput = () => { fields.consent.checked = false; };
    async function processText(operation) {
      const text = fields.transcript.value.trim();
      const meeting = operation === 'meeting';
      if (busy || !text || !fields.consent.checked) {
        status.textContent = '请填写并核对转写，勾选同意将文字发给 DeepSeek。';
        return;
      }
      if (text.length > (meeting ? transcriptLimit : translateLimit)) {
        status.textContent = meeting ? '单次最多整理 60,000 字，请分段。' : '完整译文每次最多 10,000 字，请分段粘贴翻译。你也可以直接生成指定语言的纪要。';
        return;
      }
      busy = true;
      sync();
      status.textContent = meeting ? '正在生成会议纪要…' : '正在翻译…';
      const result = find(meeting ? '[data-result=summary]' : '[data-result=translation]');
      try {
        const value = await translate({ text, target: fields.target.value, tone: 'business', operation });
        if (disposed) return;
        result.querySelector('textarea').value = value;
        result.hidden = false;
        if (meeting) find('[data-export]').hidden = false;
        status.textContent = meeting ? '纪要已生成。请核对结论和行动项，可下载草稿。' : '翻译已完成。';
      } catch (error) {
        if (!disposed) status.textContent = error.message;
      } finally {
        busy = false;
        sync();
      }
    }
    find('[data-translate]').onclick = () => processText('translate');
    find('[data-summary]').onclick = () => processText('meeting');
    find('[data-export]').onclick = () => {
      const text = find('[data-result=summary] textarea').value.trim();
      if (!text) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      link.download = '会议纪要-' + fields.day.value + '.txt';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    sync();
  }

  window.ODMMeeting = { mount };
})();
