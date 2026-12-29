import {buildPublicExtension} from './buildPublicExtension.mjs';
import {createRequire} from 'node:module';
import {build} from 'vite';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
if(process.platform==='win32'){const helper=spawnSync(process.execPath,['scripts/buildCommunityDpapi.mjs'],{stdio:'inherit',windowsHide:true});if(helper.status!==0)console.warn('Protected storage helper unavailable; Community will probe and use a safe session fallback.');}
const port=Number(process.env.LEXIPET_COMMUNITY_PORT || 4240);
if (!Number.isInteger(port)||port<1024||port>65535) throw Error('Invalid local port');
process.env.VITE_PUBLIC_DEMO='1'; delete process.env.VITE_PRIVATE_BETA; delete process.env.VITE_PERSONAL_STANDARD; delete process.env.VITE_VERIFY_PUBLIC;
await build({cacheDir:path.resolve('.local/vite-cache'),build:{outDir:'dist-demo',emptyOutDir:true,sourcemap:false}});
const require=createRequire(import.meta.resolve('vite'));
await require('esbuild').build({entryPoints:['server/communityIndex.ts'],outfile:'runtime/community.mjs',bundle:true,platform:'node',format:'esm',packages:'external',target:'node24'});
buildPublicExtension(`http://127.0.0.1:${port}`);
