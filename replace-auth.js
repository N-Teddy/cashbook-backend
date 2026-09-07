const fs = require('fs');

let content = fs.readFileSync('src/modules/auth/auth.service.ts', 'utf8');

content = content.replace(
  "import { GoogleAuthService } from './google-auth.service';",
  "import { AuthResponse, AuthTokens } from '../../common/interfaces/auth.interface';\nimport { parseDurationToMs } from '../../common/utils/time.util';\nimport { GoogleAuthService } from './google-auth.service';"
);

fs.writeFileSync('src/modules/auth/auth.service.ts', content);
