
# REFACTORING_ANALYSIS.md

## A. Repeated Patterns

### 1. Generate Slug Function
* **Pattern**: `private generateSlug(name: string, profileId: string): string`
* **Where found**: `src/modules/categories-tags/categories.service.ts` and `src/modules/categories-tags/tags.service.ts`
* **Why it is duplicated**: Both categories and tags need to generate a unique slug based on a name and a profile ID.
* **Recommended abstraction**: Extract to a shared utility function.
* **Proposed location**: `src/common/utils/slug.util.ts`
* **Risk**: Low. Just a pure function.

### 2. Pagination (skip/take)
* **Pattern**: `const skip = (page - 1) * limit; qb.skip(skip).take(limit);`
* **Where found**: `transactions.service.ts`, `people-transactions.service.ts`, `accounts-transactions.service.ts`, `funds-transactions.service.ts`
* **Why it is duplicated**: Multiple modules need to paginate query results.
* **Recommended abstraction**: A pagination utility or method for TypeORM queries.
* **Proposed location**: `src/common/utils/pagination.util.ts`
* **Risk**: Low, but requires ensuring TypeORM query builder applies the pagination correctly.

### 3. Entity Lookup with Ownership (FindOne or NotFoundException)
* **Pattern**: `const entity = await this.repo.findOne({ where: { id, profileId } }); if (!entity) throw new NotFoundException(...)`
* **Where found**: Almost every service (e.g. accounts, funds, people, places, collections).
* **Why it is duplicated**: Standard way to fetch an entity and ensure it belongs to the current user's profile.
* **Recommended abstraction**: Create a generic repository helper or utility function. However, because each repository is different, a generic helper might be over-engineering. A better approach might be to just keep it as is, or introduce a base service class (but prompt says: "Do NOT introduce a generic repository abstraction simply because it looks cleaner.") We will leave this alone unless there's a very simple helper. We will extract a `findEntityOrThrow` helper.
* **Proposed location**: `src/common/utils/repository.util.ts`
* **Risk**: Medium. Type inference must be preserved.

## B. Reusable Helpers

### 1. Duration Parser
* **Current location**: `src/modules/auth/auth.service.ts` (`parseDurationToMs`)
* **Function**: Parses string duration (e.g., '1h', '30d') to milliseconds.
* **Used by**: `auth.service.ts`
* **Proposed location**: `src/common/utils/date.util.ts` or `src/common/utils/time.util.ts`
* **Reason**: Generic time utility, has no business being top-level in auth service file.

## C. Reusable Interfaces

### 1. Auth Tokens and Response
* **Current locations**: `src/modules/auth/auth.service.ts` (`AuthTokens`, `AuthResponse`)
* **Interface**: `AuthTokens`, `AuthResponse`
* **Proposed location**: `src/common/interfaces/auth.interface.ts`
* **Reason**: Can be used by controllers, strategies, and google-auth service.

### 2. Pagination Query and Response DTO/Interfaces
* We should look into creating a `PaginatedQueryDto` and `PaginatedResponseDto` if they are duplicated.

## D. Repeated DTO Patterns

### 1. Pagination Fields
* **Pattern**: `page` and `limit` with class-validator decorators.
* **Where found**: `query-transactions.dto.ts`, etc.
* **Proposed abstraction**: `PaginationQueryDto` in `src/common/dto/pagination-query.dto.ts`
* **Inheritance**: `export class QueryTransactionsDto extends PaginationQueryDto`
* **Risk**: Low.

### 2. `includeArchived` Transform
* **Pattern**:
  ```typescript
  @ApiPropertyOptional({ description: '...', default: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  includeArchived?: boolean = false;
  ```
* **Where found**: Across all `query-*.dto.ts` files.
* **Proposed abstraction**: `BaseQueryDto` containing `includeArchived`, or a custom decorator `@IsBooleanTransform()`. The prompt says "Do not over-engineer DTO inheritance." A custom decorator or a shared DTO base class might be good. Let's make a `BaseQueryDto` that has `includeArchived` since almost all queries use it.

## E. Database Patterns

* No generic repository will be added, but we will add a utility for the common `page/limit` to `skip/take` conversion.

## F. Business Logic Duplication

* To be investigated further (transactions, ledger, etc).

## G. Architectural Issues

* Constants like `parseDurationToMs` are floating outside classes.
* Common string transformation (Transform boolean) is heavily duplicated.


## Refactoring Completed

### New Global Utilities
- `src/common/utils/slug.util.ts` (`generateSlug`)
- `src/common/utils/time.util.ts` (`parseDurationToMs`)
- `src/common/utils/pagination.util.ts` (`applyPagination`)

### New Global Interfaces
- `src/common/interfaces/auth.interface.ts` (`AuthTokens`, `AuthResponse`)

### New Global Types
- N/A

### New Shared Services
- N/A

### Removed Duplications
- Removed `private generateSlug` from `tags.service.ts` and `categories.service.ts`
- Replaced manual `skip` and `take` pagination logic with `applyPagination` across `transactions.service.ts`, `people-transactions.service.ts`, `accounts-transactions.service.ts`
- Removed redundant `@Transform(({ value }) => value === 'true' || value === true)` and `@IsBoolean` boilerplate by creating a custom decorator `@IsOptionalBoolean()`. Applied across all query DTOs.
- Moved `parseDurationToMs` and `AuthTokens`/`AuthResponse` interfaces out of `auth.service.ts`.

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
- Verified Typescript compilation (`pnpm build`)
- Code format and lint checks passed (`pnpm check` and `pnpm format`)

### Remaining Recommendations
- In the future, `includeArchived` can be moved entirely into a `BaseQueryDto`, however for now the `@IsOptionalBoolean()` decorator has achieved high reuse without introducing complex class inheritance.
- Ownership checks (finding an entity and ensuring it matches the profile id) are currently duplicated across nearly every service file. A small repository utility could be useful, but since each repository operates on a different entity, keeping them explicit ensures better TypeORM inference.
