// server.js — local server for the Set List Tool
//
// Run:  node server.js   (or double-click start.cmd)
// Open: http://localhost:3000
//
// Scans the sibling RC-505/ folder live on every /api/catalog request and
// streams its WAV files. No manifest generation and no folder picker needed.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const RC505_DIR = path.join(ROOT, 'RC-505');
const PORT = Number(process.env.PORT) || 3000;
const NUM_TRACKS = 5;
const STEM_PATTERN = /^(\d{1,3})[-_](\d+)$/;
const STEM_FILE_PATTERN = /^(\d{1,3})[-_](\d+)\.wav$/i;
const AUDIO_EXTS = new Set(['.wav','.mp3','.ogg','.m4a','.aac','.flac','.webm','.aif','.aiff']);
// Top-level single-track folders (repo-friendly). RC-505 is kept for 5-stem dumps.
const PLAIN_AUDIO_FOLDERS = [
  { dir: path.join(ROOT, 'beats'), label: 'beats' },
  { dir: path.join(ROOT, 'singles'), label: 'singles' },
];
const SETLISTS_DIR = path.join(ROOT, 'set lists');

const MIME = {
  '.html':'text/html; charset=utf-8',
  '.js':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.md':'text/plain; charset=utf-8',
  '.wav':'audio/wav',
  '.mp3':'audio/mpeg',
  '.ogg':'audio/ogg',
  '.m4a':'audio/mp4',
  '.aac':'audio/aac',
  '.flac':'audio/flac',
  '.webm':'audio/webm',
  '.aif':'audio/aiff',
  '.aiff':'audio/aiff',
};

