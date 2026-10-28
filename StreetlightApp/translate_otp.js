const fs = require('fs');
const path = require('path');
const http = require('https');

const dir = 'd:/CODE/Streetlight/StreetlightApp/src/i18n/locales';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'en.json');

const newStrings = {
  verifyEmail: "Verify Email",
  codeSentTo: "We've sent a 6-digit code to",
  otpLabel: "ONE-TIME PASSWORD",
  otpPlaceholder: "Enter 6-digit", // Without spaces for translation accuracy, we will add spacing in UI
  verifyAndRegister: "Verify & Register",
  backToEditDetails: "Back to edit details"
};

const enPath = path.join(dir, 'en.json');
const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
Object.assign(enData, newStrings);
fs.writeFileSync(enPath, JSON.stringify(enData, null, 2));

const langMap = {
  'as': 'as', 'bn': 'bn', 'brx': 'en', 'doi': 'doi', 'gu': 'gu', 'hi': 'hi', 'kn': 'kn',
  'kok': 'gom', 'ks': 'ks', 'mai': 'bho', 'ml': 'ml', 'mni': 'mni-Mtei', 'mr': 'mr', 'or': 'or',
  'pa': 'pa', 'sa': 'sa', 'ta': 'ta', 'te': 'te', 'ur': 'ur'
};

async function translateText(text, targetLang) {
  if (targetLang === 'en') return text;
  return new Promise((resolve) => {
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=${targetLang}&q=${encodeURIComponent(text)}`;
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed[0]);
        } catch(e) {
          resolve(text);
        }
      });
    }).on('error', () => resolve(text));
  });
}

async function run() {
  for (const file of files) {
    const langCode = file.replace('.json', '');
    const gLang = langMap[langCode] || langCode;
    console.log(`Translating OTP keys for ${langCode}...`);
    const p = path.join(dir, file);
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    
    for (const key in newStrings) {
        await new Promise(r => setTimeout(r, 200));
        const translated = await translateText(newStrings[key], gLang);
        data[key] = translated;
    }
    
    fs.writeFileSync(p, JSON.stringify(data, null, 2));
  }
  console.log("Done updating OTP translations");
}

run();
