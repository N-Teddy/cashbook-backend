const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes("qb.skip(skip).take(limit)")) {
    if (!content.includes('applyPagination')) {
        content = "import { applyPagination } from '../../common/utils/pagination.util';\n" + content;
    }

    // Replace const skip = (page - 1) * limit; and qb.skip(skip).take(limit);
    content = content.replace(/const skip = \(page - 1\) \* limit;\n\s*qb\.skip\(skip\)\.take\(limit\);/g, 'applyPagination(qb, { page, limit });');
    content = content.replace(/const skip = \(page - 1\) \* limit;\n\s*const \[items, total\] = await qb\.skip\(skip\)\.take\(limit\)\.getManyAndCount\(\);/g, 'applyPagination(qb, { page, limit });\n    const [items, total] = await qb.getManyAndCount();');

    // There might be some files where skip and take are separated by other code,
    // let's do a simple replace first.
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
