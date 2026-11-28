# wechat-ai-bot-template

一个简洁、好读的微信 / 企业微信 AI 机器人模板。消息通过回调进来，由任意兼容 OpenAI 接口的大模型生成回答，再通过 [WeChatAPI Labs](https://wechatapilabs.com/zh/solutions/ai-bot/) 接口发回去。单文件、零依赖，Node.js 18 以上即可运行。

## 工作流程

```
用户发消息 ──> WeChatAPI Labs ──回调──> bot.js ──> 大模型（/chat/completions）
                                           │
聊天里收到回复 <── POST /v1/message/send_text <──┘
```

- 每个回调都校验 `X-Signature` 签名，并立即返回 HTTP 200。
- 私聊直接回复；群聊只在机器人被 @ 时回复，并 @ 回提问的人。
- 每个会话在内存里保留最近几轮对话，追问也能接上。
- 同一个 `msg_id` 重复推送时自动忽略（回调超时会重试）。
- 支持 OpenAI、Azure OpenAI、DeepSeek、通义千问、Kimi、本地 Ollama 或 vLLM，以及任何兼容 `/chat/completions` 的接口。

## 运行

```bash
git clone https://github.com/wechatapilabs/wechat-ai-bot-template
cd wechat-ai-bot-template
cp .env.example .env      # 填写你的密钥
node --env-file=.env bot.js
```

1. 在 [WeChatAPI Labs](https://wechatapilabs.com/zh/contact/) 申请 API Key、回调密钥和测试账号。
2. 给机器人一个公网 HTTPS 地址（服务器，或测试时用 `cloudflared tunnel` / `ngrok`）。
3. 在控制台把回调地址设为 `https://你的域名/webhook`。
4. 给机器人账号发一条消息试试。

## 配置项

| 变量 | 作用 |
| --- | --- |
| `WECHATAPI_KEY` / `WEBHOOK_SECRET` | WeChatAPI Labs 的 API Key 和回调密钥 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 任意兼容 OpenAI 的接口，比如 `https://api.deepseek.com/v1` 配 `deepseek-chat` |
| `SYSTEM_PROMPT` | 机器人的系统提示词：语气、回答范围、什么时候转人工 |
| `HISTORY_TURNS` | 每个会话保留的对话轮数（默认 6） |
| `BOT_NAME` | 机器人账号的名字，用来去掉群消息开头的 @ |

## 可以继续扩展的方向

- 基于自己的文档回答：从向量库检索最相关的几段内容，放进提示词。
- 转人工：模型回复里出现 `[HANDOFF]` 之类的标记时，把会话转给客服。
- 运行多个实例时，把对话历史存到 Redis 或 SQLite。
- 按用户限流，控制大模型成本。

提示词设计、群聊礼仪和上线细节，见 [AI 机器人接入方案](https://wechatapilabs.com/zh/solutions/ai-bot/)。

模板只用到了接收消息回调和发送文本两个接口。完整版 API 还支持图片、文件、语音、小程序卡片等消息类型，以及群管理、客户管理和多账号托管，可以让机器人发图片、拉人进群、给客户打标签。完整接口文档请到官网[联系我们](https://wechatapilabs.com/zh/contact/)获取。

## 做一个守规矩的机器人

只回复主动发消息或 @ 机器人的人，告诉用户对方是 AI，不要主动群发。发垃圾消息的账号会被平台限制。

## 测试

```bash
node --test
```

## 许可证

MIT
