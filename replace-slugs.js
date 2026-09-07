const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  // Remove the private generateSlug method
  content = content.replace(
    /\s*\/\*\*[\s\S]*?private generateSlug\(name: string, profileId: string\): string \{[\s\S]*?return `\$\{cleanBase\}_\$\{profileId\}`;[\s\S]*?\}/,
    ''
  );

  // Add the import
  content = content.replace(
    "import { Injectable,",
    "import { generateSlug } from '../../common/utils/slug.util';\nimport { Injectable,"
  );

  // Replace usages
  content = content.replace(/this\.generateSlug/g, 'generateSlug');

  fs.writeFileSync(filePath, content);
}

processService('src/modules/categories-tags/tags.service.ts');
processService('src/modules/categories-tags/categories.service.ts');
