const fs = require('fs');

function processService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  // skip in options. skip = (page - 1) * limit
  // let's leave funds alone for now, it's not a qb.
  // actually wait, let's just make sure tests pass
}
