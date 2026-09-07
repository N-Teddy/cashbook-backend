const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  if (!content.includes("import { generateSlug }")) {
      content = "import { generateSlug } from '../../common/utils/slug.util';\n" + content;
  }

  fs.writeFileSync(filePath, content);
}

processService('src/modules/categories-tags/tags.service.ts');
processService('src/modules/categories-tags/categories.service.ts');
