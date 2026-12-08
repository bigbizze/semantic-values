import { readdirSync } from 'node:fs';
import { rows } from './src/db/client.ts';

for (const file of readdirSync(new URL('./mistakes', import.meta.url)).sort()) {
  rows.length = 0;
  const module = await import(`./mistakes/${file}`);
  let outcome: string;
  try {
    await module.run();
    outcome = `completed, wrote ${JSON.stringify(rows)}`;
  } catch (error) {
    outcome = `threw ${(error as Error).name}: ${(error as Error).message.split('\n')[0]}`;
  }
  console.log(`${file}: ${outcome}`);
}
