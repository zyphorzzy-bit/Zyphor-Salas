"use strict";

const {
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags
} = require("discord.js");

const config = require("./config");
const storage = require("./storage");
const utils = require("./utils");
const panels = require("./panels");

const configCommand = new SlashCommandBuilder()
  .setName("config")
  .setDescription("Abrir o painel de configuração do ZYPhor Salas")
  .addChannelOption(option => option
    .setName("canal")
    .setDescription("Canal onde o painel será publicado")
    .addChannelTypes(ChannelType.GuildText)
    .setRequired(false));

async function executeConfig(interaction) {
  if (!interaction.guild) {
    return interaction.reply({ content: "Use este comando dentro de um servidor.", flags: MessageFlags.Ephemeral });
  }
  const data = storage.getGuild(interaction.guild.id);
  if (!utils.canManageConfig(interaction.guild, interaction.member, data)) {
    return interaction.reply({ content: "Você não tem permissão para configurar o ZYPhor Salas.", flags: MessageFlags.Ephemeral });
  }
  const channel = interaction.options.getChannel("canal") || interaction.channel;
  if (!channel || !channel.isTextBased()) {
    return interaction.reply({ content: "Escolha um canal de texto válido.", flags: MessageFlags.Ephemeral });
  }
  const botMember = interaction.guild.members.me;
  if (!botMember || !channel.permissionsFor(botMember)?.has(PermissionFlagsBits.SendMessages)) {
    return interaction.reply({ content: "Não tenho permissão para enviar mensagens nesse canal.", flags: MessageFlags.Ephemeral });
  }
  await channel.send(panels.createHomePanel());
  return interaction.reply({ content: `Painel do ZYPhor Salas publicado em ${channel}.`, flags: MessageFlags.Ephemeral });
}

async function executePrefix(message) {
  if (!message.guild || message.author.bot) return false;
  const match = message.content.match(/^!c\\s+(.+)$/i);
  if (!match) return false;

  const identifier = match[1].trim();
  if (!identifier || identifier.length > 80) {
    await message.reply("Informe o identificador de um modo cadastrado. Exemplo: `!c md1`.");
    return true;
  }
  if (!config.api.baseUrl || !config.api.key) {
    await message.reply("A integração com a API ainda não está configurada. O administrador precisa definir ZYPHOR_API_URL e API_KEY nas variáveis do bot.");
    return true;
  }

  try {
    const baseUrl = config.api.baseUrl.replace(/\\/+$/, "");
    const response = await fetch(`${baseUrl}/v1/modes?limit=100`, {
      headers: { Authorization: `Bearer ${config.api.key}` },
      signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || `API respondeu ${response.status}`);
    const modes = Array.isArray(payload.modes) ? payload.modes : [];
    const normalized = identifier.toLocaleLowerCase("pt-BR");
    const mode = modes.find(item =>
      String(item.id || "").toLocaleLowerCase("pt-BR") === normalized ||
      String(item.name || "").toLocaleLowerCase("pt-BR") === normalized
    );

    if (!mode) {
      await message.reply(panels.createModeNotFoundPanel(identifier));
      return true;
    }

    await message.reply(panels.createModePanel(mode));
    return true;
  } catch (error) {
    console.error("[ZYPhor Salas] Falha ao consultar modo:", error);
    await message.reply("Não consegui consultar os modos na API agora. Confira a conexão e tente novamente.");
    return true;
  }
}

module.exports = {
  data: configCommand,
  execute: executeConfig,
  executePrefix
};
