# ZYPhor Salas

Bot Discord para consultar modos cadastrados e registrar dados de salas na API ZYPhor Salas.

## Requisitos

- Node.js 20 ou superior.
- Aplicação/bot criado no Discord Developer Portal.
- ZYPhor Salas API publicada e acessível pelo bot.

## Variáveis privadas da hospedagem

Configure no painel de variáveis da hospedagem:

- `DISCORD_TOKEN`: token do bot.
- `DISCORD_CLIENT_ID`: ID da aplicação Discord.
- `ZYPHOR_API`: URL base da API, por exemplo `https://api.seudominio.com`.
- `ZYPHOR_API_KEY`: chave administrativa com pelo menos 32 caracteres, igual à variável `ZYPHOR_API_KEY` da hospedagem da API. O nome antigo `API_KEY` continua aceito pelo código.

O bot também aceita temporariamente `ZYPHOR_API_URL` como nome antigo, mas prefira `ZYPHOR_API`. Não publique `ZYPHOR_API_KEY`, não a coloque no Dashboard e não a envie em mensagens.

## Ativar o comando !c

No Discord Developer Portal, habilite **Message Content Intent** em Bot > Privileged Gateway Intents. Convide o bot com permissões para ler/enviar mensagens e usar comandos/interações.

Use `!c <modo>`, substituindo pelo nome completo ou ID de um modo já cadastrado no Dashboard/API. O bot não cria modos automaticamente.

Ao localizar o modo, o botão **Registrar dados da sala** abre um formulário para informar código, senha e capacidade. O registro é salvo na API e fica associado ao usuário que o enviou. Isso registra dados de uma sala já criada por um processo autorizado; não cria nem controla salas dentro do Free Fire.

## Executar

```bash
npm install
npm start
```

A hospedagem precisa manter o processo ativo. A API deve usar armazenamento persistente para preservar os registros.
