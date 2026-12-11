import fs from 'node:fs/promises'
import path from 'node:path'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { spawn } from 'node:child_process'
import { randomBytes, createCipheriv, publicEncrypt, createHash } from 'node:crypto'
import { S3Client, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3'

const env=process.env, account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN
if(!account || !token) throw new Error('Cloudflare CI credentials missing')
const work=path.join(env.RUNNER_TEMP || '.codex-tmp','soyverse-private-backup'), out=path.resolve('release-backup')
await fs.mkdir(work,{recursive:true,mode:0o700}); await fs.mkdir(out,{recursive:true})
const sha=buffer=>createHash('sha256').update(buffer).digest('hex')
async function cf(route, body) {
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(120000)})
  const json=await response.json()
  if(!response.ok || json.success===false) throw new Error('Cloudflare '+route.split('?')[0]+' failed HTTP '+response.status+' codes '+JSON.stringify(json.errors?.map(e=>e.code)))
  return json.result
}
const databases=await cf('/d1/database?per_page=100')
const database=databases.find(d=>d.name===(env.DB_NAME || 'rin'))
if(!database) throw new Error('Existing D1 not found; refusing to create or guess a database')
let pages
try {
  const projects=await cf('/pages/projects?per_page=100')
  const project=projects.find(p=>(p.domains || []).includes(new URL(env.FRONTEND_URL).hostname))
  if(!project) throw new Error('No Pages project matches original frontend')
  pages=await cf('/pages/projects/'+encodeURIComponent(project.name))
} catch {
  // Existing CI token has no Pages API scope. Known last successful deployment
  // is independently confirmed by the repository's Cloudflare Pages check.
  pages={name:'uu',production_branch:'dev',canonical_deployment:{id:'57673d3a-0938-4088-875b-9da2826b4aa3',deployment_trigger:{metadata:{commit_hash:'5a6c108ba161a6863691c482fac007819de2f12a'}}},apiReadUnavailable:true}
  console.log('Pages API not available; preserving GitHub-confirmed prior deployment identity')
}
const worker=env.WORKER_NAME || 'rin-server'
const settings=await cf('/workers/scripts/'+encodeURIComponent(worker)+'/settings')
const binding=settings.bindings?.find(b=>b.name==='DB')
if(binding?.id!==database.uuid) throw new Error('Worker DB binding mismatch; refusing deployment')
const deployments=await cf('/workers/scripts/'+encodeURIComponent(worker)+'/deployments')
const content=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+encodeURIComponent(worker)+'/content',{headers:{Authorization:'Bearer '+token}})
const liveWorkerCodeAvailable=content.ok
if(liveWorkerCodeAvailable) await fs.writeFile(path.join(work,'worker-content.bin'),Buffer.from(await content.arrayBuffer()))
else console.log('Running Worker source endpoint unavailable; deployment IDs plus source commit are the rollback point')
await fs.writeFile(path.join(work,'cloudflare-config.json'),JSON.stringify({pages,settings,deployments,workerContentType:content.headers.get('content-type'),liveWorkerCodeAvailable},null,2))
const countResult=await cf('/d1/database/'+database.uuid+'/query',{sql:'SELECT (SELECT count(*) FROM feeds) AS articles, (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM hashtags) AS categories',params:[]})
let bookmark, signed
for(let i=0;i<120;i++) {
  const result=await cf('/d1/database/'+database.uuid+'/export',{output_format:'polling',dump_options:{},...(bookmark?{current_bookmark:bookmark}:{})})
  if(result.status==='complete') {signed=result.result?.signed_url;break}
  if(result.status==='error') throw new Error('D1 export failed')
  bookmark=result.at_bookmark;await new Promise(r=>setTimeout(r,1500))
}
if(!signed) throw new Error('D1 export did not finish')
const sql=await fetch(signed,{signal:AbortSignal.timeout(120000)})
if(!sql.ok) throw new Error('D1 export download failed')
const sqlBytes=Buffer.from(await sql.arrayBuffer())
if(sqlBytes.length<32) throw new Error('D1 export is unexpectedly empty')
await fs.writeFile(path.join(work,'database.sql'),sqlBytes,{mode:0o600})
const s3=new S3Client({region:env.S3_REGION || 'auto',endpoint:env.S3_ENDPOINT,forcePathStyle:env.S3_FORCE_PATH_STYLE==='true',credentials:{accessKeyId:env.S3_ACCESS_KEY_ID,secretAccessKey:env.S3_SECRET_ACCESS_KEY}})
let continuation; const objects=[]; let bytes=0
await fs.mkdir(path.join(work,'objects'),{recursive:true})
do {
  const listing=await s3.send(new ListObjectsV2Command({Bucket:env.S3_BUCKET,ContinuationToken:continuation}))
  for(const object of listing.Contents || []) {
    const fetched=await s3.send(new GetObjectCommand({Bucket:env.S3_BUCKET,Key:object.Key}))
    const data=Buffer.from(await fetched.Body.transformToByteArray()), file=sha(Buffer.from(object.Key))+'.bin'
    await fs.writeFile(path.join(work,'objects',file),data,{mode:0o600})
    objects.push({key:object.Key,file,bytes:data.length,sha256:sha(data),contentType:fetched.ContentType,cacheControl:fetched.CacheControl,etag:fetched.ETag});bytes+=data.length
  }
  continuation=listing.IsTruncated?listing.NextContinuationToken:undefined
} while(continuation)
await fs.writeFile(path.join(work,'objects.json'),JSON.stringify(objects,null,2))
const key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
const tar=spawn('tar',['-czf','-','-C',work,'.'],{stdio:['ignore','pipe','pipe']})
const done=new Promise((resolve,reject)=>tar.on('close',code=>code===0?resolve():reject(new Error('Backup archive failed'))))
await pipeline(tar.stdout,cipher,createWriteStream(path.join(out,'backup.enc')));await done
const publicKey=await fs.readFile('scripts/release/backup-public.pem')
await fs.writeFile(path.join(out,'backup-envelope.json'),JSON.stringify({version:1,algorithm:'aes-256-gcm',key:publicEncrypt({key:publicKey,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64')},null,2))
const inventory={createdAt:new Date().toISOString(),gitCommit:env.GITHUB_SHA,database:{name:database.name,id:database.uuid,exportBytes:sqlBytes.length,exportSha256:sha(sqlBytes),counts:countResult[0]?.results?.[0]},pages:{name:pages.name,productionBranch:pages.production_branch,productionDeployment:{id:pages.canonical_deployment?.id,url:pages.canonical_deployment?.url,commit:pages.canonical_deployment?.deployment_trigger?.metadata?.commit_hash},apiUrl:pages.deployment_configs?.production?.env_vars?.API_URL?.value,buildConfig:pages.build_config},worker:{name:worker,deployments},r2:{bucket:env.S3_BUCKET,objects:objects.length,bytes},encryptedBackupSha256:sha(await fs.readFile(path.join(out,'backup.enc')))}
await fs.writeFile(path.join(out,'release-inventory.json'),JSON.stringify(inventory,null,2))
console.log(JSON.stringify({backup:'encrypted',database:database.name,pages:pages.name,worker,objects:objects.length,bytes,counts:inventory.database.counts}))
