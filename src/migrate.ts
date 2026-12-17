import { readFileSync } from 'fs';
import { join } from 'path';
import mysql from 'mysql2/promise';
import { config } from './config';

export async function migrate(): Promise<void> {
  const conn = await mysql.createConnection({ uri: config.mysqlUrl, multipleStatements: true });
  await conn.query(readFileSync(join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  await conn.end();
}

if (require.main === module) {
  migrate().then(() => { console.log('schema applied'); }).catch((e) => { console.error(e); process.exit(1); });
}
