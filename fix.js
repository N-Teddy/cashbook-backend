const fs = require('fs');

let content = fs.readFileSync('src/common/utils/pagination.util.ts', 'utf8');
content = content.replace("export function applyPagination<T>(", "import { ObjectLiteral } from 'typeorm';\n\nexport function applyPagination<T extends ObjectLiteral>(");
fs.writeFileSync('src/common/utils/pagination.util.ts', content);

let authController = fs.readFileSync('src/modules/auth/auth.controller.ts', 'utf8');
authController = authController.replace(
  "import { AuthResponse, AuthService, AuthTokens } from './auth.service';",
  "import { AuthService } from './auth.service';\nimport { AuthResponse, AuthTokens } from '../../common/interfaces/auth.interface';"
);
fs.writeFileSync('src/modules/auth/auth.controller.ts', authController);

let authService = fs.readFileSync('src/modules/auth/auth.service.ts', 'utf8');
if (!authService.includes('export class AuthService')) {
   // The regex replacement of parseDurationToMs was too eager and removed the export class AuthService! Let's restore authService from git.
   console.log('Needs restore');
}
