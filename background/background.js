// Listen for translation requests
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'translate') {
    handleTranslation(request.text, request.settings)
      .then(translation => sendResponse({ translation }))
      .catch(error => sendResponse({ error: error.message }));
    return true; // Keep message channel open for async response
  }
});

async function handleTranslation(text, settings) {
  if (settings.service === 'google') {
    return await translateWithGoogle(text, settings);
  } else {
    return await translateWithGemini(text, settings);
  }
}

// Google Translate (Free API)
async function translateWithGoogle(text, settings) {
  const sourceLang = settings.sourceLang === 'auto' ? 'auto' : settings.sourceLang;
  const targetLang = settings.targetLang;
  const encodedText = encodeURIComponent(text);

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodedText}`;

  try {
    const response = await fetch(url);
    const data = await response.json();

    if (data && data[0]) {
      const translation = data[0].map(item => item[0]).join('');
      return translation;
    } else {
      throw new Error('Không thể dịch văn bản');
    }
  } catch (error) {
    throw new Error('Lỗi kết nối với Google Translate');
  }
}

// Gemini API
async function translateWithGemini(text, settings) {
  if (!settings.apiKey) {
    throw new Error('Vui lòng nhập Gemini API key');
  }

  const sourceLang = settings.sourceLang === 'auto' ? 'tự động phát hiện' : getLanguageName(settings.sourceLang);
  const targetLang = getLanguageName(settings.targetLang);

  const prompt = `Translate the following text from ${sourceLang} to ${targetLang}. Only provide the translation without any explanation:\n\n${text}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${settings.apiKey}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }]
      })
    });

    if (!response.ok) {
      throw new Error('Lỗi API Gemini');
    }

    const data = await response.json();
    const translation = data.candidates[0].content.parts[0].text.trim();
    return translation;
  } catch (error) {
    throw new Error('Lỗi kết nối với Gemini API');
  }
}

function getLanguageName(code) {
  const languages = {
    'vi': 'Vietnamese',
    'en': 'English',
    'zh': 'Chinese',
    'ja': 'Japanese',
    'ko': 'Korean',
    'fr': 'French',
    'de': 'German',
    'es': 'Spanish'
  };
  return languages[code] || code;
}