const chatMessagesEl = document.getElementById('chatMessages');
const chatFormEl = document.getElementById('chatForm');
const messageInputEl = document.getElementById('messageInput');
const sendBtnEl = document.getElementById('sendBtn');
const clearChatBtnEl = document.getElementById('clearChatBtn');
const statusIndicatorEl = document.getElementById('statusIndicator');
const statusTextEl = document.getElementById('statusText');
const errorBannerEl = document.getElementById('errorBanner');
const errorBannerTextEl = document.getElementById('errorBannerText');
const dismissErrorBtnEl = document.getElementById('dismissErrorBtn');

const STARTER_PROMPTS = [
  'Explain quantum computing in simple words',
  'Write a warm thank-you note',
  'Give me 5 creative weekend ideas',
  'Help me learn JavaScript promises'
];

let conversationHistory = [];
let isWaitingForReply = false;
let loadingRowEl = null;

function formatTime(date = new Date()) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Converts basic markdown (code blocks, inline code, bold, italic, lists)
 * into safe HTML after escaping raw characters.
 */
function renderSafeMarkdown(rawText) {
  const codeBlocks = [];
  const withPlaceholders = rawText.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (_match, code) => {
    const token = `@@CODEBLOCK_${codeBlocks.length}@@`;
    codeBlocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return token;
  });

  const escaped = escapeHtml(withPlaceholders);

  const inlineFormatted = escaped
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  const lines = inlineFormatted.split(/\r?\n/);
  const htmlParts = [];
  let listType = null;

  const closeList = () => {
    if (listType) {
      htmlParts.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^@@CODEBLOCK_\d+@@$/.test(trimmed)) {
      closeList();
      htmlParts.push(trimmed);
      continue;
    }

    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        htmlParts.push('<ul>');
      }
      htmlParts.push(`<li>${bulletMatch[1]}</li>`);
      continue;
    }

    const orderedMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        htmlParts.push('<ol>');
      }
      htmlParts.push(`<li>${orderedMatch[1]}</li>`);
      continue;
    }

    closeList();
    if (trimmed) {
      htmlParts.push(`<p>${line}</p>`);
    }
  }

  closeList();

  let finalHtml = htmlParts.join('');
  codeBlocks.forEach((block, index) => {
    finalHtml = finalHtml.replace(`@@CODEBLOCK_${index}@@`, block);
  });

  return finalHtml || `<p>${escaped}</p>`;
}

