#!/usr/bin/env node
// node record.js <game-folder>   ->  CO10_G19_DemoVideo.mp4 (narrated) and CO10_G19_DemoVideo_sessiz.mp4
// Needs Chrome, ffmpeg, python3 and macOS `say`. No packages.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const game = path.resolve(process.argv[2] || '.');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ring-demo-'));
const frames = path.join(work, 'frames'); fs.mkdirSync(frames);
for (const [from, to] of [[path.join(game, 'index.html'), 'index.html'], [path.join(__dirname, 'stage.html'), 'stage.html']]) fs.copyFileSync(from, path.join(work, to));
const team = JSON.parse(fs.readFileSync(path.join(game, 'content/team.json'), 'utf8'));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const kids = [];
process.on('exit', () => kids.forEach(k => k.kill()));

(async () => {
  kids.push(spawn('python3', ['-m', 'http.server', '8455', '--bind', '127.0.0.1'], { cwd: work, stdio: 'ignore' }));
  kids.push(spawn(CHROME, ['--headless=new', '--remote-debugging-port=9334', '--user-data-dir=' + path.join(work, 'profile'),
    '--hide-scrollbars', '--window-size=1280,720', '--force-device-scale-factor=1.5', 'about:blank'], { stdio: 'ignore' }));
  let targets;
  for (let i = 0; i < 60 && !targets; i++) { await sleep(200); targets = await fetch('http://127.0.0.1:9334/json').then(r => r.json()).catch(() => null); }
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const wait = {}; const shots = []; const errors = [];
  const send = (method, params = {}) => new Promise((ok, bad) => { wait[++id] = d => d.error ? bad(new Error(d.error.message)) : ok(d.result); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) return wait[d.id](d);
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description);
    if (d.method === 'Page.screencastFrame') {
      const file = path.join(frames, shots.length + '.jpg');
      fs.writeFileSync(file, Buffer.from(d.params.data, 'base64'));
      shots.push({ file, t: d.params.metadata.timestamp });
      send('Page.screencastFrameAck', { sessionId: d.params.sessionId });
    }
  };
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description);
    return r.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.setDownloadBehavior', { behavior: 'deny' });
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:8455/stage.html' });
  await sleep(1500);
  await evaluate('ready.then(()=>1)');

  const captions = await evaluate('CAPTIONS');
  const durations = {}, voice = {};
  for (const [key, text] of Object.entries(captions)) {
    voice[key] = path.join(work, key + '.aiff');
    execFileSync('say', ['-v', 'Samantha', '-r', '172', '-o', voice[key], text.replace(/TMMi/g, 'T M M I').replace(/G19/g, 'G nineteen')]);
    durations[key] = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', voice[key]]));
  }

  await send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1920, maxHeight: 1080 });
  let log, cuts;
  try { ({ log, cuts } = await evaluate(`run(${JSON.stringify(durations)}, ${JSON.stringify(team)})`)); }
  catch (e) {
    const s = await send('Page.captureScreenshot', { format: 'jpeg' });
    fs.writeFileSync(path.join(__dirname, 'failed.jpg'), Buffer.from(s.data, 'base64'));
    throw e;
  }
  const end = Date.now() / 1000;
  await send('Page.stopScreencast');
  if (errors.length) console.warn('page errors:', errors);

  // real time (s) -> video time (s): each fast window [from ms, to ms, n] shrinks to 1/n
  const clock = t => t - shots[0].t - cuts.reduce((gone, [from, to, n]) => gone + Math.max(0, Math.min(t, to / 1000) - from / 1000) * (1 - 1 / n), 0);
  // one numbered file per output frame, so the picture cannot drift away from the narration
  const FPS = 30, seq = path.join(work, 'seq'); fs.mkdirSync(seq);
  const starts = shots.map(s => clock(s.t));
  for (let k = 0, i = 0; k < Math.round(clock(end) * FPS); k++) {
    while (i + 1 < shots.length && starts[i + 1] <= k / FPS) i++;
    fs.symlinkSync(shots[i].file, path.join(seq, String(k).padStart(6, '0') + '.jpg'));
  }
  const silent = path.join(__dirname, 'CO10_G19_DemoVideo_sessiz.mp4');
  const out = path.join(__dirname, 'CO10_G19_DemoVideo.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(seq, '%06d.jpg'),
    '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-maxrate', '2200k', '-bufsize', '6M', '-movflags', '+faststart', silent]);
  const times = log.map(l => ({ ...l, ms: Math.max(0, Math.round(clock(l.at / 1000) * 1000)) }));
  const mix = times.map((l, i) => `[${i + 1}:a]adelay=${l.ms}:all=1[a${i}]`).join(';') + ';' + times.map((_, i) => `[a${i}]`).join('') +
    `amix=inputs=${times.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[a]`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', silent, ...times.flatMap(l => ['-i', voice[l.key]]),
    '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out]);
  fs.writeFileSync(path.join(__dirname, 'captions.srt'), times.map((l, i) => {
    const stamp = ms => new Date(ms).toISOString().slice(11, 23).replace('.', ',');
    return `${i + 1}\n${stamp(l.ms)} --> ${stamp(l.ms + Math.round(durations[l.key] * 1000) + 400)}\n${captions[l.key]}\n`;
  }).join('\n'));
  const length = clock(end), size = fs.statSync(out).size;
  if (length > 300 || size > 99e6) { console.error('TOO BIG', length, size); process.exit(1); }
  console.log('seconds', Math.round(length), 'MB', (size / 1e6).toFixed(1));
  console.log('frames', shots.length, 'captions', times.length, '->', out);
  fs.rmSync(work, { recursive: true, force: true });
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
