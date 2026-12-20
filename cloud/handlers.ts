import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';
import { SNSClient, ListSubscriptionsByTopicCommand, PublishCommand } from '@aws-sdk/client-sns';
import { BeforeAcceptance, audit, deliver, reset, scheduled } from '../app/journey.js';
import { pollLive } from '../app/loko.js';
import { route } from '../app/http.js';
import { DynamoStore } from './store.js';

const store = new DynamoStore();
const lambda = new LambdaClient({});
const sns = new SNSClient({maxAttempts:1});
const windowOpen = () => Date.now() < Date.parse(process.env.END_UTC ?? '');
type Context = {awsRequestId:string};
interface ApiEvent {httpMethod:string; path:string; body?:string | null; isBase64Encoded?:boolean; headers:Record<string,string> | null}
export async function api(e: ApiEvent) {
  if (e.httpMethod === 'POST' && ['/api/sample','/api/trips','/api/start','/api/enroll'].includes(e.path) && !windowOpen()) return {statusCode:409, body:JSON.stringify({error:'Demo window has ended'})};
  const headers = Object.fromEntries(Object.entries(e.headers ?? {}).map(([k,v]) => [k.toLowerCase(),v]));
  try {
    return await route({method:e.httpMethod,path:e.path,cookie:headers.cookie ?? '',
      body:e.isBase64Encoded ? Buffer.from(e.body ?? '', 'base64').toString('utf8') : e.body ?? '',
      client:headers['x-fog-client'] ?? ''}, store, join(process.env.LAMBDA_TASK_ROOT!, 'web'), true);
  } catch { return {statusCode:500, body:'Unable to load the journey'}; }
}
export async function clock(e: {scheduledAt:string; execution:string}, ctx: Context) {
  if (!windowOpen()) return;
  console.info(JSON.stringify({scheduledAt:e.scheduledAt, execution:e.execution, invocation:ctx.awsRequestId}));
  const dispatch = async (id: string) => {
    await lambda.send(new InvokeCommand({FunctionName:process.env.WORKER,InvocationType:'Event',
      Payload:Buffer.from(JSON.stringify({id}))}));
  };
  await scheduled(store, Date.parse(e.scheduledAt), ctx.awsRequestId, dispatch);
  await pollLive(store, dispatch);
}
export async function worker(e: {id:string}, ctx: Context) {
  if (!windowOpen()) return;
  await deliver(store, e.id, async (alert, stillCurrent) => {
    const topic = process.env.TOPIC!;
    const result = await sns.send(new ListSubscriptionsByTopicCommand({TopicArn:topic})).catch(() => {
      throw new BeforeAcceptance('Unable to check designated subscriber');
    });
    const subs = result.Subscriptions ?? [];
    const sub = subs[0];
    if (result.NextToken || subs.length !== 1 || sub?.Protocol !== 'email' || !sub.SubscriptionArn?.startsWith('arn:') ||
        createHash('sha256').update(sub.Endpoint ?? '').digest('hex') !== process.env.RECIPIENT_DIGEST) {
      throw new BeforeAcceptance('Dedicated topic requires the designated confirmed email subscription');
    }
    if (!windowOpen() || !await stillCurrent()) return;
    const sent = await sns.send(new PublishCommand({TopicArn:topic,Subject:'Fog Mode · Demo journey update',Message:alert.message}))
      .catch(error => {
        if (error instanceof Error && ['AuthorizationErrorException','InvalidParameterException','NotFoundException'].includes(error.name))
          throw new BeforeAcceptance('Provider rejected the publication');
        throw error;
      });
    if (!sent.MessageId) throw new Error('Missing publication ID');
    console.info(JSON.stringify({key:alert.key,event:alert.event,sourceInvocation:alert.invocation,
      workerInvocation:ctx.awsRequestId,publication:sent.MessageId}));
    return sent.MessageId;
  });
}
// IAM-only operator entry point. No API Gateway event maps to this function.
export async function operator(e: {op:string;id:string}) {
  if (!['reset','trace'].includes(e.op)) throw new Error('Unknown operation');
  const row = e.op === 'reset' ? await reset(store,e.id) : await store.get(e.id);
  if (!row) throw new Error('Unknown journey');
  return audit(row);
}
