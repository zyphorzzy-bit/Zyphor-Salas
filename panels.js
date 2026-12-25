"use strict";

const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");

function createButton(customId, label) {
  return new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(ButtonStyle.Secondary);
}

function createButtonRow(...buttons) {
  return new ActionRowBuilder().addComponents(buttons);
}

function createHomePanel() {
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
    "# ZYPhor Salas — Configuração\n" +
    "Central de configuração do servidor.\n\n" +
    "**Áreas disponíveis**\n" +
    "・Salas e modos\n" +
    "・Permissões da equipe\n" +
    "・Canais de publicação\n" +
    "・Registros e monitoramento"
  ));
  container.addSeparatorComponents(new SeparatorBuilder());
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      container,
      createButtonRow(createButton("zyphor:rooms", "Salas e modos"), createButton("zyphor:permissions", "Permissões")),
      createButtonRow(createButton("zyphor:logs", "Registros"))
    ]
  };
}

function createSimplePanel(title, description) {
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# ZYPhor Salas — " + title + "\n" + description));
  container.addSeparatorComponents(new SeparatorBuilder());
  return { flags: MessageFlags.IsComponentsV2, components: [container, createButtonRow(createButton("zyphor:back", "Voltar"))] };
}

function createModePanel(mode) {
  const settings = mode.settings && typeof mode.settings === "object" ? mode.settings : {};
  const details = Object.keys(settings).length
    ? Object.entries(settings).map(([key, value]) => "・**" + key + ":** " + (typeof value === "string" ? value : JSON.stringify(value))).join("\n").slice(0, 2500)
    : "Este modo ainda não possui configurações detalhadas cadastradas.";
  const name = String(mode.name || "Sem nome").slice(0, 80);
  const id = String(mode.id || "").slice(0, 40);
  const text = "# ZYPhor Salas — Modo encontrado\n" +
    "**Nome:** " + name + "\n" +
    "**Identificador:** " + id + "\n\n" +
    "**Configurações deste modo**\n" + details + "\n\n" +
    "O comando !c identificou o modo cadastrado. A criação de sala dentro do Free Fire depende de uma integração de jogo autorizada; este painel não finge criar uma sala no jogo.";
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  return { flags: MessageFlags.IsComponentsV2, components: [container, createButtonRow(createButton("zyphor:room:create:" + id, "Registrar dados da sala"))] };
}

function createModeNotFoundPanel(identifier) {
  const container = new ContainerBuilder();
  const text = "# ZYPhor Salas — Modo não encontrado\n" +
    "Não existe um modo cadastrado com o identificador " + String(identifier).slice(0, 80) + ".\n\n" +
    "Confira o nome ou ID no Dashboard e tente novamente com !c <modo>.";
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  return { flags: MessageFlags.IsComponentsV2, components: [container] };
}

module.exports = { createHomePanel, createSimplePanel, createModePanel, createModeNotFoundPanel, createButton, createButtonRow };
