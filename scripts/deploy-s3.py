"""Optional explicit deployment to SplitStatsInfra's web bucket; never runs in Pages CI."""
import argparse
import json
import mimetypes
from pathlib import Path

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--profile',required=True);p.add_argument('--account-id',required=True);p.add_argument('--region',default='us-west-2');p.add_argument('--stack',default='splitstats');p.add_argument('--directory',type=Path,default=Path('dist'));p.add_argument('--plan-only',action='store_true');a=p.parse_args()
    import boto3
    session=boto3.Session(profile_name=a.profile,region_name=a.region)
    if session.client('sts').get_caller_identity()['Account']!=a.account_id:raise SystemExit('AWS account mismatch.')
    outputs={v['OutputKey']:v['OutputValue'] for v in session.client('cloudformation').describe_stacks(StackName=a.stack)['Stacks'][0]['Outputs']}
    bucket=outputs['WebBucketName'];distribution=outputs['WebDistributionId'];site=outputs['WebUrl']
    if not (a.directory/'index.html').is_file():raise SystemExit('Build dist/ before deployment.')
    files=[f for f in a.directory.rglob('*') if f.is_file()]
    if any(f.is_symlink() or f.suffix.lower() not in ('.html','.js','.css','.json','.png','.jpg','.svg','.ico','.webp') for f in files):raise SystemExit('Unexpected file in frontend output.')
    if a.plan_only:print(json.dumps({'bucket':bucket,'distribution':distribution,'files':len(files),'site':site}));raise SystemExit(0)
    s3=session.client('s3')
    for f in files:
        key=f.relative_to(a.directory).as_posix();body=json.dumps({'apiUrl':site}).encode() if key=='site-config.json' else f.read_bytes()
        s3.put_object(Bucket=bucket,Key=key,Body=body,ExpectedBucketOwner=a.account_id,ContentType=mimetypes.guess_type(key)[0] or 'application/octet-stream',CacheControl='public,max-age=60',ServerSideEncryption='AES256')
    session.client('cloudfront').create_invalidation(DistributionId=distribution,InvalidationBatch={'Paths':{'Quantity':1,'Items':['/*']},'CallerReference':__import__('uuid').uuid4().hex})
    print('Published frontend assets to',site)
