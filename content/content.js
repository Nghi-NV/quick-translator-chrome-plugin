let translateIcon = null;
let translateOverlay = null;
let selectedText = '';
let repositionHandler = null;
let settings = {
  service: 'google',
  apiKey: '',
  sourceLang: 'auto',
  targetLang: 'vi',
  autoShow: true
};

// Load settings
chrome.storage.sync.get({
  service: 'google',
  apiKey: '',
  sourceLang: 'auto',
  targetLang: 'vi',
  autoShow: true
}, (result) => {
  settings = result;
});

// Listen for settings changes
chrome.storage.onChanged.addListener((changes) => {
  for (let key in changes) {
    settings[key] = changes[key].newValue;
  }
});

// Create translate icon
function createTranslateIcon() {
  if (translateIcon) return;

  translateIcon = document.createElement('div');
  translateIcon.className = 'quick-translate-icon';
  translateIcon.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path d="M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0014.07 6H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/>
    </svg>
  `;
  document.body.appendChild(translateIcon);

  translateIcon.addEventListener('click', handleTranslateClick);
}

// Create translate overlay
function createTranslateOverlay() {
  if (translateOverlay) return;

  translateOverlay = document.createElement('div');
  translateOverlay.className = 'quick-translate-overlay';
  translateOverlay.innerHTML = `
    <div class="translate-header">
      <span class="translate-title">Bản dịch</span>
      <div class="translate-actions">
        <button class="translate-copy" title="Sao chép kết quả" style="display: none;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <button class="translate-close">×</button>
      </div>
    </div>
    <div class="translate-content">
      <div class="translate-original"></div>
      <div class="translate-divider"></div>
      <div class="translate-result">
        <div class="translate-loading">
          <div class="spinner"></div>
          <span>Đang dịch...</span>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(translateOverlay);

  const closeBtn = translateOverlay.querySelector('.translate-close');
  const copyBtn = translateOverlay.querySelector('.translate-copy');

  closeBtn.addEventListener('click', hideTranslateOverlay);
  copyBtn.addEventListener('click', copyTranslation);

  // Close on click outside
  document.addEventListener('click', (e) => {
    if (translateOverlay && translateOverlay.style.display === 'block' &&
      !translateOverlay.contains(e.target) && e.target !== translateIcon) {
      hideTranslateOverlay();
    }
  });
}

// Handle text selection
document.addEventListener('mouseup', (e) => {
  if (!settings.autoShow) return;

  setTimeout(() => {
    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (text && text.length > 0) {
      selectedText = text;
      showTranslateIcon(e);
    } else {
      hideTranslateIcon();
    }
  }, 10);
});

// Show translate icon
function showTranslateIcon(e) {
  createTranslateIcon();

  const selection = window.getSelection();
  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  translateIcon.style.left = `${rect.right + window.scrollX + 5}px`;
  translateIcon.style.top = `${rect.top + window.scrollY - 5}px`;
  translateIcon.style.display = 'flex';
}

// Hide translate icon
function hideTranslateIcon() {
  if (translateIcon) {
    translateIcon.style.display = 'none';
  }
}

// Handle translate click
async function handleTranslateClick(e = null) {
  // Prevent event bubbling to avoid immediate close
  if (e) e.stopPropagation();

  if (settings.service === 'gemini' && !settings.apiKey) {
    alert('Vui lòng cài đặt API key trong extension popup!');
    return;
  }

  // Ensure we have selected text
  if (!selectedText || selectedText.trim().length === 0) {
    return;
  }

  createTranslateOverlay();

  // Set content
  translateOverlay.querySelector('.translate-original').textContent = selectedText;

  // Reset only the result area, not the original text
  resetResultArea();

  // Position overlay with smart positioning to avoid viewport overflow
  positionOverlaySmart();

  // Show overlay with fade effect
  translateOverlay.style.display = 'block';

  // Setup only resize repositioning (no scroll)
  setupResizeRepositioning();

  // Translate with better UX
  try {
    const translation = await translateText(selectedText);
    showTranslation(translation);
  } catch (error) {
    showTranslationError(error.message);
  }

  hideTranslateIcon();
}

