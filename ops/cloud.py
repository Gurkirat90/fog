"""Operate only the designated Fog Mode demo stack. Run from the project root."""
import argparse
import datetime as dt
import getpass
import hashlib
import ipaddress
import json
import os
import subprocess

import boto3
from botocore.exceptions import ClientError

STACK = 'fog-mode-demo'


def stack_info(cfn):
    try:
        stack = cfn.describe_stacks(StackName=STACK)['Stacks'][0]
    except ClientError as err:
        if err.response['Error']['Code'] == 'ValidationError' and 'does not exist' in err.response['Error']['Message']:
            return None
        raise
    if {'Key': 'Project', 'Value': 'FogModeDemo'} not in stack.get('Tags', []):
        raise SystemExit('An existing stack has a different owner tag.')
    return {o['OutputKey']: o['OutputValue'] for o in stack.get('Outputs', [])}


def subscription(sns, topic, address, create):
    subs = sns.list_subscriptions_by_topic(TopicArn=topic)
    rows = subs['Subscriptions']
    if not rows and create:
        sns.subscribe(TopicArn=topic, Protocol='email', Endpoint=address)
        print('Confirmation requested. Confirm in the designated inbox, then run check.')
        return
    if subs.get('NextToken') or len(rows) != 1 or rows[0]['Protocol'] != 'email' or rows[0]['Endpoint'] != address:
        raise SystemExit('Topic membership does not match the designated single email subscription.')
    if not rows[0]['SubscriptionArn'].startswith('arn:'):
        raise SystemExit('Subscription confirmation pending.')
    print('One designated email subscriber confirmed.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('op', choices=['deploy', 'check', 'pause', 'resume', 'reset', 'trace'])
    parser.add_argument('trip', nargs='?')
    args = parser.parse_args()
    region = os.environ.get('AWS_REGION')
    account = os.environ.get('FOG_ACCOUNT')
    if not region or not account:
        raise SystemExit('Set AWS_REGION and FOG_ACCOUNT for the authorised demo.')
    session = boto3.Session(region_name=region)
    if session.client('sts').get_caller_identity()['Account'] != account:
        raise SystemExit('Active AWS identity differs from the designated account.')
    cfn = session.client('cloudformation')
    outputs = stack_info(cfn)
    if args.op in ('deploy', 'check'):
        address = getpass.getpass('Designated demo email (hidden): ').strip()
        if address.count('@') != 1 or any(ch.isspace() for ch in address):
            raise SystemExit('Invalid demo email.')
    if args.op == 'deploy':
        network = ipaddress.IPv4Network(os.environ['FOG_OPERATOR_CIDR'])
        if network.prefixlen != 32:
            raise SystemExit('Set FOG_OPERATOR_CIDR to the operator IPv4 address with /32.')
        end = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=30)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        subprocess.run(['npm', 'run', 'package:aws'], check=True)
        subprocess.run(['sam', 'deploy', '--template-file', 'template.yaml', '--resolve-s3',
                        '--stack-name', STACK, '--region', region, '--capabilities', 'CAPABILITY_IAM',
                        '--no-fail-on-empty-changeset', '--tags', 'Project=FogModeDemo', '--parameter-overrides',
                        f'OperatorCidr={network}', 'RecipientDigest=' + hashlib.sha256(address.encode()).hexdigest(),
                        f'EndUtc={end}'], check=True)
        outputs = stack_info(cfn)
    if not outputs:
        raise SystemExit('Dedicated demo stack unavailable.')
    if args.op in ('deploy', 'check'):
        subscription(session.client('sns'), outputs['TopicArn'], address, args.op == 'deploy')
        print('Browser:', outputs['BrowserUrl'])
    elif args.op in ('pause', 'resume'):
        scheduler = session.client('scheduler')
        target = dict(Name=outputs['ScheduleName'], GroupName=outputs['ScheduleGroup'])
        saved = scheduler.get_schedule(**target)
        preserve = ('ScheduleExpression', 'FlexibleTimeWindow', 'Target', 'EndDate', 'ScheduleExpressionTimezone')
        if args.op == 'resume' and saved['EndDate'] <= dt.datetime.now(dt.timezone.utc):
            raise SystemExit('Demo window has ended. Deploy a new bounded window.')
        state = 'DISABLED' if args.op == 'pause' else 'ENABLED'
        scheduler.update_schedule(**target, State=state, **{k: saved[k] for k in preserve if k in saved})
        print('Demo schedule', state.lower())
    else:
        if not args.trip:
            raise SystemExit('Supply the public trip ID shown under Journey reference.')
        result = session.client('lambda').invoke(FunctionName=outputs['OperatorFunction'],
                    Payload=json.dumps({'op': args.op, 'id': args.trip}).encode())
        if result.get('FunctionError'):
            raise SystemExit('Operator function failed. Check the dedicated log group.')
        print(result['Payload'].read().decode())


if __name__ == '__main__':
    try:
        main()
    except ClientError as err:
        # Avoid printing request payloads or subscriber endpoints in operator logs.
        raise SystemExit('AWS operation failed: ' + err.response['Error']['Code']) from None
