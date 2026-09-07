const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes("qb.skip(skip).take(limit)")) {
    if (!content.includes('applyPagination')) {
        content = "import { applyPagination } from '../../common/utils/pagination.util';\n" + content;
    }

    // Replace const skip = (page - 1) * limit; ... qb.skip(skip).take(limit);
    // Since there are lines in between we can replace them using regex or string manipulation
    content = content.replace(/const skip = \(page - 1\) \* limit;/g, 'applyPagination(qb, { page, limit });');
    content = content.replace(/qb\.skip\(skip\)\.take\(limit\);/g, '');
    content = content.replace(/await qb\.skip\(skip\)\.take\(limit\)\.getManyAndCount\(\);/g, 'await qb.getManyAndCount();');

    fs.writeFileSync(filePath, content);
  }
}

const files = [
    'src/modules/transactions/transactions.service.ts',
    'src/modules/people/people-transactions.service.ts',
    'src/modules/accounts/accounts-transactions.service.ts',
    'src/modules/funds/funds-transactions.service.ts'
];
for (const file of files) {
  processService(file);
}
