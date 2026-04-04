#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { getEncoding } from 'js-tiktoken';

const targetDir = process.argv[2];

if (!targetDir) {
  console.error('Usage: node estimate.js <path/to/project>');
  console.error('Example: node estimate.js ~/projects/my-app');
  process.exit(1);
}

const fullPath = path.resolve(targetDir);

// Use 'cl100k_base' for GPT-4 / GPT-3.5 style counting
// Use 'o200k_base' for GPT-4o, o1, etc.
const encoder = getEncoding('cl100k_base');

let totalTokens = 0;
let fileCount = 0;

try {
  console.log(`Scanning project: ${fullPath}\n`);

  // Real source code only: .ts, .html, .scss
  // Skip: node_modules, test folders, and test/spec files
  const command = `cd "${fullPath}" && git ls-files | ` +
    `grep -E "\\.(ts|html|js|scss)$" | ` +
    `grep -v "node_modules" | ` +
    `grep -vE "(test|__tests__|spec|tests?\\.)"`;

  const files = execSync(command, { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean);

  for (const relFile of files) {
    const filePath = path.join(fullPath, relFile);
    
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const tokens = encoder.encode(content).length;
      
      totalTokens += tokens;
      fileCount++;

      // Optional: show progress for large repos
      if (fileCount % 50 === 0) {
        console.log(`Processed ${fileCount} files...`);
      }
    } catch (fileErr) {
      console.warn(`⚠️  Could not read ${relFile}: ${fileErr.message}`);
    }
  }

  console.log('\n✅ Scan complete!');
  console.log(`Files analyzed : ${fileCount}`);
  console.log(`Total tokens   : ${totalTokens.toLocaleString()}`);
  
  // Helpful context
  console.log(`\nApproximate context usage:`);
  console.log(`• GPT-4o (128k)     : ${(totalTokens / 128000 * 100).toFixed(1)}% of limit`);
  console.log(`• GPT-4 (8k/32k)    : ${(totalTokens / 32000 * 100).toFixed(1)}% of limit`);

} catch (err) {
  console.error('\n❌ Error during scan:');
  console.error(err.message);
  if (err.message.includes('git')) {
    console.error('Make sure you are pointing to a valid git repository.');
  }
  process.exit(1);
}