// Translate text
async function translateText(text) {
  const response = await chrome.runtime.sendMessage({
    action: 'translate',
    text: text,
    settings: settings
  });

  if (response.error) {
    throw new Error(response.error);
  }

  return response.translation;
}

// Show translation
function showTranslation(translation) {
  const resultDiv = translateOverlay.querySelector('.translate-result');
  const copyBtn = translateOverlay.querySelector('.translate-copy');

  resultDiv.innerHTML = `
    <div class="translate-text">${translation}</div>
    <div class="translate-meta">
      <small>Nhấn để sao chép kết quả</small>
    </div>
  `;

  // Show copy button
  copyBtn.style.display = 'flex';

  // Store translation for copying
  translateOverlay.dataset.translation = translation;

  // Add click to copy functionality
  const translateText = resultDiv.querySelector('.translate-text');
  translateText.style.cursor = 'pointer';
  translateText.addEventListener('click', copyTranslation);
}

// Show translation error
function showTranslationError(error) {
  const resultDiv = translateOverlay.querySelector('.translate-result');
  const copyBtn = translateOverlay.querySelector('.translate-copy');

  resultDiv.innerHTML = `
    <div class="translate-error">
      <div class="error-icon">⚠️</div>
      <div class="error-text">
        <strong>Không thể dịch</strong><br>
        <small>${error}</small>
      </div>
      <button class="retry-btn">Thử lại</button>
    </div>
  `;

  // Hide copy button
  copyBtn.style.display = 'none';

  // Add retry event listener
  const retryBtn = resultDiv.querySelector('.retry-btn');
  if (retryBtn) {
    retryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleTranslateClick();
    });
  }
}

// Hide translate overlay
function hideTranslateOverlay() {
  if (translateOverlay) {
    translateOverlay.style.display = 'none';
    resetOverlayContent();
    cleanupRepositioning();
  }
}

// Reset overlay content
function resetOverlayContent() {
  if (!translateOverlay) return;

  const resultDiv = translateOverlay.querySelector('.translate-result');
  const copyBtn = translateOverlay.querySelector('.translate-copy');
  const originalDiv = translateOverlay.querySelector('.translate-original');

  if (resultDiv) {
    resultDiv.innerHTML = `
      <div class="translate-loading">
        <div class="spinner"></div>
        <span>Đang dịch...</span>
      </div>
    `;
  }

  if (copyBtn) {
    copyBtn.style.display = 'none';
  }

  if (originalDiv) {
    originalDiv.textContent = '';
  }

  // Clear stored data
  delete translateOverlay.dataset.translation;
}

// Reset only result area
function resetResultArea() {
  if (!translateOverlay) return;

  const resultDiv = translateOverlay.querySelector('.translate-result');
  const copyBtn = translateOverlay.querySelector('.translate-copy');

  if (resultDiv) {
    resultDiv.innerHTML = `
      <div class="translate-loading">
        <div class="spinner"></div>
        <span>Đang dịch...</span>
      </div>
    `;
  }

  if (copyBtn) {
    copyBtn.style.display = 'none';
  }

  // Clear stored data
  delete translateOverlay.dataset.translation;
}

