"use strict";

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  ChannelType, MessageFlags, PermissionFlagsBits, ContainerBuilder, TextDisplayBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder
} = require("discord.js");
const storage = require("./storage");
const OWNER_ID = "1533306874513068093";
const pendingCodes = new Map();

function getConfig(guildId) {
  const data = storage.getGuild(guildId);
  data.systems ||= {};
  data.systems.tickets ||= {};
  Object.assign(data.systems.tickets, { enabled: true,
    categoryId: null, panelChannelId: null, staffRoles: [], mode: "button",
    title: "Central de atendimento", description: "Escolha um assunto para abrir seu ticket.",
    image: "", topics: ["Suporte", "Dúvidas"], topicEmojis: []
  }, data.systems.tickets);
  data.systems.verification ||= {};
  Object.assign(data.systems.verification, { enabled: true,
    channelId: null, roleId: null, title: "Verificação do servidor",
    description: "Clique no botão abaixo para receber seu código privado.",
    buttonLabel: "Verificar conta", buttonEmoji: "", buttonStyle: "Success", image: ""
  }, data.systems.verification);
  return data;
}
function row(...components) { return new ActionRowBuilder().addComponents(...components); }
function emojiObject(value) {
  const v=String(value||"").trim();
  const m=v.match(/^<a?:([A-Za-z0-9_]+):(\d{17,20})>$/);
  return m ? {name:m[1],id:m[2],animated:v.startsWith("<a:")} : (v ? v : null);
}
function setEmoji(button, value) {
  const parsed=emojiObject(value);
  if(parsed) button.setEmoji(parsed);
  return button;
}
function buttonStyle(value) {
  return ({Primary:ButtonStyle.Primary,Secondary:ButtonStyle.Secondary,Success:ButtonStyle.Success,Danger:ButtonStyle.Danger})[value] || ButtonStyle.Success;
}
async function sendLog(guild, content) {
  try {
    const channelId = getConfig(guild.id).systems.logs?.channelId;
    const channel = channelId ? guild.channels.cache.get(channelId) : null;
    if (channel && channel.isTextBased() && channel.isSendable()) await channel.send({content});
  } catch (error) { console.error("[ZYPhor Salas] Falha ao registrar evento:", error); }
}
function v2Message(title, description, image) {
  const container=new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# "+title+"\n"+description));
  if(image) container.addTextDisplayComponents(new TextDisplayBuilder().setContent("[Imagem do painel]("+image+")"));
  return {flags:MessageFlags.IsComponentsV2,components:[container]};
}
function verifyPanel(v) {
  const container=new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
    "# "+(v.title||"Verificação do servidor")+"\n"+
    (v.description||"Clique abaixo para abrir sua solicitação privada de verificação.")+
    "\n\n**Etapas**\n・Abra seu ticket privado.\n・Responda às orientações da equipe.\n・Aguarde a análise para receber o cargo."
  ));
  if(v.image) container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(v.image)));
  const btn=setEmoji(new ButtonBuilder().setCustomId("zs:verify").setLabel((v.buttonLabel||"Iniciar verificação").slice(0,80)).setStyle(buttonStyle(v.buttonStyle)),v.buttonEmoji);
  return {flags:MessageFlags.IsComponentsV2,components:[container,row(btn)]};
}
function ticketPanel(t) {
  const container=new ContainerBuilder();
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent("# "+(t.title||"Central de atendimento")+"\n"+(t.description||"Escolha um assunto para abrir seu ticket.")));
  if(t.image) container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(t.image)));
  const components=[];
  const topics=(t.topics||[]).slice(0,25);
  if(t.mode==="select") {
    const select=new StringSelectMenuBuilder().setCustomId("zs:open-select").setPlaceholder("Selecione o assunto");
    for(let n=0;n<topics.length;n++) {
      const option={label:String(topics[n]).slice(0,100),value:String(n)};
      const em=emojiObject(t.topicEmojis?.[n]); if(em) option.emoji=em;
      select.addOptions(option);
    }
    components.push(row(select));
  } else {
    for(let i=0;i<topics.length;i+=5) {
      components.push(row(...topics.slice(i,i+5).map((topic,j)=>{
        const n=i+j, b=new ButtonBuilder().setCustomId("zs:open:"+n).setLabel(String(topic).slice(0,80)).setStyle(ButtonStyle.Secondary);
        return setEmoji(b,t.topicEmojis?.[n]);
      })));
    }
  }
  return {flags:MessageFlags.IsComponentsV2,components:[container,...components]};
}
async function startVerification(i) {
  if(!i.guild) return i.reply({content:"Solicite a verificação pelo painel publicado no servidor.",flags:MessageFlags.Ephemeral});
  const v=getConfig(i.guildId).systems.verification; if(v.enabled===false) return i.reply({content:"O sistema de verificação está desativado neste servidor.",flags:MessageFlags.Ephemeral});
  if(!v.roleId) return i.reply({content:"O cargo de verificado ainda não foi configurado.",flags:MessageFlags.Ephemeral});
  const member=await i.guild.members.fetch(i.user.id).catch(()=>null);
  if(!member) return i.reply({content:"Não consegui localizar sua conta no servidor.",flags:MessageFlags.Ephemeral});
  if(member.roles.cache.has(v.roleId)) return i.reply({content:"Você já está verificado neste servidor.",flags:MessageFlags.Ephemeral});
  const key=i.guildId+":"+i.user.id, code=String(Math.floor(100000+Math.random()*900000));
  const entry={code,expires:Date.now()+300000,guildId:i.guildId,userId:i.user.id}; pendingCodes.set(key,entry);
  const dm=new ContainerBuilder();
  dm.addTextDisplayComponents(new TextDisplayBuilder().setContent("# Verificação — ZYPhor Salas\nServidor: **"+i.guild.name+"**\n\nSeu código privado:\n## `"+code+"`\nExpira em **5 minutos**. Não compartilhe."));
  const controls=row(new ButtonBuilder().setCustomId("zs:copycode:"+i.guildId).setLabel("Copiar código").setStyle(ButtonStyle.Secondary),new ButtonBuilder().setCustomId("zs:verify-enter:"+i.guildId).setLabel("Inserir código").setStyle(ButtonStyle.Success));
  try { entry.dmMessage=await i.user.send({flags:MessageFlags.IsComponentsV2,components:[dm,controls]}); await i.reply({content:"Enviei seu código por mensagem privada. Confira sua DM.",flags:MessageFlags.Ephemeral}); await sendLog(i.guild,"🔐 Código de verificação enviado para "+i.user+"."); }
  catch(error) { pendingCodes.delete(key); return i.reply({content:"Não consegui enviar DM. Ative mensagens privadas deste servidor e tente novamente.",flags:MessageFlags.Ephemeral}); }
}
async function openTicket(i, topicIndex) {
  const t=getConfig(i.guildId).systems.tickets;
  if(t.enabled===false) return i.reply({content:"O sistema de tickets está desativado neste servidor.",flags:MessageFlags.Ephemeral});
  const topic=t.topics[topicIndex];
  if(!topic || !t.categoryId) return i.reply({content:"O sistema de tickets ainda não está configurado. Configure a categoria primeiro.",flags:MessageFlags.Ephemeral});
  const existing=i.guild.channels.cache.find(c=>c.type===ChannelType.GuildText && String(c.topic||"").startsWith("zyphor-ticket:"+i.user.id+":"));
  if(existing) return i.reply({content:"Você já possui um ticket aberto: "+existing,flags:MessageFlags.Ephemeral});
  const overwrites=[
    {id:i.guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
    {id:i.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},
    {id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels]}
  ];
  for(const roleId of t.staffRoles||[]) overwrites.push({id:roleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]});
  const channel=await i.guild.channels.create({
    name:("ticket-"+i.user.username).toLowerCase().replace(/[^a-z0-9-]/g,"-").slice(0,85),
    type:ChannelType.GuildText,parent:t.categoryId,topic:"zyphor-ticket:"+i.user.id+":unclaimed",
    permissionOverwrites:overwrites,reason:"Abertura de ticket ZYPhor Salas"
  });
  const panel=new ContainerBuilder();
  panel.addTextDisplayComponents(new TextDisplayBuilder().setContent("# Ticket — "+topic+"\nOlá, "+i.user+"! Explique seu pedido. A equipe pode assumir o atendimento ou encerrar o ticket."));
  const controls=row(
    new ButtonBuilder().setCustomId("zs:ticket:claim").setLabel("Assumir atendimento").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("zs:ticket:close").setLabel("Encerrar ticket").setStyle(ButtonStyle.Danger)
  );
  const mentions=(t.staffRoles||[]).map(id=>"<@&"+id+">").join(" ");
  panel.addTextDisplayComponents(new TextDisplayBuilder().setContent((mentions||"Equipe de atendimento")+"\nTicket aberto por "+i.user+"."));
  await channel.send({flags:MessageFlags.IsComponentsV2,components:[panel,controls],allowedMentions:{roles:t.staffRoles||[],users:[i.user.id]}});
  await sendLog(i.guild,"🎫 Ticket aberto por "+i.user+" em "+channel+". Assunto: **"+topic+"**.");
  return i.reply({content:"Seu ticket foi criado: "+channel,flags:MessageFlags.Ephemeral});
}
function isStaff(member, roles) {
  return Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator) || member?.roles?.cache?.some(r=>(roles||[]).includes(r.id)));
}
async function handleTicketControl(i) {
  const t=getConfig(i.guildId).systems.tickets;
  if(!String(i.channel?.topic||"").startsWith("zyphor-ticket:")) return i.reply({content:"Este canal não é um ticket válido.",flags:MessageFlags.Ephemeral});
  if(!isStaff(i.member,t.staffRoles)) return i.reply({content:"Somente a equipe configurada pode usar estes controles.",flags:MessageFlags.Ephemeral});
  if(i.customId==="zs:ticket:claim") {
    const parts=i.channel.topic.split(":");
    if(parts[2]!=="unclaimed") return i.reply({content:"Este ticket já foi assumido por <@"+parts[2]+">.",flags:MessageFlags.Ephemeral});
    await i.channel.setTopic("zyphor-ticket:"+parts[1]+":"+i.user.id);
    await i.reply({content:"Atendimento assumido por "+i.user+".",allowedMentions:{users:[i.user.id]}});
    await sendLog(i.guild,"🙋 Ticket "+i.channel+" assumido por "+i.user+".");
    return true;
  }
  await i.reply({content:"Ticket encerrado por "+i.user+". Este canal será removido em 5 segundos."});
  await sendLog(i.guild,"🔒 Ticket encerrado por "+i.user+" em "+i.channel+".");
  setTimeout(()=>i.channel.delete("Ticket encerrado pela equipe").catch(()=>{}),5000);
  return true;
}
async function handle(i) {
  const id=String(i.customId||"");
  if(!id.startsWith("zs:")) return false;
  if(id.startsWith("zs:copycode:")) {
    const guildId=id.split(":")[2], entry=pendingCodes.get(guildId+":"+i.user.id);
    if(!entry||entry.expires<Date.now()) return i.reply({content:"Código expirado. Volte ao servidor e solicite outro.",flags:MessageFlags.Ephemeral});
    return i.reply({content:"Código de verificação: `"+entry.code+"`\nToque e segure o código para copiar.",flags:MessageFlags.Ephemeral});
  }
  if(id.startsWith("zs:verify-enter:")) { const guildId=id.split(":")[2], entry=pendingCodes.get(guildId+":"+i.user.id); if(!entry||entry.expires<Date.now()) return i.reply({content:"Código expirado. Solicite outro no painel do servidor.",flags:MessageFlags.Ephemeral}); const modal=new ModalBuilder().setCustomId("zs:verify-submit:"+guildId).setTitle("Concluir verificação"); const input=new TextInputBuilder().setCustomId("code").setLabel("Código recebido na DM").setStyle(TextInputStyle.Short).setMinLength(6).setMaxLength(6).setRequired(true); modal.addComponents(new ActionRowBuilder().addComponents(input)); return i.showModal(modal); }
  if(!i.guild && !id.startsWith("zs:verify-submit:")) return false;
  if(id==="zs:verify") return startVerification(i);
  if(id==="zs:ticket:claim"||id==="zs:ticket:close") return handleTicketControl(i);
  if(i.isButton() && id.startsWith("zs:open:")) return openTicket(i,Number(id.split(":")[2]));
  if(i.isStringSelectMenu() && id==="zs:open-select") return openTicket(i,Number(i.values[0]));
  if(i.isModalSubmit() && id.startsWith("zs:verify-submit:")) {
    const guildId=id.split(":")[2], key=guildId+":"+i.user.id, entry=pendingCodes.get(key), typed=i.fields.getTextInputValue("code").trim();
    if(!entry||entry.expires<Date.now()||entry.code!==typed) return i.reply({content:"Código inválido ou expirado. Solicite outro pelo botão do servidor.",flags:MessageFlags.Ephemeral});
    const guild=i.client.guilds.cache.get(guildId); if(!guild) return i.reply({content:"Não encontrei o servidor desta verificação.",flags:MessageFlags.Ephemeral}); const v=getConfig(guildId).systems.verification, role=guild.roles.cache.get(v.roleId);
    if(!role) return i.reply({content:"O cargo de verificado ainda não foi configurado.",flags:MessageFlags.Ephemeral});
    const member=await guild.members.fetch(i.user.id);
    await member.roles.add(role,"Verificação concluída");
    await sendLog(guild,"✅ "+i.user+" concluiu a verificação e recebeu o cargo **"+role.name+"**.");
    pendingCodes.delete(key);
    if(entry.dmMessage) await entry.dmMessage.delete().catch(()=>{});
    return i.reply({content:"Verificação concluída! Cargo "+role+" concedido.",flags:MessageFlags.Ephemeral});
  }
  if(!isOwner(i)) return i.reply({content:"Somente o proprietário autorizado pode configurar o bot.",flags:MessageFlags.Ephemeral});
  return true;
}
async function handlePrefix(message) {
  if(!message.guild||message.author.bot||!/^!([fa])$/i.test(message.content.trim())) return false;
  const channel=message.channel;
  if(!String(channel.topic||"").startsWith("zyphor-ticket:")) return false;
  const data=getConfig(message.guild.id), roles=data.systems.tickets.staffRoles||[];
  if(!isStaff(message.member,roles)) { await message.reply("Somente a equipe de atendimento configurada pode usar este comando."); return true; }
  if(message.content.trim().toLowerCase()==="!a") {
    const parts=String(channel.topic).split(":");
    if(parts[2]!=="unclaimed") { await message.reply("Este ticket já foi assumido."); return true; }
    await channel.setTopic("zyphor-ticket:"+parts[1]+":"+message.author.id);
    await channel.send("Atendimento assumido por "+message.author+".");
    await message.delete().catch(()=>{});
    return true;
  }
  await channel.send("Ticket encerrado por "+message.author+". Este canal será removido em 5 segundos.");
  await sendLog(message.guild,"🔒 Ticket encerrado por "+message.author+" em "+channel+".");
  setTimeout(()=>channel.delete("Ticket encerrado pela equipe").catch(()=>{}),5000);
  await message.delete().catch(()=>{});
  return true;
}
async function publishConfiguredPanel(guild,type) {
  if(type!=="tickets"&&type!=="verification") throw new Error("Tipo de painel inválido.");
  const d=getConfig(guild.id);
  const settings=type==="tickets"?d.systems.tickets:d.systems.verification;\n  if(settings.enabled===false) throw new Error("Este sistema está desativado. Ative-o em /config antes de publicar.");
  const idKey=type==="tickets"?"panelChannelId":"channelId";
  const configuredId=String(settings[idKey]||"").trim();
  if(!configuredId) {
    const filePath=storage.getGuildPath(guild.id);
    console.error("[ZYPhor Salas] Canal do painel ausente na publicação:", JSON.stringify({
      type, guildId:guild.id, cwd:process.cwd(), filePath,
      systemsKeys:Object.keys(d.systems||{}),
      verificationKeys:Object.keys(d.systems?.verification||{}),
      ticketsKeys:Object.keys(d.systems?.tickets||{})
    }));
    throw new Error(type==="verification" ? "O ZYPhor Salas não encontrou o canal salvo no arquivo de configuração que está usando. O registro técnico foi enviado aos logs do bot; envie esses logs para identificar se seleção e publicação estão usando arquivos/instâncias diferentes." : "O ZYPhor Salas não encontrou o canal do painel de tickets no arquivo de configuração que está usando. O registro técnico foi enviado aos logs do bot.");
  }
  const channel=await guild.channels.fetch(configuredId).catch(()=>null);
  if(!channel||channel.guildId!==guild.id||!channel.isTextBased()||!channel.isSendable()) {
    throw new Error("O canal salvo não existe mais ou o ZYPhor Salas não pode enviar mensagens nele. Selecione novamente o canal em /config.");
  }
  await channel.send(type==="tickets"?ticketPanel(settings):verifyPanel(settings));
  return channel;
}
module.exports={adminPanel:()=>({content:"Use /config para configurar os sistemas.",flags:MessageFlags.Ephemeral}),handle,handlePrefix,OWNER_ID,publishConfiguredPanel};
