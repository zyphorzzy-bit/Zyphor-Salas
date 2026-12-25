"use strict";

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  ChannelSelectMenuBuilder, RoleSelectMenuBuilder, ChannelType,
  ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags,
  PermissionFlagsBits
} = require("discord.js");
const storage = require("./storage");
const OWNER_ID = "1533306874513068093";
const pendingCodes = new Map();

function getConfig(guildId) {
  const data = storage.getGuild(guildId);
  data.systems ||= {};
  data.systems.tickets ||= { categoryId: null, panelChannelId: null, staffRoles: [], mode: "button", title: "Central de atendimento", description: "Escolha um assunto para abrir seu ticket.", image: "", topics: ["Suporte", "Dúvidas"] };
  data.systems.verification ||= { channelId: null, roleId: null };
  return data;
}
function row(...components) { return new ActionRowBuilder().addComponents(...components); }
async function sendLog(guild, content) {
  try {
    const channelId = getConfig(guild.id).systems.logs?.channelId;
    const channel = channelId ? guild.channels.cache.get(channelId) : null;
    if (channel && channel.isTextBased() && channel.isSendable()) await channel.send({content});
  } catch (error) {
    console.error("[ZYPhor Salas] Falha ao registrar evento:", error);
  }
}
function adminPanel() {
  const menu = new StringSelectMenuBuilder().setCustomId("zs:setup").setPlaceholder("Escolha o que deseja configurar").addOptions(
    {label:"Categoria dos tickets",value:"category",description:"Onde os canais serão criados"},
    {label:"Canal do painel de tickets",value:"panel",description:"Onde o painel será publicado"},
    {label:"Equipe de atendimento",value:"staff",description:"Escolha até dois cargos"},
    {label:"Modo de abertura",value:"mode",description:"Botões ou menu de seleção"},
    {label:"Aparência do painel",value:"appearance",description:"Título, descrição e imagem/GIF"},
    {label:"Adicionar assunto",value:"topics",description:"Criar uma nova opção"},
    {label:"Remover assunto",value:"topics-remove",description:"Excluir uma opção existente"},
    {label:"Publicar painel de tickets",value:"publish",description:"Enviar o painel no canal escolhido"},
    {label:"Canal de verificação",value:"verifychannel",description:"Onde ficará o painel de verificação"},
    {label:"Cargo de verificado",value:"verifyrole",description:"Cargo entregue após validar o código"},
    {label:"Publicar verificação",value:"verifypublish",description:"Enviar o painel de verificação"}
  );
  return {content:"**ZYPhor Salas — Configuração exclusiva do proprietário**\nUse o menu abaixo. Somente o proprietário autorizado pode alterar estas opções.",components:[row(menu)],flags:MessageFlags.Ephemeral};
}
function isOwner(i) { return i.user?.id === OWNER_ID; }
async function save(guildId, mutate) { await storage.updateGuild(guildId, data => { data.systems ||= {}; data.systems.tickets ||= getConfig(guildId).systems.tickets; data.systems.verification ||= getConfig(guildId).systems.verification; mutate(data); return data; }); }
function verifyPanel() {
  return {content:"**Verificação do servidor**\nClique no botão para receber um código privado por mensagem direta. Depois clique novamente para informar o código.",components:[row(new ButtonBuilder().setCustomId("zs:verify").setLabel("Verificar conta").setStyle(ButtonStyle.Success))]};
}
function ticketPanel(t) {
  const content = "**"+(t.title || "Central de atendimento")+"**\n"+(t.description || "Escolha um assunto para abrir seu ticket.");
  const components = [];
  if (t.mode === "select") {
    const select = new StringSelectMenuBuilder().setCustomId("zs:open-select").setPlaceholder("Selecione o assunto");
    for (const [n,topic] of t.topics.slice(0,25).entries()) select.addOptions({label:topic.slice(0,100),value:String(n)});
    components.push(row(select));
  } else {
    for (let i=0;i<t.topics.length;i+=5) {
      components.push(row(...t.topics.slice(i,i+5).map((topic,j)=>new ButtonBuilder().setCustomId("zs:open:"+String(i+j)).setLabel(topic.slice(0,80)).setStyle(ButtonStyle.Secondary))));
    }
  }
  const msg = {content,components};
  if (t.image) msg.embeds = [{image:{url:t.image}}];
  return msg;
}
async function openTicket(i, topicIndex) {
  const t=getConfig(i.guildId).systems.tickets;
  const topic=t.topics[topicIndex];
  if (!topic || !t.categoryId) return i.reply({content:"O sistema de tickets ainda não está configurado.",flags:MessageFlags.Ephemeral});
  const existing=i.guild.channels.cache.find(c=>c.type===ChannelType.GuildText && c.topic===("zyphor-ticket:"+i.user.id));
  if(existing) return i.reply({content:"Você já possui um ticket aberto: "+existing,flags:MessageFlags.Ephemeral});
  const overwrites=[
    {id:i.guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
    {id:i.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},
    {id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels]}
  ];
  for(const roleId of t.staffRoles||[]) overwrites.push({id:roleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]});
  const channel=await i.guild.channels.create({name:("ticket-"+i.user.username).toLowerCase().replace(/[^a-z0-9-]/g,"-").slice(0,85),type:ChannelType.GuildText,parent:t.categoryId,topic:"zyphor-ticket:"+i.user.id,permissionOverwrites:overwrites,reason:"Abertura de ticket ZYPhor Salas"});
  await channel.send({content:i.user+" abriu um ticket sobre **"+topic+"**.\nEquipe: use `!a` para atender e `!f` para fechar."});
  await sendLog(i.guild, "🎫 Ticket aberto por " + i.user + " em " + channel + ". Assunto: **" + topic + "**.");
  return i.reply({content:"Seu ticket foi criado: "+channel,flags:MessageFlags.Ephemeral});
}
async function handle(i) {
  if(!String(i.customId||"").startsWith("zs:")) return false;
  if(!i.guild && i.customId!=="zs:verify") return false;
  if(i.customId==="zs:verify") {
    if(!i.guildId) return i.reply({content:"Use a verificação no servidor.",flags:MessageFlags.Ephemeral});
    const key=i.guildId+":"+i.user.id, old=pendingCodes.get(key);
    if(old && old.expires>Date.now()) {
      const modal=new ModalBuilder().setCustomId("zs:verify-submit").setTitle("Confirmar verificação");
      modal.addComponents(row(new TextInputBuilder().setCustomId("code").setLabel("Código recebido na DM").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(8)));
      return i.showModal(modal);
    }
    const code=String(Math.floor(100000+Math.random()*900000));
    pendingCodes.set(key,{code,expires:Date.now()+10*60*1000});
    try { await i.user.send("Seu código de verificação do servidor **"+i.guild.name+"** é: **"+code+"**. Ele expira em 10 minutos."); }
    catch { pendingCodes.delete(key); return i.reply({content:"Não consegui enviar DM. Ative mensagens diretas deste servidor e tente novamente.",flags:MessageFlags.Ephemeral}); }
    return i.reply({content:"Enviei um código por DM. Clique novamente em **Verificar conta** para informá-lo.",flags:MessageFlags.Ephemeral});
  }
  if(i.isButton() && i.customId.startsWith("zs:open:")) return openTicket(i,Number(i.customId.split(":")[2]));
  if(i.isStringSelectMenu() && i.customId==="zs:open-select") return openTicket(i,Number(i.values[0]));
  if(i.isModalSubmit() && i.customId==="zs:verify-submit") {
    const key=i.guildId+":"+i.user.id, entry=pendingCodes.get(key), typed=i.fields.getTextInputValue("code").trim();
    if(!entry||entry.expires<Date.now()||entry.code!==typed) return i.reply({content:"Código inválido ou expirado. Clique no botão para gerar outro.",flags:MessageFlags.Ephemeral});
    const v=getConfig(i.guildId).systems.verification, role=i.guild.roles.cache.get(v.roleId);
    if(!role) return i.reply({content:"O cargo de verificado ainda não foi configurado.",flags:MessageFlags.Ephemeral});
    const member=await i.guild.members.fetch(i.user.id);
    await member.roles.add(role,"Verificação concluída");
    await sendLog(i.guild, "✅ " + i.user + " concluiu a verificação e recebeu o cargo **" + role.name + "**.");
    pendingCodes.delete(key);
    return i.reply({content:"Verificação concluída! Cargo "+role+" concedido.",flags:MessageFlags.Ephemeral});
  }
  if(!isOwner(i)) return i.reply({content:"Somente o proprietário autorizado pode configurar o bot.",flags:MessageFlags.Ephemeral});
  if(i.isStringSelectMenu() && i.customId==="zs:setup") {
    const choice=i.values[0];
    if(choice==="category"||choice==="panel"||choice==="verifychannel") {
      const type=choice==="category"?[ChannelType.GuildCategory]:[ChannelType.GuildText];
      const sel=new ChannelSelectMenuBuilder().setCustomId("zs:set:"+choice).setPlaceholder("Selecione o canal/categoria").setChannelTypes(...type).setMinValues(1).setMaxValues(1);
      return i.reply({content:"Selecione abaixo:",components:[row(sel)],flags:MessageFlags.Ephemeral});
    }
    if(choice==="staff"||choice==="verifyrole") {
      const sel=new RoleSelectMenuBuilder().setCustomId("zs:set:"+choice).setPlaceholder("Selecione cargo(s)").setMinValues(choice==="staff"?1:1).setMaxValues(choice==="staff"?2:1);
      return i.reply({content:"Selecione os cargos:",components:[row(sel)],flags:MessageFlags.Ephemeral});
    }
    if(choice==="mode") {
      const sel=new StringSelectMenuBuilder().setCustomId("zs:set:mode").setPlaceholder("Modo de abertura").addOptions({label:"Botões",value:"button"},{label:"Menu de seleção",value:"select"});
      return i.reply({content:"Como os usuários abrirão tickets?",components:[row(sel)],flags:MessageFlags.Ephemeral});
    }
    if(choice==="topics-remove") {
      const t=getConfig(i.guildId).systems.tickets;
      if(!t.topics.length) return i.reply({content:"Não há assuntos cadastrados.",flags:MessageFlags.Ephemeral});
      const sel=new StringSelectMenuBuilder().setCustomId("zs:remove-topic").setPlaceholder("Selecione o assunto para remover").addOptions(t.topics.slice(0,25).map((topic,n)=>({label:topic.slice(0,100),value:String(n)})));
      return i.reply({content:"Qual assunto deseja remover?",components:[row(sel)],flags:MessageFlags.Ephemeral});
    }
    if(choice==="appearance"||choice==="topics") {
      const modal=new ModalBuilder().setCustomId("zs:modal:"+choice).setTitle(choice==="topics"?"Adicionar assunto":"Aparência do painel");
      if(choice==="topics") modal.addComponents(row(new TextInputBuilder().setCustomId("topic").setLabel("Nome do novo assunto").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80)));
      else modal.addComponents(row(new TextInputBuilder().setCustomId("title").setLabel("Título").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100)),row(new TextInputBuilder().setCustomId("description").setLabel("Descrição").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)),row(new TextInputBuilder().setCustomId("image").setLabel("URL de imagem/GIF (opcional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500)));
      return i.showModal(modal);
    }
    if(choice==="publish"||choice==="verifypublish") {
      const d=getConfig(i.guildId), channelId=choice==="publish"?d.systems.tickets.panelChannelId:d.systems.verification.channelId;
      const channel=i.guild.channels.cache.get(channelId);
      if(!channel) return i.reply({content:"Configure o canal correspondente primeiro.",flags:MessageFlags.Ephemeral});
      await channel.send(choice==="publish"?ticketPanel(d.systems.tickets):verifyPanel());
      return i.reply({content:"Painel publicado em "+channel+".",flags:MessageFlags.Ephemeral});
    }
  }
  if(i.isChannelSelectMenu() && i.customId.startsWith("zs:set:")) {
    const field=i.customId.split(":")[2], id=i.values[0];
    await save(i.guildId,d=>{if(field==="category")d.systems.tickets.categoryId=id;else if(field==="panel")d.systems.tickets.panelChannelId=id;else d.systems.verification.channelId=id;});
    return i.reply({content:"Configuração salva.",flags:MessageFlags.Ephemeral});
  }
  if(i.isRoleSelectMenu() && i.customId.startsWith("zs:set:")) {
    const field=i.customId.split(":")[2];
    await save(i.guildId,d=>{if(field==="staff")d.systems.tickets.staffRoles=i.values;else d.systems.verification.roleId=i.values[0];});
    return i.reply({content:"Cargos salvos.",flags:MessageFlags.Ephemeral});
  }
  if(i.isStringSelectMenu() && i.customId==="zs:remove-topic") {
    const index=Number(i.values[0]);
    await save(i.guildId,d=>{if(index>=0&&index<d.systems.tickets.topics.length)d.systems.tickets.topics.splice(index,1);});
    return i.reply({content:"Assunto removido.",flags:MessageFlags.Ephemeral});
  }
  if(i.isStringSelectMenu() && i.customId==="zs:set:mode") {
    await save(i.guildId,d=>{d.systems.tickets.mode=i.values[0];});
    return i.reply({content:"Modo de abertura atualizado.",flags:MessageFlags.Ephemeral});
  }
  if(i.isModalSubmit() && i.customId==="zs:modal:topics") {
    const topic=i.fields.getTextInputValue("topic").trim();
    await save(i.guildId,d=>{if(d.systems.tickets.topics.length<25&&!d.systems.tickets.topics.includes(topic))d.systems.tickets.topics.push(topic);});
    return i.reply({content:"Assunto adicionado.",flags:MessageFlags.Ephemeral});
  }
  if(i.isModalSubmit() && i.customId==="zs:modal:appearance") {
    const title=i.fields.getTextInputValue("title"), description=i.fields.getTextInputValue("description"), image=i.fields.getTextInputValue("image").trim();
    if(image && !/^https:\/\//i.test(image)) return i.reply({content:"A imagem/GIF precisa usar uma URL HTTPS.",flags:MessageFlags.Ephemeral});
    await save(i.guildId,d=>{Object.assign(d.systems.tickets,{title,description,image});});
    return i.reply({content:"Aparência salva.",flags:MessageFlags.Ephemeral});
  }

  return true;
}
async function handlePrefix(message) {
  if(!message.guild||message.author.bot||!/^!([fa])$/i.test(message.content.trim())) return false;
  const channel=message.channel;
  if(!String(channel.topic||"").startsWith("zyphor-ticket:")) return false;
  const data=getConfig(message.guild.id), roles=data.systems.tickets.staffRoles||[];
  const staff=message.member.roles.cache.some(r=>roles.includes(r.id));
  if(!staff) { await message.reply("Somente a equipe de atendimento configurada pode usar este comando."); return true; }
  if(message.content.trim().toLowerCase()==="!a") {
    await channel.send("Ticket assumido por "+message.author+".");
    await message.delete().catch(()=>{});
    return true;
  }
  await channel.send("Ticket encerrado por "+message.author+". Este canal será removido em 5 segundos.");
  await sendLog(message.guild, "🔒 Ticket encerrado por " + message.author + " em " + channel + ".");
  setTimeout(()=>channel.delete("Ticket encerrado pela equipe").catch(()=>{}),5000);
  await message.delete().catch(()=>{});
  return true;
}
async function publishConfiguredPanel(guild, type) {
  const d = getConfig(guild.id);
  const channelId = type === "tickets" ? d.systems.tickets.panelChannelId : d.systems.verification.channelId;
  const channel = channelId ? guild.channels.cache.get(channelId) : null;
  if (!channel || !channel.isTextBased() || !channel.isSendable()) {
    throw new Error("Configure um canal válido antes de publicar o painel.");
  }
  await channel.send(type === "tickets" ? ticketPanel(d.systems.tickets) : verifyPanel());
  return channel;
}
module.exports={adminPanel,handle,handlePrefix,OWNER_ID,publishConfiguredPanel};
