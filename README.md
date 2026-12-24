# ZYPhor Salas v2

Reconstrução em Node.js 20+ e Discord.js 14.25.1.

## Variáveis na hospedagem
- DISCORD_TOKEN
- DISCORD_CLIENT_ID
- NIX_API_TOKEN
- OWNER_ID (padrão: 1533306874513068093)
- A4THERPAY_API_KEY
- A4THERPAY_WEBHOOK_SECRET
- PORT (porta HTTP pública, padrão 3000)

Webhook A4therPay: `https://SEU-DOMINIO/webhooks/a4therpay` (evento `charge.paid`). Nunca envie tokens ao GitHub ou ao chat.

Instalar: `npm install`; iniciar: `npm start`.

A branch é uma reconstrução em andamento. Antes de produção, testar contratos reais da Nix, webhook A4therPay, permissões e atribuição de cargos.