function isInside(base, target){
  const rel = path.relative(base, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function firstWav(dirPath){
  try {
    const name = fs.readdirSync(dirPath).find(f => f.toLowerCase().endsWith('.wav'));
    return name || null;
  } catch(e){ return null; }
}

function scanStems(dirPath, relBase){
  const beats = new Map(); // beatNum -> { stems:[url|null x5], names:[...] }
  for(const entry of fs.readdirSync(dirPath, { withFileTypes:true })){
    let found = null;
    if(entry.isDirectory()){
      const m = entry.name.match(STEM_PATTERN);
      if(m){
        const stemNum = parseInt(m[2], 10);
        if(stemNum >= 1 && stemNum <= NUM_TRACKS){
          const wav = firstWav(path.join(dirPath, entry.name));
          if(wav) found = { beat:m[1], stemNum, rel:path.join(relBase, entry.name, wav), name:`${entry.name}/${wav}` };
        }
      }
    } else if(entry.isFile()){
      const m = entry.name.match(STEM_FILE_PATTERN);
      if(m){
        const stemNum = parseInt(m[2], 10);
        if(stemNum >= 1 && stemNum <= NUM_TRACKS){
          found = { beat:m[1], stemNum, rel:path.join(relBase, entry.name), name:entry.name };
        }
      }
    }
    if(!found) continue;
    if(!beats.has(found.beat)){
      beats.set(found.beat, { stems:Array(NUM_TRACKS).fill(null), names:Array(NUM_TRACKS).fill('') });
    }
    const b = beats.get(found.beat);
    b.stems[found.stemNum - 1] = '/audio/' + found.rel.split(path.sep).map(encodeURIComponent).join('/');
    b.names[found.stemNum - 1] = found.name;
  }
  return beats;
}

function isAudioFile(name){
  return AUDIO_EXTS.has(path.extname(name).toLowerCase());
}

function scanAudioFolder(dirPath, label, urlPrefix){
  const beats = [];
  let files;
  try { files = fs.readdirSync(dirPath, { withFileTypes:true }); } catch(e){ return beats; }
  const audioFiles = files
    .filter(e => e.isFile() && isAudioFile(e.name))
    .map(e => e.name)
    .sort((a,b) => a.localeCompare(b, undefined, { numeric:true, sensitivity:'base' }));
  for(const name of audioFiles){
    const title = name.replace(/\.[^.]+$/, '');
    const rel = (urlPrefix ? (urlPrefix + '/' + name) : name);
    beats.push({
      date: label,
      beat: title,
      title,
      slotCount: 1,
      stems: ['/audio/' + rel.split('/').map(encodeURIComponent).join('/'), null, null, null, null],
      names: [name],
    });
  }
  return beats;
}

function scanSetlists(){
  let files;
  try { files = fs.readdirSync(SETLISTS_DIR, { withFileTypes:true }); } catch(e){ return []; }
  return files
    .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.json'))
    .map(e => e.name)
    .sort((a,b) => a.localeCompare(b, undefined, { numeric:true, sensitivity:'base' }))
    .map(name => ({
      name,
      title: name.replace(/\.json$/i, ''),
      file: 'set lists/' + encodeURIComponent(name),
    }));
}

function scanCatalog(){
  const beats = [];

  // Top-level single-track folders (preferred).
  for(const f of PLAIN_AUDIO_FOLDERS){
    if(!fs.existsSync(f.dir) || !fs.statSync(f.dir).isDirectory()) continue;
    try { beats.push(...scanAudioFolder(f.dir, f.label, f.label)); }
    catch(e){ console.warn(`Skipping ${f.label}: ${e.message}`); }
  }

  // RC-505 stem dumps (5-track) live under RC-505/.
  if(fs.existsSync(RC505_DIR)){
    for(const entry of fs.readdirSync(RC505_DIR, { withFileTypes:true })){
      if(!entry.isDirectory()) continue;
      const dateDir = path.join(RC505_DIR, entry.name);
      let inner;
      try { inner = fs.readdirSync(dateDir, { withFileTypes:true }); } catch(e){ continue; }

      const wave = inner.find(e => e.isDirectory() && e.name.toLowerCase() === 'wave');
      const hasDirectStems = inner.some(e =>
        (e.isDirectory() && STEM_PATTERN.test(e.name)) ||
        (e.isFile() && STEM_FILE_PATTERN.test(e.name)));
      const target = wave ? path.join(dateDir, wave.name) : (hasDirectStems ? dateDir : null);
      if(target){
        try {
          const found = scanStems(target, path.relative(RC505_DIR, target));
          for(const [beatNum, b] of found.entries()){
            beats.push({ date:entry.name, beat:beatNum, stems:b.stems, names:b.names });
          }
        } catch(e){ console.warn(`Skipping ${entry.name}: ${e.message}`); }
      }
    }
  }

  beats.sort((a,b) =>
    a.date.localeCompare(b.date, undefined, { numeric:true, sensitivity:'base' }) ||
    a.beat.localeCompare(b.beat, undefined, { numeric:true, sensitivity:'base' }));
  const dates = [];
  for(const b of beats){ if(!dates.includes(b.date)) dates.push(b.date); }
  // Keep known/empty repo folders visible so users can discover where to drop files.
  for(const name of ['faves combined', 'beats', 'singles']){
    const top = path.join(ROOT, name);
    const rc = path.join(RC505_DIR, name);
    if((fs.existsSync(top) && fs.statSync(top).isDirectory()) || (fs.existsSync(rc) && fs.statSync(rc).isDirectory())){
      if(!dates.includes(name)) dates.push(name);
    }
  }
  return { root:'RC-505', dates, beats, setlists:scanSetlists() };
}

function serveFile(req, res, filePath){
  fs.stat(filePath, (err, stat) => {
    if(err || !stat.isFile()){ res.writeHead(404); res.end('Not found'); return; }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if(range){
      const m = range.match(/^bytes=(\d*)-(\d*)$/);
      if(!m){ res.writeHead(416); res.end('Invalid range'); return; }
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
      if(start >= stat.size || start > end){ res.writeHead(416); res.end('Range not satisfiable'); return; }
      res.writeHead(206, {
        'Content-Type':type,
        'Content-Range':`bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges':'bytes',
        'Content-Length':end - start + 1,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type':type, 'Content-Length':stat.size, 'Accept-Ranges':'bytes' });
      fs.createReadStream(filePath).pipe(res);
    }
  });
}

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, `http://localhost:${PORT}`).pathname); }
  catch(e){ res.writeHead(400); res.end('Bad request'); return; }

  if(pathname === '/favicon.ico'){
    res.writeHead(204);
    res.end();
    return;
  }

  if(pathname === '/api/catalog'){
    let catalog;
    try { catalog = scanCatalog(); }
    catch(e){ res.writeHead(500, {'Content-Type':'application/json'}); res.end(JSON.stringify({ error:e.message })); return; }
    res.writeHead(200, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
    res.end(JSON.stringify(catalog));
    return;
  }

  if(pathname.startsWith('/audio/')){
    const rel = pathname.slice('/audio/'.length).replace(/^\/+/, '');
    // Top-level single-track folders: /audio/beats/<file> or /audio/singles/<file>
    if(rel.startsWith('beats/') || rel.startsWith('singles/')){
      const filePath = path.resolve(ROOT, rel);
      const base = path.resolve(ROOT, rel.split('/')[0]);
      if(!isInside(base, filePath)){ res.writeHead(403); res.end('Forbidden'); return; }
      serveFile(req, res, filePath);
      return;
    }
    // RC-505 stems (default): /audio/<path-inside-RC-505>
    const filePath = path.resolve(RC505_DIR, rel);
    if(!isInside(RC505_DIR, filePath)){ res.writeHead(403); res.end('Forbidden'); return; }
    serveFile(req, res, filePath);
    return;
  }

  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, rel);
  if(!isInside(ROOT, filePath)){ res.writeHead(403); res.end('Forbidden'); return; }
  serveFile(req, res, filePath);
});

server.listen(PORT, () => {
  const catalog = scanCatalog();
  console.log(`Set List Tool running at http://localhost:${PORT}`);
  console.log(`Auto-connected to RC-505/: ${catalog.beats.length} beats across ${catalog.dates.length} date folder(s).`);
});
