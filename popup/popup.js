document.addEventListener('DOMContentLoaded', async () => {
  // Load saved settings
  const settings = await chrome.storage.sync.get({
    service: 'google',
    apiKey: '',
    sourceLang: 'auto',
    targetLang: 'vi',
    autoShow: true
  });

  document.getElementById('service').value = settings.service;
  document.getElementById('apiKey').value = settings.apiKey;
  document.getElementById('sourceLang').value = settings.sourceLang;
  document.getElementById('targetLang').value = settings.targetLang;
  document.getElementById('autoShow').checked = settings.autoShow;

  toggleApiKeySection();
});

document.getElementById('service').addEventListener('change', toggleApiKeySection);

function toggleApiKeySection() {
  const service = document.getElementById('service').value;
  const apiKeySection = document.getElementById('apiKeySection');

  if (service === 'gemini') {
    apiKeySection.style.display = 'block';
  } else {
    apiKeySection.style.display = 'none';
  }
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  const settings = {
    service: document.getElementById('service').value,
    apiKey: document.getElementById('apiKey').value,
    sourceLang: document.getElementById('sourceLang').value,
    targetLang: document.getElementById('targetLang').value,
    autoShow: document.getElementById('autoShow').checked
  };

  // Validate API key for Gemini
  if (settings.service === 'gemini' && !settings.apiKey) {
    showStatus('Vui lòng nhập Gemini API key!', 'error');
    return;
  }

  try {
    await chrome.storage.sync.set(settings);
    showStatus('Đã lưu cài đặt thành công!', 'success');
  } catch (error) {
    showStatus('Lỗi khi lưu cài đặt!', 'error');
  }
});

function showStatus(message, type) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = `status ${type}`;

  setTimeout(() => {
    status.className = 'status';
  }, 3000);
}