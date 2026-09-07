const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  // Check if we need to add the import because the previous regex was too simple
  if (!content.includes("import { generateSlug }")) {
      content = content.replace(
        "import { Injectable",
        "import { generateSlug } from '../../common/utils/slug.util';\nimport { Injectable"
      );
  }

  // Actually we need to make sure import is at the top level
  if (content.includes("import { generateSlug } from '../../common/utils/slug.util';\nimport { generateSlug }")) {
      content = content.replace("import { generateSlug } from '../../common/utils/slug.util';\nimport { generateSlug } from '../../common/utils/slug.util';", "import { generateSlug } from '../../common/utils/slug.util';");
  }

  fs.writeFileSync(filePath, content);
}

processService('src/modules/categories-tags/tags.service.ts');
processService('src/modules/categories-tags/categories.service.ts');
