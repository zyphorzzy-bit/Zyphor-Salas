"use strict";

const {
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder
} = require("discord.js");
const config = require("./config");
const storage = require("./storage");
const utils = require("./utils");
const panels = require("./panels");

const SYSTEMS = {
  rooms: { title: "Salas e modos", description: "Os modos são cadastrados no Dashboard. Use !c <identificador> para localizar um modo." },
  permissions: { title: "Permissões", description: "As permissões de gerenciamento serão configuradas por servidor." },
  logs: { title: "Registros", description: "Os canais de registros serão configurados nesta área." }
};

function roomModal(modeId, defaultCapacity = 48) {
  const modal = new ModalBuilder()
    .setCustomId("zyphor:room:submit:" + modeId)
    .setTitle("Registrar dados da sala");
  const roomCode = new TextInputBuilder().setCustomId("roomCode").setLabel("ID/código da sala").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40);
  const password = new TextInputBuilder().setCustomId("password").setLabel("Senha da sala").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40);
  const capacity = new TextInputBuilder().setCustomId("capacity").setLabel("Capacidade (2 a 100)").setStyle(TextInputStyle.Short).setRequired(true).setValue(String(defaultCapacity)).setMaxLength(3);
  modal.addComponents(
    new ActionRowBuilder().addComponents(roomCode),
    new ActionRowBuilder().addComponents(password),
    new ActionRowBuilder().addComponents(capacity)
  );
  return modal;
}

