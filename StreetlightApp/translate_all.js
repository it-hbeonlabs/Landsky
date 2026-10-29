const fs = require('fs');
const path = require('path');
const http = require('https');

const dir = 'd:/CODE/Streetlight/StreetlightApp/src/i18n/locales';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'en.json');

const newEnKeys = {
  companyName: "LandSky Systems Pvt. Ltd",
  appSubtitle: "Streetlight Management",
  quickAccessDesc: "Tap here to autofill Admin credentials (superadmin).",
  passwordLabel: "PASSWORD",
  usernameOrPhonePlaceholder: "Enter username or phone number"
};

const enPath = path.join(dir, 'en.json');
const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
Object.assign(enData, newEnKeys);
fs.writeFileSync(enPath, JSON.stringify(enData, null, 2));

const langMap = {
  'as': 'as', 'bn': 'bn', 'brx': 'en', 'doi': 'doi', 'gu': 'gu', 'hi': 'hi', 'kn': 'kn',
  'kok': 'gom', 'ks': 'ks', 'mai': 'bho', 'ml': 'ml', 'mni': 'mni-Mtei', 'mr': 'mr', 'or': 'or',
  'pa': 'pa', 'sa': 'sa', 'ta': 'ta', 'te': 'te', 'ur': 'ur'
};

const ignoreTranslate = ['na', ':', '=', ',', 'LandSky Systems Pvt. Ltd', 'LandSky', 'SuperAdmin', 'Admin'];

async function translateText(text, targetLang) {
  if (targetLang === 'en' || !targetLang) return text;
  if (ignoreTranslate.includes(text) || !isNaN(text)) return text;
  
  return new Promise((resolve) => {
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=${targetLang}&q=${encodeURIComponent(text)}`;
    const req = http.get(url, { timeout: 3000 }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed[0] || text);
        } catch(e) {
          resolve(text);
        }
      });
    });
    req.on('error', () => resolve(text));
    req.on('timeout', () => { req.destroy(); resolve(text); });
  });
}

async function processAll() {
  for (const file of files) {
    const langCode = file.replace('.json', '');
    const gLang = langMap[langCode] || langCode;
    console.log(`Processing ${langCode} (${gLang})...`);
    
    const p = path.join(dir, file);
    const targetData = JSON.parse(fs.readFileSync(p, 'utf8'));
    let updated = false;
    
    const keysToTranslate = [];
    for (const key of Object.keys(enData)) {
      if (!targetData[key] || (targetData[key] === enData[key] && !ignoreTranslate.includes(enData[key]) && isNaN(enData[key]))) {
        keysToTranslate.push(key);
      }
    }
    
    console.log(`- Found ${keysToTranslate.length} untranslated keys.`);
    
    const batchSize = 10;
    for (let i = 0; i < keysToTranslate.length; i += batchSize) {
        const batchKeys = keysToTranslate.slice(i, i + batchSize);
        const promises = batchKeys.map(async key => {
            const tText = await translateText(enData[key], gLang);
            if (tText !== enData[key]) {
               targetData[key] = tText;
               updated = true;
            }
        });
        await Promise.all(promises);
        await new Promise(r => setTimeout(r, 100)); // sleep after batch
    }
    
    if (updated || keysToTranslate.length > 0) {
        for (const key of Object.keys(enData)) {
            if (!targetData[key]) targetData[key] = enData[key];
        }
        fs.writeFileSync(p, JSON.stringify(targetData, null, 2));
    }
  }
  console.log("Done translating");
}

processAll();
