// generate-catalog.js
//
// Generates catalog.json for the static GitHub Pages deployment by scanning
// the committed folders (RC-505/faves combined/, beats/, singles/) and the
// saved set list JSONs in "set lists/". Runs automatically in GitHub Actions
// whenever those folders change, or locally with: node generate-catalog.js

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const RC505_DIR = path.join(ROOT, 'RC-505');
const OUTPUT = path.join(ROOT, 'catalog.json');
const NUM_TRACKS = 5;
const STEM_PATTERN = /^(\d{1,3})[-_](\d+)$/;
const STEM_FILE_PATTERN = /^(\d{1,3})[-_](\d+)\.wav$/i;
const AUDIO_EXTS = new Set(['.wav','.mp3','.ogg','.m4a','.aac','.flac','.webm','.aif','.aiff']);
const PLAIN_AUDIO_FOLDERS = [
  { dir: path.join(ROOT, 'beats'), label: 'beats' },
  { dir: path.join(ROOT, 'singles'), label: 'singles' },
];
const SETLISTS_DIR = path.join(ROOT, 'set lists');

function isInside(base, target){
  const rel = path.relative(base, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function urlPath(relFromRoot){
  return relFromRoot.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');
}

function firstWav(dirPath){
  try {
    const name = fs.readdirSync(dirPath).find(f => f.toLowerCase().endsWith('.wav'));
    return name || null;
  } catch(e){ return null; }
}

function scanStems(dirPath){
  const beats = new Map();
  for(const entry of fs.readdirSync(dirPath, { withFileTypes:true })){
    let found = null;
    if(entry.isDirectory()){
      const m = entry.name.match(STEM_PATTERN);
      if(m){
        const stemNum = parseInt(m[2], 10);
        if(stemNum >= 1 && stemNum <= NUM_TRACKS){
          const wav = firstWav(path.join(dirPath, entry.name));
          if(wav) found = { beat:m[1], stemNum, rel:path.join(path.relative(ROOT, dirPath), entry.name, wav), name:`${entry.name}/${wav}` };
        }
      }
    } else if(entry.isFile()){
      const m = entry.name.match(STEM_FILE_PATTERN);
      if(m){
        const stemNum = parseInt(m[2], 10);
        if(stemNum >= 1 && stemNum <= NUM_TRACKS){
          found = { beat:m[1], stemNum, rel:path.join(path.relative(ROOT, dirPath), entry.name), name:entry.name };
        }
      }
    }
    if(!found) continue;
    if(!beats.has(found.beat)){
      beats.set(found.beat, { stems:Array(NUM_TRACKS).fill(null), names:Array(NUM_TRACKS).fill('') });
    }
    const b = beats.get(found.beat);
    b.stems[found.stemNum - 1] = urlPath(found.rel);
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
      stems: [urlPath(rel), null, null, null, null],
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

function main(){
  // Optional filter: node generate-catalog.js "faves combined"
  const only = process.argv[2]
    ? new Set(process.argv[2].split(',').map(s => s.trim().toLowerCase()))
    : null;
  const beats = [];

  for(const f of PLAIN_AUDIO_FOLDERS){
    if(only && !only.has(f.label.toLowerCase())) continue;
    if(!fs.existsSync(f.dir) || !fs.statSync(f.dir).isDirectory()) continue;
    try { beats.push(...scanAudioFolder(f.dir, f.label, f.label)); }
    catch(e){ console.warn(`Skipping ${f.label}: ${e.message}`); }
  }

  if(fs.existsSync(RC505_DIR)){
    for(const entry of fs.readdirSync(RC505_DIR, { withFileTypes:true })){
      if(!entry.isDirectory()) continue;
      if(only && !only.has(entry.name.toLowerCase())) continue;
      const dateDir = path.join(RC505_DIR, entry.name);
      let inner;
      try { inner = fs.readdirSync(dateDir, { withFileTypes:true }); } catch(e){ continue; }
      const wave = inner.find(e => e.isDirectory() && e.name.toLowerCase() === 'wave');
      const hasDirectStems = inner.some(e =>
        (e.isDirectory() && STEM_PATTERN.test(e.name)) ||
        (e.isFile() && STEM_FILE_PATTERN.test(e.name)));
      const target = wave ? path.join(dateDir, wave.name) : (hasDirectStems ? dateDir : null);
      if(target){
        if(!isInside(ROOT, target)) continue;
        try {
          const found = scanStems(target);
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
  // Keep known repo folders visible so users can discover where to drop files.
  for(const name of ['faves combined', 'beats', 'singles']){
    const top = path.join(ROOT, name);
    const rc = path.join(RC505_DIR, name);
    if((fs.existsSync(top) && fs.statSync(top).isDirectory()) || (fs.existsSync(rc) && fs.statSync(rc).isDirectory())){
      if(!dates.includes(name)) dates.push(name);
    }
  }
  const setlists = scanSetlists();
  const catalog = { root:'RC-505', dates, beats, setlists };
  fs.writeFileSync(OUTPUT, JSON.stringify(catalog));
  console.log(`Wrote catalog.json — ${catalog.beats.length} beat(s) in ${catalog.dates.length} folder(s): ${catalog.dates.join(', ')}; ${setlists.length} saved set list(s)`);
}

main();
