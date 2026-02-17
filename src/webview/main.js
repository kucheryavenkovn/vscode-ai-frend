const vscode = acquireVsCodeApi();
const chatHistory = document.getElementById('chat-history');
const messageInput = document.getElementById('message-input');
const sendButton = document.getElementById('send-button');
const newChatButton = document.getElementById('new-chat-button');
const deleteChatButton = document.getElementById('delete-chat-button');
const saveAllChatsButton = document.getElementById('save-all-chats-button');
const loadAllChatsButton = document.getElementById('load-all-chats-button');
const saveCurrentChatButton = document.getElementById('save-current-chat-button');
const loadCurrentChatButton = document.getElementById('load-current-chat-button');
const deleteAllChatsButton = document.getElementById('delete-all-chats-button');
const connectionButton = document.getElementById('connection-button');
const chatSelector = document.getElementById('chat-selector');
const chatMenuButton = document.getElementById('chat-menu-button');
const dropdownContent = document.getElementById('dropdown-content');
const connectionIndicator = document.getElementById('connection-indicator');
const connectionText = document.getElementById('connection-text');
const selectionContext = document.getElementById('selection-context');

let selectionContextText = '';

let currentChatId = 'default';
let isConnected = false;

function addMessage(text, isUser) {
    const messageElement = document.createElement('div');
    messageElement.classList.add('message');
    messageElement.classList.add(isUser ? 'user-message' : 'bot-message');
    messageElement.textContent = text;
    chatHistory.appendChild(messageElement);
    chatHistory.scrollTop = chatHistory.scrollHeight;
}

function clearChatHistory() {
    chatHistory.innerHTML = '';
}

function updateChatSelector(chatList) {
    chatSelector.innerHTML = '';

    chatList.forEach(chat => {
        const option = document.createElement('option');
        option.value = chat.id;
        option.textContent = chat.name;
        chatSelector.appendChild(option);
    });

    chatSelector.value = currentChatId;
}

function createNewChat() {
    const newChatId = 'chat_' + Date.now();
    const chatName = 'Chat ' + (chatSelector.options.length + 1);
    const option = document.createElement('option');
    option.value = newChatId;
    option.textContent = chatName;
    chatSelector.appendChild(option);
    chatSelector.value = newChatId;
    currentChatId = newChatId;
    clearChatHistory();

    vscode.postMessage({
        command: 'newChat',
        chatId: newChatId,
        chatName: chatName
    });

    dropdownContent.classList.remove('show');

    messageInput.focus();
}

function deleteCurrentChat() {
    if (currentChatId === 'default') {
        alert('Cannot delete the default chat.');
        return;
    }

    vscode.postMessage({
        command: 'confirmDeleteChat',
        chatId: currentChatId
    });

    dropdownContent.classList.remove('show');
}

function saveAllChatsToFile() {
    vscode.postMessage({
        command: 'saveChatToFile'
    });

    dropdownContent.classList.remove('show');
}

function loadAllChatsFromFile() {
    vscode.postMessage({
        command: 'loadChatFromFile'
    });

    dropdownContent.classList.remove('show');
}

function saveCurrentChatToFile() {
    vscode.postMessage({
        command: 'saveCurrentChatToFile',
        chatId: currentChatId
    });

    dropdownContent.classList.remove('show');
}

function loadCurrentChatFromFile() {
    vscode.postMessage({
        command: 'loadCurrentChatFromFile'
    });

    dropdownContent.classList.remove('show');
}

function deleteAllChats() {
    vscode.postMessage({
        command: 'deleteAllChats'
    });

    dropdownContent.classList.remove('show');
}

function toggleConnection() {
    vscode.postMessage({
        command: 'toggleConnection'
    });

    dropdownContent.classList.remove('show');
}

