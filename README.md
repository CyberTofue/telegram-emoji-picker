# Chat Template

https://github.com/user-attachments/assets/864ca10c-be94-4c45-8e98-a71bff7a0042

A high-performance AI chatbot template built with [Expo](https://expo.dev) and [Expo Router](https://docs.expo.dev/router/introduction/). Ships with iOS 26 Liquid Glass support, a responsive web UI, and runs on iOS, Android, and web from a single codebase.

## Features

- **Liquid Glass** -- glassmorphic prompt composer, navigation bars, and toolbar buttons on iOS 26 via `expo-glass-effect`
- **Web-first sidebar** -- collapsible sidebar with Radix context menus, dropdown menus, and tooltips for a desktop-grade web experience
- **Streaming messages** with throttled ~30fps updates, markdown rendering (code blocks, tables, inline formatting), and shimmer loading states
- **Platform-adaptive layouts** -- native gesture-driven drawer on iOS/Android, sidebar + inset content panel on web
- **Dark mode** -- automatic light/dark theme using OKLCH design tokens in Tailwind CSS v4
- **Native UI controls** -- SwiftUI model picker menu, toolbar buttons, and haptic feedback on iOS
- **Keyboard-aware** -- prompt input stays above the keyboard with `react-native-keyboard-controller`
- **Virtualized chat** -- performant scrolling with `@legendapp/list` and Reanimated-powered scroll-to-bottom button

## Tech Stack

| Layer      | Technology                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Framework  | Expo SDK 55, React Native 0.83, React 19                                                                                |
| Navigation | Expo Router (file-based) with typed routes, [Legend List](https://legendapp.com/open-source/list/) for virtualized chat |
| Styling    | Tailwind CSS v4 via [Uniwind](https://uniwind.dev/) + `tailwind-merge`                                                  |
| Native UI  | `@expo/ui` (SwiftUI), `expo-symbols`, `expo-haptics`, `expo-glass-effect`                                               |
| Web UI     | Radix UI (context menu, dropdown menu, tooltips), Lucide icons                                                          |
| Markdown   | Custom AST renderer with `mdast-util-from-markdown` + `react-syntax-highlighter`                                        |
| Animations | `react-native-reanimated`, `react-native-gesture-handler`                                                               |

## Getting Started

### Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable              | Description                                                                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`   | Your [Anthropic API key](https://console.anthropic.com/settings/keys). Used by the server-side chat API route (`app/api/chat+api.ts`) via `@ai-sdk/anthropic`. |
| `EXPO_PUBLIC_MOCK_AI` | Set to `1` to use mock streaming responses instead of calling the agent API. Useful for UI development without credentials.                                    |
| `EXPO_PUBLIC_VORTEX_API_BASE` | Base URL of the Vortex agent API, e.g. `https://your-public-api.example.com`.                                                                        |
| `EXPO_PUBLIC_VORTEX_API_TOKEN` | Bearer token sent with every `/v1` request.                                                                                                         |
| `EXPO_PUBLIC_VORTEX_USER_ID` | User id that scopes history, Agent PCs, files and triggers. Defaults to `1`.                                                                          |

### Agent API

The chat screen talks to the Vortex agent API described in `AGENT_USAGE.md` through
[`src/lib/vortex.ts`](src/lib/vortex.ts):

- Agents are listed with `GET /v1/agents`, with create, detail, update, and delete requests using
  `POST /v1/agents`, `GET`/`PATCH`/`DELETE /v1/agents/{id}`. The sidebar groups conversations by
  agent using `GET /v1/agents/{id}/conversations`; newly created conversations are registered with
  their selected agent.
- Agent prompt bubbles use a shared white-and-black theme. Non-main agents receive a random avatar
  body variant that is persisted locally; add future variants in `src/lib/agent-body.ts` and
  `src/components/agent-avatar.tsx`.
- `useVortexChat` registers a persisted conversation id, loads server-side history, streams turns
  over SSE, and appends any `connect_urls` or `attachments` the turn returns. New empty chats
  request a real server-generated welcome turn; its app-generated bootstrap prompt is hidden from
  the transcript, and the conversation remains reusable until the user sends a message.
- `useAgentPc` polls `GET /v1/agents/{id}/agent-pc`. The live-screen button only mounts while the
  selected agent's desktop is running; `agent-screen` resolves its VNC `viewer_url` and hands it to
  the system browser (the API exposes live video only). Agent PC controls and files are scoped to
  the agent.
- Rate limits (429 with `Retry-After`) and transient 502s are retried once; every other documented
  status is surfaced as an error.
- The active conversation keeps `GET /v1/conversations/{conversation_id}/events` open as SSE for
  completed trigger runs, resumes with `Last-Event-ID`, and appends replies to that conversation.
  Replies update the transcript while the app is open; local notifications are only shown when the
  app is in the background (or the browser tab is hidden/unfocused). OS delivery while the app is
  suspended or terminated still requires server push. Native notification icons are app-wide;
  Expo Notifications does not expose a per-notification agent icon.
- Development builds persist up to 300 sanitized event and notification diagnostics. Open
  **Settings → Diagnostics** to refresh, clear, view, or share/copy them; message text and
  credentials are excluded.

With `EXPO_PUBLIC_MOCK_AI=0` and the three `EXPO_PUBLIC_VORTEX_*` values set, the app uses the real
agent; with `1` it uses offline mock replies.

### Install & Run

```bash
# Install dependencies
bun install

# Start the dev server
bun start

# Run on a specific platform
bun run ios
bun run android
bun run web
```

> Requires [Bun](https://bun.sh) and the [Expo CLI](https://docs.expo.dev/get-started/installation/). For iOS, you'll need Xcode and a simulator or device.

## Customization

### Theme

Edit `global.css` to change the design tokens. Colors use OKLCH for perceptual uniformity across light and dark modes. The `@theme` block maps CSS variables to Tailwind classes:

```css
--app-background  ->  bg-background
--app-foreground  ->  text-foreground
--app-muted       ->  bg-muted
--app-border      ->  border-border
/* etc. */
```

### Chat Backend

The template ships with mock streaming responses in `app/index.tsx`. Replace `mockStreamResponse` with your API integration -- the streaming architecture (`createStreamingStore` + throttled token callback) is ready for real LLM APIs.

### Database

I recommend using Convex, which you can setup in a single command:

```
npx eas-cli@latest integrations:convex:connect
```

Pair this with [better-auth](https://labs.convex.dev/better-auth/framework-guides/expo) for authentication. Convex also has support for Expo Notifications: [Learn more](https://www.convex.dev/components/push-notifications).

## License

This template was made for https://agent.expo.dev and is made freely available under the MIT license.
