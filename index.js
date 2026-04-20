#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { getEncoding } from 'js-tiktoken';

const targetDir = process.argv[2];

if (!targetDir) {
  console.error('Usage: node estimate.js <path/to/project>');
  process.exit(1);
}

const fullPath = path.resolve(targetDir);

const models = {
  'grok-code-fast-1': { name: 'Grok Code Fast 1', context: 256000 },
  'sonnet':           { name: 'Claude Sonnet (4.6)', context: 1000000 },
  'qwen3-coder-next': { name: 'Qwen3-Coder-Next', context: 256000 },
  'qwen3.5:35b-a3b-coding-nvfp4': { name: 'Qwen3.5:35b-a3b-coding-nvfp4', context:256000 },
};

const encoder = getEncoding('cl100k_base');

let totalTokens = 0;
let totalLines = 0;
let fileCount = 0;

console.time('Total scan time');

try {
  console.log(`Scanning: ${fullPath}\n`);

  const command = `cd "${fullPath}" && git ls-files | ` +
    `grep -E "\\.(ts|js|html|scss|ejs|rb|erb|yml|yaml|sql)$" | ` +
    `grep -v "node_modules" | ` +
    `grep -v "vendor/" | ` +
    `grep -v "dist/" | ` +
    `grep -vE "(test|__tests__|spec|tests?\\.)" | ` +
    `grep -vE "(dist|build|out|coverage|tmp|log|public/assets|db/schema)"`;

  const files = execSync(command, { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean);

  console.log(`Found ${files.length} files...\n`);

  for (const relFile of files) {
    const filePath = path.join(fullPath, relFile);
    
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      if (content.length > 0) {
        const lines = content.split('\n').length;
        totalLines += lines;
        totalTokens += encoder.encode(content).length;
        fileCount++;
      }
    } catch (err) {
      // skip silently
    }

    if (fileCount % 100 === 0) {
      process.stdout.write(`Processed ${fileCount} files...\r`);
    }
  }

  console.log('\n\n✅ Scan complete!\n');
  console.log(`Files analyzed     : ${fileCount}`);
  console.log(`Total lines of code: ${totalLines.toLocaleString()}`);
  console.log(`Total tokens       : ${totalTokens.toLocaleString()}\n`);

  console.log('Context usage across your main models:');
  console.log('──────────────────────────────────────');

  Object.values(models).forEach(model => {
    const percent = ((totalTokens / model.context) * 100).toFixed(1);
    const filled = Math.min(Math.floor(percent / 5), 20);
    const bar = '█'.repeat(filled) + '░'.repeat(20 - filled);
    const warning = percent > 80 ? ' ⚠️  VERY HIGH' : percent > 60 ? ' ⚠️  High' : '';

    console.log(`${model.name.padEnd(28)} ${percent.padStart(6)}% ${bar}${warning}`);
  });

  console.log('\nJurassic Park Mode Activated 🦖');
  console.log(`This codebase has ${totalLines.toLocaleString()} lines of code.`);

  console.log('\nRecommendation:');
  if (totalTokens > 250000) {
    console.log('→ Very large codebase. Sonnet is your best bet for full context.');
  } else if (totalTokens > 150000) {
    console.log('→ Large codebase. Sonnet has comfortable headroom.');
  } else {
    console.log('→ Reasonable size.');
  }

} catch (err) {
  console.error('\n❌ Error:', err.message);
} finally {
  console.timeEnd('Total scan time');
}