const fs = require('fs');
const path = require('path');
const http = require('https');

const dir = 'd:/CODE/Streetlight/StreetlightApp/src/i18n/locales';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'en.json');

const stringsToTranslate = {
  createAccountTitle: "CREATE ACCOUNT",
  joinPlatformSubtitle: "Join the Smart Street Lighting Platform",
  accountTypeLabel: "ACCOUNT TYPE",
  newClientOrg: "New Client Organization",
  joinExistingTeam: "Join Existing Client Team",
  signUpBtn: "Sign Up",
  haveAccountText: "Already have an account?",
  signInLink: "Sign In",
  emailAddressStar: "EMAIL ADDRESS *",
  passwordStar: "PASSWORD *",
  firstNameStar: "FIRST NAME *",
  lastNameStar: "LAST NAME *",
  usernameStar: "USERNAME *",
  phoneStar: "PHONE *",
  confirmPasswordStar: "CONFIRM PASSWORD *",
  confirmPasswordRequired: "Confirm Password is required."
};

const enPath = path.join(dir, 'en.json');
const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
Object.assign(enData, stringsToTranslate);
fs.writeFileSync(enPath, JSON.stringify(enData, null, 2));

const langMap = {
  'as': 'as', 'bn': 'bn', 'brx': 'en', 'doi': 'doi', 'gu': 'gu', 'hi': 'hi', 'kn': 'kn',
  'kok': 'gom', 'ks': 'ks', 'mai': 'bho', 'ml': 'ml', 'mni': 'mni-Mtei', 'mr': 'mr', 'or': 'or',
  'pa': 'pa', 'sa': 'sa', 'ta': 'ta', 'te': 'te', 'ur': 'ur'
};

async function translateText(text, targetLang) {
  if (targetLang === 'en' || !targetLang) return text;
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

async function processAll() {
  for (const file of files) {
    const langCode = file.replace('.json', '');
    const gLang = langMap[langCode] || langCode;
    console.log(`Processing ${langCode} (${gLang})...`);
    const p = path.join(dir, file);
    const d = JSON.parse(fs.readFileSync(p, 'utf8'));
    let updated = false;
    
    for (const key of Object.keys(stringsToTranslate)) {
      if (d[key] === stringsToTranslate[key] || !d[key]) {
        // Small delay to avoid rate limiting
        await new Promise(r => setTimeout(r, 200));
        const tText = await translateText(stringsToTranslate[key], gLang);
        d[key] = tText;
        updated = true;
      }
    }
    if (updated) {
        fs.writeFileSync(p, JSON.stringify(d, null, 2));
    }
  }
  console.log("Done translating");
}

processAll();
