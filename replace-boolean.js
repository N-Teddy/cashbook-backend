const fs = require('fs');
const glob = require('glob');

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes('@Transform(({ value }) => value === \'true\' || value === true)')) {
    // Add import
    let importDepth = filePath.split('/').length - 2;
    let upDir = '../'.repeat(importDepth);

    // Check if we need IsOptionalBoolean import
    if (!content.includes('IsOptionalBoolean')) {
      content = `import { IsOptionalBoolean } from '${upDir}common/decorators/is-boolean-transform.decorator';\n` + content;
    }

    // Replace standard properties block
    const regex1 = /\@IsOptional\(\)\s*\n\s*\@Transform\(\(\{ value \}\) => value === 'true' \|\| value === true\)\s*\n\s*\@IsBoolean\(\)/g;
    content = content.replace(regex1, '@IsOptionalBoolean()');

    const regex2 = /\@IsOptional\(\)\s*\n\s*\@IsBoolean\(\)\s*\n\s*\@Transform\(\(\{ value \}\) => value === 'true' \|\| value === true\)/g;
    content = content.replace(regex2, '@IsOptionalBoolean()');

    const regex3 = /\@Transform\(\(\{ value \}\) => value === 'true' \|\| value === true\)\s*\n\s*\@IsBoolean\(\)\s*\n\s*\@IsOptional\(\)/g;
    content = content.replace(regex3, '@IsOptionalBoolean()');

    fs.writeFileSync(filePath, content);
  }
}

const files = glob.sync('src/modules/*/dto/*.ts');
for (const file of files) {
  processFile(file);
}
// Also check base-query.dto.ts
processFile('src/common/dto/base-query.dto.ts');
