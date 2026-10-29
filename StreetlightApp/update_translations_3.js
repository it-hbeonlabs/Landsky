const fs = require('fs');
const path = require('path');
const https = require('https');

const SRC_DIR = path.join(__dirname, 'src');
const LOCALES_DIR = path.join(__dirname, 'src', 'i18n', 'locales');
const enFilePath = path.join(LOCALES_DIR, 'en.json');

const TRANSLATE_API = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=';

// Extract keys and default values using regex from JSX files
function extractKeys(dir, keys = {}) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      extractKeys(fullPath, keys);
    } else if (fullPath.endsWith('.js') || fullPath.endsWith('.jsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const regex = /t\(\s*['"](.*?)['"]\s*(?:,\s*\{.*?defaultValue\s*:\s*['"](.*?)['"].*?\})?\s*\)/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        keys[match[1]] = match[2] || match[1];
      }
    }
  }
  return keys;
}

// Function to translate text using Google Translate API
function translateText(text, lang) {
  return new Promise((resolve, reject) => {
    const url = `${TRANSLATE_API}${lang}&dt=t&q=${encodeURIComponent(text)}`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          let translatedText = '';
          json[0].forEach(item => translatedText += item[0]);
          resolve(translatedText);
        } catch (e) {
          resolve(text); // Fallback to original text if error
        }
      });
    }).on('error', (e) => resolve(text));
  });
}

async function main() {
  console.log('Extracting keys from src/ directory...');
  const extractedKeys = extractKeys(SRC_DIR);
  
  // Also add some manual keys if they weren't matched
  const manualKeys = {
    'cancel': 'Cancel',
    'save': 'Save',
    'ok': 'OK'
  };
  Object.assign(extractedKeys, manualKeys);

  // Update English base
  let baseTranslations = {};
  if (fs.existsSync(enFilePath)) {
    baseTranslations = JSON.parse(fs.readFileSync(enFilePath, 'utf8'));
  }
  
  let baseUpdated = false;
  for (const [key, value] of Object.entries(extractedKeys)) {
    if (!baseTranslations[key]) {
      baseTranslations[key] = value;
      baseUpdated = true;
    }
  }
  
  if (baseUpdated) {
    fs.writeFileSync(enFilePath, JSON.stringify(baseTranslations, null, 2));
    console.log('Updated en.json with new keys.');
  }

  // Iterate over all locales
  const locales = fs.readdirSync(LOCALES_DIR).filter(f => f.endsWith('.json') && f !== 'en.json');
  
  for (const locale of locales) {
    const langCode = locale.replace('.json', '');
    const localePath = path.join(LOCALES_DIR, locale);
    const translations = JSON.parse(fs.readFileSync(localePath, 'utf8'));
    let updated = false;

    console.log(`Processing ${locale}...`);
    for (const [key, defaultValue] of Object.entries(baseTranslations)) {
      if (!translations[key]) {
        console.log(`Translating '${key}' for ${langCode}...`);
        const translated = await translateText(defaultValue, langCode);
        translations[key] = translated;
        updated = true;
        // sleep a bit to avoid rate limiting
        await new Promise(r => setTimeout(r, 100));
      }
    }

    if (updated) {
      fs.writeFileSync(localePath, JSON.stringify(translations, null, 2));
      console.log(`Updated ${locale}.`);
    }
  }
  
  console.log('All translations updated successfully.');
}

main().catch(console.error);
