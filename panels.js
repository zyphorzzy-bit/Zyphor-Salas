"use strict";

const {
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags
} = require("discord.js");

const E = {
  add:"1585723873704284211", atualizar:"1585723876355088425", aviso:"1585723875411366001",
  config:"1585723888367571054", criar:"1585723899172364402", info:"1585723916448694405",
  logs:"1585723923473891378", modos:"1585723927974645830", ok:"1585723930788888586",
  pix:"1585723936639951009", reward:"1585723943560548693", users:"1585723904167772192",
  valor:"1585723886773870734", ticket:"1585723955145220268", senha:"1585723948509827226",
  rank:"1585723939659718778", estatistica:"1585723910723338310", suporte:"1585723953756897330"
};
function emoji(name) { return E[name] ? "<:" + name + ":" + E[name] + ">" : ""; }
function createButton(customId, label, style = ButtonStyle.Secondary, icon = null) {
  const button = new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style);
  if (icon && E[icon]) button.setEmoji({ id: E[icon], name: icon });
  return button;
}
function createButtonRow(...buttons) { return new ActionRowBuilder().addComponents(buttons); }
function createTextPanel(title, description, rows = []) {
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# " + title + "\n" + description));
  container.addSeparatorComponents(new SeparatorBuilder());
  return { flags: MessageFlags.IsComponentsV2, components: [container, ...rows] };
}
function createHomePanel(guildName = "servidor") {
  return createTextPanel(
    emoji("config") + " ZYPhor Salas  |  Central de configuração",
    emoji("users") + " **Servidor:** " + String(guildName).slice(0, 90) + "\n\n" +
    "Configure os recursos do servidor pelos menus. Cada alteração é salva separadamente.\n" +
    "・Verificação: código privado enviado por DM.\n" +
    "・Tickets: atendimento privado com assuntos configuráveis.\n" +
    "・Registros: acompanhe verificações, salas e ações administrativas.\n" +
    "・Salas e modos: gerencie os modos cadastrados.",
    [
      createButtonRow(
        createButton("zyphor:verification", "Verificação", ButtonStyle.Success, "senha"),
        createButton("zyphor:logs", "Registros e logs", ButtonStyle.Secondary, "logs")
      ),
      createButtonRow(
        createButton("zyphor:tickets", "Tickets", ButtonStyle.Secondary, "ticket"),
        createButton("zyphor:rooms", "Salas e modos", ButtonStyle.Secondary, "modos")
      ),
      createButtonRow(createButton("zyphor:back", "Atualizar painel", ButtonStyle.Secondary, "atualizar"))
    ]
  );
}
function createOwnerPanel(settings = {}) {
  const price = Number(settings.roomPrice || 0);
  const pixConfigured = settings.pixEnabled === true || Boolean(settings.pixKeyConfigured) || Boolean(settings.pixKey && !String(settings.pixKey).startsWith("••"));
  const receiver = settings.pixReceiver || "Não definido";
  const guildId = settings.rewardGuildId || "Não definido";
  const roleId = settings.rewardRoleId || "Não definido";
  return createTextPanel(
    emoji("rank") + " ZYPhor Salas  |  Owner Panel",
    emoji("info") + " **Painel global exclusivo do proprietário.**\n\n" +
    emoji("valor") + " **Preço por sala:** " + (price > 0 ? "R$ " + price.toFixed(2).replace(".", ",") : "Não definido") + "\n" +
    emoji("pix") + " **Pix legado:** " + (pixConfigured ? "Configurado" : "Não configurado") + "\n" + emoji("info") + " **A4therPay API:** " + (settings.a4therPayApiConfigured ? "Credencial presente" : "Credencial pendente") + "\n" + emoji("info") + " **A4therPay Webhook:** " + (settings.a4therPayWebhookConfigured ? "Segredo presente" : "Segredo pendente") + "\n" + emoji("users") + " **Recebedor legado:** " + String(receiver).slice(0, 80) + "\n\n" + emoji("aviso") + " Status das credenciais apenas; cobranças e entrega automáticas ainda não foram ativadas.",
    [
      createButtonRow(
        createButton("zsowner:price", "Definir preço", ButtonStyle.Primary, "valor"),
        createButton("zsowner:pix", "Configurar Pix", ButtonStyle.Secondary, "pix")
      ),
      createButtonRow(
        createButton("zsowner:guild", "Servidor de recompensa", ButtonStyle.Secondary, "users"),
        createButton("zsowner:role", "Cargo de recompensa", ButtonStyle.Secondary, "reward")
      ),
      createButtonRow(
        createButton("zsowner:purchases", "Compras pendentes", ButtonStyle.Secondary, "users"),
        createButton("zsowner:refresh", "Atualizar painel", ButtonStyle.Secondary, "atualizar")
      )
    ]
  );
}
function createSimplePanel(title, description) {
  return createTextPanel(
    emoji("info") + " ZYPhor Salas  |  " + title,
    description,
    [createButtonRow(createButton("zyphor:back", "Voltar", ButtonStyle.Secondary, "atualizar"))]
  );
}
function createModePanel(mode) {
  const settings = mode.settings && typeof mode.settings === "object" ? mode.settings : {};
  const details = Object.keys(settings).length
    ? Object.entries(settings).map(([key, value]) => "・**" + key + ":** " + (typeof value === "string" ? value : JSON.stringify(value))).join("\n").slice(0, 2500)
    : "Este modo ainda não possui configurações detalhadas cadastradas.";
  const name = String(mode.name || "Sem nome").slice(0, 80);
  const id = String(mode.id || "").slice(0, 40);
  return createTextPanel(
    emoji("modos") + " ZYPhor Salas  |  Modo encontrado",
    emoji("info") + " **Nome:** " + name + "\n" + emoji("users") + " **Identificador:** " + id +
    "\n\n**Configurações deste modo**\n" + details +
    "\n\n" + emoji("aviso") + " Este painel registra dados fornecidos; não cria uma sala automaticamente dentro do Free Fire.",
    [createButtonRow(createButton("zyphor:room:create:" + id, "Registrar dados da sala", ButtonStyle.Success, "criar"))]
  );
}
function createRoomPanel(room, mode = {}) {
  const settings = mode.settings && typeof mode.settings === "object" ? mode.settings : {};
  const players = Array.isArray(room.goPlayers) ? room.goPlayers : (Array.isArray(room.participants) ? room.participants : []);
  const ready = Array.isArray(room.readyPlayers) ? room.readyPlayers : players.filter(player => player.ready).map(player => player.userId);
  const required = Math.max(1, Number(room.requiredGo || settings.requiredGo || 2));
  const platforms = Array.isArray(settings.platforms) ? settings.platforms : ["mobile", "pc"];
  const platformLine = platforms.map(value => value === "mobile" ? "<:mobile:1586098004912246854> **Mobile**" : value === "pc" || value === "emulator" ? "<:emulador:1586098006518669467> **PC**" : null).filter(Boolean).join("  ·  ") || "Não definido";
  const playerLines = players.length ? players.slice(0, 20).map(player => (ready.includes(player.userId) ? "<:fx_ok:1585723930788888586>" : "<:relogio:1585723940767010906>") + " **" + String(player.name || "Jogador").slice(0, 50) + "**").join("\n") : "Ninguém entrou na sala ainda.";
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# <:fx_mediador:1585723925126713587> Painel do Mediador\n**" + (room.status === "running" ? "Sala iniciada" : "Aguardando jogadores") + "** · " + String(mode.name || room.modeId || "Modo").slice(0, 60) + "\n━━━━━━━━━━━━━━━━━━━━\n<:fx_id:1585723913034276966> **ID**  `" + String(room.roomCode || "—").slice(0, 40) + "`\n<:fx_senha:1585723948509827226> **Senha**  `" + String(room.password || "—").slice(0, 40) + "`\n<:fx_users:1585723904167772192> **Jogadores**  " + players.length + "/" + Number(room.capacity || 0) + "\n**Plataformas**  " + platformLine + "\n━━━━━━━━━━━━━━━━━━━━\n**Jogadores e confirmações GO**\n" + playerLines + "\n\n<:fx_ok_circulo:1585723931942195364> **Confirmações:** " + ready.length + "/" + required));
  const actions = createButtonRow(createButton("zyphor:room:copy:" + room.id, "Copiar ID", ButtonStyle.Secondary, "copiar"), createButton("zyphor:room:go:" + room.id, "Iniciar agora", ButtonStyle.Success, "criar"), createButton("zyphor:room:refresh:" + room.id, "Atualizar", ButtonStyle.Secondary, "atualizar"));
  return { flags: MessageFlags.IsComponentsV2, components: [container, actions] };
}
function createMediatorDm(room, mode = {}) {
  return createRoomPanel(room, mode);
}
function createModeNotFoundPanel(identifier) {
  return createTextPanel(
    emoji("aviso") + " ZYPhor Salas  |  Modo não encontrado",
    "Não existe um modo cadastrado com o identificador **" + String(identifier).slice(0, 80) + "**.\nConfira o nome ou ID no Dashboard e tente novamente com !c <modo>."
  );
}
module.exports = { createHomePanel, createOwnerPanel, createSimplePanel, createModePanel, createRoomPanel, createMediatorDm, createModeNotFoundPanel, createButton, createButtonRow, emoji };
