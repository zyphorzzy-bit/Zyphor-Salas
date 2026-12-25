"use strict";

const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const config = require("./config");
const panels = require("./panels");
const ticketSystem = require("./ticket-system");

const configCommand = new SlashCommandBuilder()
  .setName("config")
  .setDescription("Abrir a configuração privada do ZYPhor Salas");

const createCommand = new SlashCommandBuilder()
  .setName("criar")
  .setDescription("Localizar um modo cadastrado e abrir o painel de sala")
  .addStringOption(option =>
    option
      .setName("modo")
      .setDescription("Nome completo ou identificador do modo cadastrado")
      .setRequired(true)
      .setMaxLength(80)
  );

const ownerPanelCommand = new SlashCommandBuilder()
  .setName("painel-owner")
  .setDescription("Abrir o painel reservado ao proprietário");

const allData = [configCommand, createCommand, ownerPanelCommand];

async function executeConfig(interaction) {
  if (interaction.user.id !== ticketSystem.OWNER_ID) {
    return interaction.reply({
      content: "Somente o proprietário autorizado pode configurar o ZYPhor Salas.",
      flags: MessageFlags.Ephemeral
    });
  }
  if (!interaction.guild) {
    return interaction.reply({
      content: "Use este comando dentro de um servidor.",
      flags: MessageFlags.Ephemeral
    });
  }
  return interaction.reply(ticketSystem.adminPanel());
}

async function showModePanel(target, identifier, ephemeral = false) {
  if (!identifier || identifier.length > 80) {
    return target.reply({
      content: "Informe o nome completo ou identificador de um modo cadastrado.",
      ...(ephemeral ? { flags: MessageFlags.Ephemeral } : {})
    });
  }

  if (!config.api.baseUrl || !config.api.key) {
    return target.reply({
      content: "A integração com a API ainda não está configurada. Defina ZYPHOR_API e ZYPHOR_API_KEY nas variáveis do bot.",
      ...(ephemeral ? { flags: MessageFlags.Ephemeral } : {})
    });
  }

  try {
    const baseUrl = config.api.baseUrl.replace(/\/+$/, "");
    const response = await fetch(baseUrl + "/v1/modes?limit=100", {
      headers: { Authorization: "Bearer " + config.api.key },
      signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || ("API respondeu " + response.status));

    const modes = Array.isArray(payload.modes) ? payload.modes : [];
    const normalized = identifier.toLocaleLowerCase("pt-BR");
    const mode = modes.find(item =>
      String(item.id || "").toLocaleLowerCase("pt-BR") === normalized ||
      String(item.name || "").toLocaleLowerCase("pt-BR") === normalized
    );

    const panel = mode
      ? panels.createModePanel(mode)
      : panels.createModeNotFoundPanel(identifier);

    // A resposta do /criar já foi adiada como privada e Components V2.
    // Não tente alterar os flags ao editar a resposta original.
    if (ephemeral) delete panel.flags;
    return target.reply(panel);
  } catch (error) {
    console.error("[ZYPhor Salas] Falha ao consultar modo:", error);
    return target.reply({
      content: "Não consegui consultar os modos na API agora. Confira a conexão e tente novamente.",
      ...(ephemeral ? { flags: MessageFlags.Ephemeral } : {})
    });
  }
}

async function execute(interaction) {
  if (interaction.commandName === "config" || interaction.commandName === "painel-owner") {
    return executeConfig(interaction);
  }

  if (interaction.commandName === "criar") {
    if (!interaction.guild) {
      return interaction.reply({
        content: "Use este comando dentro de um servidor.",
        flags: MessageFlags.Ephemeral
      });
    }

    const identifier = interaction.options.getString("modo", true).trim();
    await interaction.deferReply({
      flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2
    });

    return showModePanel({
      reply: payload => interaction.editReply(payload)
    }, identifier, true);
  }
}

async function executePrefix(message) {
  if (!message.guild || message.author.bot) return false;
  const match = message.content.match(/^!c\s+(.+)$/i);
  if (!match) return false;

  const identifier = match[1].trim();
  await showModePanel({
    reply: payload => message.reply(payload)
  }, identifier, false);
  return true;
}

module.exports = { data: configCommand, allData, execute, executePrefix };
