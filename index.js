#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { getEncoding } from 'js-tiktoken';

const targetDir = process.argv[2];

if (!targetDir) {
  console.error('Usage: node estimate.js <path/to/project>');
  console.error('Example: node estimate.js .');
  process.exit(1);
}

const fullPath = path.resolve(targetDir);

const models = {
  'grok-code-fast-1': { name: 'Grok Code Fast 1', context: 256000 },
  'sonnet':           { name: 'Claude Sonnet (4.6)', context: 1000000 },
  'qwen3-coder-next': { name: 'Qwen3-Coder-Next', context: 256000 }
};

const encoder = getEncoding('cl100k_base');

let totalTokens = 0;
let fileCount = 0;

try {
  console.log(`Scanning: ${fullPath}\n`);

  // Updated: now includes .ts, .js, .html, .scss, .ejs
  const command = `cd "${fullPath}" && git ls-files | ` +
    `grep -E "\\.(ts|js|html|scss|ejs)$" | ` +
    `grep -v "node_modules" | ` +
    `grep -vE "(test|__tests__|spec|tests?\\.)"`;

  const files = execSync(command, { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean);

  console.log(`Found ${files.length} matching files (.ts, .js, .html, .scss, .ejs). Processing...\n`);

  for (const relFile of files) {
    const filePath = path.join(fullPath, relFile);
    
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      totalTokens += encoder.encode(content).length;
      fileCount++;

      if (fileCount % 50 === 0) {
        process.stdout.write(`Processed ${fileCount} files...\r`);
      }
    } catch (err) {
      console.warn(`⚠️  Could not read: ${relFile}`);
    }
  }

  console.log('\n✅ Scan complete!\n');
  console.log(`Files analyzed     : ${fileCount}`);
  console.log(`Total tokens       : ${totalTokens.toLocaleString()}\n`);

  console.log('Context usage across your main models:');
  console.log('──────────────────────────────────────');

  Object.values(models).forEach(model => {
    const percent = ((totalTokens / model.context) * 100).toFixed(1);
    const filled = Math.min(Math.floor(percent / 5), 20);
    const bar = '█'.repeat(filled) + '░'.repeat(20 - filled);

    let warning = '';
    if (percent > 80) warning = ' ⚠️  VERY HIGH';
    else if (percent > 60) warning = ' ⚠️  High';

    console.log(
      `${model.name.padEnd(28)} ${percent.padStart(6)}% ${bar}${warning}`
    );
  });

  // Recommendation based on size
  console.log('\nRecommendation:');
  if (totalTokens > 200000) {
    console.log('→ This is a large codebase. Sonnet has the most headroom. Consider splitting context if using Grok or Qwen.');
  } else if (totalTokens > 100000) {
    console.log('→ Medium-large codebase. All three models can handle it, but Sonnet is the most comfortable.');
  } else {
    console.log('→ Nice compact codebase. Should fit easily in any of your models.');
  }

} catch (err) {
  console.error('\n❌ Error:', err.message);
  if (err.message.includes('git')) {
    console.error('Make sure the folder is a valid git repository.');
  }
  process.exit(1);
}