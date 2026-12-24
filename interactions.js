"use strict";
const {MessageFlags,ModalBuilder,TextInputBuilder,TextInputStyle,ActionRowBuilder,UserSelectMenuBuilder,ChannelSelectMenuBuilder,ChannelType}=require("discord.js");
const storage=require("./storage"),utils=require("./utils"),panels=require("./panels"),nix=require("./nix");
const pendingGrants=new Map();
function canConfig(i){return Boolean(i.guild)&&utils.canManageConfig(i.guild,i.member,storage.getGuild(i.guild.id));}
async function handleButton(i){
 const id=i.customId;if(!id.startsWith("zs:"))return false;
 if(id==="zs:back"){await i.update(panels.createHomePanel());return true;}
 if(id.startsWith("zs:config:")){
  if(!canConfig(i)){await i.reply({content:"Você não tem permissão para configurar este servidor.",flags:MessageFlags.Ephemeral});return true;}
  const key=id.split(":")[2];
  if(key==="status"){
   const g=storage.getGuild(i.guild.id);
   const fmt=v=>v?"<#"+v+">":"Não configurado";
   await i.reply({content:"**Canais configurados**\\nSalas: "+fmt(g.roomChannelId)+"\\nCompras: "+fmt(g.purchaseChannelId)+"\\nVendas: "+fmt(g.salesLogChannelId)+"\\nLogs: "+fmt(g.systemLogChannelId),flags:MessageFlags.Ephemeral});return true;
  }
  const map={rooms:"roomChannelId",purchases:"purchaseChannelId",sales:"salesLogChannelId",logs:"systemLogChannelId"},field=map[key];
  if(!field)return false;
  const menu=new ChannelSelectMenuBuilder().setCustomId("zs:config:set:"+field).setPlaceholder("Escolha o canal").setChannelTypes(ChannelType.GuildText).setMinValues(1).setMaxValues(1);
  await i.reply({content:"Selecione o canal que será usado para este evento.",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});return true;
 }
 if(id.startsWith("zs:owner:")){
  if(!utils.isOwner(i.user.id)){await i.reply({content:"Apenas o proprietário pode usar este painel.",flags:MessageFlags.Ephemeral});return true;}
  const action=id.split(":")[2];
  if(action==="grant"){const menu=new UserSelectMenuBuilder().setCustomId("zs:owner:select-user").setPlaceholder("Escolha quem receberá salas").setMinValues(1).setMaxValues(1);await i.reply({content:"Selecione o usuário que receberá créditos gratuitos.",components:[new ActionRowBuilder().addComponents(menu)],flags:MessageFlags.Ephemeral});return true;}
  if(action==="maintenance"){await storage.update(d=>{d.global.maintenance=!d.global.maintenance;return d;});await i.reply({content:"Manutenção: "+(storage.getGlobal().maintenance?"ATIVADA":"desativada")+".",flags:MessageFlags.Ephemeral});return true;}
  if(action==="balance"){try{const result=await nix.getBalance();await i.reply({content:"Saldo da API Nix: "+JSON.stringify(result).slice(0,1500),flags:MessageFlags.Ephemeral});}catch(e){await i.reply({content:"Não consegui consultar a API: "+utils.errorMessage(e),flags:MessageFlags.Ephemeral});}return true;}
  if(action==="summary"){const g=storage.getGlobal();await i.reply({content:"Resumo global\\nUsuários com saldo: "+Object.keys(g.users||{}).length+"\\nVendas registradas: "+(g.sales||[]).length+"\\nManutenção: "+(g.maintenance?"ativa":"desativada"),flags:MessageFlags.Ephemeral});return true;}
 }
 if(id.startsWith("zs:create:")){await i.update(panels.createRoomConfirmPanel(id.split(":")[2]));return true;}
 if(id==="zs:room:cancel"){await i.update({content:"Criação cancelada.",components:[],embeds:[]});return true;}
 if(id.startsWith("zs:room:confirm:")){
  const mode=id.split(":")[3],modal=new ModalBuilder().setCustomId("zs:room:create:"+mode).setTitle("Configurar sala");
  const password=new TextInputBuilder().setCustomId("password").setLabel("Senha da sala").setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(20);
  const go=new TextInputBuilder().setCustomId("go").setLabel("Tempo de GO (1 a 10 minutos)").setStyle(TextInputStyle.Short).setRequired(true).setValue("5").setMaxLength(2);
  modal.addComponents(new ActionRowBuilder().addComponents(password),new ActionRowBuilder().addComponents(go));await i.showModal(modal);return true;
 }
 return false;
}
async function handleSelect(i){
 if(i.customId.startsWith("zs:config:set:")){
  if(!canConfig(i))return i.reply({content:"Acesso negado.",flags:MessageFlags.Ephemeral});
  const field=i.customId.split(":")[3],allowed=["roomChannelId","purchaseChannelId","salesLogChannelId","systemLogChannelId"];
  if(!allowed.includes(field))return i.reply({content:"Configuração inválida.",flags:MessageFlags.Ephemeral});
  await storage.updateGuild(i.guild.id,g=>{g[field]=i.values[0];return g;});
  return i.reply({content:"Canal salvo: <#"+i.values[0]+">.",flags:MessageFlags.Ephemeral});
 }
 if(i.customId==="zs:owner:select-user"){
  if(!utils.isOwner(i.user.id))return i.reply({content:"Acesso negado.",flags:MessageFlags.Ephemeral});
  pendingGrants.set(i.user.id,i.values[0]);
  const modal=new ModalBuilder().setCustomId("zs:owner:grant-amount").setTitle("Dar salas gratuitas");
  const amount=new TextInputBuilder().setCustomId("amount").setLabel("Quantidade de salas").setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(6);
  modal.addComponents(new ActionRowBuilder().addComponents(amount));await i.showModal(modal);return true;
 }
 return false;
}
async function handleModal(i){
 if(i.customId.startsWith("zs:room:create:")){
  const mode=i.customId.split(":")[3],password=i.fields.getTextInputValue("password"),go=Number(i.fields.getTextInputValue("go"));
  if(!Number.isInteger(go)||go<1||go>10)return i.reply({content:"O tempo de GO deve ser de 1 a 10 minutos.",flags:MessageFlags.Ephemeral});
  const balance=storage.getUser(i.user.id);if(balance.available<1)return i.reply({content:"Você não possui salas disponíveis. Consulte !s.",flags:MessageFlags.Ephemeral});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  try{
   const room=await nix.createRoom({password,config_type:mode,start_delay:go});
   const roomId=String(room.session_id||room.room_id||room.id||room.data?.session_id||"não informado");
   await storage.update(d=>{const u=d.global.users[i.user.id]||{purchased:0,used:0,available:0};u.available=Math.max(0,u.available-1);u.used=(u.used||0)+1;d.global.users[i.user.id]=u;return d;});
   const gd=i.guild?storage.getGuild(i.guild.id):null,ch=i.guild&&gd?.roomChannelId?await i.guild.channels.fetch(gd.roomChannelId).catch(()=>null):null;
   if(ch?.isTextBased())await ch.send("SALA CRIADA\\nCriador: <@"+i.user.id+">\\nModo: "+mode+"\\nID: "+roomId+"\\nSenha: "+password+"\\nGO: "+go+" min");
   await i.editReply("Sala criada! ID: "+roomId+". 1 crédito foi utilizado.");
  }catch(e){await i.editReply("Não foi possível criar a sala: "+utils.errorMessage(e));}return true;
 }
 if(i.customId==="zs:owner:grant-amount"){
  if(!utils.isOwner(i.user.id))return i.reply({content:"Acesso negado.",flags:MessageFlags.Ephemeral});
  const target=pendingGrants.get(i.user.id);pendingGrants.delete(i.user.id);const amount=Number(i.fields.getTextInputValue("amount"));
  if(!target||!Number.isSafeInteger(amount)||amount<1||amount>100000)return i.reply({content:"Usuário ou quantidade inválida.",flags:MessageFlags.Ephemeral});
  await storage.update(d=>{const u=d.global.users[target]||{purchased:0,used:0,available:0};u.available=(u.available||0)+amount;d.global.users[target]=u;d.global.freeGrants=d.global.freeGrants||[];d.global.freeGrants.push({by:i.user.id,userId:target,amount,at:new Date().toISOString()});return d;});
  await i.reply({content:"Foram adicionadas "+amount+" salas gratuitas para <@"+target+">.",flags:MessageFlags.Ephemeral});return true;
 }
 return false;
}
async function handleInteraction(i){
 try{if(i.isButton())return await handleButton(i);if(i.isUserSelectMenu()||i.isChannelSelectMenu())return await handleSelect(i);if(i.isModalSubmit())return await handleModal(i);return false;}
 catch(e){console.error("[ZYPhor Salas] Interação:",e);const p={content:"Erro ao processar: "+utils.safeText(e.message,250),flags:MessageFlags.Ephemeral};if(i.replied||i.deferred)await i.followUp(p).catch(()=>{});else await i.reply(p).catch(()=>{});return true;}
}
module.exports={handleInteraction,handleButton,handleSelectMenu:handleSelect,handleModal};