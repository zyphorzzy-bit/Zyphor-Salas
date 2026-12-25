"use strict";

const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const config = require("./config");
const panels = require("./panels");
const ticketSystem = require("./ticket-system");
const utils = require("./utils");
const storage = require("./storage");

const configCommand = new SlashCommandBuilder()
  .setName("config")
  .setDescription("Abrir a configuração deste servidor");

const createCommand = new SlashCommandBuilder()
  .setName("criar")
  .setDescription("Abrir o painel de um modo cadastrado")
  .addStringOption(option =>
    option.setName("modo")
      .setDescription("Nome completo ou identificador do modo")
      .setRequired(true)
      .setMaxLength(80)
  );

const ownerPanelCommand = new SlashCommandBuilder()
  .setName("painel-owner")
  .setDescription("Abrir o painel global do proprietário");

const allData = [configCommand, createCommand, ownerPanelCommand];

async function executeConfig(interaction) {
  if (!interaction.guild) {
    return interaction.reply({ content: "Use /config dentro de um servidor.", flags: MessageFlags.Ephemeral });
  }

  const guildData = storage.getGuild(interaction.guild.id);
  if (!utils.canManageConfig(interaction.guild, interaction.member, guildData)) {
    return interaction.reply({
      content: "Sem permissão. O dono do servidor, administradores ou cargos gestores podem usar /config.",
      flags: MessageFlags.Ephemeral
    });
  }

  return interaction.reply({
    ...panels.createHomePanel(interaction.guild.name),
    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2
  });
}

async function executeOwnerPanel(interaction) {
  if (interaction.user.id !== ticketSystem.OWNER_ID) {
    return interaction.reply({
      content: "Acesso negado. O /painel-owner é exclusivo do proprietário global.",
      flags: MessageFlags.Ephemeral
    });
  }
  if (!interaction.guild) {
    return interaction.reply({
      content: "Use /painel-owner em um servidor onde o bot esteja instalado.",
      flags: MessageFlags.Ephemeral
    });
  }

  return interaction.reply({
    ...panels.createOwnerPanel(storage.getGlobal()),
    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2
  });
}

async function showModePanel(target, identifier, ephemeral = false) {
  const reply = payload => {
    const outgoing = { ...payload };
    // /criar já foi deferido como ephemeral; editReply não deve tentar redefinir flags.
    if (ephemeral) delete outgoing.flags;
    return target.reply(outgoing);
  };

  if (!identifier || identifier.length > 80) {
    return reply(panels.createSimplePanel(
      "Identificador inválido",
      "Informe o nome completo ou o identificador de um modo cadastrado."
    ));
  }

  if (!config.api.baseUrl || !config.api.key) {
    return reply(panels.createSimplePanel(
      "API não configurada",
      "Configure ZYPHOR_API e ZYPHOR_API_KEY nas variáveis privadas da hospedagem."
    ));
  }

  try {
    const baseUrl = config.api.baseUrl.replace(/\/+$/, "");
    const response = await fetch(baseUrl + "/v1/modes?limit=100", {
      headers: { Authorization: "Bearer " + config.api.key },
      signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "HTTP " + response.status);

    const modes = Array.isArray(payload.modes) ? payload.modes : [];
    const normalized = identifier.toLocaleLowerCase("pt-BR");
    const mode = modes.find(item =>
      String(item.id || "").toLocaleLowerCase("pt-BR") === normalized ||
      String(item.name || "").toLocaleLowerCase("pt-BR") === normalized
    );

    return reply(mode
      ? panels.createModePanel(mode)
      : panels.createModeNotFoundPanel(identifier)
    );
  } catch (error) {
    console.error("[ZYPhor Salas] Erro ao consultar modo:", error);
    return reply(panels.createSimplePanel(
      "Falha ao consultar a API",
      "Não foi possível carregar os modos. Confira a URL e a chave privada da API."
    ));
  }
}

async function execute(interaction) {
  if (interaction.commandName === "config") {
    return executeConfig(interaction);
  }

  if (interaction.commandName === "painel-owner") {
    return executeOwnerPanel(interaction);
  }

  if (interaction.commandName === "criar") {
    if (!interaction.guild) {
      return interaction.reply({ content: "Use /criar dentro de um servidor.", flags: MessageFlags.Ephemeral });
    }
    const identifier = interaction.options.getString("modo", true).trim();
    await interaction.deferReply({ flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
    return showModePanel({
      reply: payload => interaction.editReply(payload)
    }, identifier, true);
  }

  return false;
}

async function executePrefix(message) {
  if (!message.guild || message.author.bot) return false;

  // !config funciona como equivalente por prefixo ao /config.
  if (/^!config\s*$/i.test(message.content.trim())) {
    const guildData = storage.getGuild(message.guild.id);
    if (!utils.canManageConfig(message.guild, message.member, guildData)) {
      await message.reply("Sem permissão. O dono do servidor, administradores ou cargos gestores podem usar !config.");
      return true;
    }
    await message.reply(panels.createHomePanel(message.guild.name));
    return true;
  }

  // !enviar verificação publica o painel já configurado, sem reabrir /config.
  if (/^!enviar\\s+verifica(?:ção|cao)\\s*$/i.test(message.content.trim())) {
    const guildData = storage.getGuild(message.guild.id);
    if (!utils.canManageConfig(message.guild, message.member, guildData)) {
      await message.reply("Sem permissão. Somente o dono do servidor, administradores ou cargos gestores podem publicar a verificação.");
      return true;
    }

    try {
      const channel = await ticketSystem.publishConfiguredPanel(message.guild, "verification");
      await message.reply("Painel de verificação publicado com sucesso em " + channel + ".");
    } catch (error) {
      console.error("[ZYPhor Salas] Falha no comando !enviar verificação:", {
        guildId: message.guild.id,
        userId: message.author.id,
        message: error.message,
        stack: error.stack
      });
      await message.reply(error.message || "Não foi possível publicar o painel de verificação. Confira os logs do bot.");
    }
    return true;
  }

  // !c aceita o nome completo do modo ou seu identificador.
  const match = message.content.match(/^!c\s+(.+)$/i);
  if (!match) return false;

  await showModePanel({
    reply: payload => message.reply(payload)
  }, match[1].trim(), false);
  return true;
}

module.exports = { data: configCommand, allData, execute, executePrefix };