function sendMessage() {
    const userInput = messageInput.value;
    let messageToSend = userInput;

    if (selectionContextText) {
        const newline = '\n';
        const codeBlock = '```' + newline + selectionContextText + newline + '```';
        messageToSend = userInput.trim() ? (codeBlock + newline + newline + userInput) : codeBlock;
    }

    const trimmedMessage = messageToSend.trim();
    if (trimmedMessage) {
        addMessage(trimmedMessage, true);

        vscode.postMessage({
            command: 'sendMessage',
            chatId: currentChatId,
            text: trimmedMessage
        });

        messageInput.value = '';
        messageInput.style.height = 'auto';
        selectionContext.textContent = '';
        selectionContext.style.display = 'none';
        selectionContextText = '';
    }
}

sendButton.addEventListener('click', sendMessage);

newChatButton.addEventListener('click', createNewChat);

deleteChatButton.addEventListener('click', deleteCurrentChat);

saveAllChatsButton.addEventListener('click', saveAllChatsToFile);

loadAllChatsButton.addEventListener('click', loadAllChatsFromFile);

saveCurrentChatButton.addEventListener('click', saveCurrentChatToFile);

loadCurrentChatButton.addEventListener('click', loadCurrentChatFromFile);

deleteAllChatsButton.addEventListener('click', deleteAllChats);

connectionButton.addEventListener('click', toggleConnection);

chatSelector.addEventListener('change', function() {
    currentChatId = this.value;
    vscode.postMessage({
        command: 'switchChat',
        chatId: currentChatId
    });
});

chatMenuButton.addEventListener('click', function() {
    dropdownContent.classList.toggle('show');
});

window.addEventListener('click', function(event) {
    if (!event.target.matches('#chat-menu-button')) {
        const dropdowns = document.getElementsByClassName('dropdown-content');
        for (let i = 0; i < dropdowns.length; i++) {
            const openDropdown = dropdowns[i];
            if (openDropdown.classList.contains('show')) {
                openDropdown.classList.remove('show');
            }
        }
    }
});

messageInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

messageInput.addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 200) + 'px';
});

function insertTextToInput(text) {
    const input = document.getElementById('message-input');
    if (input) {
        const start = input.selectionStart || input.value.length;
        const end = input.selectionEnd || input.value.length;

        const before = input.value.substring(0, start);
        const after = input.value.substring(end);

        input.value = before + text + after;

        const newCursorPos = start + text.length;
        input.setSelectionRange(newCursorPos, newCursorPos);

        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 200) + 'px';

        input.focus();
    }
}

window.addEventListener('message', event => {
    const message = event.data;
    switch (message.command) {
        case 'displayResponse':
            addMessage(message.text, false);
            break;
        case 'loadChatHistory':
            clearChatHistory();
            if (message.history && message.history.length > 0) {
                message.history.forEach(msg => {
                    addMessage(msg.text, msg.isUser);
                });
            }
            break;
        case 'updateChatList':
            updateChatSelector(message.chats);
            break;
        case 'switchChat':
            chatSelector.value = message.chatId;
            currentChatId = message.chatId;
            break;
        case 'updateConnectionStatus':
            isConnected = message.isConnected;
            connectionIndicator.className = 'connection-indicator';
            if (isConnected) {
                connectionIndicator.classList.add('connected');
                connectionButton.textContent = 'Disconnect';
                connectionText.textContent = 'Connected';
            } else {
                connectionIndicator.classList.add('disconnected');
                connectionButton.textContent = 'Connect';
                connectionText.textContent = 'Disconnected';
            }
            break;
        case 'insertTextToInput':
            insertTextToInput(message.text);
            break;
        case 'updateSelectionContext':
            selectionContext.textContent = message.lineInfo;
            selectionContext.style.display = 'block';
            selectionContextText = message.text;
            break;
        case 'clearSelectionContext':
            selectionContext.textContent = '';
            selectionContext.style.display = 'none';
            selectionContextText = '';
            break;
    }
});

setTimeout(() => {
    if (!isConnected) {
        connectionText.textContent = 'Disconnected';
        connectionIndicator.className = 'connection-indicator disconnected';
        connectionButton.textContent = 'Connect';
    }
}, 2000);
