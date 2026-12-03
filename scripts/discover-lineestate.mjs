// lineestate's 단지 페이지 '이런 곳은 어때요?' table (app.complex_discover, ~22k complexes, ~21 min), recomputed
// after revalidate in the market job (lineestate request 2026-12-03; it ran on the lineestate PC at 11:00 before).
// It reads only the 단지·실거래 tables (sitemap_rows, recommend_candidates_v3 → complex_pyeong, recommend_base_all,
// recommend_wolse_deps, service_regions) and writes only that table: no page is opened or revalidated, so
// LINEESTATE_WARM does not apply. Runs scripts/complex-discover-precompute.ts in the lineestate clone, which
// revalidate-lineestate.mjs pulled just before; the script reads its own keys from the clone's .env.local.
// Exit 0 ok, 1 failed (some complexes or the run), 2 a missing env var. run.mjs only records the result.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {loadEnv} from './daily/env.mjs';
loadEnv();
const dir=process.env.LINEESTATE_DIR;
if(!dir){console.log(JSON.stringify({discover:'skipped: LINEESTATE_DIR missing'}));process.exit(1);}
if(!existsSync(join(dir,'scripts','complex-discover-precompute.ts'))){console.log(JSON.stringify({discover:'skipped: scripts/complex-discover-precompute.ts not in the clone'}));process.exit(1);}
const started=Date.now();
// Only what node/npx need; keys come from the clone's .env.local (process.loadEnvFile there).
const pick=keys=>Object.fromEntries(keys.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
const env=pick(['SystemRoot','PATH','APPDATA','LOCALAPPDATA','USERPROFILE','TEMP','TMP','SUPABASE_GATE_TOKEN']);
const npxCli=join(dirname(process.execPath),'node_modules','npm','bin','npx-cli.js');
const args=['--yes','tsx','scripts/complex-discover-precompute.ts'];
const opts={cwd:dir,encoding:'utf8',windowsHide:true,timeout:45*60_000,env,maxBuffer:64*1024*1024};
const r=existsSync(npxCli)?spawnSync(process.execPath,[npxCli,...args],opts):spawnSync('npx',args.map(a=>`"${a}"`),{...opts,shell:true});
const lines=((r.stdout??'')+(r.stderr??'')+(r.error?`\n${r.error.message}`:'')).split('\n').map(l=>l.trim()).filter(Boolean);
console.error(lines.join('\n'));
const end=lines.filter(l=>/^(끝:|멈춤)/.test(l)).at(-1)??lines.at(-1)??'';
const failures=lines.filter(l=>/^(실패|칸 .* 실패)/.test(l)).slice(0,5);
console.log(JSON.stringify({discover:r.status===0?end:`code ${r.status??'timeout'}: ${end.slice(0,200)}`,failures,seconds:Math.round((Date.now()-started)/1000)}));
process.exit(r.status===0?0:1);
