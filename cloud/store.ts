import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { WORK_PAGE, hasWork, type Journey, type Store } from '../app/journey.js';

export class DynamoStore implements Store {
  constructor(readonly table = process.env.TABLE!, readonly db = DynamoDBDocumentClient.from(new DynamoDBClient({}))) {}
  async get(id: string) {
    const r = await this.db.send(new GetCommand({TableName:this.table,Key:{id},ConsistentRead:true}));
    return r.Item?.journey as Journey | undefined;
  }
  async put(row: Journey, expected: number) {
    try {
      // One bounded document owns the decision, history, revision and outbox entries.
      await this.db.send(new PutCommand({TableName:this.table,
        Item:{id:row.id, rev:row.rev, expires:row.expires, journey:row, ...(hasWork(row) && {workKey:'active'})},
        ConditionExpression:expected ? 'rev = :prior' : 'attribute_not_exists(id)',
        ...(expected && {ExpressionAttributeValues:{':prior':expected}})
      }));
      return true;
    } catch (err) {
      if (err instanceof Error && err.name === 'ConditionalCheckFailedException') return false;
      throw err;
    }
  }
  async *work() {
    const key = {id:'@scheduler-cursor'};
    const cursor = await this.db.send(new GetCommand({TableName:this.table,Key:key,ConsistentRead:true}));
    const page = await this.db.send(new QueryCommand({TableName:this.table,IndexName:'work',
      KeyConditionExpression:'workKey = :work',ExpressionAttributeValues:{':work':'active'},
      ProjectionExpression:'id',Limit:WORK_PAGE,ExclusiveStartKey:cursor.Item?.after}));
    for (const item of page.Items ?? []) yield String(item.id);
    const rev = cursor.Item?.rev ?? 0;
    try {
      await this.db.send(new PutCommand({
        TableName:this.table, Item:{...key, rev:rev+1, ...(page.LastEvaluatedKey && {after:page.LastEvaluatedKey})},
        ConditionExpression:rev ? 'rev = :prior' : 'attribute_not_exists(rev)',
        ...(rev && {ExpressionAttributeValues:{':prior':rev}})
      }));
    } catch (error) {
      // Another invocation already advanced this page. Its cursor wins.
      if (!(error instanceof Error && error.name === 'ConditionalCheckFailedException')) throw error;
    }
  }
}
