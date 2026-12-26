"use strict";

const {
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  RoleSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  ChannelType,
  ContainerBuilder,
  TextDisplayBuilder
} = require("discord.js");
const config = require("./config");
const storage = require("./storage");
const utils = require("./utils");
const panels = require("./panels");
const ticketSystem = require("./ticket-system");

const SYSTEMS = {
  rooms: { title: "Salas e modos", description: "Configure o canal de referência e os cargos que podem administrar as salas deste servidor." },
  permissions: { title: "Permissões", description: "Defina os cargos gestores que podem abrir e alterar o /config neste servidor." },
  logs: { title: "Registros", description: "Escolha o canal que receberá os registros do sistema." },
  tickets: { title: "Tickets", description: "Configure a categoria, o canal do painel, a equipe e o modo de abertura dos tickets." },
  verification: { title: "Verificação", description: "Configure o fluxo independente de verificação por DM, o canal do painel e o cargo de verificado." },
  profile: { title: "Perfil do ZYPhor Salas", description: "Personalize o perfil do bot somente neste servidor." }
};

function canConfigure(interaction) {
  return interaction.user?.id === ticketSystem.OWNER_ID;
}
function channelMenu(id, placeholder, types) {
  return new ChannelSelectMenuBuilder().setCustomId("zyphor:set:" + id)
    .setPlaceholder(placeholder).setChannelTypes(...types).setMinValues(1).setMaxValues(1);
}
function channelOptionsMenu(guild, id, placeholder, types) {
  const allowed = new Set(types);
  const channels = [...guild.channels.cache.values()]
    .filter(channel => allowed.has(channel.type))
    .sort((a, b) => (a.rawPosition || 0) - (b.rawPosition || 0) || a.name.localeCompare(b.name))
    .slice(0, 25);
  if (!channels.length) return null;
  return new StringSelectMenuBuilder()
    .setCustomId("zyphor:set:" + id)
    .setPlaceholder(placeholder)
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(channels.map(channel => ({
      label: ("#" + channel.name).slice(0, 100),
      value: channel.id,
      description: channel.parent ? ("Categoria: " + channel.parent.name).slice(0, 100) : "Canal deste servidor"
    })));
}
function roleMenu(id, placeholder, max = 10) {
  return new RoleSelectMenuBuilder().setCustomId("zyphor:set:" + id)
    .setPlaceholder(placeholder).setMinValues(0).setMaxValues(max);
}
function settingsMenu(id, placeholder, options) {
  return new StringSelectMenuBuilder().setCustomId("zyphor:set:" + id)
    .setPlaceholder(placeholder).addOptions(...options);
}

