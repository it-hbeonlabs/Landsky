const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const localesDir = path.join(__dirname, '../src/i18n/locales');
const srcDir = path.join(__dirname, '../src');

// Map of i18next language codes to Google Translate API language codes
const LANG_MAP = {
  en: 'en', hi: 'hi', bn: 'bn', te: 'te', mr: 'mr',
  ta: 'ta', ur: 'ur', gu: 'gu', kn: 'kn', or: 'or',
  ml: 'ml', pa: 'pa', as: 'as', sa: 'sa', doi: 'hi', // fallback to hi for dogri
  kok: 'mr', // fallback konkani to marathi
  mai: 'hi', // fallback maithili to hi
  ks: 'ur', // fallback kashmiri to urdu
  mni: 'bn', // fallback manipuri to bengali
  brx: 'as', // fallback bodo to assamese
};

// Extremely basic regex to find t('key', { defaultValue: 'Value' })
const tRegex = /t\s*\(\s*['"]([^'"]+)['"]\s*,\s*{\s*defaultValue\s*:\s*['"]([^'"]+)['"]\s*}\s*\)/g;
// Also find t('key') and assume key is default value if no default is provided
const tRegexSimple = /t\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

let allKeys = {};

function scanDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanDir(fullPath);
    } else if (fullPath.endsWith('.js') || fullPath.endsWith('.jsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      let match;
      while ((match = tRegex.exec(content)) !== null) {
        allKeys[match[1]] = match[2];
      }
      while ((match = tRegexSimple.exec(content)) !== null) {
        if (!allKeys[match[1]] && !match[1].includes('.')) {
           // We won't try to guess defaultValue for simple keys right now, just keep them if they exist
        }
      }
    }
  }
}

scanDir(srcDir);
console.log('Found keys with default values:', Object.keys(allKeys).length);

// Add missing keys manually discovered from recent edits
const manualKeys = {
  totalDistricts: "Total Districts",
  totalNagarpalikas: "Total Nagarpalikas",
  totalWards: "Total Wards",
  totalGateways: "Total Gateways",
  totalLights: "Total Lights",
  faultyLights: "Faulty Lights",
  onlineLights: "Online Lights",
  offlineLights: "Offline Lights",
  totalPowerSaved: "Total Power Saved",
  co2Reduced: "CO2 Reduced",
  equivalentTrees: "Equivalent Trees",
  turnAllOff: "Turn All OFF",
  turnAllOn: "Turn All ON",
  lightType: "Light Type",
  white: "White",
  warm: "Warm",
  districts: "Districts",
  searchDistrict: "Search district...",
  nagarpalika: "NAGARPALIKA",
  district: "DISTRICT",
  status: "Status",
  openDistrictDirectory: "Open District Directory",
  searchNagarpalika: "Search nagarpalika...",
  nagarpalikas: "Nagarpalikas",
  allDistricts: "All Districts",
  wards: "Wards",
  gateways: "Gateways",
  lights: "Lights",
  online: "Online",
  active: "Active",
  inactive: "Inactive",
  offline: "Offline",
  faulty: "Faulty",
};

allKeys = { ...allKeys, ...manualKeys };

async function translateText(text, targetLang) {
  if (targetLang === 'en') return text;
  const mappedLang = LANG_MAP[targetLang] || 'hi';
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${mappedLang}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await fetch(url);
    const json = await response.json();
    return json[0][0][0];
  } catch (error) {
    console.error(`Error translating "${text}" to ${targetLang}:`, error);
    return text;
  }
}

async function updateLocales() {
  const locales = fs.readdirSync(localesDir).filter(f => f.endsWith('.json'));
  for (const localeFile of locales) {
    const lang = localeFile.replace('.json', '');
    const fullPath = path.join(localesDir, localeFile);
    const translations = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    let changed = false;

    for (const [key, defaultValue] of Object.entries(allKeys)) {
      if (!translations[key]) {
        console.log(`Translating '${key}' for ${lang}...`);
        translations[key] = await translateText(defaultValue, lang);
        changed = true;
        // sleep a bit to avoid rate limits
        await new Promise(r => setTimeout(r, 100));
      }
    }

    if (changed) {
      fs.writeFileSync(fullPath, JSON.stringify(translations, null, 2));
      console.log(`Updated ${localeFile}`);
    }
  }
  console.log('All done!');
}

updateLocales();
