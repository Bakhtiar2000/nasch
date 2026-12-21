/**
 * Creates the dev buckets (public + private) and sets the public bucket's
 * policy: anonymous `s3:GetObject`, never `ListBucket`. Idempotent. Local MinIO
 * only by default; production buckets are provisioned by infrastructure.
 */
import 'dotenv/config';
import { CreateBucketCommand, HeadBucketCommand, PutBucketPolicyCommand, S3Client } from '@aws-sdk/client-s3';
import { assertLocalDatabase } from '../src/common/qa-guard';

async function main() {
  const endpoint = process.env.S3_ENDPOINT!;
  assertLocalDatabase(endpoint.replace(/^http/, 'postgres'), process.env.QA_ALLOW_DB_HOST);
  const client = new S3Client({
    endpoint,
    region: process.env.S3_REGION || 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY!, secretAccessKey: process.env.S3_SECRET_KEY! },
  });
  for (const Bucket of [process.env.S3_BUCKET!, process.env.S3_PRIVATE_BUCKET].filter(Boolean) as string[]) {
    try {
      await client.send(new HeadBucketCommand({ Bucket }));
    } catch {
      await client.send(new CreateBucketCommand({ Bucket }));
    }
    console.log(`bucket ${Bucket} ready`);
  }
  await client.send(
    new PutBucketPolicyCommand({
      Bucket: process.env.S3_BUCKET!,
      Policy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Principal: { AWS: ['*'] }, Action: ['s3:GetObject'], Resource: [`arn:aws:s3:::${process.env.S3_BUCKET}/*`] }],
      }),
    }),
  );
  console.log('public bucket policy: anonymous GetObject only');
}
void main();
