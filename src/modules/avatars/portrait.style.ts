import type { Style } from '@dicebear/core';

/** The app's own portraits (cashbook-design/people.js avatar()) as a DiceBear style, drawn at 60x60. */
const BACKGROUNDS = ['ffcf94', 'bcdce8', 'ecc5dd', 'c5dbb3', 'dbcef7', 'ffd0bb', 'b2e4da'];
const SKINS = ['a65c38', '754334', 'cb804d', '995532', '77402e', 'c17c50', '8f4b36'];
const SHIRTS = ['276553', 'f5ad4a', '763c62', '34497c', 'e39561', '405c54', 'cc6161'];

/** Each hair comes with the hairline drawn for it. */
const CURVED = 'Q29 16 17 19';
const PARTED = 'Q32 19 28 13Q25 21 17 22';
const HEADS = [
  ['M12 43Q4 32 10 21Q8 8 21 9Q30 0 39 8Q52 7 51 20Q59 28 49 43Z', PARTED],
  ['M15 28V15Q16 7 24 9Q30 4 38 9Q47 8 45 27Z', CURVED],
  ['M10 48Q2 8 29 9Q53 6 50 48ZM19 12a11 11 0 1 1 22 0a11 11 0 1 1-22 0', PARTED],
  ['M15 26Q6 8 23 8Q28 1 37 7Q51 6 45 26Z', CURVED],
  ['M11 47Q6 11 23 10Q31 1 42 10Q55 14 49 47Z', PARTED],
  ['M15 28Q10 8 30 8Q50 8 45 28Z', CURVED],
  ['M13 40Q4 22 16 14Q12 4 23 4Q31 2 31 11Q40-1 47 9Q49 14 45 17Q56 34 44 42Z', PARTED],
];

// The design's two beards are left out: a picture drawn at random should not give one to anybody.
const EXTRAS = [
  '',
  '<path fill="none" stroke="#272229" stroke-width="1.5" d="M29 27a5.5 5.5 0 1 1-11 0a5.5 5.5 0 1 1 11 0h2a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0"/>',
  '<path stroke="#ffda8c" stroke-width="3" stroke-linecap="round" d="M15 34v1m30-1v1"/>',
];

export const portrait: Style<object> = {
  meta: { title: 'CashBook portraits' },
  schema: {
    properties: { backgroundColor: { type: 'array', default: BACKGROUNDS } },
  },
  create: ({ prng }) => {
    const [hair, hairline] = prng.pick(HEADS) as string[];
    const skin = prng.pick(SKINS);
    return {
      attributes: { viewBox: '0 0 60 60', fill: 'none' },
      body: `<path fill="#29242a" d="${hair}"/>
<path fill="#${skin}" d="M23 34h14v17H23Z"/><path fill="#391f22" fill-opacity=".27" d="M23 38h14v5l-14 4Z"/>
<path fill="#${skin}" d="M16 26Q10 22 13 31Q14 34 17 33Q19 43 30 43T43 33Q48 34 48 28Q47 24 44 26L43 19${hairline}Z"/>
<path fill="#${prng.pick(SHIRTS)}" d="M5 61Q8 46 23 45Q30 53 37 45Q52 46 55 61Z"/>
<path stroke="#291c1b" stroke-width="2.6" stroke-linecap="round" d="M24 27v1m12-1v1"/>
<path stroke="#fff3d8" stroke-width="1.9" stroke-linecap="round" d="M26 34q4 4 8 0"/>${prng.pick(EXTRAS)}`,
    };
  },
};
