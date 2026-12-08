# My AI Chatbot

A modern, responsive AI Chatbot web application styled in a soft **pink and white** theme, powered by **Node.js**, **Express**, and the official **Google Gemini API (`@google/genai`)** JavaScript SDK.

## Features

- **Pink & White Modern UI**: Soft blush gradients, crisp white surfaces, rounded chat bubbles, and subtle micro-animations.
- **Intelligent Gemini Responses**: Connects securely to Google Gemini (`gemini-2.5-flash` by default) through the Node.js backend.
- **Multi-turn Conversations**: Keeps conversation context across messages until you clear the chat.
- **Responsive Layout**: Works smoothly on both desktop/laptop screens and mobile devices.
- **Smooth UX**:
  - User messages aligned on the right, AI responses on the left.
  - Animated typing/loading indicator while Gemini generates a reply.
  - Press **Enter** to send (`Shift + Enter` for a new line).
  - **Clear Chat** button to reset the conversation back to the welcome screen.
  - Friendly error messages for missing/invalid keys, network issues, or rate limits.
- **API Key Security**: Your `GEMINI_API_KEY` stays strictly in `.env` on the backend and is never exposed to frontend JavaScript.

## Project Structure

```text
my-ai-chatbot/
├── public/
│   ├── index.html      # Chatbot UI markup
│   ├── style.css       # Pink & white responsive styling
│   └── script.js       # Frontend chat logic & API calls
├── .env                # Local environment variables (ignored by git)
├── .env.example        # Template environment file (safe to commit)
├── .gitignore          # Excludes node_modules and .env
├── package.json        # Dependencies and scripts
├── README.md           # Project documentation
└── server.js           # Express server & @google/genai integration
```

## Prerequisites

- **Node.js** v18 or higher (`node -v`)
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)

## How to Run Locally

1. **Open the project folder**:
   ```bash
   cd my-ai-chatbot
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure your API key**:
   - Open `.env` (or copy `.env.example` to `.env`).
   - Replace `your_gemini_api_key_here` with your real Gemini API key:
     ```env
     GEMINI_API_KEY=your_actual_api_key_here
     GEMINI_MODEL=gemini-2.5-flash
     PORT=3000
     ```

4. **Start the server**:
   ```bash
   npm start
   ```

5. **Open in your browser**:
   Visit [http://localhost:3000](http://localhost:3000) and start chatting!