function createBotAvatarElement() {
  const avatar = document.createElement('div');
  avatar.className = 'bot-avatar bot-avatar-sm';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
    </svg>
  `;
  return avatar;
}

function scrollToBottom() {
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function setStatus(state, text) {
  statusIndicatorEl.classList.remove('is-busy', 'is-warning');
  if (state === 'busy') {
    statusIndicatorEl.classList.add('is-busy');
  } else if (state === 'warning') {
    statusIndicatorEl.classList.add('is-warning');
  }
  statusTextEl.textContent = text;
}

function showErrorBanner(message) {
  errorBannerTextEl.textContent = message;
  errorBannerEl.hidden = false;
}

function hideErrorBanner() {
  errorBannerEl.hidden = true;
  errorBannerTextEl.textContent = '';
}

function updateSendButtonState() {
  const hasText = messageInputEl.value.trim().length > 0;
  sendBtnEl.disabled = isWaitingForReply || !hasText;
}

function autoResizeInput() {
  messageInputEl.style.height = 'auto';
  messageInputEl.style.height = `${Math.min(messageInputEl.scrollHeight, 140)}px`;
}

function appendUserMessage(text) {
  const row = document.createElement('div');
  row.className = 'message-row user';

  const wrap = document.createElement('div');
  wrap.className = 'message-content-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;

  const meta = document.createElement('span');
  meta.className = 'message-meta';
  meta.textContent = `You \u2022 ${formatTime()}`;

  wrap.append(bubble, meta);
  row.appendChild(wrap);
  chatMessagesEl.appendChild(row);
  scrollToBottom();
}

function appendAssistantMessage(text, { isError = false, retryMessage = null } = {}) {
  const row = document.createElement('div');
  row.className = `message-row assistant${isError ? ' is-error' : ''}`;

  const wrap = document.createElement('div');
  wrap.className = 'message-content-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  if (isError) {
    const p = document.createElement('p');
    p.textContent = text;
    bubble.appendChild(p);

    if (retryMessage) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'retry-btn';
      retryBtn.textContent = 'Try again';
      retryBtn.addEventListener('click', () => {
        row.remove();
        sendQuestion(retryMessage, { appendUser: false });
      });
      bubble.appendChild(retryBtn);
    }
  } else {
    bubble.innerHTML = renderSafeMarkdown(text);
  }

  const meta = document.createElement('span');
  meta.className = 'message-meta';
  meta.textContent = `My AI Chatbot \u2022 ${formatTime()}`;

  wrap.append(bubble, meta);
  row.append(createBotAvatarElement(), wrap);
  chatMessagesEl.appendChild(row);
  scrollToBottom();
}

function showWelcomeMessage() {
  const row = document.createElement('div');
  row.className = 'message-row assistant';

  const wrap = document.createElement('div');
  wrap.className = 'message-content-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const badge = document.createElement('div');
  badge.className = 'welcome-badge';
  badge.textContent = 'Welcome to My AI Chatbot';

  const title = document.createElement('h2');
  title.className = 'welcome-title';
  title.textContent = 'Hi there! How can I help you today?';

  const copy = document.createElement('p');
  copy.className = 'welcome-copy';
  copy.textContent =
    'Ask me anything — from brainstorming and writing to coding help and quick explanations. Pick a prompt below or type your own message!';

  const chipsWrap = document.createElement('div');
  chipsWrap.className = 'starter-chips';

  STARTER_PROMPTS.forEach((promptText) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip-btn';
    chip.textContent = promptText;
    chip.addEventListener('click', () => {
      if (isWaitingForReply) {
        return;
      }
      sendQuestion(promptText);
    });
    chipsWrap.appendChild(chip);
  });

  bubble.append(badge, title, copy, chipsWrap);

  const meta = document.createElement('span');
  meta.className = 'message-meta';
  meta.textContent = `My AI Chatbot \u2022 ${formatTime()}`;

  wrap.append(bubble, meta);
  row.append(createBotAvatarElement(), wrap);
  chatMessagesEl.appendChild(row);
  scrollToBottom();
}

function showLoadingIndicator() {
  if (loadingRowEl) {
    return;
  }

  const row = document.createElement('div');
  row.className = 'message-row assistant';
  row.setAttribute('aria-label', 'AI is typing');

  const wrap = document.createElement('div');
  wrap.className = 'message-content-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'bubble typing-bubble';
  bubble.innerHTML = `
    <span class="typing-dot"></span>
    <span class="typing-dot"></span>
    <span class="typing-dot"></span>
  `;

  wrap.appendChild(bubble);
  row.append(createBotAvatarElement(), wrap);
  loadingRowEl = row;
  chatMessagesEl.appendChild(row);
  scrollToBottom();
}

function removeLoadingIndicator() {
  if (loadingRowEl) {
    loadingRowEl.remove();
    loadingRowEl = null;
  }
}

async function sendQuestion(rawText, { appendUser = true } = {}) {
  const text = rawText.trim();
  if (!text) {
    showErrorBanner('Please type a question before sending.');
    return;
  }

  if (isWaitingForReply) {
    return;
  }

  hideErrorBanner();

  if (appendUser) {
    appendUserMessage(text);
    messageInputEl.value = '';
    autoResizeInput();
  }

  isWaitingForReply = true;
  updateSendButtonState();
  setStatus('busy', 'Thinking...');
  showLoadingIndicator();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: text,
        history: conversationHistory
      })
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    removeLoadingIndicator();

    if (!response.ok) {
      const friendlyMessage =
        data?.error || 'Unable to get a response right now. Please try again.';
      appendAssistantMessage(friendlyMessage, {
        isError: true,
        retryMessage: text
      });
      setStatus('warning', 'Action needed');
      return;
    }

    const reply = data?.reply?.trim();
    if (!reply) {
      appendAssistantMessage('Received an empty response. Please try asking again.', {
        isError: true,
        retryMessage: text
      });
      setStatus('online', 'Online \u2022 Ready to help');
      return;
    }

    conversationHistory.push(
      { role: 'user', text },
      { role: 'model', text: reply }
    );

    appendAssistantMessage(reply);
    setStatus('online', 'Online \u2022 Ready to help');
  } catch {
    removeLoadingIndicator();
    appendAssistantMessage(
      'Could not connect to the server. Make sure the Node.js server is running and try again.',
      {
        isError: true,
        retryMessage: text
      }
    );
    setStatus('warning', 'Connection issue');
  } finally {
    isWaitingForReply = false;
    updateSendButtonState();
    messageInputEl.focus();
  }
}

function clearChat() {
  removeLoadingIndicator();
  conversationHistory = [];
  isWaitingForReply = false;
  hideErrorBanner();
  chatMessagesEl.innerHTML = '';
  showWelcomeMessage();
  setStatus('online', 'Online \u2022 Ready to help');
  updateSendButtonState();
  messageInputEl.focus();
}

async function checkServerHealth() {
  try {
    const response = await fetch('/api/health');
    if (!response.ok) {
      return;
    }
    const data = await response.json();
    if (data && data.configured === false) {
      setStatus('warning', 'Add GEMINI_API_KEY in .env');
      showErrorBanner(
        'Setup reminder: Add your GEMINI_API_KEY to the .env file and restart the server to start chatting.'
      );
    }
  } catch {
    // Ignore on initial load if opened without server
  }
}

chatFormEl.addEventListener('submit', (event) => {
  event.preventDefault();
  sendQuestion(messageInputEl.value);
});

messageInputEl.addEventListener('input', () => {
  autoResizeInput();
  updateSendButtonState();
  if (!errorBannerEl.hidden) {
    hideErrorBanner();
  }
});

messageInputEl.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!isWaitingForReply && messageInputEl.value.trim()) {
      sendQuestion(messageInputEl.value);
    }
  }
});

clearChatBtnEl.addEventListener('click', clearChat);
dismissErrorBtnEl.addEventListener('click', hideErrorBanner);

showWelcomeMessage();
updateSendButtonState();
checkServerHealth();