// Smart positioning for overlay with viewport awareness
function positionOverlaySmart() {
  if (!translateOverlay || !translateIcon) {
    // Fallback positioning
    translateOverlay.style.left = '50px';
    translateOverlay.style.top = '50px';
    return;
  }

  const iconRect = translateIcon.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
  const scrollY = window.pageYOffset || document.documentElement.scrollTop;

  // Overlay dimensions (estimate if not rendered yet)
  const overlayWidth = 350; // Approximate width based on CSS min-width + padding
  const overlayHeight = 150; // Approximate height
  const margin = 20;

  // Try different positions in priority order
  const positions = [
    {
      name: 'bottom-right',
      x: iconRect.right + scrollX + 10,
      y: iconRect.bottom + scrollY + 10
    },
    {
      name: 'bottom-left',
      x: iconRect.left + scrollX - overlayWidth - 10,
      y: iconRect.bottom + scrollY + 10
    },
    {
      name: 'top-right',
      x: iconRect.right + scrollX + 10,
      y: iconRect.top + scrollY - overlayHeight - 10
    },
    {
      name: 'top-left',
      x: iconRect.left + scrollX - overlayWidth - 10,
      y: iconRect.top + scrollY - overlayHeight - 10
    },
    {
      name: 'bottom-center',
      x: iconRect.left + scrollX + (iconRect.width - overlayWidth) / 2,
      y: iconRect.bottom + scrollY + 10
    }
  ];

  // Find the best position that fits in viewport
  let bestPosition = null;

  for (const pos of positions) {
    const fitsHorizontally = pos.x >= scrollX + margin &&
      pos.x + overlayWidth <= scrollX + viewportWidth - margin;
    const fitsVertically = pos.y >= scrollY + margin &&
      pos.y + overlayHeight <= scrollY + viewportHeight - margin;

    if (fitsHorizontally && fitsVertically) {
      bestPosition = pos;
      break;
    }
  }

  // If no perfect fit, constrain to viewport
  if (!bestPosition) {
    let x = iconRect.right + scrollX + 10;
    let y = iconRect.bottom + scrollY + 10;

    // Constrain horizontally
    if (x + overlayWidth > scrollX + viewportWidth - margin) {
      x = scrollX + viewportWidth - overlayWidth - margin;
    }
    if (x < scrollX + margin) {
      x = scrollX + margin;
    }

    // Constrain vertically  
    if (y + overlayHeight > scrollY + viewportHeight - margin) {
      y = iconRect.top + scrollY - overlayHeight - 10;
      if (y < scrollY + margin) {
        y = scrollY + margin;
      }
    }

    bestPosition = { name: 'constrained', x, y };
  }

  translateOverlay.style.left = `${Math.round(bestPosition.x)}px`;
  translateOverlay.style.top = `${Math.round(bestPosition.y)}px`;
}

// Smart positioning for overlay
function positionOverlay() {
  if (!translateOverlay) return;

  // Get selection range for better positioning
  const selection = window.getSelection();
  let targetRect;

  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    targetRect = range.getBoundingClientRect();
  } else if (translateIcon) {
    targetRect = translateIcon.getBoundingClientRect();
  } else {
    // Fallback to center
    translateOverlay.style.left = '50px';
    translateOverlay.style.top = '50px';
    return;
  }

  const overlayRect = translateOverlay.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
  const scrollY = window.pageYOffset || document.documentElement.scrollTop;

  // Check if overlay has valid dimensions
  if (overlayRect.width === 0 || overlayRect.height === 0) {
    translateOverlay.style.left = `${targetRect.right + scrollX + 10}px`;
    translateOverlay.style.top = `${targetRect.bottom + scrollY + 10}px`;
    return;
  }

  // Smart positioning priorities: bottom-right -> bottom-left -> top-right -> top-left
  const positions = [
    {
      name: 'bottom-right',
      x: targetRect.right + scrollX + 10,
      y: targetRect.bottom + scrollY + 10
    },
    {
      name: 'bottom-left',
      x: targetRect.left + scrollX - overlayRect.width - 10,
      y: targetRect.bottom + scrollY + 10
    },
    {
      name: 'top-right',
      x: targetRect.right + scrollX + 10,
      y: targetRect.top + scrollY - overlayRect.height - 10
    },
    {
      name: 'top-left',
      x: targetRect.left + scrollX - overlayRect.width - 10,
      y: targetRect.top + scrollY - overlayRect.height - 10
    },
    {
      name: 'bottom-center',
      x: targetRect.left + scrollX + (targetRect.width - overlayRect.width) / 2,
      y: targetRect.bottom + scrollY + 10
    },
    {
      name: 'top-center',
      x: targetRect.left + scrollX + (targetRect.width - overlayRect.width) / 2,
      y: targetRect.top + scrollY - overlayRect.height - 10
    }
  ];

  // Find best position that fits in viewport
  let bestPosition = null;
  const margin = 20;

  for (const pos of positions) {
    const fitsHorizontally = pos.x >= margin && pos.x + overlayRect.width <= viewportWidth - margin;
    const fitsVertically = pos.y >= scrollY + margin && pos.y + overlayRect.height <= scrollY + viewportHeight - margin;

    if (fitsHorizontally && fitsVertically) {
      bestPosition = pos;
      break;
    }
  }

  // If no perfect fit, use constrained positioning
  if (!bestPosition) {
    bestPosition = constrainToViewport(targetRect, overlayRect, scrollX, scrollY, viewportWidth, viewportHeight);
  }

  translateOverlay.style.left = `${Math.round(bestPosition.x)}px`;
  translateOverlay.style.top = `${Math.round(bestPosition.y)}px`;
}

