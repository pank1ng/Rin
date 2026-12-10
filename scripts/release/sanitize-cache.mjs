import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { removePublicArticleDetailCache } from './cache-privacy.mjs'
const env=process.env
const s3=new S3Client({region:env.S3_REGION||'auto',endpoint:env.S3_ENDPOINT,forcePathStyle:env.S3_FORCE_PATH_STYLE==='true',credentials:{accessKeyId:env.S3_ACCESS_KEY_ID,secretAccessKey:env.S3_SECRET_ACCESS_KEY}})
const prefix=(env.S3_CACHE_FOLDER||'cache/').replace(/^\/+|\/+$/g,'')
const key=(prefix?prefix+'/':'')+'cache.json'
const object=await s3.send(new GetObjectCommand({Bucket:env.S3_BUCKET,Key:key}))
if(!object.Body) throw new Error('Public cache object is empty; not modified')
const bytes=Buffer.from(await object.Body.transformToByteArray())
const result=removePublicArticleDetailCache(bytes.toString('utf8'))
if(result.removed) await s3.send(new PutObjectCommand({Bucket:env.S3_BUCKET,Key:key,Body:JSON.stringify(result.value),ContentType:object.ContentType||'application/json',CacheControl:'no-store, max-age=0',ContentEncoding:object.ContentEncoding,ContentDisposition:object.ContentDisposition,Metadata:object.Metadata}))
console.log(JSON.stringify({object:'public detail cache',removedPrivateDetailEntries:result.removed,rewritten:result.removed>0,cacheControl:result.removed?'no-store, max-age=0':object.CacheControl||'unchanged'}))
