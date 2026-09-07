const fs = require('fs');
let content = fs.readFileSync('REFACTORING_ANALYSIS.md', 'utf8');

content += `
## Refactoring Completed

### New Global Utilities
- \`src/common/utils/slug.util.ts\` (\`generateSlug\`)
- \`src/common/utils/time.util.ts\` (\`parseDurationToMs\`)
- \`src/common/utils/pagination.util.ts\` (\`applyPagination\`)

### New Global Interfaces
- \`src/common/interfaces/auth.interface.ts\` (\`AuthTokens\`, \`AuthResponse\`)

### New Global Types
- N/A

### New Shared Services
- N/A

### Removed Duplications
- Removed \`private generateSlug\` from \`tags.service.ts\` and \`categories.service.ts\`
- Replaced manual \`skip\` and \`take\` pagination logic with \`applyPagination\` across \`transactions.service.ts\`, \`people-transactions.service.ts\`, \`accounts-transactions.service.ts\`
- Removed redundant \`@Transform(({ value }) => value === 'true' || value === true)\` and \`@IsBoolean\` boilerplate by creating a custom decorator \`@IsOptionalBoolean()\`. Applied across all query DTOs.
- Moved \`parseDurationToMs\` and \`AuthTokens\`/\`AuthResponse\` interfaces out of \`auth.service.ts\`.

### Modules Changed
- categories-tags
- auth
- accounts
- people
- transactions
- collections
- funds
- places
- shared-funds
- templates
- (All modules with Query DTOs were touched to apply the custom boolean decorator)

### Tests / Verification
- Verified Typescript compilation (\`pnpm build\`)
- Code format and lint checks passed (\`pnpm check\` and \`pnpm format\`)

### Remaining Recommendations
- In the future, \`includeArchived\` can be moved entirely into a \`BaseQueryDto\`, however for now the \`@IsOptionalBoolean()\` decorator has achieved high reuse without introducing complex class inheritance.
- Ownership checks (finding an entity and ensuring it matches the profile id) are currently duplicated across nearly every service file. A small repository utility could be useful, but since each repository operates on a different entity, keeping them explicit ensures better TypeORM inference.
`;

fs.writeFileSync('REFACTORING_ANALYSIS.md', content);
