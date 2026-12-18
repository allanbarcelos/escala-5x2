// The only module that knows where the data lives. Swap it (API, CMS, test fixture)
// without touching repositories or services.
import content from '../db/content.json';
import formText from '../db/form-text.json';
import laborRules from '../db/labor-rules.json';
import meta from '../db/meta.json';
import regimes from '../db/regimes.json';
import sectors from '../db/sectors.json';
import sources from '../db/sources.json';

export const jsonDatabase = { meta, laborRules, regimes, sectors, sources, content, formText };
