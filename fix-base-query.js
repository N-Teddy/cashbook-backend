const fs = require('fs');
const glob = require('glob');
function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  // Any DTO that matches these exactly
  if (content.includes("includeArchived?: boolean = false;")) {
      let importDepth = filePath.split('/').length - 2;
      let upDir = '../'.repeat(importDepth);
      if (!content.includes('BaseQueryDto')) {
          content = `import { BaseQueryDto } from '${upDir}common/dto/base-query.dto';\n` + content;
      }
      content = content.replace("export class ", "export class "); // Doesn't actually replace

      // Too complex to use regex to inject "extends BaseQueryDto" on the right class
      // Let's do it manually on a few key ones.
  }
}
