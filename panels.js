"use strict";

const {
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags
} = require("discord.js");

function createButton(customId, label, style = ButtonStyle.Secondary) {
  return new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style);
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
  return createTextPanel("ZYPhor Salas — Configuração do servidor",
    "Servidor: **" + String(guildName).slice(0,100) + "**\nConfigure os recursos deste servidor. O acesso é liberado ao dono, administradores e cargos gestores definidos.",
    [
      createButtonRow(createButton("zyphor:rooms", "Salas e modos"), createButton("zyphor:permissions", "Gestores")),
      createButtonRow(createButton("zyphor:logs", "Registros"))
    ]);
}
function createOwnerPanel(settings = {}) {
  const price = Number(settings.roomPrice || 0);
  const guildId = settings.rewardGuildId || "Não definido";
  const roleId = settings.rewardRoleId || "Não definido";
  return createTextPanel("ZYPhor Salas — Owner Panel",
    "**Painel global exclusivo do proprietário.**\nPreço por sala: **R$ " + price.toFixed(2).replace(".", ",") + "**\nServidor de recompensa: **" + guildId + "**\nCargo de recompensa: **" + roleId + "**\n\nAs opções abaixo salvam configurações globais. A confirmação automática de pagamentos depende da integração de pagamento.",
    [
      createButtonRow(createButton("zsowner:price", "Definir preço"), createButton("zsowner:guild", "Servidor de recompensa")),
      createButtonRow(createButton("zsowner:role", "Cargo de recompensa"), createButton("zsowner:refresh", "Atualizar painel"))
    ]);
}
function createSimplePanel(title, description) {
  return createTextPanel("ZYPhor Salas — " + title, description,
    [createButtonRow(createButton("zyphor:back", "Voltar"))]);
}
function createModePanel(mode) {
  const settings = mode.settings && typeof mode.settings === "object" ? mode.settings : {};
  const details = Object.keys(settings).length
    ? Object.entries(settings).map(([key, value]) => "・**" + key + ":** " + (typeof value === "string" ? value : JSON.stringify(value))).join("\n").slice(0, 2500)
    : "Este modo ainda não possui configurações detalhadas cadastradas.";
  const name = String(mode.name || "Sem nome").slice(0, 80);
  const id = String(mode.id || "").slice(0, 40);
  return createTextPanel("ZYPhor Salas — Modo encontrado",
    "**Nome:** " + name + "\n**Identificador:** " + id + "\n\n**Configurações deste modo**\n" + details + "\n\nEste painel registra os dados fornecidos; não cria uma sala automaticamente dentro do Free Fire.",
    [createButtonRow(createButton("zyphor:room:create:" + id, "Registrar dados da sala"))]);
}
function createModeNotFoundPanel(identifier) {
  return createTextPanel("ZYPhor Salas — Modo não encontrado",
    "Não existe um modo cadastrado com o identificador **" + String(identifier).slice(0, 80) + "**.\nConfira o nome ou ID no Dashboard e tente novamente com !c <modo>.");
}
module.exports = { createHomePanel, createOwnerPanel, createSimplePanel, createModePanel, createModeNotFoundPanel, createButton, createButtonRow };
