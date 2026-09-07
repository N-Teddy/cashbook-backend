const fs = require('fs');

let content = fs.readFileSync('src/modules/auth/auth.service.ts', 'utf8');

// replace parseDurationToMs
content = content.replace(
  /function parseDurationToMs\(durationStr: string\): number \{[\s\S]*?\n\}/,
  ""
);

// replace AuthTokens and AuthResponse exports
content = content.replace(
  /export interface AuthTokens \{[\s\S]*?\}\n\nexport interface AuthResponse \{[\s\S]*?\}\n\n/,
  ""
);

// add imports
content = content.replace(
  "import { GoogleAuthService } from './google-auth.service';",
  "import { GoogleAuthService } from './google-auth.service';\nimport { AuthTokens, AuthResponse } from '../../common/interfaces/auth.interface';\nimport { parseDurationToMs } from '../../common/utils/time.util';"
);

fs.writeFileSync('src/modules/auth/auth.service.ts', content);
