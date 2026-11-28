import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('[AC-39] An occupied port exits unsuccessfully and never reports a running server', async () => {
  const directory=mkdtempSync(join(tmpdir(),'club-startup-'));
  const occupied=net.createServer();await new Promise(resolve=>occupied.listen(0,'127.0.0.1',resolve));
  const child=spawn(process.execPath,['server.js'],{cwd:process.cwd(),env:{...process.env,
    PORT:String(occupied.address().port),DB_PATH:join(directory,'db.sqlite')},stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';child.stdout.on('data',chunk=>{stdout+=chunk;});child.stderr.on('data',chunk=>{stderr+=chunk;});
  const timer=setTimeout(()=>child.kill('SIGKILL'),5000);
  try {
    const code=await new Promise((resolve,reject)=>{child.once('exit',resolve);child.once('error',reject);});
    assert.equal(code,1);assert.doesNotMatch(stdout,/server running/);assert.match(stderr,/EADDRINUSE/);
    assert.doesNotMatch(stdout+stderr,new RegExp(process.env.SESSION_SECRET));
  } finally {clearTimeout(timer);child.kill();await new Promise(resolve=>occupied.close(resolve));rmSync(directory,{recursive:true,force:true});}
});