async function storeApi(path, method = "GET", body) {
  if (!config.api.baseUrl || !config.api.key) throw new Error("A API central não está configurada.");
  const response = await fetch(config.api.baseUrl.replace(/\/+$/, "") + path, {
    method,
    headers: { Authorization: "Bearer " + config.api.key, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Falha na API (HTTP " + response.status + ").");
  return payload;
}

async function sendLog(guild, content) {
  try {
    const channelId = storage.getGuild(guild.id).systems?.logs?.channelId;
    const channel = channelId ? guild.channels.cache.get(channelId) : null;
    if (channel && channel.isTextBased() && channel.isSendable()) await channel.send({content});
  } catch (error) {
    console.error("[ZYPhor Salas] Não foi possível enviar registro:", error);
  }
}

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
  const roomButton = String(interaction.customId || "").match(/^zyphor:room:(copy|refresh|go):([0-9a-f-]{36})$/i);
  if (roomButton) {
    try {
      const result = await storeApi("/v1/rooms/" + roomButton[2]);
      const room = result.room;
      if (roomButton[1] === "copy") {
        await interaction.reply({ content: "<:fx_id:1585723913034276966> ID da sala: `" + room.roomCode + "`", flags: MessageFlags.Ephemeral });
        return true;
      }
      if (roomButton[1] === "go") {
        const started = await storeApi("/v1/rooms/" + room.id + "/go", "POST", { actorId: interaction.user.id });
        await interaction.reply({ content: "Sala iniciada com sucesso.", flags: MessageFlags.Ephemeral });
        return true;
      }
      const modeResult = await storeApi("/v1/modes/" + encodeURIComponent(room.modeId));
      await interaction.update(panels.createRoomPanel(room, modeResult.mode || {}));
      return true;
    } catch (error) {
      await interaction.reply({ content: "Não foi possível executar a ação: " + String(error.message).slice(0, 220), flags: MessageFlags.Ephemeral }).catch(() => {});
      return true;
    }
  }
  if (interaction.customId.startsWith("zsowner:")) {
    if (interaction.user.id !== ticketSystem.OWNER_ID) {
      await interaction.reply({ content: "Acesso negado ao Owner Panel.", flags: MessageFlags.Ephemeral });
      return true;
    }
    const ownerAction = interaction.customId.slice("zsowner:".length);
    if ((ownerAction === "guild" || ownerAction === "role") && !interaction.guild) {
      await interaction.reply({ content: "Esta opção antiga precisa ser usada dentro de um servidor.", flags: MessageFlags.Ephemeral });
      return true;
    }

    const purchaseAction = ownerAction.match(/^(approve|reject):([0-9a-f-]{36})$/i);
    if (purchaseAction) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const result = await storeApi("/v1/purchases/" + purchaseAction[2] + "/" + purchaseAction[1], "POST", {});
        const purchase = result.purchase;
        if (purchaseAction[1] === "approve" && purchase.platform === "discord") {
          const user = await interaction.client.users.fetch(purchase.userId).catch(() => null);
          if (user) await user.send("Pagamento confirmado: " + purchase.quantity + " salas adicionadas ao seu saldo.").catch(() => {});
        }
        return interaction.editReply(purchaseAction[1] === "approve" ? "Compra confirmada e saldo creditado." : "Compra recusada.");
      } catch (error) { return interaction.editReply("Falha: " + String(error.message).slice(0, 200)); }
    }


    if (ownerAction === "pix") {
      const modal = new ModalBuilder().setCustomId("zsowner:pix-submit").setTitle("Configurar Pix");
      const key = new TextInputBuilder().setCustomId("pixKey").setLabel("Chave Pix").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(120);
      const receiver = new TextInputBuilder().setCustomId("pixReceiver").setLabel("Nome do recebedor").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80);
      const city = new TextInputBuilder().setCustomId("pixCity").setLabel("Cidade").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(25).setValue("BRASIL");
      modal.addComponents(new ActionRowBuilder().addComponents(key), new ActionRowBuilder().addComponents(receiver), new ActionRowBuilder().addComponents(city));
      await interaction.showModal(modal);
      return true;
    }
    if (ownerAction === "purchases") {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const result = await storeApi("/v1/purchases");
        const pending = (result.purchases || []).filter(item => item.status === "pending").slice(0, 5);
        const text = pending.length ? pending.map(item => "・" + item.id.slice(0, 8) + " — " + item.platform + " " + item.userId + " — " + item.quantity + " salas — R$ " + Number(item.amount).toFixed(2).replace(".", ",")).join("\n") : "Nenhuma compra pendente.";
        const container = new ContainerBuilder();
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# Compras pendentes\n" + text + "\n\nConfirme somente após verificar o recebimento no banco."));
        const rows = pending.map(item => new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("zsowner:approve:" + item.id).setLabel("Confirmar " + item.id.slice(0, 5)).setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("zsowner:reject:" + item.id).setLabel("Recusar").setStyle(ButtonStyle.Danger)
        ));
        return interaction.editReply({ flags: MessageFlags.IsComponentsV2, components: [container, ...rows] });
      } catch (error) { return interaction.editReply("Falha ao carregar compras: " + String(error.message).slice(0, 200)); }
    }

    if (ownerAction === "price") {
      const modal = new ModalBuilder().setCustomId("zsowner:price-submit").setTitle("Preço por sala");
      const price = new TextInputBuilder().setCustomId("price").setLabel("Preço em reais (ex.: 1.50)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(12);
      modal.addComponents(new ActionRowBuilder().addComponents(price));
      await interaction.showModal(modal);
      return true;
    }
    if (ownerAction === "guild") {
      storage.updateGlobal(data => { data.rewardGuildId = interaction.guild.id; data.rewardRoleId = null; return data; });
      const result = await storeApi("/v1/store");
      await interaction.update({ ...panels.createOwnerPanel({ ...storage.getGlobal(), ...(result.store || {}) }), flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
      return true;
    }
    if (ownerAction === "role") {
      const select = new RoleSelectMenuBuilder().setCustomId("zsowner:role-submit").setPlaceholder("Selecione o cargo de recompensa").setMinValues(1).setMaxValues(1);
      await interaction.reply({ content: "Selecione o cargo neste servidor. O servidor atual será usado como destino da recompensa.", components: [new ActionRowBuilder().addComponents(select)], flags: MessageFlags.Ephemeral });
      return true;
    }
    if (ownerAction === "refresh") {
      const result = await storeApi("/v1/store");
      await interaction.update({ ...panels.createOwnerPanel({ ...storage.getGlobal(), ...(result.store || {}) }), flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
      return true;
    }
    return true;
  }
  if (!interaction.customId.startsWith("zyphor:")) return false;
  if (!interaction.guild) {
    await interaction.reply({ content: "Este painel só funciona dentro de um servidor.", flags: MessageFlags.Ephemeral });
    return true;
  }

  const action = interaction.customId.slice("zyphor:".length);
  if (["rooms","logs","tickets","verification","profile"].includes(action) && !canConfigure(interaction)) {
    await interaction.reply({content:"Você não tem permissão para configurar este servidor.",flags:MessageFlags.Ephemeral});
    return true;
  }
  if (action === "rooms") {
    const menu = settingsMenu("rooms-choice", "Configurações das salas", [
      {label:"Canal dos painéis fixos",value:"channel",description:"Onde publicar os painéis de sala"},
      {label:"Cargos administradores",value:"roles",description:"Cargos autorizados a administrar salas"},
      {label:"DM do mediador: ativar",value:"dm-on"},
      {label:"DM do mediador: desativar",value:"dm-off"},
      {label:"Apagar DM após 5 minutos",value:"dm-5"},
      {label:"Apagar DM após 15 minutos",value:"dm-15"},
      {label:"Apagar DM após 30 minutos",value:"dm-30"},
      {label:"Apagar DM após 60 minutos",value:"dm-60"}
    ]);
    await interaction.reply({content:"**Salas e modos** — escolha uma configuração:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
    return true;
  }
  if (action === "logs") {
    const menu = channelMenu("logs-channel", "Selecione o canal de registros", [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
    await interaction.reply({content:"Selecione o canal que receberá os registros:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
    return true;
  }
  if (action === "tickets") {
    const menu = settingsMenu("tickets-choice", "O que deseja configurar?", [
      {label:"Ativar sistema",value:"enable"},{label:"Desativar sistema",value:"disable"},{label:"Categoria",value:"category"},{label:"Canal do painel",value:"panel"},
      {label:"Equipe de atendimento",value:"staff"},{label:"Canal de logs dos tickets",value:"logs"},{label:"Modo de abertura",value:"mode"},{label:"Aparência do painel",value:"appearance"},{label:"Adicionar assunto + emoji",value:"topic-add"},{label:"Editar emoji dos assuntos",value:"topic-emoji"},{label:"Remover assunto",value:"topic-remove"},{label:"Publicar painel de tickets",value:"publish"}
    ]);
    await interaction.reply({content:"**Tickets** — escolha uma configuração:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
    return true;
  }
  if (action === "verification") {
    const menu = settingsMenu("verification-choice", "O que deseja configurar?", [
      {label:"Ativar sistema",value:"enable"},{label:"Desativar sistema",value:"disable"},{label:"Canal do painel",value:"channel"},{label:"Canal de logs da verificação",value:"logs"},{label:"Cargo de verificado",value:"role"},{label:"Aparência e botão",value:"appearance"},{label:"Foto/banner do painel",value:"image"},{label:"Publicar painel",value:"publish"}
    ]);
    await interaction.reply({content:"**Verificação** — escolha uma configuração:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
    return true;
  }
  if (action === "profile") {
    const menu = settingsMenu("profile-choice", "O que deseja editar?", [
      {label:"Nome no servidor",value:"nick"},{label:"Avatar do servidor",value:"avatar"},
      {label:"Banner do servidor",value:"banner"},{label:"Bio do servidor",value:"bio"},
      {label:"Editar perfil completo",value:"all"}
    ]);
    await interaction.reply({content:"**Perfil do ZYPhor Salas neste servidor** — as alterações não mudam o perfil global do bot:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
    return true;
  }
  const createMatch = action.match(/^room:create:([a-z0-9_-]{2,40})$/i);
  if (createMatch) {
    if (!config.api.baseUrl || !config.api.key) {
      await interaction.reply({ content: "A API não está configurada.", flags: MessageFlags.Ephemeral });
      return true;
    }
    const baseUrl = config.api.baseUrl.replace(/\/+$/, "");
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
    const guildData = storage.getGuild(interaction.guild.id);
    const roomAdminRoles = guildData.systems?.rooms?.adminRoles || [];
    const isRoomAdmin = interaction.member.roles.cache.some(role => roomAdminRoles.includes(role.id));
    if (!canConfigure(interaction) && !isRoomAdmin) {
      await interaction.reply({content:"Você não tem permissão para administrar as salas deste servidor.",flags:MessageFlags.Ephemeral});
      return true;
    }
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
    await sendLog(interaction.guild, "🗂️ Registro de sala atualizado por " + interaction.user + "\nModo: **" + room.modeId + "**\nEstado: **" + room.status + "**\nRegistro: `" + room.id + "`");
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
  if (!canConfigure(interaction)) {
    await interaction.reply({ content: "Você não tem permissão para usar este painel.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (action === "permissions") {
    const select = new RoleSelectMenuBuilder().setCustomId("zyphor:config-managers").setPlaceholder("Selecione os cargos gestores").setMinValues(0).setMaxValues(10);
    await interaction.reply({ content: "Escolha os cargos que poderão usar /config neste servidor. O dono e administradores continuam com acesso.", components: [new ActionRowBuilder().addComponents(select)], flags: MessageFlags.Ephemeral });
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
    if (response.status === 402 && payload.error === "insufficient_balance") {
      if (!payload.pixEnabled || Number(payload.roomPrice) <= 0) return interaction.editReply("Seu saldo acabou, mas a loja ainda não está configurada pelo proprietário. Tente novamente mais tarde.");
      const menu = new StringSelectMenuBuilder().setCustomId("zsstore:buy-quantity").setPlaceholder("Escolha quantas salas deseja comprar").setMinValues(1).setMaxValues(1)
        .addOptions([5, 10, 25, 50, 100].map(q => ({ label: q + " salas", value: String(q), description: "Total: R$ " + (Number(payload.roomPrice || 0) * q).toFixed(2).replace(".", ",") })));
      const panel = new ContainerBuilder();
      panel.addTextDisplayComponents(new TextDisplayBuilder().setContent("# ZYPhor Salas — Saldo insuficiente\nSeu saldo acabou. Escolha um pacote para comprar mais salas."));
      return interaction.editReply({ flags: MessageFlags.IsComponentsV2, components: [panel, new ActionRowBuilder().addComponents(menu)] });
    }
    return interaction.editReply("Não foi possível registrar a sala: " + String(payload.message || "erro da API").slice(0, 300));
  }
  const room = payload.room;
  const guildSettings = storage.getGuild(interaction.guild.id);
  const roomSettings = guildSettings.systems?.rooms || {};
  const modeResponse = await fetch(baseUrl + "/v1/modes/" + encodeURIComponent(modeId), { headers: { Authorization: "Bearer " + config.api.key }, signal: AbortSignal.timeout(8000) });
  const modePayload = await modeResponse.json().catch(() => ({}));
  const mode = modePayload.mode || { id: modeId, name: modeId, settings: {} };
  const targetChannelId = roomSettings.panelChannel || interaction.channelId;
  const targetChannel = await interaction.guild.channels.fetch(targetChannelId).catch(() => null);
  if (!targetChannel || !targetChannel.isTextBased() || !targetChannel.isSendable()) return interaction.editReply("Sala registrada, mas não encontrei um canal de texto válido para publicar o painel. Configure o canal em /config → Salas e modos.");
  const panelMessage = await targetChannel.send({ ...panels.createRoomPanel(room, mode) });
  await storage.updateGuild(interaction.guild.id, data => {
    data.systems.rooms ||= {};
    data.systems.rooms.activeRooms ||= [];
    data.systems.rooms.activeRooms = data.systems.rooms.activeRooms.filter(item => item.roomId !== room.id);
    data.systems.rooms.activeRooms.unshift({ roomId: room.id, channelId: targetChannel.id, messageId: panelMessage.id, modeId, creatorId: interaction.user.id, guildId: interaction.guild.id, createdAt: new Date().toISOString() });
    data.systems.rooms.activeRooms = data.systems.rooms.activeRooms.slice(0, 50);
    return data;
  });
  if (roomSettings.dmEnabled !== false) {
    const dm = await interaction.user.send({ ...panels.createMediatorDm(room, mode) }).catch(() => null);
    if (dm) {
      const deleteMinutes = Math.min(1440, Math.max(1, Number(roomSettings.dmDeleteAfterMinutes) || 15));
      setTimeout(() => dm.delete().catch(() => {}), deleteMinutes * 60_000).unref?.();
    }
  }
  await sendLog(interaction.guild, "<:fx_criar:1585723899172364402> Sala registrada por " + interaction.user + "\\nModo: **" + modeId + "**\\nID: `" + room.roomCode + "`\\nCapacidade: **" + room.capacity + "**\\nPainel: " + targetChannel);
  return interaction.editReply(" <:fx_ok:1585723930788888586> Sala registrada! O painel fixo foi publicado em " + targetChannel + (roomSettings.dmEnabled === false ? "." : " e enviei o painel do mediador pela DM."));
}

async function handleInteraction(interaction) {
  try {
    if (interaction.guild && interaction.customId && String(interaction.customId).startsWith("zyphor:set:")) {
      if (!canConfigure(interaction)) {
        await interaction.reply({content:"Você não tem permissão para alterar estas configurações.",flags:MessageFlags.Ephemeral});
        return true;
      }
      const key = interaction.customId.slice("zyphor:set:".length);
      const value = interaction.values?.[0];
      if (interaction.isStringSelectMenu()) {
        if (["verification-channel","tickets-panel","verification-log","tickets-log"].includes(key)) {
          const selectedId = value;
          const selectedChannel = interaction.guild.channels.cache.get(selectedId);
          const validTypes = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
          if (!selectedChannel || !validTypes.includes(selectedChannel.type)) {
            await interaction.reply({content:"Esse canal não está disponível. Abra a seleção novamente e escolha um canal de texto.",flags:MessageFlags.Ephemeral});
            return true;
          }
          const savedData = await storage.updateGuild(interaction.guild.id, d => {
            d.systems ||= {};
            if (key === "verification-channel") d.systems.verification = { ...(d.systems.verification || {}), channelId: selectedId };
            else if (key === "tickets-panel") d.systems.tickets = { ...(d.systems.tickets || {}), panelChannelId: selectedId };
            else if (key === "verification-log") d.systems.verification = { ...(d.systems.verification || {}), logChannelId: selectedId };
            else d.systems.tickets = { ...(d.systems.tickets || {}), logChannelId: selectedId };
            return d;
          });
          const persistedData = storage.getGuild(interaction.guild.id);
          const persistedId = key === "verification-channel" ? persistedData.systems?.verification?.channelId
            : key === "tickets-panel" ? persistedData.systems?.tickets?.panelChannelId
            : key === "verification-log" ? persistedData.systems?.verification?.logChannelId
            : persistedData.systems?.tickets?.logChannelId;
          if (String(persistedId || "") !== selectedId) {
            throw new Error("O Discord recebeu sua seleção, mas não consegui confirmar que o canal foi gravado no arquivo de configuração. Tente novamente.");
          }
          await interaction.update({
            content: (key === "verification-channel" ? "Canal de verificação salvo e confirmado: " : key === "tickets-panel" ? "Canal do painel de tickets salvo e confirmado: " : key === "verification-log" ? "Canal de logs da verificação salvo: " : "Canal de logs dos tickets salvo: ") + selectedChannel.toString() + ".",
            components: []
          });
          return true;
        }
        if (key === "rooms-choice") {
          if (value === "dm-on" || value === "dm-off") {
            await storage.updateGuild(interaction.guild.id, d => { d.systems.rooms.dmEnabled = value === "dm-on"; return d; });
            await interaction.reply({content:"DM do mediador " + (value === "dm-on" ? "ativada" : "desativada") + ".",flags:MessageFlags.Ephemeral});
            return true;
          }
          if (/^dm-(5|15|30|60)$/.test(value)) {
            const minutes = Number(value.slice(3));
            await storage.updateGuild(interaction.guild.id, d => { d.systems.rooms.dmDeleteAfterMinutes = minutes; return d; });
            await interaction.reply({content:"A DM será apagada após " + minutes + " minutos.",flags:MessageFlags.Ephemeral});
            return true;
          }
          const menu = value === "channel"
            ? channelMenu("rooms-channel", "Selecione o canal dos painéis fixos", [ChannelType.GuildText, ChannelType.GuildAnnouncement])
            : roleMenu("rooms-roles", "Selecione os cargos administradores");
          await interaction.reply({content:"Selecione a configuração:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
          return true;
        }
        if (key === "tickets-choice" && (value === "enable" || value === "disable")) { await storage.updateGuild(interaction.guild.id,d=>{d.systems.tickets.enabled=value==="enable";return d;}); await interaction.reply({content:"Sistema de tickets "+(value==="enable"?"ativado":"desativado")+".",flags:MessageFlags.Ephemeral}); return true; }
        if (key === "tickets-choice" && value === "publish") {
          try {
            const channel = await ticketSystem.publishConfiguredPanel(interaction.guild, "tickets");
            await interaction.reply({content:"Painel de tickets publicado em " + channel + ".",flags:MessageFlags.Ephemeral});
          } catch (error) {
            await interaction.reply({content:error.message,flags:MessageFlags.Ephemeral});
          }
          return true;
        }
        if (key === "tickets-choice" && value === "appearance") {
          const current = storage.getGuild(interaction.guild.id).systems.tickets;
          const modal = new ModalBuilder().setCustomId("zyphor:set:tickets-appearance").setTitle("Aparência dos tickets");
          const imageField = new TextInputBuilder().setCustomId("image").setLabel("URL HTTPS de imagem/GIF (opcional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500);
          if (current.image) imageField.setValue(current.image);
          modal.addComponents(
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("title").setLabel("Título do painel").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100).setValue(current.title || "Central de atendimento")),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("description").setLabel("Descrição").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000).setValue(current.description || "Escolha um assunto para abrir seu ticket.")),
            new ActionRowBuilder().addComponents(imageField)
          );
          await interaction.showModal(modal);
          return true;
        }
        if (key === "tickets-choice" && value === "topic-add") {
          const modal = new ModalBuilder().setCustomId("zyphor:set:tickets-topic-add").setTitle("Adicionar assunto");
          modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("topic").setLabel("Nome do assunto").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80)),new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("emoji").setLabel("Emoji (Unicode ou <:nome:id>)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(100)));
          await interaction.showModal(modal);
          return true;
        }
        if (key === "tickets-choice" && value === "topic-emoji") {
          const topics = storage.getGuild(interaction.guild.id).systems.tickets.topics || [];
          if (!topics.length) { await interaction.reply({content:"Cadastre um assunto primeiro.",flags:MessageFlags.Ephemeral}); return true; }
          const menu = settingsMenu("tickets-topic-emoji", "Escolha o assunto", topics.slice(0,25).map((topic,index)=>({label:String(topic).slice(0,100),value:String(index)})));
          await interaction.reply({content:"Selecione o assunto cujo emoji deseja editar:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
          return true;
        }
        if (key === "tickets-topic-emoji") {
          const index=Number(value), current=storage.getGuild(interaction.guild.id).systems.tickets.topicEmojis?.[index] || "";
          const modal=new ModalBuilder().setCustomId("zyphor:set:tickets-topic-emoji-submit:"+index).setTitle("Emoji do assunto");
          const field=new TextInputBuilder().setCustomId("emoji").setLabel("Emoji (Unicode ou <:nome:id>)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(100);
          if(current) field.setValue(current);
          modal.addComponents(new ActionRowBuilder().addComponents(field));
          await interaction.showModal(modal); return true;
        }
        if (key === "tickets-choice" && value === "topic-remove") {
          const topics = storage.getGuild(interaction.guild.id).systems.tickets.topics || [];
          if (!topics.length) {
            await interaction.reply({content:"Não há assuntos cadastrados para remover.",flags:MessageFlags.Ephemeral});
            return true;
          }
          const menu = settingsMenu("tickets-topic-remove", "Selecione o assunto", topics.slice(0,25).map((topic,index)=>({label:String(topic).slice(0,100),value:String(index)})));
          await interaction.reply({content:"Qual assunto deseja remover?",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
          return true;
        }
        if (key === "tickets-choice") {
          const menu = value === "category"
            ? channelMenu("tickets-category", "Selecione a categoria", [ChannelType.GuildCategory])
            : value === "logs"
              ? channelOptionsMenu(interaction.guild, "tickets-log", "Escolha o canal de logs dos tickets", [ChannelType.GuildText, ChannelType.GuildAnnouncement])
            : value === "panel"
              ? channelOptionsMenu(interaction.guild, "tickets-panel", "Escolha onde publicar os tickets", [ChannelType.GuildText, ChannelType.GuildAnnouncement])
              : value === "staff"
                ? roleMenu("tickets-staff", "Selecione os cargos de atendimento", 2)
                : settingsMenu("tickets-mode", "Escolha o modo de abertura", [{label:"Botões",value:"button"},{label:"Menu de seleção",value:"select"}]);
          if (!menu) {
            await interaction.reply({content:"Não encontrei canais de texto disponíveis neste servidor.",flags:MessageFlags.Ephemeral});
            return true;
          }
          await interaction.reply({content:"Selecione a opção:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
          return true;
        }
        if (key === "profile-choice") {
          const current = storage.getGuild(interaction.guild.id).systems.profile || {};
          const selected = value === "all" ? ["nick","bio","avatar","banner"] : [value];
          const definitions = {
            nick: ["nick","Nome no servidor (até 32 caracteres)",TextInputStyle.Short,32,current.nick],
            bio: ["bio","Bio do servidor (até 190 caracteres)",TextInputStyle.Paragraph,190,current.bio],
            avatar: ["avatar","URL HTTPS do avatar (opcional)",TextInputStyle.Short,500,current.avatarUrl],
            banner: ["banner","URL HTTPS do banner (opcional)",TextInputStyle.Short,500,current.bannerUrl]
          };
          const fields = selected.filter(key=>definitions[key]).map(key=>{
            const [id,label,style,maxLength,existing]=definitions[key];
            const field=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(false).setMaxLength(maxLength);
            if(existing) field.setValue(existing);
            return field;
          });
          if(!fields.length) {
            await interaction.reply({content:"Escolha uma opção válida de perfil.",flags:MessageFlags.Ephemeral});
            return true;
          }
          const modal = new ModalBuilder().setCustomId("zyphor:set:profile-submit:"+selected.join(",")).setTitle("Editar perfil do ZYPhor Salas");
          modal.addComponents(...fields.map(field => new ActionRowBuilder().addComponents(field)));
          await interaction.showModal(modal);
          return true;
        }
        if (key === "verification-choice" && (value === "enable" || value === "disable")) { await storage.updateGuild(interaction.guild.id,d=>{d.systems.verification.enabled=value==="enable";return d;}); await interaction.reply({content:"Sistema de verificação "+(value==="enable"?"ativado":"desativado")+".",flags:MessageFlags.Ephemeral}); return true; }
        if (key === "verification-choice" && value === "publish") {
          try {
            const channel = await ticketSystem.publishConfiguredPanel(interaction.guild, "verification");
            await interaction.reply({content:"Painel de verificação publicado em " + channel + ".",flags:MessageFlags.Ephemeral});
          } catch (error) {
            await interaction.reply({content:error.message,flags:MessageFlags.Ephemeral});
          }
          return true;
        }
        if (key === "verification-choice" && value === "image") {
          const current=storage.getGuild(interaction.guild.id).systems.verification || {};
          const modal=new ModalBuilder().setCustomId("zyphor:set:verification-image").setTitle("Foto/banner da verificação");
          const field=new TextInputBuilder().setCustomId("image").setLabel("URL HTTPS de imagem ou GIF (vazio remove)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500);
          if(current.image) field.setValue(current.image);
          modal.addComponents(new ActionRowBuilder().addComponents(field));
          await interaction.showModal(modal); return true;
        }
        if (key === "verification-choice" && value === "appearance") {
          const current=storage.getGuild(interaction.guild.id).systems.verification || {};
          const modal=new ModalBuilder().setCustomId("zyphor:set:verification-appearance").setTitle("Painel de verificação");
          const fields=[
            new TextInputBuilder().setCustomId("title").setLabel("Título").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100).setValue(current.title||"Verificação do servidor"),
            new TextInputBuilder().setCustomId("description").setLabel("Descrição do painel").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000).setValue(current.description||"Clique no botão abaixo para receber seu código privado."),
            new TextInputBuilder().setCustomId("buttonLabel").setLabel("Nome do botão").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80).setValue(current.buttonLabel||"Verificar conta"),
            new TextInputBuilder().setCustomId("buttonEmoji").setLabel("Emoji do botão (opcional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(100),
            new TextInputBuilder().setCustomId("buttonStyle").setLabel("Cor: Primary, Secondary, Success ou Danger").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(10).setValue(current.buttonStyle||"Success")
          ];
          modal.addComponents(...fields.map(field=>new ActionRowBuilder().addComponents(field)));
          await interaction.showModal(modal); return true;
        }
        if (key === "verification-choice") {
          if (value === "logs") {
            const menu=channelOptionsMenu(interaction.guild,"verification-log","Escolha o canal de logs da verificação",[ChannelType.GuildText,ChannelType.GuildAnnouncement]);
            if(!menu) return interaction.reply({content:"Não encontrei canais de texto disponíveis.",flags:MessageFlags.Ephemeral});
            await interaction.reply({content:"Selecione o canal exclusivo para registros de verificação:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
            return true;
          }
          if (value === "channel") {
            const currentId = storage.getGuild(interaction.guild.id).systems?.verification?.channelId;
            const currentChannel = currentId ? interaction.guild.channels.cache.get(currentId) : null;
            const menu = channelOptionsMenu(interaction.guild, "verification-channel", "Escolha onde publicar a verificação", [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
            if (!menu) {
              await interaction.reply({content:"Não encontrei canais de texto disponíveis neste servidor.",flags:MessageFlags.Ephemeral});
              return true;
            }
            await interaction.reply({
              content: "**Canal do painel de verificação**\nEscolha onde publicar o painel.\nCanal atual: " + (currentChannel ? currentChannel.toString() : "Nenhum canal configurado."),
              components:[new ActionRowBuilder().addComponents(menu)],
              flags:MessageFlags.Ephemeral
            });
            return true;
          }
          const menu = roleMenu("verification-role", "Selecione o cargo de verificado", 1);
          await interaction.reply({content:"Selecione o cargo que será entregue após a aprovação da verificação:",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});
          return true;
        }
        if (key === "tickets-mode") {
          await storage.updateGuild(interaction.guild.id, d => { d.systems.tickets.mode = value; return d; });
          await interaction.update({content:"Modo de abertura dos tickets salvo: **"+(value==="select"?"menu de seleção":"botões")+"**.",components:[]});
          return true;
        }
      }
        if (interaction.isModalSubmit() && key.startsWith("profile-submit:")) {
        const selectedFields = key.slice("profile-submit:".length).split(",");
        const readField = id => selectedFields.includes(id) ? interaction.fields.getTextInputValue(id).trim() : "";
        const nick = readField("nick");
        const bio = readField("bio");
        const avatarUrl = readField("avatar");
        const bannerUrl = readField("banner");
        if (nick.length > 32 || bio.length > 190) {
          await interaction.reply({content:"O nome aceita até 32 caracteres e a bio até 190.",flags:MessageFlags.Ephemeral});
          return true;
        }
        for (const url of [avatarUrl, bannerUrl]) {
          if (url && !/^https:\/\//i.test(url)) {
            await interaction.reply({content:"As imagens precisam usar URLs HTTPS diretas.",flags:MessageFlags.Ephemeral});
            return true;
          }
        }
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        async function imageData(url, label) {
          if (!url) return null;
          const parsed = new URL(url);
          if (["localhost","127.0.0.1","0.0.0.0"].includes(parsed.hostname) || parsed.hostname.endsWith(".local")) throw new Error("URL de " + label + " inválida.");
          const response = await fetch(url, {redirect:"error",signal:AbortSignal.timeout(15000)});
          if (!response.ok) throw new Error("Não consegui baixar o " + label + ".");
          const type = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
          if (!["image/png","image/jpeg","image/webp","image/gif"].includes(type)) throw new Error("O " + label + " precisa ser PNG, JPG, WEBP ou GIF.");
          const bytes = Buffer.from(await response.arrayBuffer());
          if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("O " + label + " precisa ter no máximo 8 MB.");
          return "data:" + type + ";base64," + bytes.toString("base64");
        }
        try {
          const body = {};
          if (nick) body.nick = nick;
          if (bio) body.bio = bio;
          const avatar = await imageData(avatarUrl, "avatar");
          const banner = await imageData(bannerUrl, "banner");
          if (avatar) body.avatar = avatar;
          if (banner) body.banner = banner;
          if (!Object.keys(body).length) return interaction.editReply("Nenhuma alteração foi informada.");
          const response = await fetch("https://discord.com/api/v10/guilds/" + interaction.guild.id + "/members/@me", {
            method:"PATCH",
            headers:{"Authorization":"Bot " + process.env.DISCORD_TOKEN,"Content-Type":"application/json"},
            body:JSON.stringify(body),
            signal:AbortSignal.timeout(15000)
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.message || "O Discord recusou a alteração do perfil (HTTP " + response.status + ").");
          await storage.updateGuild(interaction.guild.id, d => {
            d.systems.profile ||= {};
            Object.assign(d.systems.profile, {nick: nick || d.systems.profile.nick || "", bio: bio || d.systems.profile.bio || "", avatarUrl: avatarUrl || d.systems.profile.avatarUrl || "", bannerUrl: bannerUrl || d.systems.profile.bannerUrl || ""});
            return d;
          });
          await sendLog(interaction.guild, "🪪 Perfil do ZYPhor Salas atualizado neste servidor por " + interaction.user + ".");
          return interaction.editReply("Perfil do ZYPhor Salas atualizado neste servidor! O perfil global do bot não foi alterado.");
        } catch (error) {
          return interaction.editReply("Não consegui atualizar o perfil: " + String(error.message || error).slice(0, 250));
        }
      }
      if (interaction.isModalSubmit() && key === "tickets-appearance") {
        const title = interaction.fields.getTextInputValue("title").trim();
        const description = interaction.fields.getTextInputValue("description").trim();
        const image = interaction.fields.getTextInputValue("image").trim();
        if (image && !/^https:\/\//i.test(image)) {
          await interaction.reply({content:"A imagem/GIF precisa usar uma URL HTTPS.",flags:MessageFlags.Ephemeral});
          return true;
        }
        await storage.updateGuild(interaction.guild.id,d=>{d.systems.tickets.title=title;d.systems.tickets.description=description;d.systems.tickets.image=image;return d;});
        await interaction.reply({content:"Aparência do painel de tickets salva.",flags:MessageFlags.Ephemeral});
        return true;
      }
      if (interaction.isModalSubmit() && key === "verification-image") {
        const image=interaction.fields.getTextInputValue("image").trim();
        if(image && !/^https:\/\//i.test(image)) { await interaction.reply({content:"A imagem precisa usar uma URL HTTPS.",flags:MessageFlags.Ephemeral}); return true; }
        await storage.updateGuild(interaction.guild.id,d=>{d.systems.verification ||= {};d.systems.verification.image=image;return d;});
        await interaction.reply({content:"Imagem/GIF do painel salvo. Publique o painel novamente para aplicar.",flags:MessageFlags.Ephemeral}); return true;
      }
      if (interaction.isModalSubmit() && key === "verification-appearance") {
        const title=interaction.fields.getTextInputValue("title").trim(), description=interaction.fields.getTextInputValue("description").trim();
        const buttonLabel=interaction.fields.getTextInputValue("buttonLabel").trim(), buttonEmoji=interaction.fields.getTextInputValue("buttonEmoji").trim();
        const buttonStyle=interaction.fields.getTextInputValue("buttonStyle").trim();
        if(!["Primary","Secondary","Success","Danger"].includes(buttonStyle)) { await interaction.reply({content:"Cor inválida. Use Primary, Secondary, Success ou Danger.",flags:MessageFlags.Ephemeral}); return true; }
        await storage.updateGuild(interaction.guild.id,d=>{d.systems.verification ||= {};Object.assign(d.systems.verification,{title,description,buttonLabel,buttonEmoji,buttonStyle});return d;});
        await interaction.reply({content:"Painel e botão de verificação atualizados. Publique o painel novamente para aplicar no canal.",flags:MessageFlags.Ephemeral}); return true;
      }
      if (interaction.isModalSubmit() && key.startsWith("tickets-topic-emoji-submit:")) {
        const index=Number(key.split(":").pop()), emoji=interaction.fields.getTextInputValue("emoji").trim();
        await storage.updateGuild(interaction.guild.id,d=>{d.systems.tickets.topicEmojis ||= [];d.systems.tickets.topicEmojis[index]=emoji;return d;});
        await interaction.reply({content:"Emoji do assunto salvo. Publique o painel novamente para atualizar os botões/menu.",flags:MessageFlags.Ephemeral}); return true;
      }
      if (interaction.isModalSubmit() && key === "tickets-topic-add") {
        const topic=interaction.fields.getTextInputValue("topic").trim(), emoji=interaction.fields.getTextInputValue("emoji").trim();
        await storage.updateGuild(interaction.guild.id,d=>{
          d.systems.tickets.topics ||= []; d.systems.tickets.topicEmojis ||= [];
          if(d.systems.tickets.topics.length<25 && !d.systems.tickets.topics.some(x=>x.toLowerCase()===topic.toLowerCase())) { d.systems.tickets.topics.push(topic); d.systems.tickets.topicEmojis.push(emoji); }
          return d;
        });
        await interaction.reply({content:"Assunto adicionado (limite de 25 opções).",flags:MessageFlags.Ephemeral});
        return true;
      }
      if (interaction.isStringSelectMenu() && key === "tickets-topic-remove") {
        const index=Number(value);
        await storage.updateGuild(interaction.guild.id,d=>{if(Number.isInteger(index)&&index>=0&&index<d.systems.tickets.topics.length)d.systems.tickets.topics.splice(index,1);d.systems.tickets.topicEmojis?.splice(index,1);return d;});
        await interaction.update({content:"Assunto removido.",components:[]});
        return true;
      }
    if (interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu()) {
        const selected = interaction.values;
        await storage.updateGuild(interaction.guild.id, d => {
          d.systems ||= {};
          d.systems.rooms ||= {enabled:true,panelChannel:null,adminRoles:[],roomCounter:0};
          d.systems.logs ||= {channelId:null};
          d.systems.tickets ||= {categoryId:null,panelChannelId:null,staffRoles:[],mode:"button",title:"Central de atendimento",description:"Escolha um assunto para abrir seu ticket.",image:"",topics:["Suporte","Dúvidas"]};
          d.systems.verification ||= {channelId:null,roleId:null};
          if(key==="rooms-channel") d.systems.rooms.panelChannel=selected[0];
          else if(key==="rooms-roles") d.systems.rooms.adminRoles=selected;
          else if(key==="logs-channel") d.systems.logs.channelId=selected[0];
          else if(key==="tickets-category") d.systems.tickets.categoryId=selected[0];
          else if(key==="tickets-panel") d.systems.tickets.panelChannelId=selected[0];
          else if(key==="tickets-staff") d.systems.tickets.staffRoles=selected;
          else if(key==="verification-channel") d.systems.verification.channelId=selected[0];
          else if(key==="verification-role") d.systems.verification.roleId=selected[0];
          return d;
        });
        if (key === "verification-channel") {
          const selectedChannel = interaction.guild.channels.cache.get(selected[0]);
          await interaction.update({content:"Canal de verificação salvo: " + (selectedChannel ? selectedChannel.toString() : "<#"+selected[0]+">") + ".\nAgora use **Publicar painel** para enviar o painel nesse canal.",components:[]});
        } else if (key === "verification-role") {
          const selectedRole = interaction.guild.roles.cache.get(selected[0]);
          await interaction.update({content:"Cargo de verificado salvo: " + (selectedRole ? selectedRole.toString() : selected[0]) + ".",components:[]});
        } else {
          await interaction.update({content:"Configuração salva neste servidor.",components:[]});
        }
        return true;
      }
    }
    if (interaction.isRoleSelectMenu() && interaction.customId === "zyphor:config-managers") {
      const data = storage.getGuild(interaction.guild.id);
      if (!canConfigure(interaction)) {
        await interaction.reply({ content: "Você não tem permissão para alterar gestores.", flags: MessageFlags.Ephemeral });
        return true;
      }
      await storage.updateGuild(interaction.guild.id, current => {
        current.permissions ||= {};
        current.permissions.configManagers = interaction.values;
        return current;
      });
      await interaction.update({ content: "Cargos gestores salvos. Eles já podem usar /config neste servidor.", components: [] });
      return true;
    }
    if (interaction.isRoleSelectMenu() && interaction.customId === "zsowner:role-submit") {
      if (interaction.user.id !== ticketSystem.OWNER_ID) {
        await interaction.reply({ content: "Acesso negado.", flags: MessageFlags.Ephemeral });
        return true;
      }
      storage.updateGlobal(data => {
        data.rewardGuildId = interaction.guild.id;
        data.rewardRoleId = interaction.values[0];
        return data;
      });
      await interaction.update({ content: "Cargo de recompensa salvo nas configurações globais. A entrega automática ainda depende da integração de pagamento.", components: [] });
      return true;
    }

    if (interaction.isModalSubmit() && interaction.customId === "zsowner:pix-submit") {
      if (interaction.user.id !== ticketSystem.OWNER_ID) { await interaction.reply({ content: "Acesso negado.", flags: MessageFlags.Ephemeral }); return true; }
      const pixKey = interaction.fields.getTextInputValue("pixKey").trim();
      const pixReceiver = interaction.fields.getTextInputValue("pixReceiver").trim();
      const pixCity = interaction.fields.getTextInputValue("pixCity").trim();
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try { await storeApi("/v1/store", "PUT", { pixKey, pixReceiver, pixCity }); return interaction.editReply("Dados Pix salvos na API central."); }
      catch (error) { return interaction.editReply("Erro ao salvar Pix: " + String(error.message).slice(0, 200)); }
    }

    if (interaction.isModalSubmit() && interaction.customId === "zsowner:price-submit") {
      if (interaction.user.id !== ticketSystem.OWNER_ID) {
        await interaction.reply({ content: "Acesso negado.", flags: MessageFlags.Ephemeral });
        return true;
      }
      const raw = interaction.fields.getTextInputValue("price").trim().replace(",", ".");
      const price = Number(raw);
      if (!Number.isFinite(price) || price < 0.01 || price > 10000) {
        await interaction.reply({ content: "Informe um preço válido entre R$ 0,00 e R$ 100.000,00.", flags: MessageFlags.Ephemeral });
        return true;
      }
      try { await storeApi("/v1/store", "PUT", { roomPrice: Math.round(price * 100) / 100 }); }
      catch (error) { await interaction.reply({ content: "Erro ao salvar preço: " + String(error.message).slice(0, 200), flags: MessageFlags.Ephemeral }); return true; }
      await interaction.reply({ content: "Preço por sala salvo na API: R$ " + (Math.round(price * 100) / 100).toFixed(2).replace(".", ",") + ".", flags: MessageFlags.Ephemeral });
      return true;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "zsstore:buy-quantity") {
      const quantity = Number(interaction.values[0]);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) { await interaction.reply({ content: "Quantidade inválida.", flags: MessageFlags.Ephemeral }); return true; }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const response = await fetch(config.api.baseUrl.replace(/\/+$/, "") + "/public/purchases", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: interaction.user.id, platform: "discord", quantity }),
          signal: AbortSignal.timeout(12000)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "Não foi possível gerar a cobrança.");
        const panel = new ContainerBuilder();
        panel.addTextDisplayComponents(new TextDisplayBuilder().setContent("# ZYPhor Salas — Pix gerado\n**Pacote:** " + quantity + " salas\n**Valor:** R$ " + Number(result.purchase.amount).toFixed(2).replace(".", ",") + "\n**Pedido:** " + result.purchase.id + "\n\n**Pix copia e cola:**\n" + result.pixCopyPaste + "\n\nO saldo será liberado após a conferência do pagamento pelo proprietário."));
        return interaction.editReply({ flags: MessageFlags.IsComponentsV2, components: [panel] });
      } catch (error) { return interaction.editReply("Não consegui gerar o Pix: " + String(error.message).slice(0, 250)); }
    }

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
