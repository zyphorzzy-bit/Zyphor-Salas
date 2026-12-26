"use strict";
const {SlashCommandBuilder,MessageFlags,ActionRowBuilder,StringSelectMenuBuilder}=require("discord.js");
const config=require("./config");
const panels=require("./panels");
const storage=require("./storage");
const OWNER_ID="1533306874513068093";
const configCommand=new SlashCommandBuilder().setName("config").setDescription("Central global de configuração do ZYPhor Salas");
const createCommand=new SlashCommandBuilder().setName("criar").setDescription("Escolher um modo e registrar uma sala");
const allData=[configCommand,createCommand];
async function api(path){
 if(!config.api.baseUrl||!config.api.key) throw new Error("A API central não está configurada na hospedagem.");
 const response=await fetch(config.api.baseUrl.replace(/\/+$/,"")+path,{headers:{Authorization:"Bearer "+config.api.key},signal:AbortSignal.timeout(12000)});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(payload.message||"Erro HTTP "+response.status);
 return payload;
}
async function listModes(){const p=await api("/v1/modes?limit=100");return Array.isArray(p.modes)?p.modes:[];}
async function getMode(id){const modes=await listModes(),n=String(id).trim().toLocaleLowerCase("pt-BR");return modes.find(m=>String(m.id||"").toLocaleLowerCase("pt-BR")===n||String(m.name||"").toLocaleLowerCase("pt-BR")===n)||null;}
async function execute(i){
 if(i.commandName==="config"){
  if(i.user.id!==OWNER_ID)return i.reply({content:"Acesso negado. /config é exclusivo do proprietário global.",flags:MessageFlags.Ephemeral});
  if(!i.guild)return i.reply({content:"Use /config dentro de um servidor.",flags:MessageFlags.Ephemeral});
  return i.reply({...panels.createHomePanel(i.guild.name),flags:MessageFlags.Ephemeral|MessageFlags.IsComponentsV2});
 }
 if(i.commandName==="criar"){
  if(!i.guild)return i.reply({content:"Use /criar dentro de um servidor.",flags:MessageFlags.Ephemeral});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  try{
   const modes=await listModes();if(!modes.length)return i.editReply("Não há modos cadastrados na API.");
   const menu=new StringSelectMenuBuilder().setCustomId("zyphor:create-mode").setPlaceholder("Escolha o modo").setMinValues(1).setMaxValues(1)
    .addOptions(modes.slice(0,25).map(m=>({label:String(m.name||m.id).slice(0,100),value:String(m.id).slice(0,100),description:("ID: "+m.id).slice(0,100)})));
   return i.editReply({content:"## ZYPhor Salas — Criar sala\nPainel privado: selecione o modo desejado.",components:[new ActionRowBuilder().addComponents(menu)]});
  }catch(e){return i.editReply("Não consegui carregar os modos: "+String(e.message).slice(0,250));}
 }
 return false;
}
async function handleGoMessage(message) {
  if (!message.guild || message.author.bot || !/^(?:[!.]?go|gg|g)$/i.test(message.content.trim())) return false;
  const guild = storage.getGuild(message.guild.id);
  const rooms = guild.systems?.rooms?.activeRooms || [];
  const active = rooms.find(item => item.channelId === message.channelId);
  if (!active || !config.api.baseUrl || !config.api.key) return false;
  if (message.author.id === active.creatorId) { /* O criador também pode confirmar GO. */ }
  const base = config.api.baseUrl.replace(/\\/+$/, "");
  try {
    const roomResponse = await fetch(base + "/v1/rooms/" + active.roomId, { headers: { Authorization: "Bearer " + config.api.key }, signal: AbortSignal.timeout(9000) });
    const roomPayload = await roomResponse.json().catch(() => ({}));
    if (!roomResponse.ok || !roomPayload.room || roomPayload.room.status !== "waiting") return true;
    const modeResponse = await fetch(base + "/v1/modes/" + encodeURIComponent(active.modeId), { headers: { Authorization: "Bearer " + config.api.key }, signal: AbortSignal.timeout(9000) });
    const modePayload = await modeResponse.json().catch(() => ({}));
    const mode = modePayload.mode || { id: active.modeId, name: active.modeId, settings: {} };
    const required = Math.max(1, Math.min(Number(roomPayload.room.capacity || 2), Number(mode.settings?.requiredGo || 2)));
    let players = Array.isArray(active.goPlayers) ? active.goPlayers : [];
    if (!players.some(player => player.userId === message.author.id)) players.push({ userId: message.author.id, name: message.member?.displayName || message.author.username, ready: true });
    await storage.updateGuild(message.guild.id, data => {
      const entry = data.systems.rooms.activeRooms.find(item => item.roomId === active.roomId);
      if (entry) entry.goPlayers = players;
      return data;
    });
    const room = { ...roomPayload.room, goPlayers: players, readyPlayers: players.map(player => player.userId), requiredGo: required };
    if (players.length >= required) {
      const startResponse = await fetch(base + "/v1/rooms/" + active.roomId + "/go", { method: "POST", headers: { Authorization: "Bearer " + config.api.key, "Content-Type": "application/json" }, body: JSON.stringify({ actorId: active.creatorId }), signal: AbortSignal.timeout(10000) });
      const started = await startResponse.json().catch(() => ({}));
      if (startResponse.ok && started.room) room.status = started.room.status;
    }
    const channel = await message.guild.channels.fetch(active.channelId).catch(() => null);
    const panelMessage = channel?.isTextBased() ? await channel.messages.fetch(active.messageId).catch(() => null) : null;
    if (panelMessage) await panelMessage.edit(panels.createRoomPanel(room, mode)).catch(() => {});
    await message.react("1585723930788888586").catch(() => {});
    return true;
  } catch (error) { console.error("[ZYPhor Salas] Falha ao processar GO:", error); return true; }
}
async function executePrefix(message){
 if(message.author.bot)return false;
 if(await handleGoMessage(message))return true;

 const saldoMatch=message.content.trim().match(/^!saldo$/i);
 if(saldoMatch){
  if(!config.api.baseUrl||!config.api.key){await message.reply("A API central não está configurada.");return true;}
  try{
   const response=await fetch(config.api.baseUrl.replace(/\/+$/,"")+"/v1/wallet/discord/"+message.author.id,{headers:{Authorization:"Bearer "+config.api.key},signal:AbortSignal.timeout(10000)});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(payload.message||"Falha ao consultar saldo.");
   await message.author.send("ZYPhor Salas — Você possui "+payload.balance+" salas disponíveis. O bônus inicial de 10 salas é concedido uma única vez.");
   await message.reply("Te enviei seu saldo por mensagem privada.");
  }catch(error){await message.reply("Não consegui consultar seu saldo: "+String(error.message).slice(0,180));}
  return true;
 }

 const ownerPanelMatch=message.content.trim().match(/^!painel\s+owner$/i);
 if(ownerPanelMatch){
  if(message.author.id!==OWNER_ID){await message.reply("Acesso negado ao Owner Panel.");return true;}
  if(!config.api.baseUrl||!config.api.key){await message.reply("A API central não está configurada.");return true;}
  try{
   const response=await fetch(config.api.baseUrl.replace(/\/+$/,"")+"/v1/store",{headers:{Authorization:"Bearer "+config.api.key},signal:AbortSignal.timeout(10000)});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(payload.message||"Falha ao carregar a loja.");
   await message.reply({...panels.createOwnerPanel({...storage.getGlobal(),...(payload.store||{})}),flags:MessageFlags.IsComponentsV2});
  }catch(error){await message.reply("Não consegui abrir o Owner Panel: "+String(error.message).slice(0,200));}
  return true;
 }
 if(!message.guild||message.author.bot)return false;
 const match=message.content.trim().match(/^!c\s+(.+)$/i);if(!match)return false;
 try{const mode=await getMode(match[1]);await message.reply(mode?panels.createModePanel(mode):panels.createModeNotFoundPanel(match[1]));}
 catch(e){await message.reply("Não consegui consultar os modos: "+String(e.message).slice(0,250));}
 return true;
}
async function handleComponent(i){
 if(!i.isStringSelectMenu()||i.customId!=="zyphor:create-mode")return false;
 if(!i.guild)return i.reply({content:"Use este seletor dentro de um servidor.",flags:MessageFlags.Ephemeral});
 await i.deferUpdate();
 try{const mode=await getMode(i.values[0]);if(!mode)return i.editReply({content:"Modo não encontrado. Execute /criar novamente.",components:[]});
 return i.editReply({...panels.createModePanel(mode),flags:MessageFlags.Ephemeral|MessageFlags.IsComponentsV2});}
 catch(e){return i.editReply({content:"Falha ao carregar o modo: "+String(e.message).slice(0,250),components:[]});}
}
module.exports={data:configCommand,allData,execute,executePrefix,handleComponent};
