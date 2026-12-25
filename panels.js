"use strict";

const {
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags
} = require("discord.js");

const E = {
  add:"1585723873704284211", agenda:"1585723877852451018", anuncio:"1585723875096920236",
  atualizar:"1585723876355088425", aviso:"1585723875411366001", bloqueio:"1585723877252931776",
  booyah:"1585723878548963369", busca:"1585723883234001011", carteira:"1585723885142155437",
  config:"1585723888367571054", confronto:"1585723894227271801", copiar:"1585723897867796520",
  criar:"1585723899172364402", depositar:"1585723900350693590", direita:"1585723901915299912",
  download:"1585723903232188569", duvidas:"1585723905874858034", entrada:"1585723907468697673",
  esquerda:"1585723908970123424", estatistica:"1585723910723338310", finalizado:"1585723912006668511",
  id:"1585723913034276966", info:"1585723916448694405", kill:"1585723918029824040",
  limpar:"1585723919242100887", lista:"1585723920705650748", lixeira:"1585723922211406006",
  logs:"1585723923473891378", mediador:"1585723925126713587", modos:"1585723927974645830",
  off:"1585723929400705076", ok:"1585723930788888586", ok_circulo:"1585723931942195364",
  on:"1585723935293440030", pix:"1585723936639951009", podio:"1585723938032590901",
  reward:"1585723943560548693", saida:"1585723945041272883", senha:"1585723948509827226",
  seta:"1585723950325964820", stats:"1585723952188235806", users:"1585723904167772192",
  valor:"1585723886773870734", menos:"1585723942260445234", olho:"1585723947335286936",
  rank:"1585723939659718778", relogio:"1585723940767010906", subida:"1585723926271631421",
  support:"1585723953756897330", ticket:"1585723955145220268"
};
function emoji(name) { return "<:" + name + ":" + E[name] + ">"; }
function createButton(customId, label, style = ButtonStyle.Secondary, icon = null) {
  const button = new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style);
  if (icon && E[icon]) button.setEmoji({ id: E[icon], name: icon });
  return button;
}
function createButtonRow(...buttons) {
  return new ActionRowBuilder().addComponents(buttons);
}
function createTextPanel(title, description, rows = []) {
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# " + title + "\n" + description));
  container.addSeparatorComponents(new SeparatorBuilder());
  return { flags: MessageFlags.IsComponentsV2, components: [container, ...rows] };
}
function createHomePanel(guildName = "servidor") {
  return createTextPanel(emoji("config") + " ZYPhor Salas — Configuração",
    emoji("users") + " Servidor: **" + String(guildName).slice(0,100) + "**\n" +
    "Escolha uma área para configurar. As alterações são salvas separadamente neste servidor.",
    [
      createButtonRow(createButton("zyphor:rooms", "Salas e modos", ButtonStyle.Secondary, "modos"), createButton("zyphor:permissions", "Gestores", ButtonStyle.Secondary, "users")),
      createButtonRow(createButton("zyphor:logs", "Registros", ButtonStyle.Secondary, "logs"), createButton("zyphor:tickets", "Tickets", ButtonStyle.Secondary, "ticket")),
      createButtonRow(createButton("zyphor:verification", "Verificação", ButtonStyle.Secondary, "senha"), createButton("zyphor:profile", "Perfil do Gojo", ButtonStyle.Secondary, "info")),
      createButtonRow(createButton("zyphor:back", "Atualizar", ButtonStyle.Secondary, "atualizar"))
    ]);
}
function createOwnerPanel(settings = {}) {
  const price = Number(settings.roomPrice || 0);
  const guildId = settings.rewardGuildId || "Não definido";
  const roleId = settings.rewardRoleId || "Não definido";
  return createTextPanel(emoji("rank") + " ZYPhor Salas — Owner Panel",
    emoji("info") + " **Painel global exclusivo do proprietário.**\n" +
    emoji("valor") + " Preço por sala: **R$ " + price.toFixed(2).replace(".", ",") + "**\n" +
    emoji("users") + " Servidor de recompensa: **" + guildId + "**\n" +
    emoji("reward") + " Cargo de recompensa: **" + roleId + "**\n\n" +
    emoji("aviso") + " A confirmação automática de pagamentos depende da integração de pagamento.",
    [
      createButtonRow(createButton("zsowner:price", "Definir preço", ButtonStyle.Secondary, "valor"), createButton("zsowner:guild", "Servidor de recompensa", ButtonStyle.Secondary, "users")),
      createButtonRow(createButton("zsowner:role", "Cargo de recompensa", ButtonStyle.Secondary, "reward"), createButton("zsowner:refresh", "Atualizar painel", ButtonStyle.Secondary, "atualizar"))
    ]);
}
function createSimplePanel(title, description) {
  return createTextPanel(emoji("info") + " ZYPhor Salas — " + title, description,
    [createButtonRow(createButton("zyphor:back", "Voltar", ButtonStyle.Secondary, "esquerda"))]);
}
function createModePanel(mode) {
  const settings = mode.settings && typeof mode.settings === "object" ? mode.settings : {};
  const details = Object.keys(settings).length
    ? Object.entries(settings).map(([key, value]) => "・**" + key + ":** " + (typeof value === "string" ? value : JSON.stringify(value))).join("\n").slice(0, 2500)
    : "Este modo ainda não possui configurações detalhadas cadastradas.";
  const name = String(mode.name || "Sem nome").slice(0, 80);
  const id = String(mode.id || "").slice(0, 40);
  return createTextPanel(emoji("modos") + " ZYPhor Salas — Modo encontrado",
    emoji("lista") + " **Nome:** " + name + "\n" + emoji("id") + " **Identificador:** " + id +
    "\n\n**Configurações deste modo**\n" + details +
    "\n\n" + emoji("aviso") + " Este painel registra os dados fornecidos; não cria uma sala automaticamente dentro do Free Fire.",
    [createButtonRow(createButton("zyphor:room:create:" + id, "Registrar dados da sala", ButtonStyle.Success, "criar"))]);
}
function createModeNotFoundPanel(identifier) {
  return createTextPanel(emoji("aviso") + " ZYPhor Salas — Modo não encontrado",
    "Não existe um modo cadastrado com o identificador **" + String(identifier).slice(0, 80) + "**.\nConfira o nome ou ID no Dashboard e tente novamente com !c <modo>.");
}
module.exports = { createHomePanel, createOwnerPanel, createSimplePanel, createModePanel, createModeNotFoundPanel, createButton, createButtonRow, emoji };