async function handleButton(interaction) {
  if (!interaction.customId.startsWith("zyphor:")) return false;
  if (!interaction.guild) {
    await interaction.reply({ content: "Este painel só funciona dentro de um servidor.", flags: MessageFlags.Ephemeral });
    return true;
  }

  const action = interaction.customId.slice("zyphor:".length);
  const createMatch = action.match(/^room:create:([a-z0-9_-]{2,40})$/i);
  if (createMatch) {
    if (!config.api.baseUrl || !config.api.key) {
      await interaction.reply({ content: "A API não está configurada.", flags: MessageFlags.Ephemeral });
      return true;
    }
    const baseUrl = config.api.baseUrl.replace(/\\/+$/, "");
    const response = await fetch(baseUrl + "/v1/modes/" + encodeURIComponent(createMatch[1]), {
      headers: { Authorization: "Bearer " + config.api.key },
      signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.mode) {
      await interaction.reply({ content: String(payload.message || "Não consegui carregar as configurações deste modo.").slice(0, 300), flags: MessageFlags.Ephemeral });
      return true;
    }
    const configuredCapacity = Number(payload.mode.settings?.capacity);
    const defaultCapacity = Number.isInteger(configuredCapacity) && configuredCapacity >= 2 && configuredCapacity <= 100 ? configuredCapacity : 48;
    await interaction.showModal(roomModal(createMatch[1], defaultCapacity));
    return true;
  }
  const roomActionMatch = action.match(/^room:(go|end):([0-9a-f-]{36})$/i);
  if (roomActionMatch) {
    if (!config.api.baseUrl || !config.api.key) {
      await interaction.reply({ content: "A API não está configurada.", flags: MessageFlags.Ephemeral });
      return true;
    }
    const baseUrl = config.api.baseUrl.replace(/\/+$/, "");
    const response = await fetch(baseUrl + "/v1/rooms/" + roomActionMatch[2] + "/" + roomActionMatch[1], {
      method: "POST",
      headers: { Authorization: "Bearer " + config.api.key, "Content-Type": "application/json" },
      body: JSON.stringify({ actorId: interaction.user.id }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      await interaction.reply({ content: String(payload.message || "A API recusou esta ação.").slice(0, 300), flags: MessageFlags.Ephemeral });
      return true;
    }
    const room = payload.room;
    const container = new ContainerBuilder();
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
      "# ZYPhor Salas — " + (room.status === "running" ? "Sala iniciada" : "Sala encerrada") + "\n" +
      "**Registro:** " + room.id + "\n" +
      "**Modo:** " + room.modeId + "\n" +
      "**Estado:** " + room.status
    ));
    await interaction.update({
      flags: MessageFlags.IsComponentsV2,
      components: [container]
    });
    return true;
  }

  const data = storage.getGuild(interaction.guild.id);
  if (!utils.canManageConfig(interaction.guild, interaction.member, data)) {
    await interaction.reply({ content: "Você não tem permissão para usar este painel.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (action === "back") {
    await interaction.update(panels.createHomePanel());
    return true;
  }
  const system = SYSTEMS[action];
  if (!system) {
    await interaction.reply({ content: "Essa opção ainda não está disponível.", flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.update(panels.createSimplePanel(system.title, system.description));
  return true;
}

async function handleRoomModal(interaction, modeId) {
  if (!interaction.guild || !config.api.baseUrl || !config.api.key) {
    await interaction.reply({ content: "A API não está configurada ou o formulário foi usado fora de um servidor.", flags: MessageFlags.Ephemeral });
    return true;
  }
  const roomCode = interaction.fields.getTextInputValue("roomCode").trim();
  const password = interaction.fields.getTextInputValue("password").trim();
  const capacity = Number(interaction.fields.getTextInputValue("capacity").trim());
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > 100) {
    await interaction.reply({ content: "A capacidade precisa ser um número inteiro entre 2 e 100.", flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const baseUrl = config.api.baseUrl.replace(/\/+$/, "");
  const response = await fetch(baseUrl + "/v1/rooms", {
    method: "POST",
    headers: { Authorization: "Bearer " + config.api.key, "Content-Type": "application/json" },
    body: JSON.stringify({
      modeId,
      serverName: interaction.guild.name,
      creatorId: interaction.user.id,
      roomCode,
      password,
      capacity
    }),
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return interaction.editReply("Não foi possível registrar a sala: " + String(payload.message || "erro da API").slice(0, 300));
  }
  const room = payload.room;
  const container = new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
    "# ZYPhor Salas — Registro concluído\n" +
    "**Modo:** " + modeId + "\n" +
    "**ID do registro:** " + room.id + "\n" +
    "**ID da sala:** " + room.roomCode + "\n" +
    "**Senha:** " + room.password + "\n" +
    "**Capacidade:** " + room.capacity + "\n" +
    "**Estado:** Aguardando\n\n" +
    "Os dados foram salvos na API. Isso registra a sala informada; não cria uma sala automaticamente dentro do Free Fire."
  ));
  const actions = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("zyphor:room:go:" + room.id).setLabel("Iniciar registro").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("zyphor:room:end:" + room.id).setLabel("Encerrar registro").setStyle(ButtonStyle.Danger)
  );
  return interaction.editReply({ flags: MessageFlags.IsComponentsV2, components: [container, actions] });
}

async function handleInteraction(interaction) {
  try {
    if (interaction.isButton()) return await handleButton(interaction);
    if (interaction.isModalSubmit() && String(interaction.customId || "").startsWith("zyphor:room:submit:")) {
      const modeId = interaction.customId.slice("zyphor:room:submit:".length);
      if (!/^[a-z0-9_-]{2,40}$/i.test(modeId)) {
        await interaction.reply({ content: "Identificador de modo inválido.", flags: MessageFlags.Ephemeral });
        return true;
      }
      return await handleRoomModal(interaction, modeId);
    }
    if (interaction.isStringSelectMenu() || interaction.isModalSubmit()) {
      if (String(interaction.customId || "").startsWith("zyphor:")) {
        await interaction.reply({ content: "Esta ação ainda não está disponível.", flags: MessageFlags.Ephemeral });
        return true;
      }
    }
    return false;
  } catch (error) {
    console.error("[ZYPhor Salas] Erro na interação:", error);
    const response = { content: "Ocorreu um erro ao processar esta interação.", flags: MessageFlags.Ephemeral };
    if (interaction.replied || interaction.deferred) await interaction.followUp(response).catch(() => {});
    else await interaction.reply(response).catch(() => {});
    return true;
  }
}

module.exports = { handleInteraction, handleButton };
