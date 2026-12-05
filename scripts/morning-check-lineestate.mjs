// lineestate's 아침 확인 (scripts/qa/morning-check.mjs, lineestate request 2026-12-05): reads the real site only —
// ~31 recommend cases through the public API compared with the day before, 20 main addresses and one click flow
// in Chrome. Run at the end of the day's last job (run.mjs). Its last line is the one-line summary for the
// operator chat; exit 0 = site fine, 1 = site broken. The first week it only reports ranking changes
// (no --enforce-changes). It reads no keys, so only what node and the browser need is passed on.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {loadEnv} from './daily/env.mjs';
loadEnv();
const dir=process.env.LINEESTATE_DIR;
if(!dir){console.log(JSON.stringify({check:'skipped: LINEESTATE_DIR missing',code:null}));process.exit(1);}
if(!existsSync(join(dir,'scripts','qa','morning-check.mjs'))){console.log(JSON.stringify({check:'skipped: scripts/qa/morning-check.mjs not in the clone',code:null}));process.exit(1);}
const CHROME='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const pick=keys=>Object.fromEntries(keys.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
const env={...pick(['SystemRoot','PATH','APPDATA','LOCALAPPDATA','USERPROFILE','TEMP','TMP','ProgramFiles','ProgramFiles(x86)']),
 ...(process.env.VERIFY_BROWSER?{VERIFY_BROWSER:process.env.VERIFY_BROWSER}:existsSync(CHROME)?{VERIFY_BROWSER:CHROME}:{})};
const started=Date.now();
const r=spawnSync(process.execPath,['scripts/qa/morning-check.mjs'],{cwd:dir,encoding:'utf8',windowsHide:true,timeout:10*60_000,env,maxBuffer:16*1024*1024});
const lines=((r.stdout??'')+(r.error?`\n${r.error.message}`:'')).split('\n').map(l=>l.trim()).filter(Boolean);
console.error([...lines,...(r.stderr?[r.stderr.trim()]:[])].join('\n'));
const last=(lines.at(-1)??'').slice(0,200);
const check=r.status===0||r.status===1?last:`code ${r.status??'timeout'}: ${last||(r.stderr??'').trim().split('\n').at(-1)?.slice(0,200)||'출력 없음'}`;
console.log(JSON.stringify({check,code:r.status,seconds:Math.round((Date.now()-started)/1000)}));
process.exit(r.status===0?0:1);