// Constrain overlay to viewport when no perfect position exists
function constrainToViewport(targetRect, overlayRect, scrollX, scrollY, viewportWidth, viewportHeight) {
  const margin = 20;

  // Start with preferred position (bottom-right of selection)
  let x = targetRect.right + scrollX + 10;
  let y = targetRect.bottom + scrollY + 10;

  // Constrain horizontally
  if (x + overlayRect.width > viewportWidth - margin) {
    x = viewportWidth - overlayRect.width - margin;
  }
  if (x < scrollX + margin) {
    x = scrollX + margin;
  }

  // Constrain vertically
  if (y + overlayRect.height > scrollY + viewportHeight - margin) {
    // Try above the selection
    y = targetRect.top + scrollY - overlayRect.height - 10;

    // If still doesn't fit, constrain to viewport
    if (y < scrollY + margin) {
      y = scrollY + margin;
    }
  }

  return {
    name: 'constrained',
    x: x,
    y: y
  };
}

// Setup only resize repositioning (no scroll tracking)
function setupResizeRepositioning() {
  // Clean up existing handler
  cleanupRepositioning();

  // Create new handler for resize only
  repositionHandler = () => {
    if (translateOverlay && translateOverlay.style.display === 'block') {
      // Use smart repositioning on resize
      positionOverlaySmart();
    }
  };

  // Add only resize listener (removed scroll listener)
  window.addEventListener('resize', repositionHandler, { passive: true });
}

// Cleanup repositioning listeners
function cleanupRepositioning() {
  if (repositionHandler) {
    window.removeEventListener('resize', repositionHandler);
    // Removed scroll listener cleanup since we don't add it anymore
    repositionHandler = null;
  }
}


// Copy translation to clipboard
async function copyTranslation() {
  const translation = translateOverlay.dataset.translation;
  if (!translation) return;

  try {
    await navigator.clipboard.writeText(translation);

    // Show feedback
    const copyBtn = translateOverlay.querySelector('.translate-copy');
    const originalTitle = copyBtn.title;
    copyBtn.title = 'Đã sao chép!';
    copyBtn.style.color = '#4caf50';

    setTimeout(() => {
      copyBtn.title = originalTitle;
      copyBtn.style.color = '';
    }, 1500);

  } catch (error) {
    console.warn('Copy failed:', error);
    // Fallback for older browsers
    const textArea = document.createElement('textarea');
    textArea.value = translation;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
  }
}

// Handle escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    hideTranslateIcon();
    hideTranslateOverlay();
  }

  if (e.ctrlKey && e.shiftKey && e.key === 'T') {
    e.preventDefault();
    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (text) {
      selectedText = text;
      handleTranslateClick();
    }
  }
});