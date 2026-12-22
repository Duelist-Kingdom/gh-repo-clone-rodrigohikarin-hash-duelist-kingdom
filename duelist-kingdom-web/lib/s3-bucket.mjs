import {S3Client,HeadObjectCommand,GetObjectCommand,PutObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
export function s3Bucket(env, client) {
  const names=['AVALON_S3_ENDPOINT','AVALON_S3_BUCKET','AVALON_S3_ACCESS_KEY_ID','AVALON_S3_SECRET_ACCESS_KEY'];
  if(!client && names.every(name=>!env[name])) return null;
  if(!client && names.some(name=>!env[name]))throw Error('Complete a configuração do armazenamento.');
  const Bucket=env.AVALON_S3_BUCKET;
  const storage=client||new S3Client({endpoint:env.AVALON_S3_ENDPOINT,region:env.AVALON_S3_REGION||'auto',forcePathStyle:true,credentials:{accessKeyId:env.AVALON_S3_ACCESS_KEY_ID,secretAccessKey:env.AVALON_S3_SECRET_ACCESS_KEY}});
  const missing=error=>error?.$metadata?.httpStatusCode===404 || ['NotFound','NoSuchKey'].includes(error?.name);
  const metadata=object=>({etag:object.ETag||'',httpMetadata:{contentType:object.ContentType||'application/octet-stream'}});
  return {
    async head(Key){try{return metadata(await storage.send(new HeadObjectCommand({Bucket,Key})));}catch(error){if(missing(error))return null;throw error;}},
    async get(Key){try{const object=await storage.send(new GetObjectCommand({Bucket,Key}));return {...metadata(object),body:object.Body.transformToWebStream()};}catch(error){if(missing(error))return null;throw error;}},
    async put(Key,Body,options={}){const object=await storage.send(new PutObjectCommand({Bucket,Key,Body,ContentType:options.httpMetadata?.contentType}));return {etag:object.ETag||''};},
    async delete(Key){await storage.send(new DeleteObjectCommand({Bucket,Key}));},
  };
}
