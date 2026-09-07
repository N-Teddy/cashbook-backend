const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes("skip")) {
    if (!content.includes('applyPagination')) {
        content = "import { applyPagination } from '../../common/utils/pagination.util';\n" + content;
    }

    // Remove `const skip = (page - 1) * limit;`
    content = content.replace(/\s*const skip = \(page - 1\) \* limit;/g, '');

    // Replace `qb.skip(skip).take(limit);` with `applyPagination(qb, { page, limit });`
    content = content.replace(/qb\.skip\(skip\)\.take\(limit\);/g, 'applyPagination(qb, { page, limit });');

    // Replace `const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();`
    // First line inject applyPagination, second line `const [items, total] = await qb.getManyAndCount();`
    content = content.replace(/const \[items, total\] = await qb\.skip\(skip\)\.take\(limit\)\.getManyAndCount\(\);/g,
    'applyPagination(qb, { page, limit });\n    const [items, total] = await qb.getManyAndCount();');

    // And for funds-transactions.service.ts
    // take: limit,
    // skip,
    content = content.replace(/\s*take: limit,/g, '');
    content = content.replace(/\s*skip,/g, '');
    // Wait, in funds-transactions.service.ts skip and take are inside find options, not QueryBuilder!

    fs.writeFileSync(filePath, content);
  }
}

const files = [
    'src/modules/transactions/transactions.service.ts',
    'src/modules/people/people-transactions.service.ts',
    'src/modules/accounts/accounts-transactions.service.ts',
];
for (const file of files) {
  processService(file);
}
